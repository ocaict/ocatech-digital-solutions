// Shared one-time code redemption helper for desk activation and legacy password reset.
//
// Activating a student creates or links their account (migration 032) and signs
// them in with an account session. Password reset for an account is handled in
// functions/api/auth/reset.js.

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
} from "./auth.js";
import {
  ensureAccountForStudent,
  revokeAccountSessions,
  createAccountSession,
} from "./accounts.js";

const LOCKOUT_ERROR = "Too many attempts. Please wait 15 minutes, or message us on WhatsApp.";

async function readBody(request) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return request.json().catch(() => ({}));
  }
  const form = await request.formData().catch(() => null);
  return form ? Object.fromEntries(form.entries()) : {};
}

export async function redeemStudentCode(
  { request, env },
  {
    attemptKind = "activation",
    kinds = ["activate", "reset"],
    missingError = "Enter your email, activation code, and new password.",
    genericError = "That email and code do not match an account waiting to be activated.",
    successMessage = "Account activated. You are signed in.",
    failureMessage = "Could not activate the account. Please try again.",
  } = {},
) {
  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Service is temporarily unavailable." }, 503);
  }

  const body = await readBody(request);
  const email = normalizeEmail(body.email);
  const code = normalizeRecoveryCode(body.code);
  const password = String(body.password || "").slice(0, 200);

  if (!email || !code || !password) {
    return jsonResponse({ ok: false, message: missingError }, 400);
  }
  if (!isValidEmail(email) || code.length < 8) {
    return jsonResponse({ ok: false, message: genericError }, 400);
  }

  const passwordError = validatePassword(password, { email });
  if (passwordError) {
    return jsonResponse({ ok: false, message: passwordError }, 400);
  }

  const ipHash = await hashIp(request, env.IP_SALT || "local");

  try {
    const failures = await countFailures(env.DB, attemptKind, email, LOCKOUT_WINDOW_MS);
    if (failures >= LOCKOUT_FAILURES) {
      return jsonResponse({ ok: false, message: LOCKOUT_ERROR }, 429, { "Retry-After": "900" });
    }
  } catch (error) {
    console.error(`${attemptKind} throttle check failed:`, error);
  }

  const student = await findStudentByEmail(env.DB, email);
  if (!student) {
    await logAttempt(env.DB, attemptKind, email, ipHash, "fail");
    return jsonResponse({ ok: false, message: genericError }, 400);
  }

  if (student.status === "suspended" || student.status === "archived") {
    return jsonResponse({
      ok: false,
      message: "This account is not active. Please speak with centre management.",
    }, 403);
  }

  // The token must belong to this email, so a leaked code alone is not enough.
  const token = await consumeAuthToken(env.DB, code, kinds, student.student_id);
  if (!token) {
    await logAttempt(env.DB, attemptKind, email, ipHash, "fail");
    return jsonResponse({ ok: false, message: genericError }, 400);
  }

  const passwordHash = await hashSecret(password, pinIterations(env));

  try {
    await env.DB.batch([
      env.DB.prepare(`
        UPDATE students
        SET password_hash = ?,
            email_verified_at = COALESCE(email_verified_at, datetime('now')),
            email_verified_by = COALESCE(email_verified_by, ?)
        WHERE student_id = ?
      `).bind(passwordHash, token.kind === "reset" ? "self-reset" : "desk", student.student_id),
      // A new credential invalidates every previous session.
      env.DB.prepare("DELETE FROM portal_sessions WHERE student_id = ?").bind(student.student_id),
    ]);
  } catch (error) {
    console.error(`${attemptKind} update failed:`, error);
    return jsonResponse({ ok: false, message: failureMessage }, 500);
  }

  // One account for the student. Creates the account on first activation and
  // keeps the password in step when the account already exists.
  let account = null;
  try {
    account = await ensureAccountForStudent(
      env.DB,
      { ...student, password_hash: passwordHash, email_verified_at: student.email_verified_at || new Date().toISOString() },
      { passwordHash, verified: true },
    );
    if (account) await revokeAccountSessions(env.DB, account.id);
  } catch (error) {
    console.error(`${attemptKind} account link failed:`, error);
  }

  await clearFailures(env.DB, attemptKind, email);
  await logAttempt(env.DB, attemptKind, email, ipHash, "success");

  const session = account
    ? await createAccountSession(env.DB, account.id)
    : await createSession(env.DB, student.student_id);
  return jsonResponse({
    ok: true,
    message: successMessage,
    account: account ? { id: account.id, name: account.name, email: account.email } : null,
    student: { student_id: student.student_id, name: student.name },
  }, 200, { "Set-Cookie": createSessionCookie(session) });
}
