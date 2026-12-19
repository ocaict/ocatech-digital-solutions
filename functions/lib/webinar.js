// Shared helpers for the public webinar flow.
//
// A webinar is open to anyone: a visitor registers an email, receives a personal
// join link, and the link works as long as the registration is not revoked.
// Only the configured host email can start or end a session.

import { importPrivateKey, signRs256Jwt } from "./jaas-jwt.js";
import { jsonResponse } from "./seminar-verify.js";
import { getCookie, hmacSha512Hex, timingSafeEqualHex } from "./auth.js";

// The owner's host address. Override with the WEBINAR_HOST_EMAIL secret/variable.
export const DEFAULT_HOST_EMAIL = "ocatechskill@gmail.com";

export const WEBINAR_COOKIE_NAME = "__Host-ocatech_webinar";
export const WEBINAR_COOKIE_DAYS = 90;
export const WEBINAR_OTP_TTL_MINUTES = 15;
export const WEBINAR_OTP_MAX_ATTEMPTS = 5;
export const WEBINAR_OTP_COOLDOWN_SECONDS = 60;

// Long enough for a full class, short enough that a leaked token expires.
export const WEBINAR_TOKEN_TTL_SECONDS = 4 * 60 * 60;
export const WEBINAR_AUTO_END_SECONDS = 15 * 60;

// Default length of a scheduled class. The host may change it in the dashboard.
export const WEBINAR_DEFAULT_DURATION_MINUTES = 90;
export const WEBINAR_MIN_DURATION_MINUTES = 15;
export const WEBINAR_MAX_DURATION_MINUTES = 240;

