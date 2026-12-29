// Shared helpers for the public webinar flow.
//
// A webinar is open to anyone: a visitor registers an email, receives a personal
// join link, and the link works as long as the registration is not revoked.
// Only the configured host email can start or end a session.

import { importPrivateKey, signRs256Jwt } from "./jaas-jwt.js";
import { jsonResponse } from "./seminar-verify.js";
import { getCookie, hmacSha512Hex, normalizeEmail, timingSafeEqualHex } from "./auth.js";
import { resolveAccount } from "./accounts.js";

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
      .prepare("SELECT id, email, name, verified_at, confirmed_at, unsubscribed_at FROM webinar_registrations WHERE token_hash = ? AND revoked_at IS NULL")
      .bind(hash)
      .first();
  } catch {
    return null;
  }
}

/**
 * Find or create the webinar registration row for a signed-in account.
 * A confirmed account email needs no OTP. A registration the host revoked
 * stays revoked, and a row linked to a different account is never taken over.
 */
export async function ensureAccountWebinarRegistration(db, account) {
  if (!db || !account?.id) return null;
  const email = normalizeEmail(account.email);
  if (!email) return null;

  const selectRow = () => db
    .prepare(
      "SELECT id, email, name, verified_at, confirmed_at, unsubscribed_at, revoked_at, account_id FROM webinar_registrations WHERE email = ?",
    )
    .bind(email)
    .first()
    .catch(() => null);

  let row = await selectRow();
  if (row?.revoked_at) return null;
  if (row && row.account_id && Number(row.account_id) !== Number(account.id)) return null;

  if (!row) {
    const name = String(account.name || "").trim().slice(0, 80) || deriveNameFromEmail(email);
    const { hash } = await makeWebinarToken();
    try {
      await db
        .prepare(
          `INSERT INTO webinar_registrations (email, name, token_hash, confirmed_at, verified_at, account_id)
           VALUES (?, ?, ?, datetime('now'), datetime('now'), ?)`,
        )
        .bind(email, name, hash, account.id)
        .run();
    } catch (error) {
      // Another request may have created the row at the same moment.
      console.error("account webinar registration insert failed:", error);
    }
    return selectRow();
  }

  if (!row.account_id || !row.verified_at) {
    try {
      await db
        .prepare(
          `UPDATE webinar_registrations
           SET account_id = COALESCE(account_id, ?),
               verified_at = COALESCE(verified_at, datetime('now')),
               confirmed_at = COALESCE(confirmed_at, datetime('now'))
           WHERE id = ?`,
        )
        .bind(account.id, row.id)
        .run();
    } catch (error) {
      console.error("account webinar registration link failed:", error);
    }
    row = await selectRow();
  }
  return row;
}

/**
 * The identity used by the webinar page and its APIs: a signed-in account
 * first (no OTP needed), otherwise the webinar email cookie.
 * Returns { attendee, account } where account is set only for a signed-in member.
 */
export async function resolveWebinarIdentity(db, request, env) {
  if (!db) return { attendee: null, account: null };
  const account = await resolveAccount(request, env).catch(() => null);
  if (account && account.status !== "disabled") {
    const attendee = await ensureAccountWebinarRegistration(db, account);
    if (attendee) return { attendee, account };
  }
  const attendee = await resolveWebinarCookie(db, request);
  return { attendee, account: null };
}

// Host choice for the public page, stored in app_settings so no schema change
// is needed. Empty or missing means the automatic order below.
const PUBLIC_SESSION_KEY = "webinar_public_session_id";

