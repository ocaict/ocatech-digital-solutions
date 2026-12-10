// POST /api/jaas/token — Mint a short-lived JWT for JAAS (Jitsi as a Service) classroom access.
// Body: { email, name?, purpose? }
// Requires: JAAS_APP_ID and JAAS_SECRET configured as Cloudflare secrets.
// Cloudflare verifies the user is registered/verified, then signs a JAAS JWT.
// The secret never reaches the frontend.

import { jsonResponse } from "../../lib/seminar-verify.js";
import { normalizeEmail, isValidEmail } from "../../lib/auth.js";

const ALGORITHM = "HS256";
const TOKEN_TTL_SECONDS = 30 * 60; // 30 minutes

function base64UrlEncode(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  const base64 = btoa(String.fromCodePoint(...bytes));
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signJwt(header, payload, secret) {
  const signingInput = `${base64UrlEncode(header)}.${base64UrlEncode(payload)}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signingInput));
  const sigBytes = new Uint8Array(signature);
  const sigB64 = btoa(String.fromCodePoint(...sigBytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${signingInput}.${sigB64}`;
}

export async function onRequestPost(context) {
  const { request, env } = context;

  const jaasDomain = String(env.JAAS_DOMAIN || "").trim();
  const jaasSecret = String(env.JAAS_SECRET || "").trim();
  const jaasAppId = String(env.JAAS_APP_ID || "").trim();

  if (!jaasDomain || !jaasSecret || !jaasAppId) {
    return jsonResponse({ ok: false, message: "JAAS is not configured on the server." }, 503);
  }

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const email = String(body.email || "").trim().toLowerCase().slice(0, 200);
  const name = String(body.name || "").trim().slice(0, 80);
  const purpose = String(body.purpose || "seminar").trim();

  if (!email || !isValidEmail(email)) {
    return jsonResponse({ ok: false, message: "Please enter a valid email address." }, 400);
  }

  // Rate limit per IP.
  const ipHash = await (await import("../../lib/seminar-verify.js")).hashIp(request, env.IP_SALT || "local");
  let limited = false;
  try {
    const day = new Date().toISOString().slice(0, 10);
    const row = await env.DB.prepare("SELECT count FROM usage WHERE day = ? AND kind = ? AND ip_hash = ?")
      .bind(day, "jaas_token", ipHash).first();
    if (row && row.count >= 30) limited = true;
    else {
      await env.DB.prepare(`INSERT INTO usage (day, kind, ip_hash, count) VALUES (?, ?, ?, 1)
        ON CONFLICT(day, kind, ip_hash) DO UPDATE SET count = count + 1`)
        .bind(day, "jaas_token", ipHash).run();
    }
  } catch {}
  if (limited) {
    return jsonResponse({ ok: false, message: "Too many token requests today. Please try again tomorrow." }, 429);
  }

  try {
    // The user must have a verified email record (from seminar/tutorial registration).
    const verified = await env.DB.prepare("SELECT email, name FROM verified_emails WHERE email = ?")
      .bind(email).first();

    if (!verified) {
      // Also accept students who have verified email through the portal.
      const student = await env.DB.prepare("SELECT email, name FROM students WHERE email = ? AND email_verified_at IS NOT NULL")
        .bind(email).first();
      if (!student) {
        return jsonResponse({
          ok: false,
          message: "Email not verified. Please register for a seminar or tutorial first.",
        }, 403);
      }
    }

    const displayName = name || (verified?.name || "") || "";

    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: jaasAppId,
      aud: jaasDomain,
      sub: email,
      name: displayName,
      room: "ocatech-digital",
      purpose,
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    };

    const token = await signJwt({ alg: ALGORITHM, typ: "JWT" }, payload, jaasSecret);

    return jsonResponse({
      ok: true,
      token,
      domain: jaasDomain,
      room: "ocatech-digital",
      expiresIn: TOKEN_TTL_SECONDS,
    });
  } catch (error) {
    console.error("jaas token failed:", error);
    return jsonResponse({ ok: false, message: "Token generation failed. Please try again." }, 500);
  }
}
