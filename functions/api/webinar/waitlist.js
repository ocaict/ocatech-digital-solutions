// POST /api/webinar/waitlist — A verified visitor joins the waitlist for a
// full webinar. The browser cookie must already exist (verified email). If the
// room is not actually full, this books a seat instead, so the button is safe
// to press in every state. Idempotent: pressing twice keeps one place.

import { jsonResponse } from "../../lib/seminar-verify.js";
import {
  bookingHoldsSeat,
  bookVerifiedAttendee,
  currentWebinarSession,
  getWaitlistPosition,
  getWebinarBooking,
  getWebinarSessionById,
  joinWebinarWaitlist,
  resolveWebinarIdentity,
  sessionIsBookable,
} from "../../lib/webinar.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "The waitlist is unavailable right now." }, 503);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const attendee = await resolveVerifiedAttendee(env, request);
  if (!attendee) {
    return jsonResponse(
      { ok: false, message: "Sign in or verify your email before you join the waitlist." },
      403,
    );
  }

  const requestedId = Number(body.sessionId || 0);
  let session = null;
  if (Number.isSafeInteger(requestedId) && requestedId > 0) {
    session = await getWebinarSessionById(env.DB, requestedId).catch(() => null);
  } else {
    session = await currentWebinarSession(env.DB).catch(() => null);
  }

  if (!sessionIsBookable(session)) {
    return jsonResponse({ ok: false, message: "No webinar is open for the waitlist right now." }, 400);
  }

  const existing = await getWebinarBooking(env.DB, session.id, attendee.id).catch(() => null);

  // Already on the waitlist: return the current place (idempotent).
  if (existing && !existing.cancelled_at && existing.waitlisted_at) {
    return jsonResponse({
      ok: true,
      booked: false,
      waitlisted: true,
      already: true,
      sessionId: session.id,
      title: session.title || "",
      position: Number(await getWaitlistPosition(env.DB, session, attendee.id)) || null,
      message: "You are already on the waitlist for this webinar.",
    });
  }

  // Already holds a real seat (verified for free sessions, paid for paid
  // sessions): nothing to do. A verified-but-unpaid reservation in a paid
  // session is not a seat yet, so it falls through to the waitlist below.
  if (existing && !existing.cancelled_at && bookingHoldsSeat(existing, session)) {
    return jsonResponse({
      ok: true,
      booked: true,
      waitlisted: false,
      already: true,
      sessionId: session.id,
      title: session.title || "",
      message: "You already have a seat for this webinar.",
    });
  }

  // A seat may have freed up since the page loaded. Booking is attempted
  // first (it is capacity-checked atomically and lifts a waitlist place);
  // only a genuinely full room lands on the waitlist.
  const seat = await bookVerifiedAttendee(env.DB, attendee, session);
  if (seat.ok) {
    const fresh = await getWebinarBooking(env.DB, session.id, attendee.id).catch(() => null);
    if (!fresh || bookingHoldsSeat(fresh, session)) {
      return jsonResponse({
        ok: true,
        booked: true,
        waitlisted: false,
        already: Boolean(seat.alreadyBooked),
        sessionId: session.id,
        title: session.title || "",
        message: existing?.waitlisted_at
          ? "A seat opened up — you are off the waitlist and your seat is confirmed."
          : "There was space after all — your seat is confirmed.",
      });
    }
    // Paid session: the booking is confirmed but unpaid and the room is full
    // of paid seats. Fall through to the waitlist so a refund can reach them.
  } else if (seat.reason !== "full") {
    return jsonResponse({ ok: false, message: "Could not save your place. Please try again." }, 500);
  }

  const result = await joinWebinarWaitlist(env.DB, attendee, session);
  if (!result.ok) {
    return jsonResponse({ ok: false, message: "Could not save your place. Please try again." }, 500);
  }

  return jsonResponse({
    ok: true,
    booked: false,
    waitlisted: true,
    already: Boolean(result.already),
    sessionId: session.id,
    title: session.title || "",
    position: Number(result.position || 0) || null,
    message: result.already
      ? "You are already on the waitlist for this webinar."
      : "You are on the waitlist. We will email you if a seat opens up.",
  });
}

// The waitlist needs a verified identity, so unlike booking it refuses a
// cookie whose registration has not completed email verification.
async function resolveVerifiedAttendee(env, request) {
  const { attendee } = await resolveWebinarIdentity(env.DB, request, env)
    .catch(() => ({ attendee: null }));
  if (!attendee || !attendee.verified_at) return null;
  return attendee;
}