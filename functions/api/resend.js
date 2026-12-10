// POST /api/resend — Resend a verification email with cooldown.
// Body: { email, purpose } where purpose is 'seminar' or 'tutorial'.

import { sendTransactionalEmail } from "../lib/email.js";
import { verificationEmail, resendNoticeEmail } from "../lib/email-templates.js";
import { jsonResponse, hashIp, overDailyLimit, makeToken, expiresInHours, originOf } from "../lib/seminar-verify.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const email = String(body.email || "").trim().toLowerCase().slice(0, 200);
  const purpose = String(body.purpose || "seminar").trim();
  if (purpose !== "seminar" && purpose !== "tutorial") {
    return jsonResponse({ ok: false, message: "Invalid purpose." }, 400);
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse({ ok: false, message: "Please enter a valid email address." }, 400);
  }

  const ipHash = await hashIp(request, env.IP_SALT || "local");
  let limited = false;
  try { limited = await overDailyLimit(env, ipHash, `resend_${purpose}`, 5); } catch {}
  if (limited) {
    return jsonResponse({ ok: false, message: "Too many resend requests today. Please try again tomorrow." }, 429);
  }

  try {
    // If already verified, no need to resend.
    const already = await env.DB.prepare("SELECT email FROM verified_emails WHERE email = ?")
      .bind(email).first();
    if (already) {
      return jsonResponse({ ok: true, message: "This email is already verified." });
    }

    // Revoke any existing unverified tokens for this email/purpose.
    await env.DB.prepare(
      "UPDATE email_verification_tokens SET used_at = datetime('now') WHERE email = ? AND purpose = ? AND used_at IS NULL"
    ).bind(email, purpose).run();

    // Cooldown: don't allow resend within 1 hour of the last token creation.
    const lastToken = await env.DB.prepare(
      "SELECT created_at FROM email_verification_tokens WHERE email = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1"
    ).bind(email, purpose).first();
    if (lastToken) {
      const lastCreated = new Date(lastToken.created_at).getTime();
      const now = Date.now();
      if (now - lastCreated < 60 * 60 * 1000) {
        return jsonResponse({ ok: false, message: "Please wait before requesting another verification email." }, 429);
      }
    }

    const { token, hash } = await makeToken();
    const expiresAt = expiresInHours(24);

    await env.DB.prepare(`
      INSERT INTO email_verification_tokens (email, name, purpose, token_hash, expires_at, ip_hash)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(email, "", purpose, hash, expiresAt, ipHash).run();

    // Resend via Apps Script.
    const verifyUrl = `${originOf(request)}/api/verify-email?token=${encodeURIComponent(token)}`;
    // We don't have the name stored for resend; use a generic greeting.
    let emailSent = false;
    if (env.APPS_SCRIPT_URL && env.APPS_SCRIPT_SECRET) {
      try {
        emailSent = await sendTransactionalEmail(env, {
          to: email,
          subject: "Verify your email address - OCATECH Digital",
          text: `Please verify your email: ${verifyUrl}`,
          html: resendNoticeEmail({ name: "", purpose }),
          fromName: "OCATECH Digital Solutions",
        });
      } catch {}
    }

    return jsonResponse({
      ok: true,
      message: emailSent
        ? "Verification email resent. Please check your inbox."
        : "Resend request received. Verification email could not be sent.",
      emailSent,
    });
  } catch (error) {
    console.error("resend failed:", error);
    return jsonResponse({ ok: false, message: "Resend failed. Please try again." }, 500);
  }
}
