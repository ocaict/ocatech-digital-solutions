// Shared helpers for the public webinar flow.
//
// A webinar is open to anyone: a visitor registers an email, receives a personal
// join link, and the link works as long as the registration is not revoked.
// Only the configured host email can start or end a session.

import { importPrivateKey, signRs256Jwt } from "./jaas-jwt.js";
import { jsonResponse } from "./seminar-verify.js";

// The owner's host address. Override with the WEBINAR_HOST_EMAIL secret/variable.
export const DEFAULT_HOST_EMAIL = "ocatechskill@gmail.com";

// Long enough for a full class, short enough that a leaked token expires.
export const WEBINAR_TOKEN_TTL_SECONDS = 4 * 60 * 60;

export function webinarHostEmail(env = {}) {
  return String(env.WEBINAR_HOST_EMAIL || DEFAULT_HOST_EMAIL).trim().toLowerCase();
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

/** The most recent session. `scheduled` means "no session has started yet". */
export async function currentWebinarSession(db) {
  return db
    .prepare(
      "SELECT id, title, status, host_email, started_at, ended_at, created_at, updated_at FROM webinar_sessions ORDER BY id DESC LIMIT 1",
    )
    .first();
}

/**
 * Mark a session live. Reuses an already-live session, promotes a scheduled one,
 * and creates a fresh session after an ended one. The host can start any day.
 */
export async function startWebinarSession(db, { hostEmail, title = "" } = {}) {
  const current = await currentWebinarSession(db);
  const cleanTitle = String(title || "").trim().slice(0, 120);

  if (current && current.status === "live") return current;

  if (current && current.status === "scheduled") {
    await db
      .prepare(
        `UPDATE webinar_sessions
         SET status = 'live', host_email = ?, started_at = datetime('now'), ended_at = NULL,
             title = CASE WHEN ? = '' THEN title ELSE ? END,
             updated_at = datetime('now')
         WHERE id = ?`,
      )
      .bind(hostEmail || null, cleanTitle, cleanTitle, current.id)
      .run();
    return currentWebinarSession(db);
  }

  await db
    .prepare(
      `INSERT INTO webinar_sessions (title, status, host_email, started_at)
       VALUES (?, 'live', ?, datetime('now'))`,
    )
    .bind(cleanTitle || "OCATECH live webinar", hostEmail || null)
    .run();
  return currentWebinarSession(db);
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

export function publicSessionStatus(session) {
  if (!session) return "scheduled";
  return session.status === "live" || session.status === "ended" ? session.status : "scheduled";
}

export { jsonResponse };
