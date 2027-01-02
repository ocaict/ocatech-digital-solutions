// Authenticated file serving from R2.
//
// Rules (OWASP: authorization is per request and resource-scoped):
//   submissions/<student_id>/…  readable only by that student, and by staff
//   receipts/<student_id>/…     readable only by that student, and by staff
//   lms/<course>/…              readable by an account that can open the published,
//                               unlocked lesson pointing at the key, and by staff
//   anything else               staff only
//
// Legacy objects written before student namespacing cannot be attributed to an
// owner, so they fall into the "staff only" branch. Re-upload them under
// submissions/<student_id>/ to restore student access.

import {
  COOKIE_NAME,
  getCookie,
  getStudentFromSession,
  verifyAdminSession,
} from "./auth-helper.js";
import { resolveLmsAccount, canReadLmsKey } from "../../lib/lms.js";

const INLINE_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

const text = (message, status) => new Response(message, {
  status,
  headers: {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  },
});

/** Returns the owning student id encoded in the key, or null. */
function keyOwner(key) {
  const [prefix, owner] = key.split("/");
  if (prefix === "submissions" || prefix === "receipts") return owner || null;
  return null;
}

export function mayRead({ key, student, staff, lmsAllowed = false }) {
  if (staff) return true;
  const [prefix] = key.split("/");
  if (prefix === "lms") return Boolean(lmsAllowed);
  if (!student) return false;

  const owner = keyOwner(key);
  return Boolean(owner && owner === student.student_id);
}

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.BUCKET) return text("Storage bucket unavailable.", 503);
  if (!env.DB) return text("Storage unavailable.", 503);

  const rawKey = new URL(request.url).pathname.replace(/^\/api\/portal\/files\//, "");
  let key = "";
  try {
    key = decodeURIComponent(rawKey);
  } catch {
    return text("Invalid file path.", 400);
  }

  if (!key || key.includes("..") || key.startsWith("/")) {
    return text("Invalid file path.", 400);
  }

  const [student, staff, account] = await Promise.all([
    getStudentFromSession(env.DB, getCookie(request, COOKIE_NAME)),
    verifyAdminSession(env.DB, request),
    key.startsWith("lms/") ? resolveLmsAccount(request, env) : Promise.resolve(null),
  ]);

  if (!student && !staff && !account) {
    return text("Sign in to download this file.", 401);
  }

  if (student && !staff && key.startsWith("submissions/")) {
    try {
      const file = await env.DB.prepare(
        "SELECT status FROM storage_objects WHERE object_key = ? AND purpose = 'submissions'",
      ).bind(key).first();
      if (file?.status === "delete_pending") return text("File not found in storage.", 404);
    } catch (error) {
      console.error("R2 file retention status check failed:", error);
      return text("Storage unavailable.", 503);
    }
  }

  const lmsAllowed = account && !staff ? await canReadLmsKey(env.DB, account, key) : false;
  if (!mayRead({ key, student, staff, lmsAllowed })) {
    // Same response as a missing object: do not confirm that a key exists.
    return text("File not found in storage.", 404);
  }

  try {
    const rangeHeader = request.headers.get("Range");
    const object = await env.BUCKET.get(key, rangeHeader ? { range: request.headers } : undefined);
    if (!object) return text("File not found in storage.", 404);

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    headers.set("X-Content-Type-Options", "nosniff");

    // Private objects must never land in a shared cache.
    headers.set("Cache-Control", "private, no-store");
    // Defence in depth: even an HTML or SVG payload cannot run as a document.
    headers.set("Content-Security-Policy", "default-src 'none'; sandbox");

    const contentType = (headers.get("content-type") || "application/octet-stream").toLowerCase();
    const filename = (key.split("/").pop() || "download").replace(/["\r\n]/g, "");
    const inline = INLINE_TYPES.has(contentType.split(";")[0].trim());
    headers.set(
      "Content-Disposition",
      `${inline ? "inline" : "attachment"}; filename="${filename}"`,
    );

    if (object.range) {
      const offset = object.range.offset ?? 0;
      const length = object.range.length ?? object.size;
      headers.set("Content-Range", `bytes ${offset}-${offset + length - 1}/${object.size}`);
      headers.set("Accept-Ranges", "bytes");
      headers.set("Content-Length", String(length));
      return new Response(object.body, { status: 206, headers });
    }

    headers.set("Accept-Ranges", "bytes");
    headers.set("Content-Length", String(object.size));
    return new Response(object.body, { status: 200, headers });
  } catch (error) {
    console.error("R2 file retrieval error:", error);
    return text("Error retrieving file from storage.", 500);
  }
}
