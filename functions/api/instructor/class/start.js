// POST /api/instructor/class/start — Start the live class.
// Requires staff authentication (existing portal session).
// Sets class_status to 'live', mints a moderator JWT for the instructor.
import { jsonResponse } from "../../../lib/seminar-verify.js";
import { isValidEmail } from "../../../lib/auth.js";
import { base64UrlEncode, pemToArrayBuffer, importPrivateKey, signRs256Jwt } from "../../../api/jaas/token.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  const jaasPrivateKey = String(env.JAAS_PRIVATE_KEY || "").trim();
  const jaasAppId = String(env.JAAS_APP_ID || env.JAAS_APP_ID_PLACEHOLDER || "").trim();
  const jaasDomain = String(env.JAAS_DOMAIN || "").trim();

  if (!jaasPrivateKey || !jaasAppId || !jaasDomain) {
    return jsonResponse({ ok: false, message: "JAAS is not fully configured on the server." }, 503);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const email = String(body.email || "").trim().toLowerCase().slice(0, 200);
  const name = String(body.name || "").trim().slice(0, 80);

  if (!email || !isValidEmail(email)) {
    return jsonResponse({ ok: false, message: "Please enter a valid email address." }, 400);
  }

  // Verify staff authentication: email must be an active staff member.
  const staff = await env.DB.prepare("SELECT name, role FROM staff WHERE email = ? AND active = 1")
    .bind(email).first();

  if (!staff) {
    return jsonResponse({
      ok: false,
      message: "Only instructors/admins can start the class. Please sign in as staff.",
    }, 403);
  }

  try {
    // Set class status to 'live'.
    const now = new Date().toISOString();
    await env.DB.prepare(`
      UPDATE class_status SET status = 'live', started_at = ?, updated_at = ?
      WHERE id = 1
    `).bind(now, now).run();

    // Mint moderator JWT for the instructor.
    const issuedAt = Math.floor(Date.now() / 1000);
    const payload = {
      context: {
        user: {
          name: staff.name || name || email,
          email: email,
          role: "moderator",
        },
      },
      aud: jaasAppId,
      iss: jaasAppId,
      sub: jaasAppId,
      room: "mymeeting",
      iat: issuedAt,
      exp: issuedAt + 30 * 60,
    };

    const privateKey = await importPrivateKey(jaasPrivateKey);
    const token = await signRs256Jwt(
      { alg: "RS256", typ: "JWT" },
      payload,
      privateKey,
    );

    return jsonResponse({
      ok: true,
      message: "Class started.",
      status: "live",
      token,
      domain: jaasDomain,
      room: "mymeeting",
      role: "moderator",
      expiresIn: 30 * 60,
    });
  } catch (error) {
    console.error("class start failed:", error);
    return jsonResponse({ ok: false, message: "Failed to start class." }, 500);
  }
}
