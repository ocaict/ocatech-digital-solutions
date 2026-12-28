// Send a new 6-digit account code.
//
// Always replies with the same generic message so strangers cannot probe which
// email addresses have accounts. Per-IP rate limit: 10 requests per hour.
// Cooldown per account: 60 seconds (the reply carries retryAfter).

import {
  jsonResponse,
  normalizeEmail,
  isValidEmail,
  hashIp,
  logAttempt,
} from "../../lib/auth.js";
import {
  findAccountByEmail,
  issueVerifyCode,
  latestAccountToken,
  cooldownSeconds,
} from "../../lib/accounts.js";
import { accountEmailReady, sendVerifyCodeEmail } from "../../lib/account-mail.js";

const GENERIC_OK = "If that email has an account waiting for confirmation, we sent a new code.";
const IP_LIMIT = 10;

async function readBody(request) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return request.json().catch(() => ({}));
  }
  const form = await request.formData().catch(() => null);
  return form ? Object.fromEntries(form.entries()) : {};
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Service is temporarily unavailable." }, 503);
  }
  if (!accountEmailReady(env)) {
    return jsonResponse({
      ok: false,
      message: "Email sign-up is temporarily unavailable. Please try again later or message us on WhatsApp.",
    }, 503);
  }

  const body = await readBody(request);
  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) {
    return jsonResponse({ ok: false, message: "Enter a valid email address." }, 400);
  }

  const ipHash = await hashIp(request, env.IP_SALT || "local");
  try {
    const row = await env.DB
      .prepare("SELECT COUNT(*) AS total FROM auth_attempts WHERE kind = 'resend-verify' AND ip_hash = ? AND created_at > ?")
      .bind(ipHash, Date.now() - 60 * 60 * 1000)
      .first();
    if (Number(row?.total || 0) >= IP_LIMIT) {
      return jsonResponse({
        ok: false,
        message: "Too many requests from this connection. Wait an hour or message us on WhatsApp.",
      }, 429, { "Retry-After": "3600" });
    }
  } catch (error) {
    console.error("resend-verify throttle check failed:", error);
  }
  await logAttempt(env.DB, "resend-verify", email, ipHash, "request");

  const account = await findAccountByEmail(env.DB, email);
  if (!account || account.status !== "active") {
    return jsonResponse({ ok: true, message: GENERIC_OK });
  }

  const latest = await latestAccountToken(env.DB, account.id, "verify");
  const wait = cooldownSeconds(latest);
  if (wait > 0) {
    return jsonResponse({ ok: true, message: GENERIC_OK, retryAfter: wait }, 200, { "Retry-After": String(wait) });
  }

  try {
    const { code } = await issueVerifyCode(env.DB, account.id);
    const sent = await sendVerifyCodeEmail(env, {
      account,
      code,
      alreadyVerified: Boolean(account.email_verified_at),
    });
    if (!sent) {
      await env.DB.prepare("DELETE FROM account_tokens WHERE account_id = ? AND kind = 'verify' AND used_at IS NULL")
        .bind(account.id).run().catch(() => {});
      return jsonResponse({ ok: false, message: "We could not send the email right now. Please try again in a minute." }, 502);
    }
  } catch (error) {
    console.error("resend-verify failed:", error);
    return jsonResponse({ ok: false, message: "We could not send the email right now. Please try again in a minute." }, 500);
  }

  return jsonResponse({ ok: true, message: GENERIC_OK });
}
