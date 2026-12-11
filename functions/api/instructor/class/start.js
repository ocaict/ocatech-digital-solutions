// POST /api/instructor/class/start — The webinar host starts a live session.
// Only the signed-in host email may start the class. Works on any day.

import { verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import { importPrivateKey, signRs256Jwt } from "../../jaas/token.js";
import {
  WEBINAR_TOKEN_TTL_SECONDS,
  isWebinarHost,
  jaasConfig,
  jaasReady,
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
      { ok: false, message: "The live room is not configured yet. Add the JAAS secrets first." },
      503,
    );
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const title = String(body.title || "").trim().slice(0, 120);

  try {
    const config = jaasConfig(env);
    const issuedAt = Math.floor(Date.now() / 1000);
    const payload = {
      context: {
        user: {
          name: session.name || session.email,
          email: session.email,
          role: "moderator",
        },
      },
      aud: config.appId,
      iss: config.appId,
      sub: config.appId,
      room: config.room,
      iat: issuedAt,
      exp: issuedAt + WEBINAR_TOKEN_TTL_SECONDS,
    };

    // Sign first: if the private key is unusable, do not mark the webinar live
    // and leave the public page showing a session nobody can host.
    const token = await signRs256Jwt(
      { alg: "RS256", typ: "JWT" },
      payload,
      await importPrivateKey(config.privateKey),
    );

    const live = await startWebinarSession(env.DB, {
      hostEmail: webinarHostEmail(env),
      title,
    });

    const origin = new URL(request.url).origin;

    return jsonResponse({
      ok: true,
      message: "Webinar is live.",
      status: "live",
      token,
      domain: config.domain,
      room: config.room,
      role: "moderator",
      title: live?.title || title || "OCATECH live webinar",
      sessionId: live?.id || null,
      startedAt: live?.started_at || null,
      expiresIn: WEBINAR_TOKEN_TTL_SECONDS,
      joinUrl: `${origin}/webinar/`,
    });
  } catch (error) {
    console.error("webinar start failed:", error);
    return jsonResponse({ ok: false, message: "Failed to start the webinar." }, 500);
  }
}