/** Convert a Date to the `YYYY-MM-DD HH:MM:SS` UTC format SQLite stores. */
export function toSqlUtc(date) {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

/** Parse a SQLite UTC timestamp (`YYYY-MM-DD HH:MM:SS`) as a Date. */
export function parseSqlUtc(value) {
  if (!value) return null;
  const text = String(value).trim();
  if (!text) return null;
  const iso = text.includes("T") ? text : `${text.replace(" ", "T")}Z`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** One consistent, Lagos-time label for emails and pages. */
export function formatWebinarWhen(date) {
  try {
    return new Intl.DateTimeFormat("en-NG", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "Africa/Lagos",
      timeZoneName: "short",
    }).format(date);
  } catch {
    return date.toUTCString();
  }
}

export function webinarHostEmail(env = {}) {
  return String(env.WEBINAR_HOST_EMAIL || DEFAULT_HOST_EMAIL).trim().toLowerCase();
}

// Signed links let a person confirm or unsubscribe without a login. The secret
// falls back to IP_SALT so no new variable is required, but a dedicated
// WEBINAR_SIGNING_SECRET is better if one is available.
function webinarActionSecret(env = {}) {
  return String(env.WEBINAR_SIGNING_SECRET || env.IP_SALT || "local-webinar").trim() || "local-webinar";
}

export async function signWebinarAction(env, email, action) {
  const message = `${String(action)}:${String(email || "").trim().toLowerCase()}`;
  const digest = await hmacSha512Hex(webinarActionSecret(env), message);
  return digest.slice(0, 40);
}

export async function verifyWebinarAction(env, email, action, signature) {
  if (!signature || typeof signature !== "string") return false;
  const expected = await signWebinarAction(env, email, action);
  return timingSafeEqualHex(expected, signature);
}

export function webinarActionUrl(origin, email, action, signature) {
  const params = new URLSearchParams({ e: String(email || "").trim().toLowerCase(), s: String(signature || "") });
  return `${String(origin).replace(/\/+$/, "")}/api/webinar/${action}?${params.toString()}`;
}

export function isWebinarHost(env, session) {
  const email = String(session?.email || "").trim().toLowerCase();
  if (!email) return false;
  return email === webinarHostEmail(env);
}

export function jaasConfig(env = {}) {
  return {
    privateKey: String(env.JAAS_PRIVATE_KEY || "").trim(),
    appId: String(env.JAAS_APP_ID || "").trim(),
    domain: String(env.JAAS_DOMAIN || "").trim(),
    room: String(env.WEBINAR_ROOM || "mymeeting").trim() || "mymeeting",
    // The JaaS console "Key ID". 8x8 refuses a JWT whose header has no `kid`.
    keyId: String(env.JAAS_KEY_ID || "").trim(),
  };
}

/** Which JAAS settings are still missing, in the order the owner should add them. */
export function jaasMissing(env = {}) {
  const config = jaasConfig(env);
  const missing = [];
  if (!config.privateKey) missing.push("JAAS_PRIVATE_KEY");
  if (!config.appId) missing.push("JAAS_APP_ID");
  if (!config.domain) missing.push("JAAS_DOMAIN");
  if (!config.keyId) missing.push("JAAS_KEY_ID");
  return missing;
}

export function jaasReady(env = {}) {
  return jaasMissing(env).length === 0;
}

/**
 * Sign a JAAS JWT for a host (moderator) or a registered guest (participant).
 *
 * 8x8 validates three things beyond the signature: `kid` in the header,
 * `aud: "jitsi"` / `iss: "chat"` in the payload, and a `context.features`
 * object (it rejects the token outright if features are missing). The room
 * permissions read `context.user.moderator` / `affiliation`.
 */
export async function mintWebinarJwt(env, { name = "", email = "", role = "participant" } = {}) {
  if (!jaasReady(env)) {
    throw new Error(`JAAS is not configured: ${jaasMissing(env).join(", ")}`);
  }

  const config = jaasConfig(env);
  const issuer = role === "moderator";
  const issuedAt = Math.floor(Date.now() / 1000);

  const header = { alg: "RS256", typ: "JWT", kid: config.keyId };
  const payload = {
    aud: "jitsi",
    iss: "chat",
    sub: config.appId,
    // "*" scopes the token to the whole app, which is what 8x8's reference
    // payload uses; the room itself is still chosen by the iframe roomName.
    room: "*",
    nbf: issuedAt - 5,
    iat: issuedAt,
    exp: issuedAt + WEBINAR_TOKEN_TTL_SECONDS,
    context: {
      user: {
        id: email || name,
        name,
        email,
        moderator: issuer,
        affiliation: issuer ? "owner" : "member",
        // Older self-hosted Jitsi reads a role string; harmless for JaaS.
        role,
      },
      // 8x8 requires the object. All false: nothing is recorded or streamed
      // without a paid entitlement, so ask for nothing we have not bought.
      features: {
        livestreaming: false,
        recording: false,
        transcription: false,
        "outbound-call": false,
      },
    },
  };

  const token = await signRs256Jwt(header, payload, await importPrivateKey(config.privateKey));

  return {
    token,
    domain: config.domain,
    room: config.room,
    role,
    issuedAt,
    expiresIn: WEBINAR_TOKEN_TTL_SECONDS,
  };
}

export async function sha256Hex(value) {
  const buffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(value)));
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function makeWebinarToken() {
  const token = crypto.randomUUID();
  return { token, hash: await sha256Hex(token) };
}

/** Generate a cryptographically unbiased 6-digit numeric verification code. */
export async function makeWebinarOtp() {
  const limit = 1_000_000;
  const ceiling = Math.floor(0x1_0000_0000 / limit) * limit;
  const buf = new Uint32Array(1);
  let value = ceiling;
  while (value >= ceiling) {
    crypto.getRandomValues(buf);
    value = buf[0];
  }
  const code = String(value % limit).padStart(6, "0");
  return { code, hash: await sha256Hex(code) };
}

