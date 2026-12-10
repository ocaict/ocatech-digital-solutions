// POST /api/tutorial/register — Guest registers for a tutorial.
// Body: { name, email }
// Flow: validate → rate limit → check already-verified → generate token → store hash → send verification email via Apps Script.

import { sendTransactionalEmail } from "../../lib/email.js";
import { verificationEmail } from "../../lib/email-templates.js";
import { jsonResponse, hashIp, overDailyLimit, makeToken, expiresInHours, originOf } from "../../lib/seminar-verify.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const name = String(body.name || "").trim().slice(0, 80);
  const email = String(body.email || "").trim().toLowerCase().slice(0, 200);

  if (!name || name.length < 2) {
    return jsonResponse({ ok: false, message: "Please enter your name." }, 400);
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse({ ok: false, message: "Please enter a valid email address." }, 400);
  }

  const ipHash = await hashIp(request, env.IP_SALT || "local");
  let limited = false;
  try { limited = await overDailyLimit(env, ipHash, "tutorial_register", 10); } catch {}
  if (limited) {
    return jsonResponse({ ok: false, message: "Too many registrations today. Please try again tomorrow." }, 429);
  }

  try {
    // If email already verified, skip verification and confirm registration.
    const already = await env.DB.prepare("SELECT email FROM verified_emails WHERE email = ?")
      .bind(email).first();
    if (already) {
      return jsonResponse({
        ok: true,
        message: "You are already verified. You're registered for the tutorial.",
        alreadyVerified: true,
      });
    }

    // If a valid unverified token already exists for this email, don't resend.
    const existing = await env.DB.prepare(
      "SELECT token_hash FROM email_verification_tokens WHERE email = ? AND purpose = 'tutorial' AND used_at IS NULL AND expires_at > datetime('now') ORDER BY created_at DESC LIMIT 1"
    ).bind(email).first();
    if (existing) {
      return jsonResponse({
        ok: true,
        message: "A verification email has already been sent. Please check your inbox.",
        alreadySent: true,
      });
    }

    const { token, hash } = await makeToken();
    const expiresAt = expiresInHours(24);

    await env.DB.prepare(`
      INSERT INTO email_verification_tokens (email, name, purpose, token_hash, expires_at, ip_hash)
      VALUES (?, ?, 'tutorial', ?, ?, ?)
    `).bind(email, name, hash, expiresAt, ipHash).run();

    // Send verification email via Google Apps Script relay.
    const verifyUrl = `${originOf(request)}/api/verify-email?token=${encodeURIComponent(token)}`;
    let emailSent = false;
    if (env.APPS_SCRIPT_URL && env.APPS_SCRIPT_SECRET) {
      try {
        emailSent = await sendTransactionalEmail(env, {
          to: email,
          subject: "Verify your email address - OCATECH Digital Tutorial",
          text: `Hello ${name}, please verify your email: ${verifyUrl}`,
          html: verificationEmail({ name, verifyUrl, purpose: "tutorial" }),
          fromName: "OCATECH Digital Solutions",
        });
      } catch {
        // Email delivery failure doesn't block registration; token is stored for resend.
      }
    }

    return jsonResponse({
      ok: true,
      message: emailSent
        ? "Verification email sent. Please check your inbox."
        : "Registration received. Verification email could not be sent; please contact us.",
      emailSent,
    });
  } catch (error) {
    console.error("tutorial register failed:", error);
    return jsonResponse({ ok: false, message: "Registration failed. Please try again." }, 500);
  }
}
