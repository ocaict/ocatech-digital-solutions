// POST /api/webinar/join — Exchange a personal join token for a participant seat.
// Body: { token }
//
// The emailed token is long-lived and stored only as a SHA-256 hash. When a
// session is live this endpoint mints a short-lived JAAS participant JWT, so the
// email link itself never carries a meeting credential.

import { importPrivateKey, signRs256Jwt } from "../jaas/token.js";
import { hashIp, jsonResponse, overDailyLimit } from "../../lib/seminar-verify.js";
import {
  WEBINAR_TOKEN_TTL_SECONDS,
  currentWebinarSession,
  jaasConfig,
  jaasReady,
  sha256Hex,
} from "../../lib/webinar.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "The webinar room is unavailable right now." }, 503);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const rawToken = String(body.token || "").trim();
  if (!rawToken || rawToken.length > 100) {
    return jsonResponse(
      { ok: false, message: "This join link is not valid. Please register again." },
      400,
    );
  }

  const ipHash = await hashIp(request, env.IP_SALT || "local");
  let limited = false;
  try {
    limited = await overDailyLimit(env, ipHash, "webinar_join", 60);
  } catch {}
  if (limited) {
    return jsonResponse({ ok: false, message: "Too many attempts today. Please try again tomorrow." }, 429);
  }

  const tokenHash = await sha256Hex(rawToken);

  let registration;
  try {
    registration = await env.DB.prepare(
      "SELECT id, email, name FROM webinar_registrations WHERE token_hash = ? AND revoked_at IS NULL",
    )
      .bind(tokenHash)
      .first();
  } catch (error) {
    console.error("webinar join lookup failed:", error);
    return jsonResponse({ ok: false, message: "The webinar room is unavailable right now." }, 500);
  }

  if (!registration) {
    return jsonResponse(
      { ok: false, message: "This join link is not valid or has been replaced. Please register again." },
      400,
    );
  }

  const session = await currentWebinarSession(env.DB).catch(() => null);

  if (!session || session.status === "scheduled") {
    return jsonResponse({
      ok: true,
      status: "scheduled",
      name: registration.name,
      title: session?.title || "OCATECH live webinar",
      startedAt: null,
    });
  }

  if (session.status === "ended") {
    return jsonResponse({
      ok: true,
      status: "ended",
      name: registration.name,
      title: session.title,
      endedAt: session.ended_at,
    });
  }

  if (!jaasReady(env)) {
    return jsonResponse(
      { ok: false, message: "The live room is not configured yet. Please contact us on WhatsApp." },
      503,
    );
  }

  try {
    const config = jaasConfig(env);
    const issuedAt = Math.floor(Date.now() / 1000);
    const payload = {
      context: {
        user: {
          name: registration.name,
          email: registration.email,
          role: "participant",
        },
      },
      aud: config.appId,
      iss: config.appId,
      sub: config.appId,
      room: config.room,
      iat: issuedAt,
      exp: issuedAt + WEBINAR_TOKEN_TTL_SECONDS,
    };

    const token = await signRs256Jwt(
      { alg: "RS256", typ: "JWT" },
      payload,
      await importPrivateKey(config.privateKey),
    );

    // Attendance is recorded separately from the student portal on purpose.
    try {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO webinar_attendance (session_id, registration_id, email, name)
         VALUES (?, ?, ?, ?)`,
      )
        .bind(session.id, registration.id, registration.email, registration.name)
        .run();
      await env.DB.prepare(
        "UPDATE webinar_registrations SET last_joined_at = datetime('now') WHERE id = ?",
      )
        .bind(registration.id)
        .run();
    } catch (attendanceError) {
      console.error("webinar attendance failed:", attendanceError);
      // Attendance is useful but must never block joining.
    }

    return jsonResponse({
      ok: true,
      status: "live",
      token,
      domain: config.domain,
      room: config.room,
      name: registration.name,
      title: session.title,
      sessionId: session.id,
      expiresIn: WEBINAR_TOKEN_TTL_SECONDS,
    });
  } catch (error) {
    console.error("webinar join failed:", error);
    return jsonResponse({ ok: false, message: "Could not open the room. Please try again." }, 500);
  }
}
