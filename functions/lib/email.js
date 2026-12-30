/**
 * Shared outbound transactional email sender for Cloudflare Workers.
 *
 * Transport priority (for now the owner uses the current Gmail relay):
 *   1. Google Apps Script Gmail Web App (`APPS_SCRIPT_URL` + `APPS_SCRIPT_SECRET`)
 *   2. Resend with a verified custom-domain sender (`RESEND_API_KEY` + non-`resend.dev` `RESEND_FROM`)
 *   3. Resend sandbox (`onboarding@resend.dev`) only when `allowSandboxResend` is true (owner inbox alerts)
 *
 * Every successful Apps Script send is counted against the daily Gmail relay
 * budget. Resend sends do not use that budget. When the relay is down, a
 * verified Resend sender is tried next; for owner alerts the sandbox Resend
 * sender is also tried before giving up.
 */

import { normalizeEmail, isValidEmail } from "./auth.js";
import { recordRelaySends } from "./relay-budget.js";

/** Load Resend config from app_settings into env when env vars are empty. */
export async function loadResendConfig(env) {
  if (!env?.DB) return env;
  try {
    const rows = await env.DB.prepare(
      "SELECT key, value FROM app_settings WHERE key IN ('resend_api_key', 'resend_from')",
    ).all();
    for (const row of rows?.results || []) {
      if (row.key === "resend_api_key" && !String(env.RESEND_API_KEY || "").trim() && row.value) {
        env.RESEND_API_KEY = String(row.value).trim();
      }
      if (row.key === "resend_from" && !String(env.RESEND_FROM || "").trim() && row.value) {
        env.RESEND_FROM = String(row.value).trim();
      }
    }
  } catch (error) {
    console.error("email: could not load Resend config from app_settings", error?.message);
  }
  return env;
}

/** Return true when RESEND_FROM is configured with a verified domain rather than resend.dev. */
export function hasVerifiedResendSender(env) {
  const from = String(env?.RESEND_FROM || "").trim();
  return Boolean(from && !from.toLowerCase().includes("resend.dev"));
}

/**
 * Some Google accounts copy the Web App URL with an account index in it
 * (`/macros/u/2/s/.../exec`). That form only works inside that browser
 * session and answers a server-to-server POST with a 404, which looks like a
 * dead relay. Strip the index so the plain `/macros/s/.../exec` form is used.
 */
export function normalizeAppsScriptUrl(raw) {
  return String(raw || "")
    .trim()
    .replace(/\/macros\/u\/\d+(?=\/)/i, "/macros");
}

/** Return true when the Google Apps Script Gmail relay URL and secret are both set. */
export function hasAppsScriptEmail(env) {
  const url = normalizeAppsScriptUrl(env?.APPS_SCRIPT_URL);
  const secret = String(env?.APPS_SCRIPT_SECRET || "").trim();
  return Boolean(url.startsWith("https://") && secret);
}

/** Student-facing emails require a verified Resend domain or the Google Apps Script Gmail relay. */
export function canEmailStudents(env) {
  return Boolean((env?.RESEND_API_KEY && hasVerifiedResendSender(env)) || hasAppsScriptEmail(env));
}

/** Owner alerts can also fall back to Resend's sandbox sender when NOTIFY_EMAIL is set. */
export function canEmailOwner(env) {
  return Boolean(env?.NOTIFY_EMAIL && (canEmailStudents(env) || env?.RESEND_API_KEY));
}

/** Which provider sendTransactionalEmail will try first. */
export function emailTransport(env) {
  if (hasAppsScriptEmail(env)) return "apps-script";
  if (env?.RESEND_API_KEY && hasVerifiedResendSender(env)) return "resend";
  if (env?.RESEND_API_KEY) return "resend-sandbox";
  return "none";
}

/** True when the Gmail relay is configured, so its daily cap applies. */
export function usesAppsScriptRelay(env) {
  return hasAppsScriptEmail(env);
}

function sandboxFrom(env, requested) {
  const candidates = [requested, env?.RESEND_FROM]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
  return candidates.find((value) => /onboarding@resend\.dev/i.test(value))
    || "OCATECH website <onboarding@resend.dev>";
}

