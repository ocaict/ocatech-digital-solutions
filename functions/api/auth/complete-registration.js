// Complete registration for a legacy (manually added) student.
// Reuses the reset-code mechanism, but also collects name and phone and
// clears the needs_completion flag.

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

  const body = await readBody(request);
  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) {
    return jsonResponse({ ok: false, message: "Enter your email, reset code, name and password." }, 400);
  }

  const account = await findAccountByEmail(env.DB, email);
  if (!account) {
    return jsonResponse({ ok: false, message: GENERIC_ERROR }, 400);
  }

  // Only legacy accounts that still need completion may use this endpoint.
  if (account.needs_completion !== 1) {
    return jsonResponse({ ok: false, message: "This account is already registered. Please sign in." }, 400);
  }

  const code = normalizeRecoveryCode(body.code);
  const name = String(body.name || "").trim().slice(0, 80);
  const phone = String(body.phone || "").trim().slice(0, 40);
  const password = String(body.password || "").slice(0, 200);

  if (!code || !name || !password) {
    return jsonResponse({ ok: false, message: "Enter your email, code, name and password." }, 400);
  }
  if (code.length !== 6 && code.length < 8) {
    return jsonResponse({ ok: false, message: GENERIC_ERROR }, 400);
  }
  if (name.length < 2) {
    return jsonResponse({ ok: false, message: "Enter your full name." }, 400);
  }
  const passwordError = validatePassword(password, { email });
  if (passwordError) {
    return jsonResponse({ ok: false, message: passwordError }, 400);
  }

  const ipHash = await hashIp(request, env.IP_SALT || "local");
  try {
    const failures = await countFailures(env.DB, "complete-registration", email, LOCKOUT_WINDOW_MS);
    if (failures >= LOCKOUT_FAILURES) {
      return jsonResponse({ ok: false, message: LOCKOUT_ERROR }, 429, { "Retry-After": "900" });
    }
  } catch (error) {
    console.error("complete-registration throttle check failed:", error);
  }

  if (account.status !== "active") {
    return jsonResponse({ ok: false, message: "This account is not active. Please speak with centre management." }, 403);
  }

  let valid = await consumeAccountCode(env.DB, account.id, "completion", code);
  if (!valid) {
    // Keep older reset codes working as a fallback.
    valid = await consumeAccountCode(env.DB, account.id, "reset", code);
  }
  if (!valid) {
    return jsonResponse({ ok: false, message: GENERIC_ERROR }, 400);
  }

  const passwordHash = await hashSecret(password, pinIterations(env));

  try {
    await env.DB
      .prepare(
        `UPDATE accounts
         SET password_hash = ?,
             name = ?,
             phone = COALESCE(NULLIF(?, ''), phone),
             email_verified_at = COALESCE(email_verified_at, datetime('now')),
             needs_completion = 0
         WHERE id = ?`,
      )
      .bind(passwordHash, name, phone, account.id)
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
               name = ?,
               phone = COALESCE(NULLIF(?, ''), phone),
               email_verified_at = COALESCE(email_verified_at, datetime('now')),
               email_verified_by = COALESCE(email_verified_by, 'self'),
               needs_completion = 0
           WHERE student_id = ?`,
        )
        .bind(passwordHash, name, phone, linked.student_id)
        .run();
      await env.DB.prepare("DELETE FROM portal_sessions WHERE student_id = ?").bind(linked.student_id).run().catch(() => {});
    }
  } catch (error) {
    console.error("complete-registration update failed:", error);
    return jsonResponse({ ok: false, message: "Could not complete registration. Please try again." }, 500);
  }

  await revokeAccountSessions(env.DB, account.id);
  await clearFailures(env.DB, "complete-registration", email);
  await logAttempt(env.DB, "complete-registration", email, ipHash, "success");

  try {
    const token = await createAccountSession(env.DB, account.id);
    return jsonResponse(
      { ok: true, message: "Registration complete. You are signed in." },
      200,
      { "Set-Cookie": createSessionCookie(token) },
    );
  } catch (error) {
    console.error("complete-registration session creation failed:", error);
    return jsonResponse({ ok: false, message: "Registration complete, but sign-in failed. Please sign in." }, 500);
  }
}
