// GET /api/verify-email?token=xxx — Verify a single-use email verification token.
// Clicked from the verification email. Cloudflare validates the token hash,
// marks the email as verified, consumes the token, and returns an HTML result.

import { verificationSuccessEmail, registrationConfirmationEmail } from "../lib/email-templates.js";
import { sendTransactionalEmail } from "../lib/email.js";
import { jsonResponse, hashIp } from "../lib/seminar-verify.js";

const htmlPage = (title, bodyHtml) => new Response(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #071125; color: #ffffff; margin: 0; padding: 0; }
  .card { max-width: 480px; margin: 60px auto; background: #ffffff; border-radius: 12px; padding: 32px; color: #071125; text-align: center; }
  .card h1 { margin: 0 0 16px; font-size: 22px; font-weight: 700; }
  .card p { margin: 0 0 20px; color: #333333; line-height: 1.6; font-size: 15px; }
  .card .btn { display: inline-block; background: #FF6600; color: #071125; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 700; font-size: 15px; }
  .card .error { color: #d32f2f; }
  .card .ok { color: #2e7d32; }
</style>
</head>
<body>
  <div class="card">${bodyHtml}</div>
</body>
</html>`, {
  status: 200,
  headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
});

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.DB) {
    return htmlPage("Unavailable", `<p class="error">Verification is not yet available.</p>`);
  }

  const url = new URL(request.url);
  const rawToken = String(url.searchParams.get("token") || "").trim();
  if (!rawToken) {
    return htmlPage("Invalid link", `<p class="error">No verification token was provided.</p>`);
  }

  // Rate limit verification attempts per IP.
  const ipHash = await hashIp(request, env.IP_SALT || "local");
  let limited = false;
  try {
    const day = new Date().toISOString().slice(0, 10);
    const row = await env.DB.prepare("SELECT count FROM usage WHERE day = ? AND kind = ? AND ip_hash = ?")
      .bind(day, "verify_email", ipHash).first();
    if (row && row.count >= 20) limited = true;
    else {
      await env.DB.prepare(`INSERT INTO usage (day, kind, ip_hash, count) VALUES (?, ?, ?, 1)
        ON CONFLICT(day, kind, ip_hash) DO UPDATE SET count = count + 1`)
        .bind(day, "verify_email", ipHash).run();
    }
  } catch {}

  if (limited) {
    return htmlPage("Too many attempts", `<p class="error">Too many verification attempts. Please try again later.</p>`);
  }

  try {
    // Hash the incoming token to compare with stored hash.
    const buffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawToken));
    const tokenHash = [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");

    const token = await env.DB.prepare(
      "SELECT email, name, purpose, expires_at, used_at FROM email_verification_tokens WHERE token_hash = ?"
    ).bind(tokenHash).first();

    if (!token) {
      return htmlPage("Invalid link", `<p class="error">This verification link is invalid or has already been used.</p>`);
    }

    if (token.used_at) {
      return htmlPage("Already used", `<p class="error">This verification link has already been used.</p>`);
    }

    if (new Date(token.expires_at) <= new Date()) {
      return htmlPage("Expired", `<p class="error">This verification link has expired. Please request a new one.</p>`);
    }

    // Mark the token as used.
    await env.DB.prepare("UPDATE email_verification_tokens SET used_at = datetime('now') WHERE token_hash = ?")
      .bind(tokenHash).run();

    // Save the verified email record (reusable for future seminar/tutorial registrations).
    await env.DB.prepare(`
      INSERT OR REPLACE INTO verified_emails (email, name, source, verified_at)
      VALUES (?, ?, ?, datetime('now'))
    `).bind(token.email, token.name, token.purpose).run();

    // Send a confirmation email.
    const origin = new URL(request.url).origin;
    let confirmationSent = false;
    if (env.APPS_SCRIPT_URL && env.APPS_SCRIPT_SECRET) {
      try {
        confirmationSent = await sendTransactionalEmail(env, {
          to: token.email,
          subject: "Email verified - OCATECH Digital",
          text: `Hello ${token.name || "there"}, your email has been verified.`,
          html: verificationSuccessEmail({ name: token.name, purpose: token.purpose }),
          fromName: "OCATECH Digital Solutions",
        });
      } catch {
        // Non-fatal: verification already recorded.
      }
    }

    const purposeLabel = token.purpose === "seminar" ? "seminar" : "tutorial";
    return htmlPage("Verified!", `
      <h1 class="ok">✓ Email verified</h1>
      <p>Hello ${token.name || "there"}, your email address has been verified successfully.</p>
      <p>You're registered for the OCATECH Digital ${purposeLabel}. Visit the Online Classroom for the weekly timetable and joining instructions.</p>
      <a href="${origin}/online-classroom/" class="btn">Visit Online Classroom</a>
      ${confirmationSent ? "" : `<p style="font-size:13px;color:#666666;">A confirmation email could not be sent, but your verification is recorded.</p>`}
    `);
  } catch (error) {
    console.error("verify-email failed:", error);
    return htmlPage("Error", `<p class="error">Verification failed. Please try again.</p>`);
  }
}
