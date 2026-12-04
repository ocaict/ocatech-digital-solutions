// Change the signed-in student's password.
//
// A successful change signs out every other device.

import {
  COOKIE_NAME,
  jsonResponse,
  validatePassword,
  hashSecret,
  verifySecret,
  pinIterations,
  getCookie,
  getStudentFromSession,
  tokenHash,
  hashIp,
  countFailures,
  logAttempt,
  clearFailures,
  LOCKOUT_FAILURES,
  LOCKOUT_WINDOW_MS,
} from "./auth-helper.js";

const LOCKOUT_ERROR = "Too many attempts. Please wait 15 minutes, or message us on WhatsApp.";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);
  }

  const token = getCookie(request, COOKIE_NAME);
  if (!token) {
    return jsonResponse({ ok: false, message: "Please sign in again." }, 401);
  }

  const student = await getStudentFromSession(env.DB, token);
  if (!student) {
    return jsonResponse({ ok: false, message: "Session expired. Please sign in again." }, 401);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {
    return jsonResponse({ ok: false, message: "Invalid request." }, 400);
  }

  const currentSecret = String(body.currentPassword ?? body.currentPin ?? "").slice(0, 200);
  const newPassword = String(body.newPassword ?? "").slice(0, 200);

  if (!currentSecret) {
    return jsonResponse({ ok: false, message: "Enter your current password." }, 400);
  }

  const passwordError = validatePassword(newPassword, { email: student.email || "" });
  if (passwordError) {
    return jsonResponse({ ok: false, message: passwordError }, 400);
  }

  if (currentSecret === newPassword) {
    return jsonResponse({ ok: false, message: "Choose a password different from your current one." }, 400);
  }

  const ipHash = await hashIp(request, env.IP_SALT || "local");
  const throttleKey = student.student_id;

  try {
    const failures = await countFailures(env.DB, "change-password", throttleKey, LOCKOUT_WINDOW_MS);
    if (failures >= LOCKOUT_FAILURES) {
      return jsonResponse({ ok: false, message: LOCKOUT_ERROR }, 429, { "Retry-After": "900" });
    }
  } catch (error) {
    console.error("change-password throttle check failed:", error);
  }

  const row = await env.DB
    .prepare("SELECT password_hash FROM students WHERE student_id = ?")
    .bind(student.student_id)
    .first();

  const iterations = pinIterations(env);
  const stored = row?.password_hash || "";
  const verification = await verifySecret(currentSecret, stored, { iterations });

  if (!stored || !verification.ok) {
    await logAttempt(env.DB, "change-password", throttleKey, ipHash, "fail");
    return jsonResponse({ ok: false, message: "Your current password is incorrect." }, 400);
  }

  await clearFailures(env.DB, "change-password", throttleKey);
  await logAttempt(env.DB, "change-password", throttleKey, ipHash, "success");

  const newHash = await hashSecret(newPassword, iterations);

  try {
    await env.DB.prepare(`
      UPDATE students
      SET password_hash = ?,
          email_verified_at = COALESCE(email_verified_at, datetime('now')),
          email_verified_by = COALESCE(email_verified_by, 'desk')
      WHERE student_id = ?
    `).bind(newHash, student.student_id).run();

    // Sign out every other device; keep the session making this request.
    await env.DB.prepare("DELETE FROM portal_sessions WHERE student_id = ? AND token != ?")
      .bind(student.student_id, await tokenHash(token))
      .run();
  } catch (error) {
    console.error("change-password update failed:", error);
    return jsonResponse({ ok: false, message: "Could not save the new password. Please try again." }, 500);
  }

  return jsonResponse({ ok: true, message: "Password updated. Other devices have been signed out." });
}
