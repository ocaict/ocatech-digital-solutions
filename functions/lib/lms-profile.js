// Learner profile settings: name/phone, password and email change.
// Email change follows the usual two-step pattern:
//   current password -> code sent to the NEW address -> code confirmed.
// The old address gets a security notice after a confirmed change.
// Other sessions are signed out after a password or email change.

import {
  clean,
  normalizeEmail,
  normalizePhone,
  isValidEmail,
  validatePassword,
  hashSecret,
  verifySecret,
  pinIterations,
  normalizeRecoveryCode,
} from "./auth.js";
import {
  findAccountByEmail,
  issueEmailChangeCode,
  latestEmailChangeToken,
  consumeEmailChangeCode,
  revokeAccountSessions,
  cooldownSeconds,
  VERIFY_RESEND_COOLDOWN_MS,
} from "./accounts.js";
import {
  accountEmailReady,
  sendEmailChangeCodeEmail,
  sendEmailChangedNoticeEmail,
} from "./account-mail.js";

async function linkedStudent(db, accountId) {
  return db
    .prepare("SELECT student_id, name, phone, email, account_id FROM students WHERE account_id = ? LIMIT 1")
    .bind(accountId)
    .first()
    .catch(() => null);
}

async function verifyCurrentPassword(db, account, currentSecret) {
  const row = await db.prepare("SELECT password_hash FROM accounts WHERE id = ?").bind(account.id).first();
  const stored = row?.password_hash || "";
  if (!stored || !currentSecret) return false;
  const check = await verifySecret(String(currentSecret), stored, { iterations: pinIterations() });
  return check.ok;
}

export async function updateProfileDetails(db, account, { name, phone }) {
  const cleanName = clean(name, 80);
  if (cleanName.length < 2) return { ok: false, error: "name" };

  const rawPhone = clean(phone, 30);
  const normalisedPhone = rawPhone ? normalizePhone(rawPhone) : "";
  if (rawPhone && !/^0\d{10}$/.test(normalisedPhone)) return { ok: false, error: "phone" };

  if (normalisedPhone) {
    const accountClash = await db
      .prepare("SELECT id FROM accounts WHERE phone = ? AND id != ? LIMIT 1")
      .bind(normalisedPhone, account.id)
      .first();
    if (accountClash) return { ok: false, error: "phone_taken" };
    const student = await linkedStudent(db, account.id);
    if (student) {
      const studentClash = await db
        .prepare("SELECT student_id FROM students WHERE phone = ? AND student_id != ? LIMIT 1")
        .bind(normalisedPhone, student.student_id)
        .first();
      if (studentClash) return { ok: false, error: "phone_taken" };
    }
  }

  await db
    .prepare("UPDATE accounts SET name = ?, phone = ? WHERE id = ?")
    .bind(cleanName, normalisedPhone || null, account.id)
    .run();

  const student = await linkedStudent(db, account.id);
  if (student) {
    await db
      .prepare("UPDATE students SET name = ?, phone = ? WHERE student_id = ?")
      .bind(cleanName, normalisedPhone || null, student.student_id)
      .run();
  }
  return { ok: true };
}

export async function changeAccountPassword(db, account, rawToken, {
  currentPassword,
  newPassword,
  confirmPassword,
}) {
  if (!currentPassword) return { ok: false, error: "current_password" };
  if (String(newPassword || "") !== String(confirmPassword || "")) {
    return { ok: false, error: "password_mismatch" };
  }
  const policyError = validatePassword(newPassword, { email: account.email });
  if (policyError) return { ok: false, error: "password_weak", detail: policyError };
  if (String(currentPassword) === String(newPassword)) {
    return { ok: false, error: "password_same" };
  }
  if (!(await verifyCurrentPassword(db, account, currentPassword))) {
    return { ok: false, error: "current_password_wrong" };
  }

  const newHash = await hashSecret(newPassword, pinIterations());
  await db.prepare("UPDATE accounts SET password_hash = ? WHERE id = ?").bind(newHash, account.id).run();
  const student = await linkedStudent(db, account.id);
  if (student) {
    await db.prepare("UPDATE students SET password_hash = ? WHERE student_id = ?").bind(newHash, student.student_id).run();
  }
  await revokeAccountSessions(db, account.id, rawToken);
  return { ok: true };
}