export async function getPublicWebinarSessionId(db) {
  if (!db) return null;
  try {
    const row = await db
      .prepare("SELECT value FROM app_settings WHERE key = ?")
      .bind(PUBLIC_SESSION_KEY)
      .first();
    const id = Number(row?.value || 0);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

export async function savePublicWebinarSessionId(db, sessionId) {
  const id = Number(sessionId || 0);
  if (Number.isSafeInteger(id) && id > 0) {
    await db
      .prepare(
        `INSERT INTO app_settings (key, value, updated_at)
         VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
      )
      .bind(PUBLIC_SESSION_KEY, String(id))
      .run();
    return id;
  }
  await db.prepare("DELETE FROM app_settings WHERE key = ?").bind(PUBLIC_SESSION_KEY).run();
  return null;
}

/**
 * The session visitors see now: a live session first, then the webinar the host
 * picked for the public page, then the next scheduled session (earliest date
 * first), then a scheduled row without a date, then the latest ended session.
 * Many future sessions may exist at the same time.
 */
export async function currentWebinarSession(db) {
  const select = `SELECT id, title, status, host_email, started_at, ended_at,
                scheduled_at, scheduled_end_at, cancelled_at, reminder_24h_sent, reminder_1h_sent,
                last_activity_at, last_reminder_at, max_registrants,
                is_paid, price_cents, currency, price_display, created_at, updated_at
         FROM webinar_sessions`;
  // Cancelled sessions sort with ended ones: they never outrank a real
  // scheduled session, but the latest one still shows when nothing else exists.
  const order = `ORDER BY
           CASE WHEN status = 'live' THEN 0
                WHEN status = 'scheduled' AND cancelled_at IS NULL AND scheduled_at IS NOT NULL THEN 1
                WHEN status = 'scheduled' AND cancelled_at IS NULL THEN 2
                ELSE 3 END,
           CASE WHEN status = 'scheduled' AND cancelled_at IS NULL THEN COALESCE(scheduled_at, '9999') ELSE '' END ASC,
           id DESC
         LIMIT 1`;
  try {
    // A live webinar always shows first, whatever is selected.
    const live = await db
      .prepare(`${select} WHERE status = 'live' ORDER BY id DESC LIMIT 1`)
      .first();
    if (live) return live;
    // The host's pick applies while it is still a dated, scheduled webinar.
    const chosenId = await getPublicWebinarSessionId(db);
    if (chosenId) {
      const chosen = await db
        .prepare(`${select} WHERE id = ? AND status = 'scheduled' AND scheduled_at IS NOT NULL`)
        .bind(chosenId)
        .first();
      if (chosen) return chosen;
    }
    return await db.prepare(`${select} ${order}`).first();
  } catch {
    // A deploy can briefly run this code before migration 019 or 020 has been
    // applied. Fall back to the old shape so the public page keeps working.
    return db
      .prepare(
        `SELECT id, title, status, host_email, started_at, ended_at, created_at, updated_at
         FROM webinar_sessions ${order}`,
      )
      .first();
  }
}

/** Load any session row by id. */
export async function getWebinarSessionById(db, id) {
  const numericId = Number(id);
  if (!Number.isSafeInteger(numericId) || numericId <= 0) return null;
  try {
    return await db
      .prepare(
        `SELECT id, title, status, host_email, started_at, ended_at,
                scheduled_at, scheduled_end_at, cancelled_at, reminder_24h_sent, reminder_1h_sent,
                last_activity_at, last_reminder_at, max_registrants,
                is_paid, price_cents, currency, price_display, created_at, updated_at
         FROM webinar_sessions WHERE id = ?`,
      )
      .bind(numericId)
      .first();
  } catch {
    return null;
  }
}

/** All future scheduled sessions, earliest first, for the host dashboard. */
export async function listScheduledSessions(db, limit = 20) {
  try {
    const res = await db
      .prepare(
        `SELECT id, title, status, scheduled_at, scheduled_end_at, max_registrants,
                is_paid, price_cents, currency, price_display,
                (SELECT COUNT(*) FROM webinar_bookings b
                 WHERE b.session_id = webinar_sessions.id AND b.cancelled_at IS NULL
                   AND b.waitlisted_at IS NULL) AS booked_count
         FROM webinar_sessions
         WHERE status = 'scheduled' AND cancelled_at IS NULL
         ORDER BY COALESCE(scheduled_at, '9999') ASC, id ASC
         LIMIT ?`,
      )
      .bind(Math.max(1, Math.floor(Number(limit) || 20)))
      .all();
    return res?.results || [];
  } catch {
    return [];
  }
}

/** A session accepts new bookings while it is live or scheduled with a date.
 *  Cancelled and ended sessions never do. */
export function sessionIsBookable(session) {
  if (!session || session.cancelled_at) return false;
  return session.status === "live" || (session.status === "scheduled" && Boolean(session.scheduled_at));
}

/** One booking row for an email registration and a session. */
export async function getWebinarBooking(db, sessionId, registrationId) {
  const sessionKey = Number(sessionId);
  const registrationKey = Number(registrationId);
  if (!db || !Number.isSafeInteger(sessionKey) || sessionKey <= 0) return null;
  if (!Number.isSafeInteger(registrationKey) || registrationKey <= 0) return null;
  try {
    return await db
      .prepare(
        `SELECT id, session_id, registration_id, created_at, verified_at, is_paid,
                paid_at, payment_method, payment_amount_cents, cancelled_at, waitlisted_at
         FROM webinar_bookings WHERE session_id = ? AND registration_id = ?`,
      )
      .bind(sessionKey, registrationKey)
      .first();
  } catch {
    return null;
  }
}

/** True when a booking holds a seat (not cancelled, not waitlisted, verified or paid). */
export function bookingHoldsSeat(booking, session) {
  if (!booking || booking.cancelled_at || booking.waitlisted_at) return false;
  const rowSession = Number(booking.session_id || 0);
  const currentSession = Number(session?.id || 0);
  if (rowSession && currentSession && rowSession !== currentSession) return false;
  if (isPaidWebinarSession(session)) return Number(booking.is_paid || 0) === 1;
  return Boolean(booking.verified_at);
}

/**
 * Book a verified registration for a session. Counts seats first so the room
 * limit holds. Returns { ok, reason, booking }.
 */
export async function bookVerifiedAttendee(db, registration, session, { verifiedAt = null } = {}) {
  if (!registration?.id || !session?.id) return { ok: false, reason: "no-session" };
  if (!sessionIsBookable(session)) return { ok: false, reason: "not-open" };
  const existing = await getWebinarBooking(db, session.id, registration.id);
  const stamp = verifiedAt || toSqlUtc(new Date());
  if (existing && !existing.cancelled_at) {
    if (!existing.verified_at) {
      // Confirming a pending booking takes a real seat (free sessions), so the
      // capacity check rides along in the same statement. Paid sessions gate
      // capacity at payment time instead; verifying never takes a paid seat.
      const maxRegistrants = Math.max(0, Math.floor(Number(session.max_registrants || 0)));
      const capacityLimit = isPaidWebinarSession(session) || maxRegistrants <= 0 ? -1 : maxRegistrants;
      // Only confirmed seats fill the room: verified bookings for free
      // sessions, paid bookings for paid sessions. Pending places do not.
      const seatFilter = isPaidWebinarSession(session) ? "AND b.is_paid = 1" : "AND b.verified_at IS NOT NULL";
      // Confirming also lifts a waitlist place: the person moves from waiting
      // to holding the seat in the same step.
      const updated = await db
        .prepare(
          `UPDATE webinar_bookings SET verified_at = ?, waitlisted_at = NULL
           WHERE id = ? AND verified_at IS NULL
             AND (? < 0 OR (
               SELECT COUNT(*) FROM webinar_bookings b
               JOIN webinar_registrations r ON r.id = b.registration_id
               WHERE b.session_id = ? AND b.cancelled_at IS NULL AND b.waitlisted_at IS NULL
                 AND r.revoked_at IS NULL ${seatFilter}
             ) < ?)`,
        )
        .bind(stamp, existing.id, capacityLimit, session.id, capacityLimit)
        .run()
        .catch(() => null);
      if (Number(updated?.meta?.changes || 0) === 0) {
        const raced = await getWebinarBooking(db, session.id, registration.id);
        if (raced?.verified_at) return { ok: true, booking: raced, alreadyBooked: true };
        return { ok: false, reason: "full" };
      }
      return { ok: true, booking: await getWebinarBooking(db, session.id, registration.id) };
    }
    return { ok: true, booking: existing, alreadyBooked: true };
  }
  const maxRegistrants = Math.max(0, Math.floor(Number(session.max_registrants || 0)));
  if (existing && existing.cancelled_at) {
    // Rare path: re-activate this person's cancelled seat. Checking the count
    // first is fine here; only new bookings need statement-level atomicity.
    if (maxRegistrants > 0) {
      const seats = await countWebinarSeats(db, session);
      if (seats >= maxRegistrants) return { ok: false, reason: "full" };
    }
    await db
      .prepare(
        "UPDATE webinar_bookings SET verified_at = COALESCE(verified_at, ?), cancelled_at = NULL, waitlisted_at = NULL WHERE id = ?",
      )
      .bind(stamp, existing.id)
      .run()
      .catch(() => {});
    return { ok: true, booking: await getWebinarBooking(db, session.id, registration.id) };
  }
  // New seat. The capacity check and the insert are one statement, so two
  // simultaneous bookings cannot both slip into the last seat. A
  // maxRegistrants of 0 means unlimited. Only confirmed seats (verified for
  // free sessions, paid for paid sessions) count toward the limit.
  const seatFilter = isPaidWebinarSession(session) ? "AND b.is_paid = 1" : "AND b.verified_at IS NOT NULL";
  try {
    const inserted = await db
      .prepare(
        `INSERT INTO webinar_bookings (session_id, registration_id, verified_at)
         SELECT ?, ?, ?
         WHERE NOT EXISTS (
           SELECT 1 FROM webinar_bookings WHERE session_id = ? AND registration_id = ?
         )
         AND (? = 0 OR (
           SELECT COUNT(*) FROM webinar_bookings b
           JOIN webinar_registrations r ON r.id = b.registration_id
           WHERE b.session_id = ? AND b.cancelled_at IS NULL AND b.waitlisted_at IS NULL
             AND r.revoked_at IS NULL ${seatFilter}
         ) < ?)
         ON CONFLICT(session_id, registration_id) DO UPDATE SET
           verified_at = COALESCE(webinar_bookings.verified_at, excluded.verified_at),
           cancelled_at = NULL,
           waitlisted_at = NULL`,
      )
      .bind(session.id, registration.id, stamp, session.id, registration.id, maxRegistrants, session.id, maxRegistrants)
      .run();
    if (Number(inserted?.meta?.changes || 0) === 0) {
      // The room filled, or a concurrent request booked this same seat.
      const raced = await getWebinarBooking(db, session.id, registration.id);
      if (raced && !raced.cancelled_at) return { ok: true, booking: raced, alreadyBooked: true };
      return { ok: false, reason: "full" };
    }
  } catch (error) {
    console.error("webinar booking failed:", error);
    return { ok: false, reason: "error" };
  }
  const booking = await getWebinarBooking(db, session.id, registration.id);
  return { ok: true, booking };
}

/** Waitlist position (1 = next in line) for a registration, or null. */
export async function getWaitlistPosition(db, session, registrationId) {
  if (!db || !session?.id) return null;
  try {
    const row = await db
      .prepare(
        `SELECT COUNT(*) AS position
         FROM webinar_bookings w
         JOIN webinar_bookings m ON m.session_id = w.session_id AND m.registration_id = ?
         WHERE w.session_id = ? AND w.cancelled_at IS NULL AND w.waitlisted_at IS NOT NULL
           AND (w.waitlisted_at < m.waitlisted_at
                OR (w.waitlisted_at = m.waitlisted_at AND w.id <= m.id))`,
      )
      .bind(registrationId, session.id)
      .first();
    return row ? Number(row.position || 0) : null;
  } catch {
    return null;
  }
}

/**
 * Put a verified registration on the waitlist for a session. Idempotent: an
 * existing waitlist place is returned as-is, and someone who already holds a
 * seat is told so instead of being waitlisted twice.
 */
export async function joinWebinarWaitlist(db, registration, session, { waitlistedAt = null } = {}) {
  if (!registration?.id || !session?.id) return { ok: false, reason: "no-session" };
  if (!sessionIsBookable(session)) return { ok: false, reason: "not-open" };
  const existing = await getWebinarBooking(db, session.id, registration.id);
  const stamp = waitlistedAt || toSqlUtc(new Date());
  if (existing && !existing.cancelled_at) {
    if (existing.waitlisted_at) {
      return {
        ok: true,
        already: true,
        booking: existing,
        position: await getWaitlistPosition(db, session, registration.id),
      };
    }
    if (bookingHoldsSeat(existing, session)) {
      // Free session: a verified booking is the seat. Paid session: only a
      // paid booking is. Nothing to waitlist.
      return { ok: true, already: true, booked: true, booking: existing, position: null };
    }
    // A pending booking (free session) or a verified-but-unpaid reservation
    // (paid session): move it onto the waitlist so a freed seat can reach it.
    await db
      .prepare("UPDATE webinar_bookings SET waitlisted_at = COALESCE(waitlisted_at, ?) WHERE id = ?")
      .bind(stamp, existing.id)
      .run()
      .catch(() => {});
    return {
      ok: true,
      booking: await getWebinarBooking(db, session.id, registration.id),
      position: await getWaitlistPosition(db, session, registration.id),
    };
  }
  // A waitlist place holds no seat: verified_at stays NULL until promotion,
  // so the join gate and seat counts naturally exclude it.
  try {
    await db
      .prepare(
        `INSERT INTO webinar_bookings (session_id, registration_id, verified_at, waitlisted_at)
         VALUES (?, ?, NULL, ?)
         ON CONFLICT(session_id, registration_id) DO UPDATE SET
           waitlisted_at = COALESCE(webinar_bookings.waitlisted_at, excluded.waitlisted_at),
           cancelled_at = NULL`,
      )
      .bind(session.id, registration.id, stamp)
      .run();
  } catch (error) {
    console.error("webinar waitlist failed:", error);
    return { ok: false, reason: "error" };
  }
  const booking = await getWebinarBooking(db, session.id, registration.id);
  return { ok: true, booking, position: await getWaitlistPosition(db, session, registration.id) };
}

/**
 * Promote the next waitlisted person into a freed seat. Returns the promoted
 * booking row, or null when nobody is waiting or the room is still full.
 * Called after a refund or revocation frees a seat.
 */
export async function promoteNextWaitlisted(db, session) {
  if (!db || !session?.id) return null;
  try {
    const maxRegistrants = Math.max(0, Math.floor(Number(session.max_registrants || 0)));
    if (maxRegistrants > 0) {
      const seats = await countWebinarSeats(db, session);
      if (seats >= maxRegistrants) return null;
    }
    const next = await db
      .prepare(
        `SELECT b.id, b.registration_id FROM webinar_bookings b
         JOIN webinar_registrations r ON r.id = b.registration_id
         WHERE b.session_id = ? AND b.cancelled_at IS NULL AND b.waitlisted_at IS NOT NULL
           AND r.revoked_at IS NULL
         ORDER BY b.waitlisted_at ASC, b.id ASC
         LIMIT 1`,
      )
      .bind(session.id)
      .first();
    if (!next) return null;
    const updated = await db
      .prepare(
        "UPDATE webinar_bookings SET waitlisted_at = NULL, verified_at = COALESCE(verified_at, datetime('now')) WHERE id = ? AND waitlisted_at IS NOT NULL",
      )
      .bind(next.id)
      .run();
    if (Number(updated?.meta?.changes || 0) === 0) return null; // Someone else promoted them.
    return await db
      .prepare("SELECT id, registration_id, session_id FROM webinar_bookings WHERE id = ?")
      .bind(next.id)
      .first();
  } catch {
    return null;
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
 * A paid seat is only valid for the session it was paid for. `booking` is a
 * webinar_bookings row; a missing booking never counts as paid.
 */
export function registrationPaidForSession(booking, session) {
  if (!isPaidWebinarSession(session)) return true;
  if (!booking || booking.cancelled_at) return false;
  const paidSessionId = Number(booking.session_id || 0);
  const currentSessionId = Number(session?.id || 0);
  if (paidSessionId && currentSessionId && paidSessionId !== currentSessionId) return false;
  return booking.is_paid === true || Number(booking.is_paid || 0) === 1;
}

/** Look up a registration by id for host payment management. Payment state
 *  lives on bookings, so only the identity columns are read here. */
export async function getWebinarRegistration(db, id) {
  const numericId = Number(id);
  if (!Number.isSafeInteger(numericId) || numericId <= 0) return null;
  return db
    .prepare("SELECT id, email, name FROM webinar_registrations WHERE id = ?")
    .bind(numericId)
    .first();
}
/** True when the session (or latest session row) is configured as paid. */
export function isWebinarPaid(session) {
  return isPaidWebinarSession(session);
}

/** True when a booking row holds a seat for this session. */
export function registrationOccupiesSeat(booking, session) {
  return bookingHoldsSeat(booking, session);
}

/** Count seats for a session from bookings. Free seats need verification; paid seats need payment. */
export async function countWebinarSeats(db, session) {
  if (!db || !session?.id) return 0;
  const paid = isPaidWebinarSession(session);
  const query = db.prepare(
    `SELECT COUNT(*) AS n FROM webinar_bookings b
     JOIN webinar_registrations r ON r.id = b.registration_id
     WHERE b.session_id = ? AND b.cancelled_at IS NULL AND b.waitlisted_at IS NULL
       AND r.revoked_at IS NULL
       ${paid ? "AND b.is_paid = 1" : "AND b.verified_at IS NOT NULL"}`,
  ).bind(session.id);
  const row = await query.first().catch(() => null);
  return Number(row?.n || 0);
}

/**
 * Count unpaid bookings for a session. Kept for dashboard and reporting use;
 * it no longer blocks the host from starting a class.
 */
export async function countUnpaidRegistrants(db, sessionId = null) {
  const query = sessionId
    ? db.prepare(
        `SELECT COUNT(*) AS n FROM webinar_bookings b
         JOIN webinar_registrations r ON r.id = b.registration_id
         WHERE b.session_id = ? AND b.cancelled_at IS NULL AND b.waitlisted_at IS NULL
           AND r.revoked_at IS NULL
           AND b.is_paid = 0`,
      ).bind(sessionId)
    : db.prepare(
        "SELECT COUNT(*) AS n FROM webinar_bookings WHERE cancelled_at IS NULL AND waitlisted_at IS NULL AND is_paid = 0",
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
export async function startWebinarSession(db, { hostEmail, title = "", sessionId = null } = {}) {
  const cleanTitle = String(title || "").trim().slice(0, 120);
  const live = await db
    .prepare("SELECT id FROM webinar_sessions WHERE status = 'live' ORDER BY id DESC LIMIT 1")
    .first()
    .catch(() => null);
  if (live) return currentWebinarSession(db);

  // Start the chosen scheduled session, or the next one in line. Cancelled
  // sessions are never started; the host starts a fresh one instead.
  let target = null;
  if (sessionId) {
    target = await getWebinarSessionById(db, sessionId);
    if (!target || target.status !== "scheduled" || target.cancelled_at) target = null;
  }
  if (!target) {
    const current = await currentWebinarSession(db);
    if (current && current.status === "scheduled" && !current.cancelled_at) target = current;
  }

  // Unpaid bookings never block the host from starting a paid webinar.
  // The join endpoint still refuses every unpaid booking on its own.
  if (target) {
    await db
      .prepare(
        "UPDATE webinar_sessions " +
        "SET status = 'live', host_email = ?, started_at = datetime('now'), ended_at = NULL, " +
        "title = CASE WHEN ? = '' THEN title ELSE ? END, " +
        "last_activity_at = datetime('now'), " +
        "updated_at = datetime('now') " +
        "WHERE id = ?",
      )
      .bind(hostEmail || null, cleanTitle, cleanTitle, target.id)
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
 * Create, edit or clear a scheduled webinar.
 *
 * - `sessionId` edits that scheduled session (empty `scheduledAt` clears its date).
 * - `createNew: true` always adds a new scheduled session, so the host can keep
 *   several future webinars on the calendar.
 * - Without either, an existing next scheduled session is edited (older flow);
 *   otherwise a new scheduled row is created.
 *
 * A schedule is refused while a class is live. Payments live on bookings, so a
 * new paid webinar never touches payments made for another one.
 */
export async function scheduleWebinarSession(db, { sessionId = null, createNew = false, title = "", scheduledAt, durationMinutes = WEBINAR_DEFAULT_DURATION_MINUTES, maxRegistrants = 0, isPaid = false, priceCents = 0, currency = "NGN" } = {}) {
  const live = await db
    .prepare("SELECT id FROM webinar_sessions WHERE status = 'live' ORDER BY id DESC LIMIT 1")
    .first()
    .catch(() => null);
  if (live) return { ok: false, reason: "live" };

  const current = await currentWebinarSession(db);
  let target = null;
  if (sessionId) {
    target = await getWebinarSessionById(db, sessionId);
    if (!target) return { ok: false, reason: "not-scheduled" };
    if (target.status === "live") return { ok: false, reason: "live" };
    if (target.status !== "scheduled") return { ok: false, reason: "not-scheduled" };
  } else if (!createNew && current && current.status === "scheduled" && !current.cancelled_at) {
    target = current;
  }

  // Clear the date when no start time is given.
  if (!scheduledAt) {
    // With no explicit session, clear the next scheduled row, or the latest
    // ended row when nothing is scheduled (older flow).
    if (!target && current) target = current;
    if (target) {
      await db
        .prepare(
          `UPDATE webinar_sessions
           SET scheduled_at = NULL, scheduled_end_at = NULL,
               reminder_24h_sent = 0, reminder_1h_sent = 0, updated_at = datetime('now')
           WHERE id = ?`,
        )
        .bind(target.id)
        .run();
    }
    const session = target ? await getWebinarSessionById(db, target.id) : await currentWebinarSession(db);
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

  let targetId = target?.id || 0;
  if (target) {
    // Setting a fresh date on a cancelled session (by explicit id) revives it.
    await db
      .prepare(
        `UPDATE webinar_sessions
         SET scheduled_at = ?, scheduled_end_at = ?,
             title = CASE WHEN ? = '' THEN title ELSE ? END,
             reminder_24h_sent = 0, reminder_1h_sent = 0, max_registrants = ?,
             is_paid = ?, price_cents = ?, currency = ?, price_display = ?,
             cancelled_at = NULL,
             updated_at = datetime('now')
         WHERE id = ?`,
      )
      .bind(startText, endText, cleanTitle, cleanTitle, maxCap, isPaidInt, priceCents, currency, priceDisplay, target.id)
      .run();
  } else {
    const inserted = await db
      .prepare(
        `INSERT INTO webinar_sessions
           (title, status, host_email, scheduled_at, scheduled_end_at, reminder_24h_sent, reminder_1h_sent, max_registrants, is_paid, price_cents, currency, price_display)
         VALUES (?, 'scheduled', NULL, ?, ?, 0, 0, ?, ?, ?, ?, ?)`,
      )
      .bind(cleanTitle || "OCATECH live webinar", startText, endText, maxCap, isPaidInt, priceCents, currency, priceDisplay)
      .run();
    targetId = Number(inserted?.meta?.last_row_id || 0);
  }

  const session = targetId
    ? await getWebinarSessionById(db, targetId)
    : await currentWebinarSession(db);
  if (isPaid) {
    console.log("WEBINAR: paid session scheduled", {
      sessionId: session?.id,
      title: session?.title,
      priceCents,
      currency,
      priceDisplay,
    });
  }
  return {
    ok: true,
    session: session
      ? {
          ...session,
          is_paid: session.is_paid ?? isPaidInt,
          price_cents: session.price_cents ?? priceCents,
          currency: session.currency ?? currency,
          price_display: session.price_display ?? priceDisplay,
        }
      : null,
  };
}

/**
 * Build a downloadable calendar file for a scheduled session.
 * Returns null when the session has no start time.
 */
export function buildWebinarIcs(session, { origin = "https://ict.ocatech.workers.dev", joinUrl = "", note = "" } = {}) {
  if (!session || !session.scheduled_at) return null;
  const start = parseSqlUtc(session.scheduled_at);
  if (!start) return null;
  const end = parseSqlUtc(session.scheduled_end_at)
    || new Date(start.getTime() + WEBINAR_DEFAULT_DURATION_MINUTES * 60 * 1000);

  const stamp = (date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const title = session.title || "OCATECH live webinar";
  const base = String(origin).replace(/\/+$/, "");
  const page = joinUrl || `${base}/webinar/`;
  const description = note
    || `Verify your email with a 6-digit code at ${page}. Once verified, open ${page} when the host starts the class.`;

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

/**
 * Cancel a scheduled session so it never runs. Only the host may do this, and
 * only before the class goes live (a live class is ended, not cancelled).
 * Returns `{ ok, reason, session }`; reason is "live" | "not-scheduled" |
 * "already" when nothing was cancelled.
 */
export async function cancelWebinarSession(db, sessionId = null) {
  const requestedId = Number(sessionId || 0);
  let target = null;
  if (Number.isSafeInteger(requestedId) && requestedId > 0) {
    target = await getWebinarSessionById(db, requestedId);
  } else {
    target = await currentWebinarSession(db);
  }
  if (!target) return { ok: false, reason: "not-scheduled", session: null };
  if (target.status === "live") return { ok: false, reason: "live", session: target };
  if (target.status !== "scheduled") return { ok: false, reason: "not-scheduled", session: target };
  if (target.cancelled_at) return { ok: false, reason: "already", session: target };
  await db
    .prepare(
      `UPDATE webinar_sessions
       SET cancelled_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`,
    )
    .bind(target.id)
    .run();
  return { ok: true, reason: "cancelled", session: await getWebinarSessionById(db, target.id) };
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
  if (session.cancelled_at) return "cancelled";
  return session.status === "live" || session.status === "ended" ? session.status : "scheduled";
}

export { jsonResponse };
