// POST /api/jaas/token — Mint a short-lived RS256 JWT for JAAS (Jitsi as a Service) classroom access.
// Body: { email, name?, purpose? }
// Requires: JAAS_PRIVATE_KEY, JAAS_APP_ID, JAAS_DOMAIN configured as Cloudflare secrets.
// Cloudflare verifies the user is registered/verified, then signs a JAAS JWT.
// Staff/instructor accounts get role=moderator; viewers get role=participant.
// The private key never reaches the frontend.

import { jsonResponse, hashIp, overDailyLimit } from "../../lib/seminar-verify.js";
import { isValidEmail } from "../../lib/auth.js";

const ALGORITHM = "RSASSA-PKCS1-v1_5";
const HASH = "SHA-256";
const TOKEN_TTL_SECONDS = 30 * 60; // 30 minutes
const JAAS_ROOM = "mymeeting";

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
  const sigBytes = new Uint8Array(signature);
  const sigB64 = base64UrlEncode(sigBytes);
  return `${signingInput}.${sigB64}`;
}

export { signRs256Jwt };

export async function onRequestPost(context) {
  const { request, env } = context;

  const jaasPrivateKey = String(env.JAAS_PRIVATE_KEY || "").trim();
  const jaasAppId = String(env.JAAS_APP_ID || env.JAAS_APP_ID_PLACEHOLDER || "").trim();
  const jaasDomain = String(env.JAAS_DOMAIN || "").trim();

  if (!jaasPrivateKey || !jaasAppId || !jaasDomain) {
    return jsonResponse({ ok: false, message: "JAAS is not fully configured on the server." }, 503);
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
  const requestedRole = String(body.role || "").trim().toLowerCase();

  if (!email || !isValidEmail(email)) {
    return jsonResponse({ ok: false, message: "Please enter a valid email address." }, 400);
  }

  // Rate limit per IP.
  const ipHash = await hashIp(request, env.IP_SALT || "local");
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
    // Determine user role: staff/instructor get moderator by default, verified viewers get participant.
    // Staff/instructor can request role=participant to join as a regular participant.
    let role = "participant";
    let userName = name || "";

    // Check staff table first (instructors/admins).
    const staff = await env.DB.prepare("SELECT name, role FROM staff WHERE email = ? AND active = 1")
      .bind(email).first();

    if (staff) {
      // Staff/instructor: moderator by default, or participant if requested.
      role = requestedRole === "participant" ? "participant" : "moderator";
      userName = staff.name || name || email;
    } else {
      // Viewer: must have a verified email record.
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
        userName = student.name || name || email;
      } else {
        userName = verified.name || name || email;
      }
    }

    const now = Math.floor(Date.now() / 1000);
    const payload = {
      context: {
        user: {
          name: userName,
          email: email,
          role: role,
        },
      },
      aud: jaasAppId,
      iss: jaasAppId,
      sub: jaasAppId,
      room: JAAS_ROOM,
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    };

    const privateKey = await importPrivateKey(jaasPrivateKey);
    const token = await signRs256Jwt(
      { alg: "RS256", typ: "JWT" },
      payload,
      privateKey,
    );

    // Record attendance for this class session.
    try {
      await env.DB.prepare(`
        INSERT INTO class_attendance (class_id, email, name, joined_at)
        VALUES ('weekly', ?, ?, datetime('now'))
      `).bind(email, userName).run();
    } catch (attErr) {
      console.error("attendance record failed:", attErr);
      // Non-fatal: attendance recording failure shouldn't block token issuance.
    }

    return jsonResponse({
      ok: true,
      token,
      domain: jaasDomain,
      room: JAAS_ROOM,
      role: role,
      expiresIn: TOKEN_TTL_SECONDS,
    });
  } catch (error) {
    console.error("jaas token failed:", error);
    return jsonResponse({ ok: false, message: "Token generation failed. Please try again." }, 500);
  }
}
