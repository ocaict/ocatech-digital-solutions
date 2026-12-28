// OCATECH portal auth module.
// Single owner of: credential hashing, session tokens, cookies, login throttling.
// Nothing else in the codebase should read a cookie or hash a secret directly.
//
// Standards: OWASP Authentication Cheat Sheet, OWASP Session Management Cheat Sheet.
// Schema lives in db/schema.sql and db/migrations/. No runtime DDL.

const enc = new TextEncoder();

export const SESSION_DAYS = 14;
export const ADMIN_SESSION_DAYS = 7;

// __Host- requires Secure + Path=/ + no Domain, and prevents subdomain cookie injection.
export const COOKIE_NAME = "__Host-ocatech_portal_session";
export const ADMIN_COOKIE_NAME = "__Host-ocatech_admin_session";

// OWASP recommends 600,000 for PBKDF2-SHA256. The Workers free tier allows ~10 ms CPU
// per request, so a higher count fails login outright. Measured with the same WebCrypto
// call in Node: 10,000 ≈ 5 ms, 100,000 ≈ 41 ms, 200,000 ≈ 83 ms. On Free, 10,000 is
// already at the ceiling. Override with PIN_ITERATIONS after moving to Workers Paid.
const DEFAULT_ITERATIONS = 10000;

export const jsonResponse = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  },
});

export const clean = (val, max = 200) => String(val ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);

// Single phone normaliser. Stored form is the local 11-digit form: 08012345678.
export function normalizePhone(raw) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("234") && digits.length === 13) return `0${digits.slice(3)}`;
  if (digits.length === 11 && digits.startsWith("0")) return digits;
  if (digits.length === 10 && /^[789]/.test(digits)) return `0${digits}`;
  return digits;
}

/* ------------------------------------------------------------------ */
/* Crypto                                                              */
/* ------------------------------------------------------------------ */

const toHex = (buffer) => [...new Uint8Array(buffer)]
  .map((byte) => byte.toString(16).padStart(2, "0"))
  .join("");

const toB64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromB64 = (value) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));

export function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function sha256Hex(value) {
  return toHex(await crypto.subtle.digest("SHA-256", enc.encode(String(value))));
}

/** HMAC-SHA512, hex encoded. Used to verify Paystack webhook signatures. */
export async function hmacSha512Hex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(String(secret)),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, enc.encode(String(message)));
  return toHex(signature);
}

/** Constant-time comparison for hex digests of equal length. */
export function timingSafeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(enc.encode(a.toLowerCase()), enc.encode(b.toLowerCase()));
}

async function pbkdf2(secret, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
}

export function pinIterations(env = {}) {
  const configured = Number(env.PIN_ITERATIONS);
  return Number.isFinite(configured) && configured >= 1000 ? configured : DEFAULT_ITERATIONS;
}

/**
 * Hash a PIN or password. Returns a self-describing PHC-style string:
 *   pbkdf2-sha256$<iterations>$<salt-b64>$<hash-b64>
 */
export async function hashPin(pin, iterations = DEFAULT_ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(String(pin ?? ""), salt, iterations);
  return `pbkdf2-sha256$${iterations}$${toB64(salt)}$${toB64(hash)}`;
}

/**
 * Verify a PIN against a stored hash.
 * Supports the legacy `sha256(IP_SALT + ":" + pin)` format and reports when a
 * rehash is needed so the caller can upgrade the row in place.
 */
export async function verifyPin(pin, stored, { legacyPepper = "", iterations = DEFAULT_ITERATIONS } = {}) {
  const value = String(stored ?? "");
  if (!value) return { ok: false, needsRehash: false };

  if (/^[0-9a-f]{64}$/i.test(value)) {
    const legacy = await sha256Hex(`${legacyPepper}:${String(pin ?? "")}`);
    return {
      ok: timingSafeEqual(enc.encode(legacy), enc.encode(value.toLowerCase())),
      needsRehash: true,
    };
  }

  const [scheme, rawIterations, salt, hash] = value.split("$");
  if (scheme !== "pbkdf2-sha256" || !rawIterations || !salt || !hash) {
    return { ok: false, needsRehash: false };
  }
  const usedIterations = Number(rawIterations);
  if (!Number.isFinite(usedIterations) || usedIterations < 1) return { ok: false, needsRehash: false };

  const actual = await pbkdf2(String(pin ?? ""), fromB64(salt), usedIterations);
  return {
    ok: timingSafeEqual(actual, fromB64(hash)),
    needsRehash: usedIterations < iterations,
  };
}

