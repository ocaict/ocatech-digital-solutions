// POST /api/webinar/book — A verified visitor books a seat for one webinar.
// The browser cookie (or verified identity) must already exist. Each webinar
// needs its own booking, free or paid.

import { jsonResponse } from "../../lib/seminar-verify.js";
import {
  bookVerifiedAttendee,
  currentWebinarSession,
  getWebinarSessionById,
  isPaidWebinarSession,
  resolveWebinarIdentity,
  sessionIsBookable,
} from "../../lib/webinar.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Registration is unavailable right now." }, 503);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const { attendee } = await resolveWebinarIdentity(env.DB, request, env);
  if (!attendee) {
    return jsonResponse(
      { ok: false, message: "Sign in to your account or verify your email before you book this webinar." },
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
    return jsonResponse({ ok: false, message: "No webinar is open for registration right now." }, 400);
  }

  const result = await bookVerifiedAttendee(env.DB, attendee, session);
  if (!result.ok) {
    if (result.reason === "full") {
      const max = Math.max(0, Math.floor(Number(session.max_registrants || 0)));
      return jsonResponse(
        {
          ok: false,
          status: "full",
          message: `This webinar has reached the maximum of ${max} registrations.`,
        },
        400,
      );
    }
    return jsonResponse({ ok: false, message: "Could not save your registration. Please try again." }, 500);
  }

  return jsonResponse({
    ok: true,
    booked: true,
    alreadyBooked: Boolean(result.alreadyBooked),
    sessionId: session.id,
    title: session.title || "",
    scheduledAt: session.status === "scheduled" ? session.scheduled_at || null : null,
    scheduledEndAt: session.status === "scheduled" ? session.scheduled_end_at || null : null,
    isPaid: isPaidWebinarSession(session),
  });
}
