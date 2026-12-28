// Change the signed-in account's password.
//
// Works for an enrolled student and for a member with no student row.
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
import { getAccountFromSession, findAccountForStudent, revokeAccountSessions } from "../../lib/accounts.js";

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

  let account = await getAccountFromSession(env.DB, token);
  const student = await getStudentFromSession(env.DB, token);
  if (!account && !student) {
    return jsonResponse({ ok: false, message: "Session expired. Please sign in again." }, 401);
  }
  // A legacy portal session still belongs to the student's account.
  if (!account && student) account = await findAccountForStudent(env.DB, student);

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

  const email = account?.email || student?.email || "";
  const passwordError = validatePassword(newPassword, { email });
  if (passwordError) {
    return jsonResponse({ ok: false, message: passwordError }, 400);
  }

  if (currentSecret === newPassword) {
    return jsonResponse({ ok: false, message: "Choose a password different from your current one." }, 400);
  }

  const ipHash = await hashIp(request, env.IP_SALT || "local");
  const throttleKey = account ? `account:${account.id}` : student.student_id;

  try {
    const failures = await countFailures(env.DB, "change-password", throttleKey, LOCKOUT_WINDOW_MS);
    if (failures >= LOCKOUT_FAILURES) {
      return jsonResponse({ ok: false, message: LOCKOUT_ERROR }, 429, { "Retry-After": "900" });
    }
  } catch (error) {
    console.error("change-password throttle check failed:", error);
  }

  let stored = "";
  if (account) {
    const row = await env.DB.prepare("SELECT password_hash FROM accounts WHERE id = ?").bind(account.id).first();
    stored = row?.password_hash || "";
  } else if (student) {
    const row = await env.DB
      .prepare("SELECT password_hash FROM students WHERE student_id = ?")
      .bind(student.student_id)
      .first();
    stored = row?.password_hash || "";
  }

  const iterations = pinIterations(env);
  const verification = await verifySecret(currentSecret, stored, { iterations });

  if (!stored || !verification.ok) {
    await logAttempt(env.DB, "change-password", throttleKey, ipHash, "fail");
    return jsonResponse({ ok: false, message: "Your current password is incorrect." }, 400);
  }

  await clearFailures(env.DB, "change-password", throttleKey);
  await logAttempt(env.DB, "change-password", throttleKey, ipHash, "success");

  const newHash = await hashSecret(newPassword, iterations);

  try {
    if (account) {
      await env.DB
        .prepare(
          `UPDATE accounts
           SET password_hash = ?,
               email_verified_at = COALESCE(email_verified_at, datetime('now'))
           WHERE id = ?`,
        )
        .bind(newHash, account.id)
        .run();

      if (student?.student_id) {
        await env.DB
          .prepare(
            `UPDATE students
             SET password_hash = ?,
                 email_verified_at = COALESCE(email_verified_at, datetime('now')),
                 email_verified_by = COALESCE(email_verified_by, 'self')
             WHERE student_id = ?`,
          )
          .bind(newHash, student.student_id)
          .run();

        // Legacy portal sessions for this student: keep only the current one.
        await env.DB
          .prepare("DELETE FROM portal_sessions WHERE student_id = ? AND token != ?")
          .bind(student.student_id, await tokenHash(token))
          .run();
      }

      // Account sessions: keep only the current one when the request came from it.
      await revokeAccountSessions(env.DB, account.id, token);
    } else if (student) {
      await env.DB
        .prepare(
          `UPDATE students
           SET password_hash = ?,
               email_verified_at = COALESCE(email_verified_at, datetime('now')),
               email_verified_by = COALESCE(email_verified_by, 'desk')
           WHERE student_id = ?`,
        )
        .bind(newHash, student.student_id)
        .run();

      await env.DB
        .prepare("DELETE FROM portal_sessions WHERE student_id = ? AND token != ?")
        .bind(student.student_id, await tokenHash(token))
        .run();
    }
  } catch (error) {
    console.error("change-password update failed:", error);
    return jsonResponse({ ok: false, message: "Could not save the new password. Please try again." }, 500);
  }

  return jsonResponse({ ok: true, message: "Password updated. Other devices have been signed out." });
}
