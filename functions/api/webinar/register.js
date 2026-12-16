// POST /api/webinar/register — Anyone can register an email for a webinar.
// Stores a hashed one-time join token and emails the join link.
// The token is never returned in the response.

import { isValidEmail, normalizeEmail } from "../../lib/auth.js";
import { canEmailStudents, sendTransactionalEmail } from "../../lib/email.js";
import { webinarInviteEmail } from "../../lib/email-templates.js";
import { hashIp, jsonResponse, originOf, overDailyLimit } from "../../lib/seminar-verify.js";
import { recordRelaySends, relayRemaining } from "../../lib/relay-budget.js";
import {
  currentWebinarSession,
  formatWebinarWhen,
  makeWebinarToken,
  parseSqlUtc,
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
  const honeypot = String(body.website || "").trim();
  if (honeypot) {
    return isForm
      ? htmlPage("Check your inbox", "Your personal join link is on its way to your inbox.")
      : jsonResponse({ ok: true, message: "Check your inbox. Your personal join link is on the way.", emailSent: true });
  }

  const name = String(body.name || "").trim().slice(0, 80);
  const email = normalizeEmail(String(body.email || "").slice(0, 200));
  const wantsReminders = body.reminders === true || body.reminders === "true" || body.reminders === "on" || body.reminders === "1";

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

  // Look up existing registration so returning users can recover a link by email alone
  // and previously held seats are not blocked when capacity is full.
  let previous = null;
  try {
    previous = await env.DB.prepare(
      "SELECT token_hash, name, revoked_at, confirmed_at, unsubscribed_at FROM webinar_registrations WHERE email = ?",
    )
      .bind(email)
      .first();
  } catch {}

  const savedName = name.length >= 2 ? name : String(previous?.name || "").trim().slice(0, 80);
  if (savedName.length < 2) {
    return fail("Please enter your name.", 400);
  }

  // Enforce the per-session registration cap for new or previously revoked registrants.
  const maxRegistrants = Math.max(0, Math.floor(Number(session?.max_registrants || 0)));
  if (maxRegistrants > 0 && (!previous || previous.revoked_at)) {
    try {
      const count = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM webinar_registrations WHERE revoked_at IS NULL",
      ).first();
      const currentCount = Number(count?.n || 0);
      if (currentCount >= maxRegistrants) {
        return fail(`This webinar has reached the maximum of ${maxRegistrants} registrations.`, 400);
      }
    } catch {
      // Fail open if counting is temporarily unavailable rather than blocking all sign-ups.
    }
  }

  const remainingRelay = await relayRemaining(env.DB).catch(() => 90);
  if (remainingRelay <= 0) {
    return fail("Daily email limit reached. Please message us on WhatsApp and we will send your link.", 503);
  }

  const { token, hash } = await makeWebinarToken();

  try {
    await env.DB.prepare(
      `INSERT INTO webinar_registrations (email, name, token_hash, ip_hash, confirmed_at)
       VALUES (?, ?, ?, ?, CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END)
       ON CONFLICT(email) DO UPDATE SET
         name = excluded.name,
         token_hash = excluded.token_hash,
         ip_hash = excluded.ip_hash,
         revoked_at = NULL,
         confirmed_at = CASE WHEN ? = 1 THEN COALESCE(webinar_registrations.confirmed_at, datetime('now')) ELSE webinar_registrations.confirmed_at END,
         unsubscribed_at = CASE WHEN ? = 1 THEN NULL ELSE webinar_registrations.unsubscribed_at END,
         created_at = datetime('now')`,
    )
      .bind(email, savedName, hash, ipHash, wantsReminders ? 1 : 0, wantsReminders ? 1 : 0, wantsReminders ? 1 : 0)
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
  const start = session?.status === "scheduled" && session?.scheduled_at ? parseSqlUtc(session.scheduled_at) : null;
  const end = start ? (parseSqlUtc(session.scheduled_end_at) || new Date(start.getTime() + 90 * 60 * 1000)) : null;
  const when = start ? formatWebinarWhen(start) : "";
  const stamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const calendarIcsUrl = start ? `${origin}/api/webinar/calendar.ics` : "";
  const googleCalendarUrl = start
    ? `https://calendar.google.com/calendar/render?${new URLSearchParams({
      action: "TEMPLATE",
      text: title,
      dates: `${stamp(start)}/${stamp(end)}`,
      details: `Register at ${origin}/webinar/ and open the personal join link we emailed you.`,
      location: "Online",
    }).toString()}`
    : "";
  const alreadyConfirmed = wantsReminders || (Boolean(previous?.confirmed_at) && !previous?.unsubscribed_at);

  let emailSent = false;
  try {
    emailSent = await sendTransactionalEmail(env, {
      to: email,
      subject: "Your OCATECH webinar join link",
      text: [
        `Hello ${savedName},`,
        "",
        `Your personal join link for ${title}${when ? ` (${when})` : ""} is:`,
        joinUrl,
        "",
        "Keep this email. The link works for every OCATECH webinar. Never share it publicly.",
        ...(when ? ["", `Add to calendar: ${calendarIcsUrl}`] : []),
        "",
        alreadyConfirmed
          ? "Reminders are turned on for your email."
          : `Want a reminder before each webinar? Confirm your email:\n${confirmUrl}`,
        "",
        `If you no longer want webinar emails, unsubscribe:\n${unsubscribeUrl}`,
        "",
        "If you did not ask for this, you can ignore this email.",
      ].join("\n"),
      html: webinarInviteEmail({
        name: savedName,
        joinUrl,
        title,
        when,
        calendarIcsUrl,
        googleCalendarUrl,
        confirmUrl: alreadyConfirmed ? "" : confirmUrl,
        unsubscribeUrl,
        confirmed: alreadyConfirmed,
      }),
      fromName: "OCATECH Digital Solutions",
    });
  } catch (error) {
    console.error("webinar invite email failed:", error);
  }

  if (emailSent) {
    await recordRelaySends(env.DB, 1);
  }

  if (!emailSent) {
    try {
      if (previous) {
        await env.DB.prepare(
          "UPDATE webinar_registrations SET token_hash = ?, name = ?, revoked_at = ?, confirmed_at = ?, unsubscribed_at = ? WHERE email = ?",
        )
          .bind(
            previous.token_hash,
            previous.name,
            previous.revoked_at,
            previous.confirmed_at ?? null,
            previous.unsubscribed_at ?? null,
            email,
          )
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
      `Your personal join link is on its way to ${email}${when ? ` for ${title} (${when})` : ""}. Keep that email: the same link works for every OCATECH webinar.`,
    );
  }

  return jsonResponse({
    ok: true,
    message: "Check your inbox. Your personal join link is on the way.",
    emailSent: true,
    title,
    scheduledAt: session?.status === "scheduled" ? session?.scheduled_at || null : null,
    scheduledEndAt: session?.status === "scheduled" ? session?.scheduled_end_at || null : null,
    confirmed: alreadyConfirmed,
  });
}
