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
  getWebinarBooking,
  isPaidWebinarSession,
  parseSqlUtc,
  jaasMissing,
  jaasReady,
  mintWebinarJwt,
  registrationPaidForSession,
  resolveWebinarIdentity,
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
        "SELECT id, email, name FROM webinar_registrations WHERE token_hash = ? AND revoked_at IS NULL",
      )
        .bind(tokenHash)
        .first();
    } catch (error) {
      console.error("webinar join lookup failed:", error);
      return jsonResponse({ ok: false, message: "The webinar room is unavailable right now." }, 500);
    }
  }
  if (!registration) {
    const identity = await resolveWebinarIdentity(env.DB, request, env);
    registration = identity.attendee;
  }

  if (!registration) {
    return jsonResponse(
      { ok: false, message: "Sign in to your account or verify your email to enter the webinar room." },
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
      // A booking only covers the session it was made for.
      note: "This session has ended. Register for the next OCATECH webinar on the webinar page.",
    });
  }

  // A cancelled session will not run. Say so plainly instead of pretending
  // the room is merely closed.
  if (session && session.cancelled_at) {
    return jsonResponse({
      ok: true,
      status: "cancelled",
      name: registration.name,
      title: session.title,
      cancelledAt: session.cancelled_at,
      note: "This session was cancelled. Check the webinar page for the next OCATECH class, or message us on WhatsApp.",
    });
  }

  // Every join needs a booking for this session. A paid booking also needs
  // payment. The server always decides; the browser never does.
  const booking = session
    ? await getWebinarBooking(env.DB, session.id, registration.id).catch(() => null)
    : null;
  const activeBooking = booking && !booking.cancelled_at ? booking : null;
  // A waitlist place is not a seat: no room until a seat is freed and they
  // are promoted.
  if (activeBooking && activeBooking.waitlisted_at) {
    return jsonResponse({
      ok: false,
      status: "waitlisted",
      message: "You are on the waitlist for this webinar. We will email you if a seat opens up, and you can join as soon as it does.",
    }, 403);
  }
  const bookable = Boolean(
    session
    && (session.status === "live" || (session.status === "scheduled" && session.scheduled_at)),
  );
  const paidActive = Boolean(bookable && isPaidWebinarSession(session));
  if (bookable && paidActive) {
    if (!activeBooking) {
      return jsonResponse({
        ok: false,
        status: "not_booked",
        message: "Register for this webinar first, then pay for your seat.",
      }, 403);
    }
    if (!registrationPaidForSession(activeBooking, session)) {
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
  } else if (bookable && (!activeBooking || !activeBooking.verified_at)) {
    return jsonResponse({
      ok: false,
      status: "not_booked",
      message: "Register for this webinar first to enter the room.",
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
