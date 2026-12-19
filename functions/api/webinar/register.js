// POST /api/webinar/register — Anyone can register an email for a webinar.
// Stores a hashed one-time join token and emails the join link.
// The token is never returned in the response.

import { isValidEmail, normalizeEmail } from "../../lib/auth.js";
import { canEmailStudents, sendTransactionalEmail, usesAppsScriptRelay } from "../../lib/email.js";
import { webinarInviteEmail } from "../../lib/email-templates.js";
import { hashIp, jsonResponse, overDailyLimit } from "../../lib/seminar-verify.js";
import { relayRemaining } from "../../lib/relay-budget.js";
import {
  WEBINAR_OTP_COOLDOWN_SECONDS,
  WEBINAR_OTP_TTL_MINUTES,
  countWebinarSeats,
  currentWebinarSession,
  deriveNameFromEmail,
  formatWebinarWhen,
  getWebinarBooking,
  makeWebinarOtp,
  makeWebinarToken,
  parseSqlUtc,
  registrationOccupiesSeat,
  sessionIsBookable,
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
function htmlPage(title, message, status = 200, extraHtml = "") {
  const hasForm = extraHtml.includes("<form");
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
    ${extraHtml}
    <p><a href="/webinar/#register" style="color:#ff6600;">Back to webinars</a></p>
  </main>
</body>
</html>`, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      // This one small page has no scripts; allow its inline styles only.
      "Content-Security-Policy": `default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action ${hasForm ? "'self'" : "'none'"}`,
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

  // Look up existing registration so returning users keep their seat and saved name.
  let previous = null;
  try {
    previous = await env.DB.prepare(
      "SELECT id, token_hash, name, revoked_at, confirmed_at, verified_at, unsubscribed_at, otp_hash, otp_expires_at, otp_attempts, otp_sent_at FROM webinar_registrations WHERE email = ?",
    )
      .bind(email)
      .first();
  } catch {}

  // Do not send a second code within the cooldown window.
  if (previous?.otp_sent_at) {
    const sentAt = parseSqlUtc(previous.otp_sent_at);
    if (sentAt) {
      const elapsed = Math.floor((Date.now() - sentAt.getTime()) / 1000);
      if (elapsed >= 0 && elapsed < WEBINAR_OTP_COOLDOWN_SECONDS) {
        const wait = WEBINAR_OTP_COOLDOWN_SECONDS - elapsed;
        return fail(`Please wait ${wait} seconds before asking for a new code.`, 429);
      }
    }
  }

  const savedName = name.length >= 2
    ? name
    : (String(previous?.name || "").trim().slice(0, 80) || deriveNameFromEmail(email));

  // Only verified or paid bookings fill the room. A pending booking for this
  // same email does not use a seat yet.
  const bookable = sessionIsBookable(session);
  const maxRegistrants = bookable ? Math.max(0, Math.floor(Number(session?.max_registrants || 0))) : 0;
  let previousBooking = null;
  if (previous?.id && bookable) {
    previousBooking = await getWebinarBooking(env.DB, session.id, previous.id).catch(() => null);
  }
  const previousHoldsSeat = Boolean(previousBooking && registrationOccupiesSeat(previousBooking, session));
  if (maxRegistrants > 0 && !previousHoldsSeat) {
    try {
      const currentCount = await countWebinarSeats(env.DB, session);
      if (currentCount >= maxRegistrants) {
        return fail(`This webinar has reached the maximum of ${maxRegistrants} registrations.`, 400);
      }
    } catch {
      // Fail open if counting is temporarily unavailable rather than blocking all sign-ups.
    }
  }

  if (usesAppsScriptRelay(env)) {
    const remainingRelay = await relayRemaining(env.DB).catch(() => 90);
    if (remainingRelay <= 0) {
      return fail("Daily email limit reached. Please message us on WhatsApp and we will send your link.", 503);
    }
  }

  const { hash } = await makeWebinarToken();
  const { code: otpCode, hash: otpHash } = await makeWebinarOtp();

  try {
    await env.DB.prepare(
      `INSERT INTO webinar_registrations (email, name, token_hash, ip_hash, confirmed_at, otp_hash, otp_expires_at, otp_attempts, otp_sent_at)
       VALUES (?, ?, ?, ?, CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END, ?, datetime('now', '+15 minutes'), 0, datetime('now'))
       ON CONFLICT(email) DO UPDATE SET
         name = excluded.name,
         token_hash = excluded.token_hash,
         ip_hash = excluded.ip_hash,
         revoked_at = NULL,
         confirmed_at = CASE WHEN ? = 1 THEN COALESCE(webinar_registrations.confirmed_at, datetime('now')) ELSE webinar_registrations.confirmed_at END,
         unsubscribed_at = CASE WHEN ? = 1 THEN NULL ELSE webinar_registrations.unsubscribed_at END,
         otp_hash = excluded.otp_hash,
         otp_expires_at = excluded.otp_expires_at,
         otp_attempts = 0,
         otp_sent_at = datetime('now'),
         created_at = datetime('now')`,
    )
      .bind(
        email, savedName, hash, ipHash, wantsReminders ? 1 : 0, otpHash,
        wantsReminders ? 1 : 0, wantsReminders ? 1 : 0,
      )
      .run();
  } catch (error) {
    console.error("webinar register failed:", error);
    return fail("Registration failed. Please try again.", 500);
  }

  const title = session?.title || "OCATECH live webinar";
  const start = session?.status === "scheduled" && session?.scheduled_at ? parseSqlUtc(session.scheduled_at) : null;
  const when = start ? formatWebinarWhen(start) : "";
  const alreadyConfirmed = wantsReminders || (Boolean(previous?.confirmed_at) && !previous?.unsubscribed_at);

  let emailSent = false;
  try {
    emailSent = await sendTransactionalEmail(env, {
      to: email,
      subject: `Your OCATECH webinar code: ${otpCode}`,
      text: [
        `Enter this code on the webinar page (expires in ${WEBINAR_OTP_TTL_MINUTES} minutes):`,
        otpCode,
      ].join("\n"),
      html: webinarInviteEmail({
        otpCode,
        otpMinutes: WEBINAR_OTP_TTL_MINUTES,
      }),
      fromName: "OCATECH Digital Solutions",
    });
  } catch (error) {
    console.error("webinar invite email failed:", error);
  }

  if (!emailSent) {
    try {
      if (previous) {
        await env.DB.prepare(
          `UPDATE webinar_registrations
           SET token_hash = ?, name = ?, revoked_at = ?, confirmed_at = ?, unsubscribed_at = ?,
               otp_hash = ?, otp_expires_at = ?, otp_attempts = ?, otp_sent_at = ?
           WHERE email = ?`,
        )
          .bind(
            previous.token_hash,
            previous.name,
            previous.revoked_at,
            previous.confirmed_at ?? null,
            previous.unsubscribed_at ?? null,
            previous.otp_hash ?? null,
            previous.otp_expires_at ?? null,
            Number(previous.otp_attempts || 0),
            previous.otp_sent_at ?? null,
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

  // Claim a pending seat for this webinar. The code still has to be entered
  // before the seat counts toward capacity. With no open webinar, the email is
  // saved as an identity only.
  if (bookable) {
    try {
      const registration = await env.DB.prepare(
        "SELECT id FROM webinar_registrations WHERE email = ?",
      )
        .bind(email)
        .first();
      if (registration?.id) {
        await env.DB.prepare(
          `INSERT OR IGNORE INTO webinar_bookings (session_id, registration_id, verified_at)
           VALUES (?, ?, NULL)`,
        )
          .bind(session.id, registration.id)
          .run();
      }
    } catch (bookingError) {
      console.error("webinar pending booking failed:", bookingError);
    }
  }

  if (isForm) {
    return htmlPage(
      "Enter your 6-digit code",
      `We emailed a 6-digit code to ${email}${when ? ` for ${title} (${when})` : ""}. Enter it below to unlock the webinar room.`,
      200,
      `<form method="post" action="/api/webinar/verify-code" style="margin:0 0 18px;">
        <input type="hidden" name="email" value="${escapeHtml(email)}">
        <input type="hidden" name="reminders" value="${wantsReminders ? "true" : ""}">
        <label for="otp-code" style="display:block;font-weight:700;margin-bottom:.4rem;">6-digit code</label>
        <input id="otp-code" name="code" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="one-time-code" style="display:block;width:100%;max-width:14rem;padding:.7rem;margin-bottom:.8rem;border-radius:6px;border:1px solid #2e4570;background:#071125;color:#ffffff;font-size:1.25rem;letter-spacing:.25rem;text-align:center;">
        <button type="submit" style="display:block;width:100%;max-width:14rem;background:#ff6600;color:#071125;border:0;border-radius:6px;padding:12px 18px;font:inherit;font-weight:700;cursor:pointer;">Verify &amp; continue</button>
      </form>`,
    );
  }

  return jsonResponse({
    ok: true,
    step: "verify",
    message: "Enter the 6-digit code sent to your email.",
    emailSent: true,
    title,
    scheduledAt: session?.status === "scheduled" ? session?.scheduled_at || null : null,
    scheduledEndAt: session?.status === "scheduled" ? session?.scheduled_end_at || null : null,
    confirmed: alreadyConfirmed,
  });
}
