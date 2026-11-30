import {
  COOKIE_NAME,
  jsonResponse,
  getCookie,
  getStudentFromSession,
  clean,
} from "./auth-helper.js";

const ALLOWED_EXTENSIONS = new Set([
  "pdf", "zip", "rar", "7z", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "csv", "png", "jpg", "jpeg"
]);

const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.BUCKET) {
    return jsonResponse({
      ok: false,
      message: "R2 storage bucket is not bound. Please bind BUCKET in Cloudflare Functions settings.",
    }, 503);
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

  const adminToken = getCookie(request, "ocatech_admin");
  if (adminToken && env.DB) {
    try {
      const session = await env.DB.prepare("SELECT token FROM portal_admin_sessions WHERE token = ? AND expires_at > datetime('now')").bind(adminToken).first();
      if (session) {
        uploaderType = "admin";
        uploaderId = "admin";
      }
    } catch {}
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
    return jsonResponse({ ok: false, message: "File exceeds maximum size limit of 25 MB." }, 400);
  }

  const originalName = file.name;
  const ext = originalName.split(".").pop().toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return jsonResponse({
      ok: false,
      message: `File format .${ext} is not permitted. Allowed: PDF, ZIP, DOCX, XLSX, PPTX, PNG, JPG.`,
    }, 400);
  }

  const purpose = clean(formData.get("purpose") || "materials", 30);
  const safeBaseName = originalName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 50);
  const timestamp = Date.now().toString(36);
  const randomSuffix = Math.random().toString(36).slice(2, 6);
  const objectKey = `${purpose}/${timestamp}-${randomSuffix}-${safeBaseName}`;

  try {
    await env.BUCKET.put(objectKey, file.stream(), {
      httpMetadata: {
        contentType: file.type || "application/octet-stream",
      },
      customMetadata: {
        uploaderType,
        uploaderId,
        originalName,
        uploadedAt: new Date().toISOString(),
      },
    });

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
    return jsonResponse({ ok: false, message: "Failed to store file in R2 object storage." }, 500);
  }
}
