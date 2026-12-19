// GET /api/webinar/status — Public webinar status.
// Returns no personal data, so the announcement page can show live/scheduled/ended.

import { jsonResponse } from "../../lib/seminar-verify.js";
import {
  currentWebinarSession,
  formatWebinarPrice,
  isPaidWebinarSession,
  jaasReady,
  publicSessionStatus,
  registrationPaidForSession,
  resolveWebinarCookie,
} from "../../lib/webinar.js";

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Webinar status is unavailable." }, 503);
  }

  try {
    const session = await currentWebinarSession(env.DB);
    const status = publicSessionStatus(session);
    const attendee = await resolveWebinarCookie(env.DB, request);
    const maxRegistrants = Math.max(0, Number(session?.max_registrants || 0));
    let activeCount = 0;
    if (maxRegistrants > 0) {
      try {
        const count = await env.DB.prepare(
          "SELECT COUNT(*) AS n FROM webinar_registrations WHERE revoked_at IS NULL",
        ).first();
        activeCount = Number(count?.n || 0);
      } catch {}
    }

    const payload = {
      ok: true,
      status,
      title: session?.title || "",
      scheduledAt: status === "scheduled" ? session?.scheduled_at || null : null,
      scheduledEndAt: status === "scheduled" ? session?.scheduled_end_at || null : null,
      startedAt: status === "live" ? session.started_at : null,
      endedAt: status === "ended" ? session.ended_at : null,
      maxRegistrants,
      spotsRemaining: maxRegistrants > 0 ? Math.max(0, maxRegistrants - activeCount) : null,
      isFull: maxRegistrants > 0 && activeCount >= maxRegistrants,
      verified: Boolean(attendee),
      configured: jaasReady(env),
      isPaid: isPaidWebinarSession(session),
      priceCents: Math.max(0, Math.round(Number(session?.price_cents || 0))),
      currency: session?.currency || "NGN",
      priceDisplay: formatWebinarPrice(session?.price_cents, session?.currency),
      paymentRequired: Boolean(attendee && isPaidWebinarSession(session) && !registrationPaidForSession(attendee, session)),
    };
    if (attendee) {
      payload.signedInEmail = attendee.email;
    }

    return jsonResponse(payload);
  } catch (error) {
    console.error("webinar status failed:", error);
    return jsonResponse({ ok: false, message: "Webinar status is unavailable." }, 500);
  }
}
