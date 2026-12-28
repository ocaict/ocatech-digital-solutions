// Confirm an account email with the 6-digit code.
//
// Works for a new account (sets email_verified_at) and for an existing account
// (the same code is a sign-in code). An unlinked student row with the same
// email is linked only after this proof of email ownership.
// Rate limits: 5 failed codes per email per 15 minutes, 25 failures per IP per hour.

import {
  jsonResponse,
  normalizeEmail,
  isValidEmail,
  normalizeRecoveryCode,
  hashIp,
  countFailures,
  countIpFailures,
  logAttempt,
  clearFailures,
  createSessionCookie,
  LOCKOUT_FAILURES,
  LOCKOUT_WINDOW_MS,
  IP_FAILURE_CEILING,
  IP_WINDOW_MS,
} from "../../lib/auth.js";
import {
  findAccountByEmail,
  consumeAccountCode,
  linkStudentToAccount,
  createAccountSession,
} from "../../lib/accounts.js";

const GENERIC_ERROR = "That email and code do not match or have expired.";
const LOCKOUT_ERROR = "Too many attempts. Please wait 15 minutes, or message us on WhatsApp.";
const ATTEMPT_KIND = "account-verify";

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
    return jsonResponse({ ok: false, message: "Service is temporarily unavailable." }, 503);
  }

  const body = await readBody(request);
  const email = normalizeEmail(body.email);
  const code = normalizeRecoveryCode(body.code);

  if (!email || !code) {
    return jsonResponse({ ok: false, message: "Enter your email address and the 6-digit code." }, 400);
  }
  if (!isValidEmail(email) || code.length !== 6) {
    return jsonResponse({ ok: false, message: GENERIC_ERROR }, 400);
  }

  const ipHash = await hashIp(request, env.IP_SALT || "local");

  try {
    const [emailFailures, ipFailures] = await Promise.all([
      countFailures(env.DB, ATTEMPT_KIND, email, LOCKOUT_WINDOW_MS),
      countIpFailures(env.DB, ATTEMPT_KIND, ipHash, IP_WINDOW_MS),
    ]);
    if (emailFailures >= LOCKOUT_FAILURES || ipFailures >= IP_FAILURE_CEILING) {
      return jsonResponse({ ok: false, message: LOCKOUT_ERROR }, 429, { "Retry-After": "900" });
    }
  } catch (error) {
    console.error("account verify throttle check failed:", error);
  }

  const account = await findAccountByEmail(env.DB, email);
  if (!account) {
    await logAttempt(env.DB, ATTEMPT_KIND, email, ipHash, "fail");
    return jsonResponse({ ok: false, message: GENERIC_ERROR }, 400);
  }
  if (account.status !== "active") {
    return jsonResponse({
      ok: false,
      message: "This account is not active. Please speak with centre management.",
    }, 403);
  }

  const valid = await consumeAccountCode(env.DB, account.id, "verify", code);
  if (!valid) {
    await logAttempt(env.DB, ATTEMPT_KIND, email, ipHash, "fail");
    return jsonResponse({ ok: false, message: GENERIC_ERROR }, 400);
  }

  try {
    await env.DB
      .prepare(
        `UPDATE accounts
         SET email_verified_at = COALESCE(email_verified_at, datetime('now')),
             last_login_at = datetime('now')
         WHERE id = ?`,
      )
      .bind(account.id)
      .run();
  } catch (error) {
    console.error("account verify update failed:", error);
    return jsonResponse({ ok: false, message: "Could not confirm the account. Please try again." }, 500);
  }

  // A verified account can claim an unlinked student row with the same email.
  let studentId = null;
  try {
    studentId = await linkStudentToAccount(env.DB, { ...account, email_verified_at: account.email_verified_at || new Date().toISOString() });
  } catch (error) {
    console.error("account verify link failed:", error);
  }

  await clearFailures(env.DB, ATTEMPT_KIND, email);
  await logAttempt(env.DB, ATTEMPT_KIND, email, ipHash, "success");

  try {
    const token = await createAccountSession(env.DB, account.id);
    return jsonResponse({
      ok: true,
      message: "Email confirmed. You are signed in.",
      account: { id: account.id, name: account.name, email: account.email },
      student_id: studentId,
    }, 200, { "Set-Cookie": createSessionCookie(token) });
  } catch (error) {
    console.error("account session creation failed:", error);
    return jsonResponse({ ok: false, message: "Account confirmed, but sign-in failed. Please sign in." }, 500);
  }
}
