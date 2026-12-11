// POST /api/jaas/token — Mint a moderator token for the signed-in webinar host.
//
// Public visitors use /api/webinar/join with the token from their email.
// This endpoint stays host-only so an old verified email cannot skip registration.

import { verifyAdminSession } from "../../lib/auth.js";
import { jsonResponse } from "../../lib/seminar-verify.js";
import {
  WEBINAR_TOKEN_TTL_SECONDS,
  isWebinarHost,
  jaasConfig,
  jaasReady,
} from "../../lib/webinar.js";

const ALGORITHM = "RSASSA-PKCS1-v1_5";
const HASH = "SHA-256";

function base64UrlEncode(bytes) {
  const binary = String.fromCodePoint(...bytes);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export { base64UrlEncode };

function pemToArrayBuffer(pem) {
  const header = "-----BEGIN PRIVATE KEY-----";
  const footer = "-----END PRIVATE KEY-----";
  const start = pem.indexOf(header);
  const end = pem.indexOf(footer, start + header.length);
  if (start < 0 || end < 0) throw new Error("Invalid PEM private key");
  const b64 = pem.slice(start + header.length, end).replace(/\s/g, "");
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export { pemToArrayBuffer };

async function importPrivateKey(pem) {
  const keyData = pemToArrayBuffer(pem);
  return crypto.subtle.importKey(
    "pkcs8",
    keyData,
    { name: ALGORITHM, hash: { name: HASH } },
    false,
    ["sign"],
  );
}

export { importPrivateKey };

async function signRs256Jwt(headerObj, payloadObj, privateKey) {
  const signingInput = `${base64UrlEncode(new TextEncoder().encode(JSON.stringify(headerObj)))}.${base64UrlEncode(new TextEncoder().encode(JSON.stringify(payloadObj)))}`;
  const signature = await crypto.subtle.sign(ALGORITHM, privateKey, new TextEncoder().encode(signingInput));
  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

export { signRs256Jwt };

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
    return jsonResponse({ ok: false, message: "The live room is not configured yet." }, 503);
  }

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

    const token = await signRs256Jwt(
      { alg: "RS256", typ: "JWT" },
      payload,
      await importPrivateKey(config.privateKey),
    );

    return jsonResponse({
      ok: true,
      token,
      domain: config.domain,
      room: config.room,
      role: "moderator",
      expiresIn: WEBINAR_TOKEN_TTL_SECONDS,
    });
  } catch (error) {
    console.error("jaas host token failed:", error);
    return jsonResponse({ ok: false, message: "Token generation failed. Please try again." }, 500);
  }
}
