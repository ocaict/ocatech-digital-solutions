// POST /api/jaas/token — Mint a moderator token for the signed-in webinar host.
//
// Public visitors use /api/webinar/join with the token from their email.
// This endpoint stays host-only so an old verified email cannot skip registration.

import { verifyAdminSession } from "../../lib/auth.js";
import { jsonResponse } from "../../lib/seminar-verify.js";
import {
  isWebinarHost,
  jaasMissing,
  jaasReady,
  mintWebinarJwt,
  webinarHostEmail,
} from "../../lib/webinar.js";

// Re-exported for the existing imports in the webinar endpoints.
export { base64UrlEncode, importPrivateKey, pemToArrayBuffer, signRs256Jwt } from "../../lib/jaas-jwt.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse(
      { ok: false, message: "Host sign-in required. Use the join link from your email instead." },
      401,
    );
  }

  if (!isWebinarHost(env, session)) {
    return jsonResponse({ ok: false, message: "Only the webinar host can open the host room." }, 403);
  }

  if (!jaasReady(env)) {
    return jsonResponse(
      { ok: false, message: `The live room is not configured yet. Missing: ${jaasMissing(env).join(", ")}.` },
      503,
    );
  }

  try {
    const seat = await mintWebinarJwt(env, {
      name: session.name || session.email,
      email: session.email,
      role: "moderator",
    });

    return jsonResponse({
      ok: true,
      token: seat.token,
      domain: seat.domain,
      room: seat.room,
      role: seat.role,
      expiresIn: seat.expiresIn,
    });
  } catch (error) {
    console.error("jaas host token failed:", error);
    return jsonResponse({ ok: false, message: "Token generation failed. Please try again." }, 500);
  }
}
