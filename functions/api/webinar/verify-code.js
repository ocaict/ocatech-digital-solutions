// POST /api/webinar/verify-code — Verify a 6-digit email code and issue a 90-day attendee cookie.
// Accepts { email, code, reminders? } as JSON or form-urlencoded.

import { isValidEmail, jsonResponse, normalizeEmail, timingSafeEqualHex } from "../../lib/auth.js";
import { hashIp, overDailyLimit } from "../../lib/seminar-verify.js";
import {
  WEBINAR_OTP_MAX_ATTEMPTS,
  bookVerifiedAttendee,
  createWebinarCookie,
  currentWebinarSession,
  makeWebinarToken,
  parseSqlUtc,
  sessionIsBookable,
  sha256Hex,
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

function htmlPage(title, message, status = 200, headers = {}) {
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
    <p><a href="/webinar/" style="color:#ff6600;">Back to webinars</a></p>
  </main>
</body>
</html>`, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      ...headers,
    },
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  const contentType = String(request.headers.get("content-type") || "").toLowerCase();
  const isForm = contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data");
  const fail = (message, status) => (isForm
    ? htmlPage("Could not verify code", message, status)
    : jsonResponse({ ok: false, message }, status));

  if (!env.DB) {
    return fail("Verification is unavailable right now.", 503);
  }

  const body = await readBody(request);
  const email = normalizeEmail(String(body.email || "").slice(0, 200));
  const code = String(body.code || "").replace(/\D/g, "");
  const wantsReminders = body.reminders === true || body.reminders === "true" || body.reminders === "on" || body.reminders === "1";

  if (!isValidEmail(email)) {
    return fail("Please enter your registered email address.", 400);
  }
  if (code.length !== 6) {
    return fail("Enter the 6-digit code from your email.", 400);
  }

  const ipHash = await hashIp(request, env.IP_SALT || "local");
  let limited = false;
  try {
    limited = await overDailyLimit(env, ipHash, "webinar_verify", 30);
  } catch {}
  if (limited) {
    return fail("Too many verification attempts today. Please try again tomorrow.", 429);
  }

  let row;
  try {
    row = await env.DB.prepare(
      `SELECT id, email, name, revoked_at, otp_hash, otp_expires_at, otp_attempts
       FROM webinar_registrations WHERE email = ?`,
    )
      .bind(email)
      .first();
  } catch (error) {
    console.error("webinar verify-code lookup failed:", error);
    return fail("Verification is unavailable right now.", 500);
  }

  if (!row || row.revoked_at || !row.otp_hash || !row.otp_expires_at) {
    return fail("Request a fresh code and try again.", 400);
  }

  const expiresAt = parseSqlUtc(row.otp_expires_at);
  if (!expiresAt || expiresAt.getTime() <= Date.now()) {
    return fail("That code has expired. Request a new code.", 400);
  }

  if (Number(row.otp_attempts || 0) >= WEBINAR_OTP_MAX_ATTEMPTS) {
    await env.DB.prepare(
      "UPDATE webinar_registrations SET otp_hash = NULL, otp_expires_at = NULL WHERE id = ?",
    )
      .bind(row.id)
      .run()
      .catch(() => {});
    return fail("Too many wrong attempts. Request a new code.", 400);
  }

  const submittedHash = await sha256Hex(code);
  if (!timingSafeEqualHex(submittedHash, row.otp_hash)) {
    const nextAttempts = Number(row.otp_attempts || 0) + 1;
    if (nextAttempts >= WEBINAR_OTP_MAX_ATTEMPTS) {
      await env.DB.prepare(
        "UPDATE webinar_registrations SET otp_hash = NULL, otp_expires_at = NULL, otp_attempts = ? WHERE id = ?",
      )
        .bind(nextAttempts, row.id)
        .run()
        .catch(() => {});
      return fail("Too many wrong attempts. Request a new code.", 400);
    }
    await env.DB.prepare(
      "UPDATE webinar_registrations SET otp_attempts = ? WHERE id = ?",
    )
      .bind(nextAttempts, row.id)
      .run()
      .catch(() => {});
    return fail("That code did not match. Check the 6 digits and try again.", 400);
  }

  const { token, hash } = await makeWebinarToken();

  try {
    await env.DB.prepare(
      `UPDATE webinar_registrations
       SET token_hash = ?,
           otp_hash = NULL,
           otp_expires_at = NULL,
           otp_attempts = 0,
           revoked_at = NULL,
           confirmed_at = COALESCE(confirmed_at, datetime('now')),
           verified_at = COALESCE(verified_at, datetime('now')),
           unsubscribed_at = CASE WHEN ? = 1 THEN NULL ELSE unsubscribed_at END
       WHERE id = ?`,
    )
      .bind(hash, wantsReminders ? 1 : 0, row.id)
      .run();
  } catch (error) {
    console.error("webinar verify-code update failed:", error);
    return fail("Could not finish verification. Please try again.", 500);
  }

  // Verify the seat for the current webinar. With no open webinar, the email
  // is verified as an identity only.
  let booked = false;
  let full = false;
  let sessionId = null;
  try {
    const session = await currentWebinarSession(env.DB).catch(() => null);
    if (sessionIsBookable(session)) {
      const result = await bookVerifiedAttendee(env.DB, { id: row.id }, session);
      if (!result.ok && result.reason === "full") {
        // Verified, but the room filled while the code was being typed. The
        // browser still gets its cookie so the page can offer the waitlist.
        full = true;
      }
      booked = Boolean(result.ok);
      sessionId = session.id;
    }
  } catch (bookingError) {
    console.error("webinar verify booking failed:", bookingError);
  }

  const setCookie = createWebinarCookie(token);

  if (isForm) {
    const origin = new URL(request.url).origin;
    return new Response(null, {
      status: 302,
      headers: {
        Location: `${origin}/webinar/join/`,
        "Set-Cookie": setCookie,
        "Cache-Control": "no-store",
      },
    });
  }

  return jsonResponse(
    {
      ok: true,
      verified: true,
      booked,
      full,
      sessionId,
      email: row.email,
      name: row.name,
      joinUrl: "/webinar/join/",
    },
    200,
    { "Set-Cookie": setCookie },
  );
}
