// POST /api/instructor/class/cancel — The webinar host cancels a scheduled
// session so it never runs. Attendees see a cancellation notice instead of a
// mysterious "no webinar". Only the signed-in host may cancel, and only
// before the class goes live.

import { verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import {
  cancelWebinarSession,
  isWebinarHost,
  webinarHostEmail,
} from "../../../lib/webinar.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse({ ok: false, message: "Sign in as the webinar host to cancel a session." }, 401);
  }

  if (!isWebinarHost(env, session)) {
    const message = session.email
      ? "Only the configured webinar host can cancel a session."
      : `Sign in with ${webinarHostEmail(env)} to cancel a session.`;
    return jsonResponse({ ok: false, message }, 403);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  try {
    const result = await cancelWebinarSession(env.DB, Number(body.sessionId || 0) || null);
    if (!result.ok) {
      if (result.reason === "live") {
        return jsonResponse({
          ok: false,
          message: "This webinar is live. End it first if you want to stop the class.",
        }, 409);
      }
      if (result.reason === "already") {
        return jsonResponse({
          ok: false,
          message: "This session is already cancelled.",
        }, 409);
      }
      return jsonResponse({
        ok: false,
        message: "There is no scheduled session to cancel.",
      }, 404);
    }

    console.log("WEBINAR: session cancelled", { sessionId: result.session?.id });
    return jsonResponse({
      ok: true,
      message: "Session cancelled. Attendees will see the cancellation on the webinar page.",
      status: "cancelled",
      sessionId: result.session?.id || null,
      cancelledAt: result.session?.cancelled_at || null,
    });
  } catch (error) {
    console.error("webinar cancel failed:", error);
    return jsonResponse({ ok: false, message: "Failed to cancel the session." }, 500);
  }
}