/** Derive a clean display name when a registrant enters only an email address. */
export function deriveNameFromEmail(email) {
  const local = String(email || "").split("@")[0].split("+")[0];
  const cleaned = local.replace(/[._-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return "Guest";
  return cleaned
    .split(" ")
    .slice(0, 3)
    .map((part) => (part ? `${part[0].toUpperCase()}${part.slice(1)}` : ""))
    .join(" ")
    .slice(0, 60) || "Guest";
}

export function createWebinarCookie(token, days = WEBINAR_COOKIE_DAYS) {
  return `${WEBINAR_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${days * 24 * 60 * 60}; HttpOnly; SameSite=Lax; Secure`;
}

export function clearWebinarCookie() {
  return `${WEBINAR_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure`;
}

export function readWebinarCookie(request) {
  return getCookie(request, WEBINAR_COOKIE_NAME);
}

/** Look up an active, non-revoked registration from the persistent browser cookie. */
export async function resolveWebinarCookie(db, request) {
  if (!db) return null;
  const rawToken = readWebinarCookie(request);
  if (!rawToken || rawToken.length > 100) return null;
  try {
    const hash = await sha256Hex(rawToken);
    return await db
      .prepare("SELECT id, email, name, is_paid, webinar_session_id FROM webinar_registrations WHERE token_hash = ? AND revoked_at IS NULL")
      .bind(hash)
      .first();
  } catch {
    return null;
  }
}

/** The most recent session. `scheduled` means "no session has started yet". */
export async function currentWebinarSession(db) {
  try {
    return await db
      .prepare(
        `SELECT id, title, status, host_email, started_at, ended_at,
                scheduled_at, scheduled_end_at, reminder_24h_sent, reminder_1h_sent,
                last_activity_at, last_reminder_at, max_registrants,
                is_paid, price_cents, currency, price_display, created_at, updated_at
         FROM webinar_sessions ORDER BY id DESC LIMIT 1`,
      )
      .first();
  } catch {
    // A deploy can briefly run this code before migration 019 or 020 has been
    // applied. Fall back to the old shape so the public page keeps working.
    return db
      .prepare(
        "SELECT id, title, status, host_email, started_at, ended_at, created_at, updated_at FROM webinar_sessions ORDER BY id DESC LIMIT 1",
      )
      .first();
  }
}

/** True when the current session is a paid webinar. */
export function isPaidWebinarSession(session) {
  return session?.is_paid === true || Number(session?.is_paid || 0) === 1;
}

/** Display the stored naira cents the same way everywhere (₦2,000). */
export function formatWebinarPrice(priceCents, currency = "NGN") {
  const naira = Math.max(0, Math.round(Number(priceCents || 0))) / 100;
  const amount = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 2 }).format(naira);
  return `${String(currency || "NGN").trim().toUpperCase() === "NGN" ? "₦" : `${currency} `}${amount}`;
}

/**
 * A paid seat is only valid for the session it was paid for. Older rows have no
 * session link, so an explicit paid flag is still honoured for those rows.
 */
export function registrationPaidForSession(registration, session) {
  if (!isPaidWebinarSession(session)) return true;
  const paid = registration?.is_paid === true || Number(registration?.is_paid || 0) === 1;
  if (!paid) return false;
  const paidSessionId = Number(registration?.webinar_session_id || 0);
  const currentSessionId = Number(session?.id || 0);
  return !paidSessionId || !currentSessionId || paidSessionId === currentSessionId;
}

/** Look up a registration by id for host payment management. */
export async function getWebinarRegistration(db, id) {
  const numericId = Number(id);
  if (!Number.isSafeInteger(numericId) || numericId <= 0) return null;
  return db
    .prepare("SELECT id, email, name, is_paid, webinar_session_id, payment_verified_at FROM webinar_registrations WHERE id = ?")
    .bind(numericId)
    .first();
}
/** True when the session (or latest session row) is configured as paid. */
export function isWebinarPaid(session) {
  return isPaidWebinarSession(session);
}

/** True when a confirmed registration holds a seat for this session. */
export function registrationOccupiesSeat(registration, session) {
  if (!registration || registration.revoked_at) return false;
  if (!registration.confirmed_at) return false;
  if (isPaidWebinarSession(session)) {
    if (Number(registration.is_paid || 0) !== 1) return false;
  } else if (!registration.verified_at) {
    return false;
  }
  const rowSession = Number(registration.webinar_session_id || 0);
  const currentSession = Number(session?.id || 0);
  return !rowSession || !currentSession || rowSession === currentSession;
}

/** Count seats for a session. Free seats need a verified email; paid seats need payment. */
export async function countWebinarSeats(db, session) {
  if (!db || !session?.id) return 0;
  const paid = isPaidWebinarSession(session);
  const query = db.prepare(
    `SELECT COUNT(*) AS n FROM webinar_registrations
     WHERE revoked_at IS NULL AND confirmed_at IS NOT NULL
       ${paid ? "AND is_paid = 1" : "AND verified_at IS NOT NULL"}
       AND (webinar_session_id = ? OR webinar_session_id IS NULL)`,
  ).bind(session.id);
  const row = await query.first().catch(() => null);
  return Number(row?.n || 0);
}

/**
 * Count unpaid registrants for the current session. Kept for dashboard and
 * reporting use; it no longer blocks the host from starting a class.
 */