export function generateToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

/**
 * Cryptographically random numeric code (PIN, one-time code).
 * Rejection sampling keeps the distribution uniform.
 */
export function generateNumericCode(length = 6) {
  const max = 10 ** length;
  const limit = Math.floor(2 ** 32 / max) * max;
  const buffer = new Uint32Array(1);
  let value = limit;
  while (value >= limit) {
    crypto.getRandomValues(buffer);
    value = buffer[0];
  }
  return String(value % max).padStart(length, "0");
}

/**
 * Human-readable one-time code, e.g. "K7QM-3PX9".
 * The alphabet omits I, O, 0 and 1 so it can be read over the phone.
 */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRecoveryCode(groups = 2, groupSize = 4) {
  const bytes = new Uint8Array(groups * groupSize);
  crypto.getRandomValues(bytes);
  const chars = [...bytes].map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]);
  const out = [];
  for (let i = 0; i < groups; i += 1) {
    out.push(chars.slice(i * groupSize, (i + 1) * groupSize).join(""));
  }
  return out.join("-");
}

/** Codes are stored and compared without case or dashes. */
export function normalizeRecoveryCode(raw) {
  return String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function normalizeEmail(raw) {
  return String(raw ?? "").trim().toLowerCase().slice(0, 254);
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(email) {
  return EMAIL_PATTERN.test(normalizeEmail(email));
}

// Short list of the passwords people actually pick. Not a substitute for a breach
// corpus, but it stops the worst cases without adding a network dependency.
const WEAK_PASSWORDS = new Set([
  "password", "password1", "password12", "password123", "password1234", "password12345", "password123456",
  "password1!", "password@1", "password@123", "p@ssword1", "p@ssw0rd",
  "qwerty123", "qwerty@1", "qwertyuiop12", "12345678", "123456789", "123456789012", "1234567890123",
  "letmein1!", "letmein123", "letmein12345", "iloveyou", "iloveyou1!", "iloveyou1234",
  "admin123", "admin@123", "admin123!", "admin1234567", "welcome1", "welcome1!", "welcome@1", "welcome12345",
  "ocatech1", "ocatech@1", "ocatech12345", "ocatechportal", "student1", "student@1", "student12345",
  "school123", "school123456", "nigeria1!", "nigeria12345", "computer1!", "computer1234",
  "abcd1234", "abcd12345678", "changeme1!", "changeme1234",
]);

const PASSWORD_POLICY_MSG =
  "Use at least 8 characters with uppercase, lowercase, a number, and a symbol (for example !@#$).";

/**
 * Strong password policy: minimum 8 characters, mixed case + digit + symbol,
 * blocklist, and no email local-part or centre name. Returns "" when valid.
 */
export function validatePassword(password, { email = "" } = {}) {
  const value = String(password ?? "");
  if (value.length < 8) return PASSWORD_POLICY_MSG;
  if (value.length > 128) return "Use 128 characters or fewer.";
  if (!/[A-Z]/.test(value) || !/[a-z]/.test(value) || !/\d/.test(value) || !/[^A-Za-z0-9\s]/.test(value)) {
    return PASSWORD_POLICY_MSG;
  }
  if (/(.)\1{3,}/.test(value)) {
    return "Avoid repeating the same character four or more times in a row.";
  }

  const lower = value.toLowerCase();
  if (WEAK_PASSWORDS.has(lower)) return "That password is too common. Choose something less predictable.";

  const localPart = normalizeEmail(email).split("@")[0];
  if (localPart && localPart.length >= 4 && lower.includes(localPart)) {
    return "Do not include your email address in the password.";
  }
  if (lower.includes("ocatech")) return "Do not use the centre name in the password.";
  return "";
}

/** Session tokens are stored hashed, so a D1 dump cannot be replayed as a cookie. */
export async function tokenHash(token) {
  return sha256Hex(token);
}

export async function hashIp(request, salt = "local") {
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown";
  return sha256Hex(`${salt}:${ip}`);
}

/* ------------------------------------------------------------------ */
/* Cookies                                                             */
/* ------------------------------------------------------------------ */

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function getCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  const match = header.match(new RegExp(`(?:^|;\\s*)${escapeRegExp(name)}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function cookie(name, value, maxAge, extra = "") {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax; Secure${extra}`;
}

export const createSessionCookie = (token, days = SESSION_DAYS) =>
  cookie(COOKIE_NAME, token, days * 24 * 60 * 60);

export const clearSessionCookie = () => cookie(COOKIE_NAME, "", 0);

export const createAdminCookie = (token, days = ADMIN_SESSION_DAYS) =>
  cookie(ADMIN_COOKIE_NAME, token, days * 24 * 60 * 60);

export const clearAdminCookie = () => cookie(ADMIN_COOKIE_NAME, "", 0);

/* ------------------------------------------------------------------ */
/* Same-origin check (CSRF)                                            */
/* ------------------------------------------------------------------ */

/**
 * Browsers send Origin on cross-site POSTs and Sec-Fetch-Site on every request.
 * A request with neither header is treated as same-origin (older browsers).
 */
export function isSameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (origin) {
    try {
      return origin === new URL(request.url).origin;
    } catch {
      return false;
    }
  }
  const site = request.headers.get("Sec-Fetch-Site");
  return !site || site === "same-origin" || site === "none";
}

/* ------------------------------------------------------------------ */
/* Login throttling (per account, per OWASP)                           */
/* ------------------------------------------------------------------ */

export const LOCKOUT_FAILURES = 5;
export const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
export const IP_FAILURE_CEILING = 25;
export const IP_WINDOW_MS = 60 * 60 * 1000;

export async function countFailures(db, kind, identifier, windowMs) {
  const row = await db
    .prepare(
      "SELECT COUNT(*) AS total FROM auth_attempts WHERE kind = ? AND identifier = ? AND outcome = 'fail' AND created_at > ?",
    )
    .bind(kind, identifier, Date.now() - windowMs)
    .first();
  return Number(row?.total || 0);
}

export async function countIpFailures(db, kind, ipHash, windowMs) {
  const row = await db
    .prepare(
      "SELECT COUNT(*) AS total FROM auth_attempts WHERE kind = ? AND ip_hash = ? AND outcome = 'fail' AND created_at > ?",
    )
    .bind(kind, ipHash, Date.now() - windowMs)
    .first();
  return Number(row?.total || 0);
}

export async function logAttempt(db, kind, identifier, ipHash, outcome) {
  try {
    await db
      .prepare("INSERT INTO auth_attempts (kind, identifier, ip_hash, outcome, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(kind, identifier, ipHash, outcome, Date.now())
      .run();
  } catch (error) {
    console.error("auth_attempts insert failed:", error);
  }
}

export async function clearFailures(db, kind, identifier) {
  try {
    await db
      .prepare("DELETE FROM auth_attempts WHERE kind = ? AND identifier = ? AND outcome = 'fail'")
      .bind(kind, identifier)
      .run();
  } catch {
    // non-fatal
  }
}

/* ------------------------------------------------------------------ */
/* Actor resolution                                                    */
/* ------------------------------------------------------------------ */

/**
 * Returns the authenticated student for this request, or null.
 * Session rows store sha256(token); the cookie holds the raw token.
 */
export async function getStudentFromSession(db, token) {
  if (!db || !token) return null;
  try {
    const digest = await tokenHash(token);
    const session = await db
      .prepare("SELECT student_id, expires_at FROM portal_sessions WHERE token = ?")
      .bind(digest)
      .first();

    if (session) {
      if (new Date(session.expires_at) < new Date()) {
        await db.prepare("DELETE FROM portal_sessions WHERE token = ?").bind(digest).run();
        return null;
      }

      return await db
        .prepare(
          `SELECT student_id, name, phone, email, status, enrolled_at,
                  email_verified_at, email_verified_by, notes
           FROM students WHERE student_id = ?`,
        )
        .bind(session.student_id)
        .first();
    }

    // One account can sign in through account_sessions (migration 032).
    // A member with no linked student row resolves to null here on purpose.
    const accountSession = await db
      .prepare("SELECT account_id, expires_at FROM account_sessions WHERE token = ?")
      .bind(digest)
      .first()
      .catch(() => null);
    if (!accountSession) return null;
    if (new Date(accountSession.expires_at) < new Date()) {
      await db.prepare("DELETE FROM account_sessions WHERE token = ?").bind(digest).run().catch(() => {});
      return null;
    }

    return await db
      .prepare(
        `SELECT s.student_id, s.name, s.phone, s.email, s.status, s.enrolled_at,
                s.email_verified_at, s.email_verified_by, s.notes, s.account_id
         FROM students s
         JOIN accounts a ON a.id = s.account_id
         WHERE s.account_id = ? AND a.status = 'active'`,
      )
      .bind(accountSession.account_id)
      .first();
  } catch (error) {
    console.error("Error retrieving student session:", error);
    return null;
  }
}

export async function resolveStudent(request, env) {
  if (!env?.DB) return null;
  return getStudentFromSession(env.DB, getCookie(request, COOKIE_NAME));
}

/** Admin session check shared by admin.js and upload.js. */
export async function verifyAdminSession(db, request) {
  const token = getCookie(request, ADMIN_COOKIE_NAME);
  if (!token || !db) return null;
  try {
    const digest = await tokenHash(token);
    let session;
    try {
      session = await db
        .prepare("SELECT role, staff_id, actor, expires_at FROM portal_admin_sessions WHERE token = ?")
        .bind(digest)
        .first();
    } catch (err) {
      if (!/no such column/i.test(err?.message || "")) throw err;
      session = await db
        .prepare("SELECT role, expires_at FROM portal_admin_sessions WHERE token = ?")
        .bind(digest)
        .first();
    }
    if (!session) return null;
    if (new Date(session.expires_at) < new Date()) {
      await db.prepare("DELETE FROM portal_admin_sessions WHERE token = ?").bind(digest).run();
      return null;
    }

    if (session.staff_id) {
      const member = await db
        .prepare("SELECT staff_id, name, email, role, active FROM staff WHERE staff_id = ?")
        .bind(session.staff_id)
        .first();
      if (!member || Number(member.active) !== 1) {
        await db.prepare("DELETE FROM portal_admin_sessions WHERE token = ?").bind(digest).run().catch(() => {});
        return null;
      }
      return {
        ...session,
        role: member.role,
        staff_id: member.staff_id,
        name: member.name,
        email: member.email,
        actor: `${member.name} (${member.role})`,
      };
    }

    return session;
  } catch {
    return null;
  }
}

export async function createSession(db, studentId, days = SESSION_DAYS) {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  await db
    .prepare("INSERT INTO portal_sessions (token, student_id, expires_at) VALUES (?, ?, ?)")
    .bind(await tokenHash(token), studentId, expiresAt)
    .run();
  return token;
}

export async function createAdminSession(db, roleOrOptions = "admin", days = ADMIN_SESSION_DAYS) {
  const opts = typeof roleOrOptions === "object" && roleOrOptions !== null
    ? roleOrOptions
    : { role: roleOrOptions, days };
  const role = opts.role || "admin";
  const staffId = opts.staffId || null;
  const actor = opts.actor || null;
  const sessionDays = opts.days ?? days;

  const token = generateToken();
  const digest = await tokenHash(token);
  const expiresAt = new Date(Date.now() + sessionDays * 24 * 60 * 60 * 1000).toISOString();
  try {
    await db
      .prepare("INSERT INTO portal_admin_sessions (token, role, staff_id, actor, expires_at) VALUES (?, ?, ?, ?, ?)")
      .bind(digest, role, staffId, actor, expiresAt)
      .run();
  } catch (err) {
    if (!/no such column/i.test(err?.message || "")) throw err;
    await db
      .prepare("INSERT INTO portal_admin_sessions (token, role, expires_at) VALUES (?, ?, ?)")
      .bind(digest, role, expiresAt)
      .run();
  }
  return token;
}

/* ------------------------------------------------------------------ */
/* Email + password accounts                                           */
/* ------------------------------------------------------------------ */

// Passwords use the same PBKDF2 format as PINs; the names differ only for clarity.
export const hashSecret = hashPin;
export const verifySecret = verifyPin;

const STUDENT_COLUMNS = `student_id, name, phone, email, password_hash,
  email_verified_at, email_verified_by, status, enrolled_at, notes`;

export async function findStudentByEmail(db, email) {
  const normalized = normalizeEmail(email);
  if (!normalized || !db) return null;
  return db
    .prepare(`SELECT ${STUDENT_COLUMNS} FROM students WHERE lower(trim(email)) = ?`)
    .bind(normalized)
    .first();
}

export async function findStudentById(db, studentId) {
  if (!studentId || !db) return null;
  return db
    .prepare(`SELECT ${STUDENT_COLUMNS} FROM students WHERE student_id = ?`)
    .bind(studentId)
    .first();
}

/**
 * Issue a one-time activation or reset code for a student.
 * The raw code is returned once and never stored; only its hash is kept.
 * Issuing a new code invalidates any earlier unused code of the same kind.
 */
export async function issueAuthToken(db, studentId, kind, ttlMs) {
  const code = generateRecoveryCode(2, 5);
  const digest = await tokenHash(normalizeRecoveryCode(code));
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();

  await db
    .prepare("DELETE FROM auth_tokens WHERE student_id = ? AND kind = ? AND used_at IS NULL")
    .bind(studentId, kind)
    .run();

  await db
    .prepare("INSERT INTO auth_tokens (student_id, kind, token_hash, expires_at) VALUES (?, ?, ?, ?)")
    .bind(studentId, kind, digest, expiresAt)
    .run();

  // Housekeeping. Codes are issued rarely, so a plain delete is cheaper than an index.
  try {
    await db.prepare("DELETE FROM auth_tokens WHERE expires_at < datetime('now', '-7 days')").run();
    await db.prepare("DELETE FROM auth_attempts WHERE created_at < ?")
      .bind(Date.now() - 7 * 24 * 60 * 60 * 1000)
      .run();
  } catch (error) {
    console.error("auth housekeeping failed:", error);
  }

  return { code, expiresAt };
}

/**
 * Redeem a one-time code. The UPDATE is conditional, so two concurrent
 * requests cannot both consume the same code.
 */
export async function consumeAuthToken(db, code, kinds = ["activate", "reset"], expectedStudentId = null) {
  const normalised = normalizeRecoveryCode(code);
  if (normalised.length < 6) return null;

  const digest = await tokenHash(normalised);
  const row = await db
    .prepare("SELECT id, student_id, kind, expires_at FROM auth_tokens WHERE token_hash = ? AND used_at IS NULL")
    .bind(digest)
    .first();

  if (!row) return null;
  if (!kinds.includes(row.kind)) return null;
  if (new Date(row.expires_at) < new Date()) return null;
  if (expectedStudentId && row.student_id !== expectedStudentId) return null;

  const claimed = await db
    .prepare("UPDATE auth_tokens SET used_at = datetime('now') WHERE id = ? AND used_at IS NULL")
    .bind(row.id)
    .run();

  if (claimed?.meta?.changes !== 1) return null;
  return row;
}
