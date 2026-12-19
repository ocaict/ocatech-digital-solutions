// POST /api/instructor/class/schedule — The host sets the next webinar time.
// Only the configured host email may schedule. Sending an empty `scheduledAt`
// clears the schedule instead.

import { verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import {
  WEBINAR_DEFAULT_DURATION_MINUTES,
  WEBINAR_MAX_DURATION_MINUTES,
  WEBINAR_MIN_DURATION_MINUTES,
  isWebinarHost,
  scheduleWebinarSession,
  webinarHostEmail,
} from "../../../lib/webinar.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse({ ok: false, message: "Sign in as the webinar host to schedule the class." }, 401);
  }

  if (!isWebinarHost(env, session)) {
    const message = session.email
      ? "Only the configured webinar host can schedule the class."
      : `Sign in with ${webinarHostEmail(env)} to schedule the class.`;
    return jsonResponse({ ok: false, message }, 403);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const rawStart = String(body.scheduledAt || "").trim();
  const title = String(body.title || "").trim().slice(0, 120);
  const duration = Number(body.durationMinutes);
  const isPaid = body.isPaid === true || body.isPaid === 1 || body.isPaid === "1";
  const priceCents = Number.isFinite(Number(body.priceCents)) ? Math.max(0, Math.round(Number(body.priceCents))) : 0;
  const currency = String(body.currency || "NGN").trim().toUpperCase().slice(0, 8) || "NGN";
  const sessionId = Number(body.sessionId || 0) > 0 ? Number(body.sessionId) : null;
  const createNew = body.createNew === true || body.createNew === 1 || body.createNew === "1";

  if (isPaid && priceCents <= 0) {
    return jsonResponse({ ok: false, message: "Enter a price greater than zero for a paid webinar." }, 400);
  }

  // An empty start clears the date on the chosen (or next) scheduled webinar.
  if (!rawStart) {
    try {
      const cleared = await scheduleWebinarSession(env.DB, { sessionId, scheduledAt: null });
      if (!cleared.ok) {
        if (cleared.reason === "not-scheduled") {
          return jsonResponse({ ok: false, message: "That webinar is not scheduled." }, 404);
        }
        return jsonResponse({ ok: false, message: "End the live webinar before changing the schedule." }, 409);
      }
      return jsonResponse({
        ok: true,
        message: "Schedule cleared.",
        sessionId: cleared.session?.id || null,
        scheduledAt: null,
        scheduledEndAt: null,
      });
    } catch (error) {
      console.error("webinar schedule clear failed:", error);
      return jsonResponse({ ok: false, message: "Scheduling is unavailable right now. Please try again later." }, 503);
    }
  }

  const start = new Date(rawStart);
  if (Number.isNaN(start.getTime())) {
    return jsonResponse({ ok: false, message: "Choose a valid date and time." }, 400);
  }
  if (start.getTime() < Date.now() - 60 * 1000) {
    return jsonResponse({ ok: false, message: "Choose a time in the future." }, 400);
  }

  const minutes = Number.isFinite(duration)
    ? Math.min(WEBINAR_MAX_DURATION_MINUTES, Math.max(WEBINAR_MIN_DURATION_MINUTES, Math.round(duration)))
    : WEBINAR_DEFAULT_DURATION_MINUTES;

  const result = await scheduleWebinarSession(env.DB, {
    sessionId,
    createNew,
    title,
    scheduledAt: start,
    durationMinutes: minutes,
    maxRegistrants: body.maxRegistrants,
    isPaid,
    priceCents,
    currency,
  }).catch((error) => {
    console.error("webinar schedule failed:", error);
    return { ok: false, reason: "unavailable" };
  });

  if (!result.ok) {
    if (result.reason === "live") {
      return jsonResponse({ ok: false, message: "End the live webinar before scheduling the next one." }, 409);
    }
    if (result.reason === "unavailable") {
      return jsonResponse({ ok: false, message: "Scheduling is unavailable right now. Please try again later." }, 503);
    }
    if (result.reason === "not-scheduled") {
      return jsonResponse({ ok: false, message: "That webinar is not scheduled." }, 404);
    }
    return jsonResponse({ ok: false, message: "Choose a valid date and time." }, 400);
  }

  return jsonResponse({
    ok: true,
    message: createNew ? "New webinar scheduled." : "Schedule saved.",
    sessionId: result.session?.id || null,
    scheduledAt: result.session?.scheduled_at || null,
    scheduledEndAt: result.session?.scheduled_end_at || null,
    title: result.session?.title || "",
    maxRegistrants: result.session?.max_registrants,
  });
}
