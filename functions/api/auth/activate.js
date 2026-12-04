// Account activation and password reset.
//
// The centre issues a one-time code at the desk (or on WhatsApp). The student
// enters their email, that code, and a new password. Codes are 10 characters,
// stored hashed, single use, and expire.
//
// This keeps the whole flow at $0: no paid email service and no custom domain.

import {
  jsonResponse,
  normalizeEmail,
  isValidEmail,
  normalizeRecoveryCode,
  validatePassword,
  hashSecret,
  pinIterations,
  findStudentByEmail,
  consumeAuthToken,
  createSession,
  createSessionCookie,
  hashIp,
  countFailures,
  logAttempt,
  clearFailures,
  LOCKOUT_FAILURES,
  LOCKOUT_WINDOW_MS,
} from "../../lib/auth.js";

const GENERIC_ERROR = "That email and code do not match an account waiting to be activated.";
const LOCKOUT_ERROR = "Too many attempts. Please wait 15 minutes, or message us on WhatsApp.";

async function readBody(request) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return request.json().catch(() => ({}));
  }
  const form = await request.formData().catch(() => null);
  return form ? Object.fromEntries(form.entries()) : {};
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Activation is temporarily unavailable." }, 503);
  }

  const body = await readBody(request);
  const email = normalizeEmail(body.email);
  const code = normalizeRecoveryCode(body.code);
  const password = String(body.password || "").slice(0, 200);

  if (!email || !code || !password) {
    return jsonResponse({ ok: false, message: "Enter your email, activation code, and new password." }, 400);
  }
  if (!isValidEmail(email)) {
    return jsonResponse({ ok: false, message: GENERIC_ERROR }, 400);
  }
  if (code.length < 8) {
    return jsonResponse({ ok: false, message: GENERIC_ERROR }, 400);
  }

  const passwordError = validatePassword(password, { email });
  if (passwordError) {
    return jsonResponse({ ok: false, message: passwordError }, 400);
  }

  const ipHash = await hashIp(request, env.IP_SALT || "local");

  try {
    const failures = await countFailures(env.DB, "activation", email, LOCKOUT_WINDOW_MS);
    if (failures >= LOCKOUT_FAILURES) {
      return jsonResponse({ ok: false, message: LOCKOUT_ERROR }, 429, { "Retry-After": "900" });
    }
  } catch (error) {
    console.error("activation throttle check failed:", error);
  }

  const student = await findStudentByEmail(env.DB, email);
  if (!student) {
    await logAttempt(env.DB, "activation", email, ipHash, "fail");
    return jsonResponse({ ok: false, message: GENERIC_ERROR }, 400);
  }

  if (student.status === "suspended" || student.status === "archived") {
    return jsonResponse({
      ok: false,
      message: "This account is not active. Please speak with centre management.",
    }, 403);
  }

  // The token must belong to this email, so a leaked code alone is not enough.
  const token = await consumeAuthToken(env.DB, code, ["activate", "reset"], student.student_id);
  if (!token) {
    await logAttempt(env.DB, "activation", email, ipHash, "fail");
    return jsonResponse({ ok: false, message: GENERIC_ERROR }, 400);
  }

  const iterations = pinIterations(env);
  const passwordHash = await hashSecret(password, iterations);

  try {
    await env.DB.batch([
      env.DB.prepare(`
        UPDATE students
        SET password_hash = ?,
            email_verified_at = COALESCE(email_verified_at, datetime('now')),
            email_verified_by = 'desk'
        WHERE student_id = ?
      `).bind(passwordHash, student.student_id),
      // A new credential invalidates every previous session.
      env.DB.prepare("DELETE FROM portal_sessions WHERE student_id = ?").bind(student.student_id),
    ]);
  } catch (error) {
    console.error("activation update failed:", error);
    return jsonResponse({ ok: false, message: "Could not activate the account. Please try again." }, 500);
  }

  await clearFailures(env.DB, "activation", email);
  await logAttempt(env.DB, "activation", email, ipHash, "success");

  const session = await createSession(env.DB, student.student_id);
  return jsonResponse({
    ok: true,
    message: "Account activated. You are signed in.",
    student: { student_id: student.student_id, name: student.name },
  }, 200, { "Set-Cookie": createSessionCookie(session) });
}
