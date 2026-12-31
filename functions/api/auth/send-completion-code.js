// Send a 6-digit code to complete a legacy (manually added) registration.
//
// Only accounts with needs_completion = 1 and active status receive a code.
// Always replies with a generic message so strangers cannot probe which
// addresses are pending.

import {
  jsonResponse,
  normalizeEmail,
  isValidEmail,
  hashIp,
  logAttempt,
} from "../../lib/auth.js";
import {
  findAccountByEmail,
  issueCompletionCode,
  latestAccountToken,
  cooldownSeconds,
} from "../../lib/accounts.js";
import { accountEmailReady, sendCompletionCodeEmail } from "../../lib/account-mail.js";

const GENERIC_OK = "If that email is pending registration, we sent a code. Check your inbox (and spam folder).";
const IP_LIMIT = 10;
const EMAIL_LIMIT = 3;
const WINDOW_MS = 60 * 60 * 1000;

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
      message: "Registration completion is temporarily unavailable. Please try again later or message us on WhatsApp.",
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
      .prepare("SELECT COUNT(*) AS total FROM auth_attempts WHERE kind = 'send-completion-code' AND ip_hash = ? AND created_at > ?")
      .bind(ipHash, Date.now() - WINDOW_MS)
      .first();
    if (Number(row?.total || 0) >= IP_LIMIT) {
      return jsonResponse({
        ok: false,
        message: "Too many requests from this connection. Wait an hour or message us on WhatsApp.",
      }, 429, { "Retry-After": "3600" });
    }
  } catch (error) {
    console.error("send-completion-code ip throttle failed:", error);
  }

  const account = await findAccountByEmail(env.DB, email);
  if (!account || account.status !== "active" || account.needs_completion !== 1) {
    await logAttempt(env.DB, "send-completion-code", email, ipHash, "request");
    return jsonResponse({ ok: true, message: GENERIC_OK });
  }

  // Per-email limit. Checked before this request is logged so a full quota
  // does not count the request it is blocking.
  let emailLimited = false;
  try {
    const emailRow = await env.DB
      .prepare("SELECT COUNT(*) AS total FROM auth_attempts WHERE kind = 'send-completion-code' AND identifier = ? AND created_at > ?")
      .bind(email, Date.now() - WINDOW_MS)
      .first();
    if (Number(emailRow?.total || 0) >= EMAIL_LIMIT) emailLimited = true;
  } catch {}
  await logAttempt(env.DB, "send-completion-code", email, ipHash, "request");
  if (emailLimited) {
    return jsonResponse({ ok: true, message: GENERIC_OK, retryAfter: 600 }, 200, { "Retry-After": "600" });
  }

  const latest = await latestAccountToken(env.DB, account.id, "completion");
  const wait = cooldownSeconds(latest);
  if (wait > 0) {
    return jsonResponse({ ok: true, message: GENERIC_OK, retryAfter: wait }, 200, { "Retry-After": String(wait) });
  }

  try {
    const { code } = await issueCompletionCode(env.DB, account.id);
    const sent = await sendCompletionCodeEmail(env, { account, code });
    if (!sent) {
      await env.DB
        .prepare("DELETE FROM account_tokens WHERE account_id = ? AND kind = 'completion' AND used_at IS NULL")
        .bind(account.id)
        .run()
        .catch(() => {});
      return jsonResponse({ ok: false, message: "We could not send the email right now. Please try again in a minute." }, 502);
    }
  } catch (error) {
    console.error("send-completion-code failed:", error);
    return jsonResponse({ ok: false, message: "We could not send the email right now. Please try again in a minute." }, 500);
  }

  return jsonResponse({ ok: true, message: GENERIC_OK });
}
