// Account helpers — one sign-in identity for students and non-students.
//
// `accounts` is the identity. `students` is the enrolled-student record linked
// through `students.account_id`. Everything else (hashing, lockout, cookies)
// comes from functions/lib/auth.js so there is one implementation.
//
// See docs/LMS-ACCOUNT-PLAN.md for the design.

import {
  clean,
  normalizeEmail,
  isValidEmail,
  normalizePhone,
  generateNumericCode,
  generateRecoveryCode,
  normalizeRecoveryCode,
  getCookie,
  tokenHash,
  generateToken,
  SESSION_DAYS,
  COOKIE_NAME,
} from "./auth.js";

export const VERIFY_CODE_TTL_MS = 15 * 60 * 1000;
export const COMPLETION_CODE_TTL_MS = 15 * 60 * 1000;
export const RESET_CODE_TTL_MS = 60 * 60 * 1000;
export const VERIFY_RESEND_COOLDOWN_MS = 60 * 1000;
export const EMAIL_CHANGE_TTL_MS = 15 * 60 * 1000;

const ACCOUNT_COLUMNS = `id, email, pending_email, name, phone, password_hash, email_verified_at, status, created_at, last_login_at, needs_completion`;
const STUDENT_COLUMNS = `student_id, name, phone, email, password_hash, email_verified_at, email_verified_by,
  status, enrolled_at, notes, account_id`;

export async function findAccountByEmail(db, email) {
  const normalized = normalizeEmail(email);
  if (!db || !normalized) return null;
  return db
    .prepare(`SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE lower(trim(email)) = ?`)
    .bind(normalized)
    .first()
    .catch(() => null);
}

export async function findAccountById(db, id) {
  const numericId = Number(id);
  if (!db || !Number.isSafeInteger(numericId) || numericId <= 0) return null;
  return db
    .prepare(`SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id = ?`)
    .bind(numericId)
    .first()
    .catch(() => null);
}

export async function findAccountForStudent(db, student) {
  if (!student || !db) return null;
  if (student.account_id) {
    const linked = await findAccountById(db, student.account_id);
    if (linked) return linked;
  }
  return student.email ? findAccountByEmail(db, student.email) : null;
}

export async function createAccount(db, { name, email, phone = null, passwordHash, emailVerifiedAt = null }) {
  const normalized = normalizeEmail(email);
  if (!db || !normalized || !passwordHash) return null;
  const nowIso = new Date().toISOString();
  const inserted = await db
    .prepare(
      `INSERT INTO accounts (email, name, phone, password_hash, email_verified_at, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'active', ?)`,
    )
    .bind(normalized, clean(name, 80) || normalized.split("@")[0], phone || null, passwordHash, emailVerifiedAt, nowIso)
    .run();
  return findAccountById(db, Number(inserted?.meta?.last_row_id || 0));
}

/**
 * Make sure an enrolled student has an account, and link the two rows.
 * Creates the account only when a password hash exists. Returns the account or null.
 */