export async function countUnpaidRegistrants(db, sessionId = null) {
  const query = sessionId
    ? db.prepare(
        `SELECT COUNT(*) AS n FROM webinar_registrations
         WHERE revoked_at IS NULL AND is_paid = 0 AND confirmed_at IS NOT NULL
           AND (webinar_session_id = ? OR webinar_session_id IS NULL)`,
      ).bind(sessionId)
    : db.prepare(
        "SELECT COUNT(*) AS n FROM webinar_registrations WHERE revoked_at IS NULL AND is_paid = 0 AND confirmed_at IS NOT NULL",
      );
  const row = await query.first().catch(() => null);
  return Number(row?.n || 0);
}

// Owner-managed bank transfer details, stored in app_settings so no schema
// change is needed. Nothing is shown publicly until the owner enables it and
// fills the bank name, account name and account number.
const MANUAL_PAYMENT_KEYS = {
  enabled: "webinar_manual_payment_enabled",
  bankName: "webinar_manual_bank_name",
  accountName: "webinar_manual_account_name",
  accountNumber: "webinar_manual_account_number",
  instructions: "webinar_manual_instructions",
};

const cleanSetting = (value, max = 80) => String(value ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);

export function defaultManualPaymentSettings() {
  return { enabled: false, bankName: "", accountName: "", accountNumber: "", instructions: "" };
}

export function sanitizeManualPaymentSettings(input = {}) {
  return {
    enabled: input.enabled === true || input.enabled === 1 || input.enabled === "1" || input.enabled === "on",
    bankName: cleanSetting(input.bankName, 80),
    accountName: cleanSetting(input.accountName, 80),
    accountNumber: cleanSetting(input.accountNumber, 40).replace(/[^0-9\- ]/g, ""),
    instructions: cleanSetting(input.instructions, 200),
  };
}

export function manualPaymentReady(settings) {
  return Boolean(
    settings?.enabled
    && settings?.bankName
    && settings?.accountName
    && settings?.accountNumber,
  );
}

export async function getWebinarManualPaymentSettings(db) {
  const fallback = defaultManualPaymentSettings();
  if (!db) return fallback;
  try {
    const res = await db
      .prepare(
        `SELECT key, value FROM app_settings
         WHERE key IN (?, ?, ?, ?, ?)`,
      )
      .bind(
        MANUAL_PAYMENT_KEYS.enabled,
        MANUAL_PAYMENT_KEYS.bankName,
        MANUAL_PAYMENT_KEYS.accountName,
        MANUAL_PAYMENT_KEYS.accountNumber,
        MANUAL_PAYMENT_KEYS.instructions,
      )
      .all();
    const map = Object.fromEntries((res?.results || []).map((row) => [row.key, row.value]));
    return sanitizeManualPaymentSettings({
      enabled: map[MANUAL_PAYMENT_KEYS.enabled] === "1",
      bankName: map[MANUAL_PAYMENT_KEYS.bankName] || "",
      accountName: map[MANUAL_PAYMENT_KEYS.accountName] || "",
      accountNumber: map[MANUAL_PAYMENT_KEYS.accountNumber] || "",
      instructions: map[MANUAL_PAYMENT_KEYS.instructions] || "",
    });
  } catch {
    return fallback;
  }
}

export async function saveWebinarManualPaymentSettings(db, input) {
  const settings = sanitizeManualPaymentSettings(input);
  const rows = [
    [MANUAL_PAYMENT_KEYS.enabled, settings.enabled ? "1" : "0"],
    [MANUAL_PAYMENT_KEYS.bankName, settings.bankName],
    [MANUAL_PAYMENT_KEYS.accountName, settings.accountName],
    [MANUAL_PAYMENT_KEYS.accountNumber, settings.accountNumber],
    [MANUAL_PAYMENT_KEYS.instructions, settings.instructions],
  ];
  for (const [key, value] of rows) {
    await db.prepare(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
    )
      .bind(key, value)
      .run();
  }
  return settings;
}



/**
 * Mark a session live. Reuses an already-live session, promotes a scheduled one,
 * and creates a fresh session after an ended one. The host can start any day.
 */
