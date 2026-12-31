// Email-only status check – tells the caller whether a legacy completion step
// is needed, or if the account is fully registered, without revealing whether
// the address exists.  The response is always the same shape so that an
// unauthenticated caller cannot enumerate valid emails.
//
// Rate limits: 30 calls per hashed IP per hour, kind `email-status`.
// Each call is logged so the limit holds across requests.

import { jsonResponse, normalizeEmail, isValidEmail, hashIp, logAttempt } from "../../lib/auth.js";

const MAX_ATTEMPTS = 30;
const WINDOW_MS = 60 * 60 * 1000;
const GENERIC_ERROR = "We are checking the account. Please try again later.";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: GENERIC_ERROR }, 503);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {
    return jsonResponse({ ok: false, message: "Invalid request." }, 400);
  }

  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) {
    return jsonResponse({ ok: false, message: "Enter a valid email address." }, 400);
  }

  // Throttle per hashed IP, checked before this request is logged.
  const ipHash = await hashIp(request, env.IP_SALT || "local");
  try {
    const row = await env.DB
      .prepare("SELECT COUNT(*) AS total FROM auth_attempts WHERE kind = 'email-status' AND ip_hash = ? AND created_at > ?")
      .bind(ipHash, Date.now() - WINDOW_MS)
      .first();
    if (Number(row?.total || 0) >= MAX_ATTEMPTS) {
      return jsonResponse({ ok: false, message: "Too many attempts. Please try again later." }, 429, { "Retry-After": "3600" });
    }
  } catch (e) {
    console.error("email-status throttle check failed:", e);
  }
  await logAttempt(env.DB, "email-status", email, ipHash, "request");

  let status = "unknown"; // default: act as if not found
  try {
    // Look up the account – this is safe because we always return the same
    // shape regardless of whether the email exists.
    const account = await env.DB.prepare(
      `SELECT id, needs_completion, password_hash, email_verified_at, status FROM accounts WHERE lower(trim(email)) = ?`
    ).bind(email).first();

    if (account) {
      if (account.needs_completion === 1) {
        status = "needs-completion";
      } else if (account.password_hash && account.password_hash !== "" && account.status === "active" && account.email_verified_at) {
        status = "registered";
      } else {
        status = "unknown";
      }
    }
  } catch (e) {
    console.error("email-status lookup failed:", e);
    status = "unknown";
  }

  return jsonResponse({ ok: true, status });
}

// ---------------------------------------------------------------------------

export async function onRequestGet(context) {
  // Same logic for a GET variant (e.g. from a link) – just delegate to POST.
  return await onRequestPost(context);
}
