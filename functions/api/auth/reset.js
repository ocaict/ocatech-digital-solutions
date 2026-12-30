// Password reset with a one-time reset code.
//
// Accounts use account_tokens (kind 'reset'). A legacy student row without an
// account yet keeps the old auth_tokens flow through redeemStudentCode.

import {
  jsonResponse,
  normalizeEmail,
  isValidEmail,
  normalizeRecoveryCode,
  validatePassword,
  hashSecret,
  pinIterations,
  hashIp,
  countFailures,
  logAttempt,
  clearFailures,
  createSessionCookie,
  LOCKOUT_FAILURES,
  LOCKOUT_WINDOW_MS,
} from "../../lib/auth.js";
import {
  findAccountByEmail,
  consumeAccountCode,
  createAccountSession,
  revokeAccountSessions,
} from "../../lib/accounts.js";
import { redeemStudentCode } from "../../lib/auth-redeem.js";

const LOCKOUT_ERROR = "Too many attempts. Please wait 15 minutes, or message us on WhatsApp.";
const GENERIC_ERROR = "That email and reset code do not match or have expired.";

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

  let body = {};
  try {
    body = await readBody(request.clone());
  } catch {}

  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) {
    return jsonResponse({ ok: false, message: "Enter your email, reset code, and new password." }, 400);
  }

  const account = await findAccountByEmail(env.DB, email);
  if (!account) {
    return redeemStudentCode(context, {
      attemptKind: "reset",
      kinds: ["reset", "activate"],
      missingError: "Enter your email, reset code, and new password.",
      genericError: GENERIC_ERROR,
      successMessage: "Password updated. You are signed in.",
      failureMessage: "Could not reset the password. Please try again.",
    });
  }

  const code = normalizeRecoveryCode(body.code);
  const password = String(body.password || "").slice(0, 200);

  if (!code || !password) {
    return jsonResponse({ ok: false, message: "Enter your email, reset code, and new password." }, 400);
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
    const failures = await countFailures(env.DB, "reset", email, LOCKOUT_WINDOW_MS);
    if (failures >= LOCKOUT_FAILURES) {
      return jsonResponse({ ok: false, message: LOCKOUT_ERROR }, 429, { "Retry-After": "900" });
    }
  } catch (error) {
    console.error("reset throttle check failed:", error);
  }

  if (account.status !== "active") {
    return jsonResponse({
      ok: false,
      message: "This account is not active. Please speak with centre management.",
    }, 403);
  }

  const valid = await consumeAccountCode(env.DB, account.id, "reset", code);
  if (!valid) {
    // Old one-time student codes issued before the account cleanup stay usable
    // through this page until they expire.
    return redeemStudentCode(context, {
      attemptKind: "reset",
      kinds: ["reset", "activate"],
      missingError: "Enter your email, reset code, and new password.",
      genericError: GENERIC_ERROR,
      successMessage: "Password updated. You are signed in.",
      failureMessage: "Could not reset the password. Please try again.",
    });
  }

  const passwordHash = await hashSecret(password, pinIterations(env));

  try {
    await env.DB
      .prepare(
        `UPDATE accounts
         SET password_hash = ?,
             email_verified_at = COALESCE(email_verified_at, datetime('now'))
         WHERE id = ?`,
      )
      .bind(passwordHash, account.id)
      .run();

    const linked = await env.DB
      .prepare("SELECT student_id FROM students WHERE account_id = ?")
      .bind(account.id)
      .first()
      .catch(() => null);

    if (linked?.student_id) {
      await env.DB
        .prepare(
          `UPDATE students
           SET password_hash = ?,
               email_verified_at = COALESCE(email_verified_at, datetime('now')),
               email_verified_by = COALESCE(email_verified_by, 'self')
           WHERE student_id = ?`,
        )
        .bind(passwordHash, linked.student_id)
        .run();
      await env.DB.prepare("DELETE FROM portal_sessions WHERE student_id = ?").bind(linked.student_id).run().catch(() => {});
    }
  } catch (error) {
    console.error("reset update failed:", error);
    return jsonResponse({ ok: false, message: "Could not reset the password. Please try again." }, 500);
  }

  // A new password ends every old session.
  await revokeAccountSessions(env.DB, account.id);

  await clearFailures(env.DB, "reset", email);
  await logAttempt(env.DB, "reset", email, ipHash, "success");

  try {
    const token = await createAccountSession(env.DB, account.id);
    return jsonResponse({
      ok: true,
      message: "Password updated. You are signed in.",
      account: { id: account.id, name: account.name, email: account.email },
    }, 200, { "Set-Cookie": createSessionCookie(token) });
  } catch (error) {
    console.error("reset session creation failed:", error);
    return jsonResponse({ ok: false, message: "Password updated, but sign-in failed. Please sign in." }, 500);
  }
}
