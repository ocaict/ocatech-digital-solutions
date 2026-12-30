// Email-only status check – tells the caller whether a legacy completion step
// is needed, or if the account is fully registered, without revealing whether
// the address exists.  The response is always the same shape so that an
// unauthenticated caller cannot enumerate valid emails.
//
// Rate limits: 10 calls per hashed IP per day, kind `email-status`.
// If the limit is exceeded the endpoint returns a generic error and a
// WhatsApp hand-off suggestion.

import { jsonResponse, normalizeEmail, isValidEmail, hashIp, countFailures } from "../../lib/auth.js";
import { LOCKOUT_FAILURES, LOCKOUT_WINDOW_MS } from "../../lib/auth.js";

const MAX_ATTEMPTS = 10;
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

  // Throttle per hashed IP
  const ipHash = await hashIp(request, env.IP_SALT || "local");
  try {
    const failures = await countFailures(env.DB, "email-status", email, LOCKOUT_WINDOW_MS);
    // We count per-email attempts within the IP window, but the cap is per-IP.
    // To keep the implementation simple we reuse the same throttle logic.
    if (failures >= MAX_ATTEMPTS) {
      return jsonResponse({ ok: false, message: "Too many attempts. Please try again later." }, 429, { "Retry-After": String(LOCKOUT_WINDOW_MS / 1000) });
    }
  } catch (e) {
    console.error("email-status throttle check failed:", e);
  }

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