export async function ensureAccountForStudent(db, student, { passwordHash = null, verified = false } = {}) {
  if (!db || !student) return null;
  const email = normalizeEmail(student.email);
  if (!email || !isValidEmail(email)) return null;

  const hash = String(passwordHash ?? student.password_hash ?? "");
  const nowIso = new Date().toISOString();
  let account = await findAccountByEmail(db, email);

  if (!account) {
    if (!hash) return null;
    const verifiedAt = verified ? (student.email_verified_at || nowIso) : (student.email_verified_at || null);
    const status = student.status === "suspended" || student.status === "archived" ? "disabled" : "active";
    const name = clean(student.name, 80) || email.split("@")[0];
    const phone = normalizePhone(student.phone) || null;
    const inserted = await db
      .prepare(
        `INSERT INTO accounts (email, name, phone, password_hash, email_verified_at, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(email, name, phone, hash, verifiedAt, status, nowIso)
      .run();
    account = await findAccountById(db, Number(inserted?.meta?.last_row_id || 0))
      || await findAccountByEmail(db, email);
  } else {
    if (hash && hash !== account.password_hash) {
      await db.prepare("UPDATE accounts SET password_hash = ? WHERE id = ?").bind(hash, account.id).run();
      account.password_hash = hash;
    }
    if (verified && !account.email_verified_at) {
      await db.prepare("UPDATE accounts SET email_verified_at = ? WHERE id = ?").bind(nowIso, account.id).run();
      account.email_verified_at = nowIso;
    }
  }

  if (!account) return null;

  if (Number(student.account_id || 0) !== Number(account.id)) {
    try {
      await db
        .prepare(
          `UPDATE students SET account_id = ?
           WHERE student_id = ? AND (account_id IS NULL OR account_id = ?)`,
        )
        .bind(account.id, student.student_id, account.id)
        .run();
    } catch (error) {
      console.error("account link failed:", error);
    }
  }
  return account;
}

/**
 * Link an unlinked student row with the same email to a verified account.
 * Copies the account password and marks the student's email as verified.
 * Never links if the student row already belongs to another account.
 */
export async function linkStudentToAccount(db, account) {
  if (!db || !account?.id) return null;
  const email = normalizeEmail(account.email);
  if (!email) return null;
  const student = await db
    .prepare(`SELECT ${STUDENT_COLUMNS} FROM students WHERE lower(trim(email)) = ?`)
    .bind(email)
    .first()
    .catch(() => null);
  if (!student) return null;
  if (student.account_id && Number(student.account_id) !== Number(account.id)) return null;

  try {
    await db
      .prepare(
        `UPDATE students
         SET account_id = ?,
             password_hash = ?,
             email_verified_at = COALESCE(email_verified_at, datetime('now')),
             email_verified_by = COALESCE(email_verified_by, 'self')
         WHERE student_id = ? AND (account_id IS NULL OR account_id = ?)`,
      )
      .bind(account.id, account.password_hash, student.student_id, account.id)
      .run();
  } catch (error) {
    console.error("student link write failed:", error);
    return null;
  }
  return student.student_id;
}

/* ------------------------------------------------------------------ */
/* Sessions                                                            */
/* ------------------------------------------------------------------ */

export async function createAccountSession(db, accountId, days = SESSION_DAYS) {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  await db
    .prepare("INSERT INTO account_sessions (token, account_id, expires_at) VALUES (?, ?, ?)")
    .bind(await tokenHash(token), accountId, expiresAt)
    .run();
  return token;
}

export async function getAccountFromSession(db, token) {
  if (!db || !token) return null;
  const digest = await tokenHash(token);
  try {
    const session = await db
      .prepare("SELECT account_id, expires_at FROM account_sessions WHERE token = ?")
      .bind(digest)
      .first();
    if (!session) return null;
    if (new Date(session.expires_at) < new Date()) {
      await db.prepare("DELETE FROM account_sessions WHERE token = ?").bind(digest).run().catch(() => {});
      return null;
    }
    return await findAccountById(db, session.account_id);
  } catch (error) {
    console.error("account session lookup failed:", error);
    return null;
  }
}

export async function resolveAccount(request, env) {
  if (!env?.DB) return null;
  return getAccountFromSession(env.DB, getCookie(request, COOKIE_NAME));
}

/** Delete every account session, optionally keeping the session with this raw token. */
export async function revokeAccountSessions(db, accountId, keepRawToken = null) {
  if (!db || !accountId) return;
  try {
    if (keepRawToken) {
      await db
        .prepare("DELETE FROM account_sessions WHERE account_id = ? AND token != ?")
        .bind(accountId, await tokenHash(keepRawToken))
        .run();
    } else {
      await db.prepare("DELETE FROM account_sessions WHERE account_id = ?").bind(accountId).run();
    }
  } catch (error) {
    console.error("account session revoke failed:", error);
  }
}

export async function deleteAccountSession(db, rawToken) {
  if (!db || !rawToken) return;
  try {
    await db.prepare("DELETE FROM account_sessions WHERE token = ?").bind(await tokenHash(rawToken)).run();
  } catch (error) {
    console.error("account session delete failed:", error);
  }
}

/* ------------------------------------------------------------------ */
/* One-time codes (email verification and password reset)              */
/* ------------------------------------------------------------------ */

async function issueAccountToken(db, accountId, kind, code, ttlMs) {
  const normalized = normalizeRecoveryCode(code);
  const digest = await tokenHash(normalized);
  const now = new Date();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + ttlMs).toISOString();

  await db
    .prepare("DELETE FROM account_tokens WHERE account_id = ? AND kind = ? AND used_at IS NULL")
    .bind(accountId, kind)
    .run();

  const inserted = await db
    .prepare("INSERT INTO account_tokens (account_id, kind, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(accountId, kind, digest, expiresAt, createdAt)
    .run();

  return { id: Number(inserted?.meta?.last_row_id || 0), expiresAt };
}

/** 6-digit confirmation code for a new account. */
export async function issueVerifyCode(db, accountId) {
  const code = generateNumericCode(6);
  const token = await issueAccountToken(db, accountId, "verify", code, VERIFY_CODE_TTL_MS);
  return { code, ...token };
}

/** 6-digit code to complete a legacy student registration. */
export async function issueCompletionCode(db, accountId) {
  const code = generateNumericCode(6);
  const token = await issueAccountToken(db, accountId, "completion", code, COMPLETION_CODE_TTL_MS);
  return { code, ...token };
}

/** 10-character, single-use password reset code (ABCDE-FGHJK). */
export async function issueAccountResetCode(db, accountId, ttlMs = RESET_CODE_TTL_MS) {
  const code = generateRecoveryCode(2, 5);
  const token = await issueAccountToken(db, accountId, "reset", code, ttlMs);
  return { code, ...token };
}

/** Newest unused code of a kind, used for the resend cooldown. */
export async function latestAccountToken(db, accountId, kind) {
  return db
    .prepare(
      "SELECT id, created_at, expires_at FROM account_tokens WHERE account_id = ? AND kind = ? AND used_at IS NULL ORDER BY id DESC LIMIT 1",
    )
    .bind(accountId, kind)
    .first()
    .catch(() => null);
}

/** Seconds left before a new code may be sent. Zero means it is allowed now. */
export function cooldownSeconds(token, cooldownMs = VERIFY_RESEND_COOLDOWN_MS) {
  if (!token?.created_at) return 0;
  const created = new Date(token.created_at).getTime();
  if (!Number.isFinite(created)) return 0;
  const left = Math.ceil((created + cooldownMs - Date.now()) / 1000);
  return left > 0 ? left : 0;
}

/** Issue a 6-digit code for a pending new email address. Old codes are replaced. */
export async function issueEmailChangeCode(db, accountId, pendingEmail) {
  const code = generateNumericCode(6);
  const digest = await tokenHash(normalizeRecoveryCode(code));
  const now = new Date();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + EMAIL_CHANGE_TTL_MS).toISOString();
  await db
    .prepare("DELETE FROM email_change_tokens WHERE account_id = ? AND used_at IS NULL")
    .bind(accountId)
    .run();
  await db
    .prepare(
      "INSERT INTO email_change_tokens (account_id, token_hash, pending_email, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(accountId, digest, normalizeEmail(pendingEmail), expiresAt, createdAt)
    .run();
  await db.prepare("UPDATE accounts SET pending_email = ? WHERE id = ?").bind(normalizeEmail(pendingEmail), accountId).run();
  return { code, expiresAt };
}

/** Newest unused email-change code, used for resend cooldown. */
export async function latestEmailChangeToken(db, accountId) {
  return db
    .prepare(
      "SELECT id, created_at, expires_at FROM email_change_tokens WHERE account_id = ? AND used_at IS NULL ORDER BY id DESC LIMIT 1",
    )
    .bind(accountId)
    .first()
    .catch(() => null);
}

/** Redeem a pending email-change code. Single-use. */
export async function consumeEmailChangeCode(db, accountId, pendingEmail, code) {
  const normalized = normalizeRecoveryCode(code);
  if (!normalized) return false;
  const digest = await tokenHash(normalized);
  const email = normalizeEmail(pendingEmail);
  const row = await db
    .prepare(
      `SELECT id, expires_at FROM email_change_tokens
       WHERE account_id = ? AND pending_email = ? AND token_hash = ? AND used_at IS NULL`,
    )
    .bind(accountId, email, digest)
    .first()
    .catch(() => null);
  if (!row) return false;
  if (new Date(row.expires_at) < new Date()) return false;
  const claimed = await db
    .prepare("UPDATE email_change_tokens SET used_at = datetime('now') WHERE id = ? AND used_at IS NULL")
    .bind(row.id)
    .run();
  return Number(claimed?.meta?.changes || 0) === 1;
}

/**
 * Redeem a code for a known account. The conditional UPDATE makes the code
 * single-use even when two requests arrive together.
 */
export async function consumeAccountCode(db, accountId, kind, code) {
  const normalized = normalizeRecoveryCode(code);
  if (!db || !accountId || !normalized) return false;
  const digest = await tokenHash(normalized);
  const row = await db
    .prepare(
      "SELECT id, expires_at FROM account_tokens WHERE account_id = ? AND kind = ? AND token_hash = ? AND used_at IS NULL",
    )
    .bind(accountId, kind, digest)
    .first()
    .catch(() => null);
  if (!row) return false;
  if (new Date(row.expires_at) < new Date()) return false;

  const claimed = await db
    .prepare("UPDATE account_tokens SET used_at = datetime('now') WHERE id = ? AND used_at IS NULL")
    .bind(row.id)
    .run();
  return Number(claimed?.meta?.changes || 0) === 1;
}
