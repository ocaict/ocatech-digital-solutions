import {
  COOKIE_NAME,
  jsonResponse,
  getCookie,
  getStudentFromSession,
  verifyAdminSession,
  clean,
} from "./auth-helper.js";
import { config } from "../../generated/chat-facts.mjs";

// Students hand in documents, slides and images. Archives and plain text are
// staff-only, so a student cannot store large bundles or arbitrary files.
const STUDENT_EXTENSIONS = new Set([
  "pdf", "docx", "xlsx", "pptx", "png", "jpg", "jpeg"
]);
const STAFF_EXTENSIONS = new Set([
  ...STUDENT_EXTENSIONS, "zip", "txt", "csv"
]);

const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4 MB

// R2 storage is shared by the whole school, so one account must not fill it.
// Students get a generous coursework allowance; staff uploads are not capped.
const STUDENT_QUOTA_BYTES = 200 * 1024 * 1024; // 200 MB
const STUDENT_MAX_OBJECTS = 100;

// The stored content type comes from the extension, never from the browser.
const CONTENT_TYPES = {
  pdf: "application/pdf",
  zip: "application/zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};

// Sum one student's existing submissions so the quota follows the account,
// not a single browser or a single large file.
export async function studentUsage(bucket, studentId) {
  const prefix = `submissions/${studentId}/`;
  let cursor;
  let bytes = 0;
  let objects = 0;
  do {
    const page = await bucket.list({ prefix, cursor, limit: 1000 });
    for (const item of page.objects || []) {
      bytes += Number(item.size) || 0;
      objects += 1;
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return { bytes, objects };
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.BUCKET) {
    return jsonResponse({
      ok: false,
      message: "R2 storage bucket is not bound. Please bind BUCKET in Cloudflare Functions settings.",
    }, 503);
  }
  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Storage registry is unavailable. Please try again later." }, 503);
  }

  // Authenticate: Must be student OR admin
  let uploaderType = "anonymous";
  let uploaderId = "anon";

  const studentToken = getCookie(request, COOKIE_NAME);
  if (studentToken && env.DB) {
    const student = await getStudentFromSession(env.DB, studentToken);
    if (student) {
      uploaderType = "student";
      uploaderId = student.student_id;
    }
  }

  const adminSession = await verifyAdminSession(env.DB, request);
  if (adminSession) {
    uploaderType = "admin";
    uploaderId = "admin";
  }

  if (uploaderType === "anonymous") {
    return jsonResponse({ ok: false, message: "Unauthorized. Please sign in to upload files." }, 401);
  }

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return jsonResponse({ ok: false, message: "Invalid form data payload." }, 400);
  }

  const file = formData.get("file");
  if (!file || typeof file === "string" || !file.name) {
    return jsonResponse({ ok: false, message: "Please select a valid file to upload." }, 400);
  }

  if (file.size > MAX_FILE_SIZE) {
    return jsonResponse({ ok: false, message: "File exceeds maximum size limit of 4 MB." }, 400);
  }

  const originalName = file.name;
  const ext = originalName.split(".").pop().toLowerCase();
  const allowed = uploaderType === "student" ? STUDENT_EXTENSIONS : STAFF_EXTENSIONS;
  if (!allowed.has(ext)) {
    return jsonResponse({
      ok: false,
      message: uploaderType === "student"
        ? `File format .${ext} is not permitted. Allowed: PDF, DOCX, XLSX, PPTX, PNG, JPG.`
        : `File format .${ext} is not permitted. Allowed: PDF, ZIP, DOCX, XLSX, PPTX, TXT, CSV, PNG, JPG.`,
    }, 400);
  }

  const requestedPurpose = clean(formData.get("purpose") || "materials", 30);
  const purpose = ["materials", "submissions", "receipts", "lms"].includes(requestedPurpose)
    ? requestedPurpose
    : "materials";

  // Students may only submit their own work. Course materials and receipts are staff actions.
  if (uploaderType === "student" && purpose !== "submissions") {
    return jsonResponse({ ok: false, message: "Students can only upload project submissions." }, 403);
  }

  // LMS lesson files live under lms/<course_slug>/... and need an owner or instructor.
  let lmsCourse = "";
  if (purpose === "lms") {
    const role = adminSession?.role;
    if (!["owner", "admin", "instructor"].includes(role)) {
      return jsonResponse({ ok: false, message: "Only the owner or an instructor can upload lesson files." }, 403);
    }
    lmsCourse = clean(formData.get("course"), 80).toLowerCase();
    let known = /^[a-z0-9-]{2,80}$/.test(lmsCourse) && Boolean(config.courseCatalog?.[lmsCourse]);
    if (!known && /^[a-z0-9-]{2,80}$/.test(lmsCourse) && env.DB) {
      try {
        known = Boolean(await env.DB.prepare("SELECT 1 AS n FROM lms_courses WHERE course_slug = ?").bind(lmsCourse).first());
      } catch {
        known = false;
      }
    }
    if (!known) {
      return jsonResponse({ ok: false, message: "Choose a course from the catalogue or builder for this file." }, 400);
    }
  }

  if (uploaderType === "student") {
    try {
      const used = await studentUsage(env.BUCKET, uploaderId);
      if (used.objects >= STUDENT_MAX_OBJECTS || used.bytes + file.size > STUDENT_QUOTA_BYTES) {
        const limitMb = Math.round(STUDENT_QUOTA_BYTES / (1024 * 1024));
        return jsonResponse({
          ok: false,
          message: `Your upload space is full (${limitMb} MB or ${STUDENT_MAX_OBJECTS} files). Ask your instructor to clear old submissions, then try again.`,
        }, 413);
      }
    } catch (error) {
      // A listing failure should not block coursework. Log it and let the
      // upload through; the bucket policy still protects the account broadly.
      console.error("R2 usage check failed:", error);
    }
  }

  // Private objects are namespaced by owner so reads can be authorised by prefix.
  const privateScope = purpose === "submissions" || purpose === "receipts";
  const scope = purpose === "lms"
    ? `lms/${lmsCourse}`
    : privateScope && uploaderType === "student" ? `${purpose}/${uploaderId}` : purpose;
  const safeBaseName = originalName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 50);
  const timestamp = Date.now().toString(36);
  const randomSuffix = Math.random().toString(36).slice(2, 6);
  const objectKey = `${scope}/${timestamp}-${randomSuffix}-${safeBaseName}`;

  try {
    await env.BUCKET.put(objectKey, file.stream(), {
      httpMetadata: {
        contentType: CONTENT_TYPES[ext] || "application/octet-stream",
      },
      customMetadata: {
        uploaderType,
        uploaderId,
        originalName,
        uploadedAt: new Date().toISOString(),
      },
    });

    try {
      await env.DB.prepare(
        `INSERT INTO storage_objects
         (object_key, purpose, uploader_type, uploader_id, original_name, content_type,
          size_bytes, student_id, course_slug)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        objectKey,
        purpose,
        uploaderType,
        uploaderId,
        originalName,
        CONTENT_TYPES[ext] || "application/octet-stream",
        file.size,
        purpose === "submissions" && uploaderType === "student" ? uploaderId : null,
        purpose === "lms" ? lmsCourse : null,
      ).run();
    } catch (error) {
      try {
        await env.BUCKET.delete(objectKey);
      } catch (cleanupError) {
        console.error("R2 cleanup after registry failure failed:", cleanupError);
      }
      throw error;
    }

    const fileUrl = `/api/portal/files/${encodeURIComponent(objectKey)}`;

    return jsonResponse({
      ok: true,
      message: "File uploaded successfully.",
      url: fileUrl,
      key: objectKey,
      filename: originalName,
      size: file.size,
      file_type: ext,
    });
  } catch (err) {
    console.error("R2 upload error:", err);
    return jsonResponse({ ok: false, message: "Could not save this upload to storage. Please try again." }, 500);
  }
}
