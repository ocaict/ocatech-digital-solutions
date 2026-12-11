// POST /api/instructor/class/end — The webinar host ends the live session.
// Only the signed-in host email may end the class.

import { verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import { endWebinarSession, isWebinarHost, webinarHostEmail } from "../../../lib/webinar.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse({ ok: false, message: "Sign in as the webinar host to end the class." }, 401);
  }

  if (!isWebinarHost(env, session)) {
    const message = session.email
      ? "Only the configured webinar host can end the class."
      : `Sign in with ${webinarHostEmail(env)} to end the class.`;
    return jsonResponse({ ok: false, message }, 403);
  }

  try {
    const ended = await endWebinarSession(env.DB);

    // Keep the legacy single-row status in step for older pages and links.
    try {
      await env.DB.prepare(
        `UPDATE class_status SET status = 'ended', ended_at = datetime('now'), updated_at = datetime('now') WHERE id = 1`,
      ).run();
    } catch {}

    return jsonResponse({
      ok: true,
      message: "Webinar ended.",
      status: "ended",
      sessionId: ended?.id || null,
      endedAt: ended?.ended_at || null,
    });
  } catch (error) {
    console.error("webinar end failed:", error);
    return jsonResponse({ ok: false, message: "Failed to end the webinar." }, 500);
  }
}
