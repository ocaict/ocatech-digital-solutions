// POST /api/webinar/join — Exchange a personal join token for a participant seat.
// Body: { token }
//
// The emailed token is long-lived and stored only as a SHA-256 hash. When a
// session is live this endpoint mints a short-lived JAAS participant JWT, so the
// email link itself never carries a meeting credential.

import { hashIp, jsonResponse, overDailyLimit } from "../../lib/seminar-verify.js";
import {
  currentWebinarSession,
  formatWebinarPrice,
  formatWebinarWhen,
  isPaidWebinarSession,
  parseSqlUtc,
  jaasMissing,
  jaasReady,
  mintWebinarJwt,
  registrationPaidForSession,
  resolveWebinarCookie,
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
  if (rawToken.length > 100) {
    return jsonResponse(
      { ok: false, message: "This join link is not valid. Please verify your email again." },
      400,
    );
  }

  const ipHash = await hashIp(request, env.IP_SALT || "local");
  let limited = false;
  try {
    limited = await overDailyLimit(env, ipHash, "webinar_join", 120);
  } catch {}
  if (limited) {
    return jsonResponse({ ok: false, message: "Too many attempts today. Please try again tomorrow." }, 429);
  }

  let registration = null;
  if (rawToken) {
    const tokenHash = await sha256Hex(rawToken);
    try {
      registration = await env.DB.prepare(
        "SELECT id, email, name, is_paid, webinar_session_id FROM webinar_registrations WHERE token_hash = ? AND revoked_at IS NULL",
      )
        .bind(tokenHash)
        .first();
    } catch (error) {
      console.error("webinar join lookup failed:", error);
      return jsonResponse({ ok: false, message: "The webinar room is unavailable right now." }, 500);
    }
  } else {
    registration = await resolveWebinarCookie(env.DB, request);
  }

  if (!registration) {
    return jsonResponse(
      { ok: false, message: "Verify your email to enter the webinar room." },
      400,
    );
  }

  const session = await currentWebinarSession(env.DB).catch(() => null);

  // An ended class never asks for payment; it just says the class ended.
  if (session && session.status === "ended") {
    return jsonResponse({
      ok: true,
      status: "ended",
      name: registration.name,
      title: session.title,
      endedAt: session.ended_at,
      // NOTE: this session ended, but the same link works for the next scheduled session
      note: "This session has ended. The same link works for the next OCATECH webinar.",
    });
  }

  // A paid seat is checked on the server, on every join attempt. The browser
  // never decides who has paid, so hiding a button cannot bypass this. A paid
  // setting with no scheduled date is not an active session.
  const paidActive = Boolean(
    session
    && isPaidWebinarSession(session)
    && (session.status === "live" || (session.status === "scheduled" && session.scheduled_at)),
  );
  if (paidActive && !registrationPaidForSession(registration, session)) {
    console.log("WEBINAR: join blocked - payment required", {
      registrationId: registration.id,
      email: registration.email,
      sessionId: session.id,
      priceCents: session.price_cents,
    });
    return jsonResponse({
      ok: false,
      status: "payment_required",
      priceDisplay: formatWebinarPrice(session.price_cents, session.currency),
      message: `This is a paid webinar (${formatWebinarPrice(session.price_cents, session.currency)}). Open the webinar page to pay online with Paystack or by bank transfer, then try again.`,
    }, 403);
  }

  if (!session || session.status === "scheduled") {
    const start = session ? (session.scheduled_at ? parseSqlUtc(session.scheduled_at) : null) : null;
    const when = start ? formatWebinarWhen(start) : "Starts soon";
    const action = "Join when live";

    return jsonResponse({
      ok: true,
      status: "scheduled",
      name: registration.name,
      title: session?.title || "OCATECH live webinar",
      hasScheduledSession: Boolean(session?.scheduled_at),
      scheduledAt: session?.scheduled_at || null,
      when: when,
      action: action,
    });
  }

  if (!jaasReady(env)) {
    return jsonResponse(
      {
        ok: false,
        message:
          "The live room is not configured yet. Please contact us on WhatsApp and we will help you join.",
      },
      503,
    );
  }

  try {
    const seat = await mintWebinarJwt(env, {
      name: registration.name,
      email: registration.email,
      role: "participant",
    });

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
      token: seat.token,
      domain: seat.domain,
      room: seat.room,
      name: registration.name,
      title: session.title,
      sessionId: session.id,
      expiresIn: seat.expiresIn,
    });
  } catch (error) {
    console.error("webinar join failed:", error);
    return jsonResponse({ ok: false, message: "Could not open the room. Please try again." }, 500);
  }
}