export async function startWebinarSession(db, { hostEmail, title = "" } = {}) {
  const current = await currentWebinarSession(db);
  const cleanTitle = String(title || "").trim().slice(0, 120);

  if (current && current.status === "live") return current;

  // Unpaid registrants never block the host from starting a paid webinar.
  // The join endpoint still refuses every unpaid attendee on its own.
  if (current && current.status === "scheduled") {
    await db
      .prepare(
        "UPDATE webinar_sessions " +
        "SET status = 'live', host_email = ?, started_at = datetime('now'), ended_at = NULL, " +
        "title = CASE WHEN ? = '' THEN title ELSE ? END, " +
        "last_activity_at = datetime('now'), " +
        "updated_at = datetime('now') " +
        "WHERE id = ?",
      )
      .bind(hostEmail || null, cleanTitle, cleanTitle, current.id)
      .run();
    return currentWebinarSession(db);
  }

  await db
    .prepare(
      "INSERT INTO webinar_sessions (title, status, host_email, started_at, last_activity_at) " +
      "VALUES (?, 'live', ?, datetime('now'), datetime('now'))",
    )
    .bind(cleanTitle || "OCATECH live webinar", hostEmail || null)
    .run();
  return currentWebinarSession(db);
}

/**
 * Set (or clear) the next scheduled webinar.
 *
 * A schedule lives on the latest `scheduled` row. If the last session has
 * ended, a fresh row is created so the history stays intact. Scheduling while
 * live is refused by the API so the host cannot hide the running class.
 */
export async function scheduleWebinarSession(db, { title = "", scheduledAt, durationMinutes = WEBINAR_DEFAULT_DURATION_MINUTES, maxRegistrants = 0, isPaid = false, priceCents = 0, currency = "NGN" } = {}) {
  const current = await currentWebinarSession(db);
  if (current && current.status === "live") {
    return { ok: false, reason: "live" };
  }

  // Clear the schedule when no start time is given. Works for both scheduled
  // and ended rows so an old finished session date never stays stuck.
  if (!scheduledAt) {
    if (current && current.status !== "live") {
      await db
        .prepare(
          `UPDATE webinar_sessions
           SET scheduled_at = NULL, scheduled_end_at = NULL,
               reminder_24h_sent = 0, reminder_1h_sent = 0, updated_at = datetime('now')
           WHERE id = ?`,
        )
        .bind(current.id)
        .run();
    }
    const session = await currentWebinarSession(db);
    return { ok: true, session };
  }

  const start = scheduledAt instanceof Date ? scheduledAt : new Date(scheduledAt);
  if (Number.isNaN(start.getTime())) return { ok: false, reason: "invalid-date" };

  const minutes = Math.min(
    WEBINAR_MAX_DURATION_MINUTES,
    Math.max(WEBINAR_MIN_DURATION_MINUTES, Number(durationMinutes) || WEBINAR_DEFAULT_DURATION_MINUTES),
  );
  const end = new Date(start.getTime() + minutes * 60 * 1000);
  const cleanTitle = String(title || "").trim().slice(0, 120);
  const maxCap = Math.max(0, Math.floor(Number(maxRegistrants) || 0));
  const startText = toSqlUtc(start);
  const endText = toSqlUtc(end);
  const isPaidInt = isPaid ? 1 : 0;
  const priceDisplay = formatWebinarPrice(priceCents, currency);
  // A new paid session, or a free session switched to paid, must not inherit
  // payments made for an earlier webinar. Editing an already-paid session keeps
  // its registrants' paid status.
  const clearPriorPayments = isPaid && (!isPaidWebinarSession(current) || current?.status !== "scheduled");

  if (current && current.status === "scheduled") {
    await db
      .prepare(
        `UPDATE webinar_sessions
         SET scheduled_at = ?, scheduled_end_at = ?,
             title = CASE WHEN ? = '' THEN title ELSE ? END,
             reminder_24h_sent = 0, reminder_1h_sent = 0, max_registrants = ?,
             is_paid = ?, price_cents = ?, currency = ?, price_display = ?,
             updated_at = datetime('now')
         WHERE id = ?`,
      )
      .bind(startText, endText, cleanTitle, cleanTitle, maxCap, isPaidInt, priceCents, currency, priceDisplay, current.id)
      .run();
  } else {
    await db
      .prepare(
        `INSERT INTO webinar_sessions
           (title, status, host_email, scheduled_at, scheduled_end_at, reminder_24h_sent, reminder_1h_sent, max_registrants, is_paid, price_cents, currency, price_display)
         VALUES (?, 'scheduled', NULL, ?, ?, 0, 0, ?, ?, ?, ?, ?)`,
      )
      .bind(cleanTitle || "OCATECH live webinar", startText, endText, maxCap, isPaidInt, priceCents, currency, priceDisplay)
      .run();
  }

  if (clearPriorPayments) {
    await db
      .prepare(
        `UPDATE webinar_registrations
         SET is_paid = 0, payment_token = NULL, payment_amount_cents = 0,
             payment_method = NULL, payment_verified_at = NULL
         WHERE is_paid = 1`,
      )
      .run()
      .catch(() => {});
  }

  const session = await currentWebinarSession(db);
  if (isPaid) {
    console.log("WEBINAR: paid session scheduled", {
      sessionId: session.id,
      title: session.title,
      priceCents,
      currency,
      priceDisplay,
    });
  }
  return {
    ok: true,
    session: {
      ...session,
      is_paid: session.is_paid ?? isPaidInt,
      price_cents: session.price_cents ?? priceCents,
      currency: session.currency ?? currency,
      price_display: session.price_display ?? priceDisplay,
    },
  };
}

