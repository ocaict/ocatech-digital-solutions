// POST /api/instructor/class/public-session — Choose the webinar shown on the public page.
// Host only. Send sessionId 0 (or leave it out) to return to the automatic order
// (the earliest scheduled webinar). A live webinar always shows first.

import { verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import {
  getWebinarSessionById,
  isWebinarHost,
  savePublicWebinarSessionId,
  webinarHostEmail,
} from "../../../lib/webinar.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse({ ok: false, message: "Sign in as the webinar host to change the public page." }, 401);
  }

  if (!isWebinarHost(env, session)) {
    const message = session.email
      ? "Only the configured webinar host can change the public page."
      : `Sign in with ${webinarHostEmail(env)} to change the public page.`;
    return jsonResponse({ ok: false, message }, 403);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const sessionId = Number(body.sessionId || 0);

  try {
    if (sessionId > 0) {
      const target = await getWebinarSessionById(env.DB, sessionId);
      if (!target || (target.status !== "scheduled" && target.status !== "live")) {
        return jsonResponse({ ok: false, message: "That webinar is not scheduled." }, 404);
      }
      if (target.status === "scheduled" && !target.scheduled_at) {
        return jsonResponse(
          { ok: false, message: "Set a date and time for this webinar before showing it on the public page." },
          400,
        );
      }
      await savePublicWebinarSessionId(env.DB, target.id);
      return jsonResponse({
        ok: true,
        message: target.status === "live"
          ? "Live webinars always show first. The public page will show this webinar after it ends."
          : "Public page updated. Visitors now see the selected webinar.",
        publicSessionId: target.id,
      });
    }

    await savePublicWebinarSessionId(env.DB, 0);
    return jsonResponse({
      ok: true,
      message: "Public page shows the next scheduled webinar automatically.",
      publicSessionId: null,
    });
  } catch (error) {
    console.error("webinar public session failed:", error);
    return jsonResponse({ ok: false, message: "Could not save the public webinar choice. Please try again." }, 500);
  }
}