function cleanRecipients(to) {
  const list = Array.isArray(to) ? to : [to];
  return list.map((addr) => normalizeEmail(addr)).filter((addr) => isValidEmail(addr));
}

async function sendViaResend(env, { toList, from, replyTo, subject, text, html, headers }) {
  const payload = {
    from,
    to: toList,
    subject,
    text,
  };
  if (html) payload.html = html;
  if (replyTo && isValidEmail(normalizeEmail(replyTo))) {
    payload.reply_to = normalizeEmail(replyTo);
  }
  if (headers && typeof headers === "object") payload.headers = headers;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  return response.ok;
}

async function sendViaAppsScript(env, { toList, fromName, replyTo, subject, text, htmlBody, headers }) {
  const payload = {
    secret: String(env.APPS_SCRIPT_SECRET).trim(),
    to: toList.join(", "),
    subject,
    text: text || "",
    fromName: fromName || "OCATECH Digital Solutions",
  };
  if (htmlBody) payload.htmlBody = htmlBody;
  if (replyTo && isValidEmail(normalizeEmail(replyTo))) {
    payload.replyTo = normalizeEmail(replyTo);
  }
  // Only the updated relay script reads these; older scripts ignore them and
  // the unsubscribe link still works from the email body.
  if (headers && typeof headers === "object") payload.headers = headers;
  const response = await fetch(normalizeAppsScriptUrl(env.APPS_SCRIPT_URL), {
    method: "POST",
    redirect: "follow",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) return false;
  const raw = await response.text().catch(() => "");
  if (!raw) return true;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && (parsed.ok === false || parsed.status === "error")) {
      console.error("email: apps script rejected request", { error: parsed.error || parsed.message || "unknown" });
      return false;
    }
    return Boolean(parsed?.ok || parsed?.status === "success");
  } catch {
    // Non-JSON HTML from Apps Script typically means Web App access is not set to "Anyone".
    console.error("email: apps script returned non-JSON response");
    return false;
  }
}

/** Send one plain-text or HTML transactional email using the highest-priority configured provider. */
export async function sendTransactionalEmail(env, {
  to,
  subject,
  text,
  html,
  from,
  fromName = "OCATECH Digital Solutions",
  replyTo,
  headers,
  allowSandboxResend = false,
}) {
  const toList = cleanRecipients(to);
  if (toList.length === 0 || !subject || (!text && !html)) return false;

  await loadResendConfig(env);

  // The Gmail relay is the current sender. Resend is only the fallback until
  // the owner adds a verified domain.
  if (hasAppsScriptEmail(env)) {
    const sent = await sendViaAppsScript(env, {
      toList,
      fromName,
      replyTo,
      subject,
      text,
      htmlBody: html,
      headers,
    });
    if (sent) {
      await recordRelaySends(env.DB, 1);
      return true;
    }

    // Relay down: a verified Resend sender is the next route. It does not use
    // the Gmail budget.
    if (env?.RESEND_API_KEY && hasVerifiedResendSender(env)) {
      return sendViaResend(env, {
        toList,
        from: String(env.RESEND_FROM).trim(),
        replyTo,
        subject,
        text,
        html,
        headers,
      });
    }

    // Owner alerts can still arrive through Resend's free test sender when
    // the Gmail relay is down. These sends do not use the Gmail budget.
    if (allowSandboxResend && env?.RESEND_API_KEY) {
      return sendViaResend(env, {
        toList,
        from: sandboxFrom(env, from),
        replyTo,
        subject,
        text,
        html,
        headers,
      });
    }
    return false;
  }

  if (env?.RESEND_API_KEY && hasVerifiedResendSender(env)) {
    return sendViaResend(env, {
      toList,
      from: String(from || env.RESEND_FROM).trim(),
      replyTo,
      subject,
      text,
      html,
      headers,
    });
  }

  if (allowSandboxResend && env?.RESEND_API_KEY) {
    return sendViaResend(env, {
      toList,
      from: sandboxFrom(env, from),
      replyTo,
      subject,
      text,
      html,
      headers,
    });
  }

  return false;
}
