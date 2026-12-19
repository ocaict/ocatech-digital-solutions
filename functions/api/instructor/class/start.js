// POST /api/instructor/class/start — The webinar host starts a live session.
// Only the signed-in host email may start the class. Works on any day.

import { verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import {
  isWebinarHost,
  jaasMissing,
  jaasReady,
  mintWebinarJwt,
  startWebinarSession,
  webinarHostEmail,
} from "../../../lib/webinar.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse({ ok: false, message: "Sign in as the webinar host to start the class." }, 401);
  }

  if (!isWebinarHost(env, session)) {
    const message = session.email
      ? "Only the configured webinar host can start the class."
      : `Sign in with ${webinarHostEmail(env)} to start the class. The shared password cannot host a webinar.`;
    return jsonResponse({ ok: false, message }, 403);
  }

  if (!jaasReady(env)) {
    return jsonResponse(
      { ok: false, message: `The live room is not configured yet. Missing: ${jaasMissing(env).join(", ")}.` },
      503,
    );
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const title = String(body.title || "").trim().slice(0, 120);

  try {
    // Sign first: if the key is unusable, do not mark the webinar live and leave
    // the public page showing a session nobody can host.
    const seat = await mintWebinarJwt(env, {
      name: session.name || session.email,
      email: session.email,
      role: "moderator",
    });

    const live = await startWebinarSession(env.DB, {
      hostEmail: webinarHostEmail(env),
      title,
    });

    if (!live.ok && live.reason === "unpaid") {
      return jsonResponse({
        ok: false,
        reason: "unpaid",
        unpaidCount: live.unpaidCount || 0,
        message: live.message || "Cannot start: some registrants have not paid.",
      }, 403);
    }

    const origin = new URL(request.url).origin;

    return jsonResponse({
      ok: true,
      message: "Webinar is live.",
      status: "live",
      token: seat.token,
      domain: seat.domain,
      room: seat.room,
      role: seat.role,
      title: live?.title || title || "OCATECH live webinar",
      sessionId: live?.id || null,
      startedAt: live?.started_at || null,
      expiresIn: seat.expiresIn,
      joinUrl: `${origin}/webinar/`,
    });
  } catch (error) {
    console.error("webinar start failed:", error);
    return jsonResponse({ ok: false, message: "Failed to start the webinar." }, 500);
  }
}
