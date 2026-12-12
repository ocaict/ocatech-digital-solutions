// POST /api/webinar/register — Anyone can register an email for a webinar.
// Stores a hashed one-time join token and emails the join link.
// The token is never returned in the response.

import { isValidEmail, normalizeEmail } from "../../lib/auth.js";
import { canEmailStudents, sendTransactionalEmail } from "../../lib/email.js";
import { webinarInviteEmail } from "../../lib/email-templates.js";
import { hashIp, jsonResponse, originOf, overDailyLimit } from "../../lib/seminar-verify.js";
import {
  currentWebinarSession,
  makeWebinarToken,
  signWebinarAction,
  webinarActionUrl,
} from "../../lib/webinar.js";

async function readBody(request) {
  const contentType = String(request.headers.get("content-type") || "").toLowerCase();
  if (contentType.includes("application/json")) {
    return request.json().catch(() => ({}));
  }
  const form = await request.formData().catch(() => null);
  if (!form) return {};
  return Object.fromEntries(form.entries());
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[character]));
}

// A browser form post (JavaScript off) gets a readable page, not raw JSON.
function htmlPage(title, message, status = 200) {
  return new Response(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} | OCATECH Digital Solutions</title>
<meta name="robots" content="noindex">
</head>
<body style="font-family:system-ui,sans-serif;background:#071125;color:#f4f7ff;margin:0;padding:2rem;">
  <main style="max-width:36rem;margin:0 auto;background:#0d1a35;border:1px solid #1e3358;border-radius:12px;padding:1.5rem;">
    <h1 style="font-size:1.4rem;margin-top:0;">${escapeHtml(title)}</h1>
    <p style="line-height:1.6;">${escapeHtml(message)}</p>
    <p><a href="/webinar/#register" style="color:#ff6600;">Back to webinars</a></p>
  </main>
</body>
</html>`, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      // This one small page has no scripts; allow its inline styles only.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    },
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  const contentType = String(request.headers.get("content-type") || "").toLowerCase();
  const isForm = contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data");
  const fail = (message, status) => (isForm
    ? htmlPage("We could not register you", message, status)
    : jsonResponse({ ok: false, message }, status));

  if (!env.DB) {
    return fail("Registration is unavailable right now.", 503);
  }

  const body = await readBody(request);
  const name = String(body.name || "").trim().slice(0, 80);
  const email = normalizeEmail(String(body.email || "").slice(0, 200));

  if (name.length < 2) {
    return fail("Please enter your name.", 400);
  }
  if (!isValidEmail(email)) {
    return fail("Please enter a valid email address.", 400);
  }

  const ipHash = await hashIp(request, env.IP_SALT || "local");
  let limited = false;
  try {
    limited = await overDailyLimit(env, ipHash, "webinar_register", 10);
  } catch {
    // A usage-table problem must not block a legitimate registration.
  }
  if (limited) {
    return fail("Too many registrations today. Please try again tomorrow.", 429);
  }

  const session = await currentWebinarSession(env.DB).catch(() => null);

  if (!canEmailStudents(env)) {
    return fail("Email delivery is not set up yet. Please message us on WhatsApp and we will send your link.", 503);
  }

  // Check max registrations limit if set on the session
  const maxRegistrants = session?.max_registrants || 0;
  if (maxRegistrants > 0) {
    try {
      const count = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM webinar_registrations WHERE revoked_at IS NULL AND session_id IS NOT NULL"
      ).first();
      const currentCount = count ? count.n : 0;
      if (currentCount >= maxRegistrants) {
        return fail(`This webinar has reached the maximum of ${maxRegistrants} registrations.`, 400);
      }
    } catch {
      // If we can't count, allow the registration (fail-closed would be wrong)
    }
  }

  const { token, hash } = await makeWebinarToken();

  // If a later step fails, restore the visitor's previous link instead of
  // silently killing a link that already worked.
  let previous = null;
  try {
    previous = await env.DB.prepare(
      "SELECT token_hash, name, revoked_at, unsubscribed_at FROM webinar_registrations WHERE email = ?",
    )
      .bind(email)
      .first();
  } catch {}

  try {
    await env.DB.prepare(
      `INSERT INTO webinar_registrations (email, name, token_hash, ip_hash)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET
         name = excluded.name,
         token_hash = excluded.token_hash,
         ip_hash = excluded.ip_hash,
         revoked_at = NULL,
         created_at = datetime('now')`,
    )
      .bind(email, name, hash, ipHash)
      .run();
  } catch (error) {
    console.error("webinar register failed:", error);
    return fail("Registration failed. Please try again.", 500);
  }

  const title = session?.title || "OCATECH live webinar";
  const origin = originOf(request);
  const joinUrl = `${origin}/webinar/join/?t=${encodeURIComponent(token)}`;
  const confirmUrl = webinarActionUrl(origin, email, "confirm", await signWebinarAction(env, email, "confirm"));
  const unsubscribeUrl = webinarActionUrl(origin, email, "unsubscribe", await signWebinarAction(env, email, "unsubscribe"));

  let emailSent = false;
  try {
    emailSent = await sendTransactionalEmail(env, {
      to: email,
      subject: "Your OCATECH webinar join link",
      text: `Hello ${name},\n\nYour personal join link for ${title} is:\n${joinUrl}\n\nKeep this email. The link works for every OCATECH webinar. Never share it publicly.\n\nWant a reminder before each webinar? Confirm your email:\n${confirmUrl}\n\nIf you no longer want webinar emails, unsubscribe:\n${unsubscribeUrl}\n\nIf you did not ask for this, you can ignore this email.`,
      html: webinarInviteEmail({ name, joinUrl, title, confirmUrl, unsubscribeUrl }),
      fromName: "OCATECH Digital Solutions",
    });
  } catch (error) {
    console.error("webinar invite email failed:", error);
  }

  if (!emailSent) {
    try {
      if (previous) {
        await env.DB.prepare(
          "UPDATE webinar_registrations SET token_hash = ?, name = ?, revoked_at = ?, unsubscribed_at = ? WHERE email = ?",
        )
          .bind(previous.token_hash, previous.name, previous.revoked_at, previous.unsubscribed_at ?? null, email)
          .run();
      } else {
        await env.DB.prepare("DELETE FROM webinar_registrations WHERE email = ? AND token_hash = ?")
          .bind(email, hash)
          .run();
      }
    } catch (restoreError) {
      console.error("webinar registration restore failed:", restoreError);
    }
    return fail("We could not send the email just now. Please try again or message us on WhatsApp.", 502);
  }

  if (isForm) {
    return htmlPage(
      "Check your inbox",
      `Your personal join link is on its way to ${email}. Keep that email: the same link works for every OCATECH webinar.`,
    );
  }

  return jsonResponse({
    ok: true,
    message: "Check your inbox. Your personal join link is on the way.",
    emailSent: true,
  });
}