/**
 * Build a downloadable calendar file for a scheduled session.
 * Returns null when the session has no start time.
 */
export function buildWebinarIcs(session, { origin = "https://ict.ocatech.workers.dev" } = {}) {
  if (!session || !session.scheduled_at) return null;
  const start = parseSqlUtc(session.scheduled_at);
  if (!start) return null;
  const end = parseSqlUtc(session.scheduled_end_at)
    || new Date(start.getTime() + WEBINAR_DEFAULT_DURATION_MINUTES * 60 * 1000);

  const stamp = (date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const title = session.title || "OCATECH live webinar";
  const page = `${String(origin).replace(/\/+$/, "")}/webinar/`;
  const description = `Verify your email with a 6-digit code at ${page}. Once verified, open ${page} when the host starts the class.`;

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//OCATECH Digital Solutions//Webinar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:webinar-${session.id}@ocatech.workers.dev`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${escapeIcs(title)}`,
    `DESCRIPTION:${escapeIcs(description)}`,
    "LOCATION:Online",
    `URL:${page}`,
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  return `${foldIcs(ics)}\r\n`;
}

function escapeIcs(value) {
  return String(value || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

// RFC 5545 asks for lines no longer than 75 octets, folded with a leading space.
function foldIcs(text) {
  return text
    .split("\r\n")
    .map((line) => {
      if (line.length <= 74) return line;
      let result = "";
      let rest = line;
      while (rest.length > 74) {
        result += `${rest.slice(0, 74)}\r\n `;
        rest = rest.slice(74);
      }
      return result + rest;
    })
    .join("\r\n");
}

/** End the live session, if there is one. Returns the updated latest session. */
export async function endWebinarSession(db) {
  const current = await currentWebinarSession(db);
  if (current && current.status === "live") {
    await db
      .prepare(
        `UPDATE webinar_sessions
         SET status = 'ended', ended_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ?`,
      )
      .bind(current.id)
      .run();
  }
  return currentWebinarSession(db);
}

/** Auto-end a live session if it has been active for too long without renewal.
 *  Returns the (possibly ended) latest session.
 */
export async function autoEndStaleSessions(db) {
  const current = await currentWebinarSession(db);
  if (!current || current.status !== "live") return current;

  // If the session has a last_activity_at and it's been too long, end it.
  if (current.last_activity_at) {
    const lastAct = parseSqlUtc(current.last_activity_at);
    if (lastAct) {
      const diffSec = (Date.now() - lastAct.getTime()) / 1000;
      if (diffSec > WEBINAR_AUTO_END_SECONDS) {
        await db
          .prepare(
            `UPDATE webinar_sessions
             SET status = 'ended', ended_at = datetime('now'), updated_at = datetime('now')
             WHERE id = ?`,
          )
          .bind(current.id)
          .run();
      }
    }
  }
  return currentWebinarSession(db);
}

export function publicSessionStatus(session) {
  if (!session) return "scheduled";
  return session.status === "live" || session.status === "ended" ? session.status : "scheduled";
}

export { jsonResponse };
