// GET /api/webinar/status — Public webinar status.
// Returns no personal data, so the announcement page can show live/scheduled/ended.

import { jsonResponse } from "../../lib/seminar-verify.js";
import { currentWebinarSession, jaasReady, publicSessionStatus } from "../../lib/webinar.js";

export async function onRequestGet(context) {
  const { env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Webinar status is unavailable." }, 503);
  }

  try {
    const session = await currentWebinarSession(env.DB);
    const status = publicSessionStatus(session);

    return jsonResponse({
      ok: true,
      status,
      title: session?.title || "",
      scheduledAt: status === "scheduled" ? session?.scheduled_at || null : null,
      scheduledEndAt: status === "scheduled" ? session?.scheduled_end_at || null : null,
      startedAt: status === "live" ? session.started_at : null,
      endedAt: status === "ended" ? session.ended_at : null,
      configured: jaasReady(env),
    });
  } catch (error) {
    console.error("webinar status failed:", error);
    return jsonResponse({ ok: false, message: "Webinar status is unavailable." }, 500);
  }
}