export async function requestEmailChange(env, account, { currentPassword, newEmail }) {
  const nextEmail = normalizeEmail(newEmail);
  if (!isValidEmail(nextEmail)) return { ok: false, error: "email_invalid" };
  if (nextEmail === normalizeEmail(account.email)) return { ok: false, error: "email_same" };
  if (!(await verifyCurrentPassword(env.DB, account, currentPassword))) {
    return { ok: false, error: "current_password_wrong" };
  }
  const existing = await findAccountByEmail(env.DB, nextEmail);
  if (existing && Number(existing.id) !== Number(account.id)) {
    return { ok: false, error: "email_taken" };
  }
  if (!accountEmailReady(env)) return { ok: false, error: "email_unavailable" };

  const latest = await latestEmailChangeToken(env.DB, account.id);
  if (cooldownSeconds(latest, VERIFY_RESEND_COOLDOWN_MS) > 0) {
    return { ok: false, error: "email_cooldown" };
  }

  const issued = await issueEmailChangeCode(env.DB, account.id, nextEmail);
  let sent = false;
  try {
    sent = await sendEmailChangeCodeEmail(env, { account, newEmail: nextEmail, code: issued.code });
  } catch (error) {
    console.error("email change code send failed:", error);
  }
  if (!sent) {
    await env.DB.prepare("DELETE FROM email_change_tokens WHERE account_id = ? AND used_at IS NULL").bind(account.id).run().catch(() => {});
    await env.DB.prepare("UPDATE accounts SET pending_email = NULL WHERE id = ?").bind(account.id).run().catch(() => {});
    return { ok: false, error: "email_unavailable" };
  }
  return { ok: true, pendingEmail: nextEmail };
}

export async function confirmEmailChange(env, account, rawToken, { code }) {
  const db = env.DB;
  const pending = normalizeEmail(account.pending_email || "");
  if (!pending) return { ok: false, error: "email_no_pending" };
  if (!code || !/^\d{6}$/.test(normalizeRecoveryCode(code))) return { ok: false, error: "email_code" };

  const existing = await findAccountByEmail(db, pending);
  if (existing && Number(existing.id) !== Number(account.id)) {
    return { ok: false, error: "email_taken" };
  }

  const ok = await consumeEmailChangeCode(db, account.id, pending, code);
  if (!ok) return { ok: false, error: "email_code" };

  const oldEmail = account.email;
  try {
    await db
      .prepare(
        `UPDATE accounts
         SET email = ?, pending_email = NULL, email_verified_at = datetime('now')
         WHERE id = ?`,
      )
      .bind(pending, account.id)
      .run();
    const student = await linkedStudent(db, account.id);
    if (student) {
      await db
        .prepare(
          `UPDATE students
           SET email = ?,
               email_verified_at = COALESCE(email_verified_at, datetime('now')),
               email_verified_by = COALESCE(email_verified_by, 'self')
           WHERE student_id = ?`,
        )
        .bind(pending, student.student_id)
        .run();
    }
  } catch (error) {
    console.error("email change save failed:", error);
    if (/unique/i.test(error?.message || "")) return { ok: false, error: "email_taken" };
    return { ok: false, error: "email_save" };
  }

  await revokeAccountSessions(db, account.id, rawToken).catch(() => {});
  await db.prepare("DELETE FROM email_change_tokens WHERE account_id = ? AND used_at IS NULL").bind(account.id).run().catch(() => {});
  try {
    await sendEmailChangedNoticeEmail(env, { account, oldEmail, newEmail: pending });
  } catch {
    // The change is saved. A notice failure must not undo it.
  }
  return { ok: true, newEmail: pending };
}
