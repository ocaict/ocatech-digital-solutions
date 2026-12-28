// Create an OCATECH account with email + password.
//
// Open to everyone: students and non-students. The account is not usable until
// the 6-digit code sent to the email address is confirmed.
//
// Notes:
//   - The reply is the same for a new and an existing email (no enumeration).
//   - An existing account gets a sign-in code by email, so a repeated sign-up
//     does not leave the person stuck.
//   - Honeypot field `website` must stay empty.
//   - Rate limit: 5 sign-up requests per hashed IP per day.

import {
  jsonResponse,
  clean,
  normalizeEmail,
  normalizePhone,
  isValidEmail,
  validatePassword,
  hashSecret,
  pinIterations,
  hashIp,
  logAttempt,
} from "../../lib/auth.js";
import {
  findAccountByEmail,
  createAccount,
  issueVerifyCode,
  latestAccountToken,
  cooldownSeconds,
} from "../../lib/accounts.js";
import { accountEmailReady, sendVerifyCodeEmail } from "../../lib/account-mail.js";

const CHECK_EMAIL =
  "Check your email. If the address is new, we sent a 6-digit code to finish creating your account. If you already have an account, the code signs you in.";
const REGISTER_IP_LIMIT = 5;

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
    return jsonResponse({ ok: false, message: "Sign-up is temporarily unavailable." }, 503);
  }

  const body = await readBody(request);

  // Honeypot: a filled field means a bot. Pretend success and stop.
  if (clean(body.website, 120)) {
    return jsonResponse({ ok: true, message: CHECK_EMAIL });
  }

  if (!accountEmailReady(env)) {
    return jsonResponse({
      ok: false,
      message: "Account sign-up is temporarily unavailable. Please try again later or message us on WhatsApp.",
    }, 503);
  }

  const name = clean(body.name, 80);
  const email = normalizeEmail(body.email);
  const password = String(body.password || "").slice(0, 200);
  const rawPhone = String(body.phone || "").trim();

  if (name.length < 2) {
    return jsonResponse({ ok: false, message: "Enter your full name." }, 400);
  }
  if (!isValidEmail(email)) {
    return jsonResponse({ ok: false, message: "Enter a valid email address." }, 400);
  }
  const passwordError = validatePassword(password, { email });
  if (passwordError) {
    return jsonResponse({ ok: false, message: passwordError }, 400);
  }

  let phone = null;
  if (rawPhone) {
    const normalized = normalizePhone(rawPhone);
    if (!/^0\d{10}$/.test(normalized)) {
      return jsonResponse({ ok: false, message: "Enter a valid phone number, or leave the phone blank." }, 400);
    }
    phone = normalized;
  }

  const ipHash = await hashIp(request, env.IP_SALT || "local");

  try {
    const row = await env.DB
      .prepare("SELECT COUNT(*) AS total FROM auth_attempts WHERE kind = 'register' AND ip_hash = ? AND created_at > ?")
      .bind(ipHash, Date.now() - 24 * 60 * 60 * 1000)
      .first();
    if (Number(row?.total || 0) >= REGISTER_IP_LIMIT) {
      return jsonResponse({
        ok: false,
        message: "Too many sign-up attempts from this connection. Try again tomorrow or message us on WhatsApp.",
      }, 429, { "Retry-After": "86400" });
    }
  } catch (error) {
    console.error("register throttle check failed:", error);
  }
  await logAttempt(env.DB, "register", email, ipHash, "request");

  let account = await findAccountByEmail(env.DB, email);
  let createdNow = false;

  try {
    if (!account) {
      const passwordHash = await hashSecret(password, pinIterations(env));
      account = await createAccount(env.DB, { name, email, phone, passwordHash });
      createdNow = true;
    }

    if (!account) {
      console.error("register: account could not be created");
      return jsonResponse({ ok: false, message: "Could not create the account. Please try again." }, 500);
    }

    if (account.status !== "active") {
      // Disabled account: do not send a code. Keep the reply generic.
      return jsonResponse({ ok: true, message: CHECK_EMAIL });
    }

    // Existing account: respect the resend cooldown, then send a sign-in code.
    if (!createdNow) {
      const latest = await latestAccountToken(env.DB, account.id, "verify");
      if (cooldownSeconds(latest) > 0) {
        return jsonResponse({ ok: true, message: CHECK_EMAIL });
      }
    }

    const { code } = await issueVerifyCode(env.DB, account.id);
    const sent = await sendVerifyCodeEmail(env, {
      account,
      code,
      alreadyVerified: Boolean(account.email_verified_at),
    }).catch((error) => {
      console.error("register: verify email failed:", { message: error?.message });
      return false;
    });

    if (!sent) {
      if (createdNow) {
        // Do not leave an account the person cannot confirm.
        await env.DB.prepare("DELETE FROM account_tokens WHERE account_id = ?").bind(account.id).run().catch(() => {});
        await env.DB.prepare("DELETE FROM accounts WHERE id = ?").bind(account.id).run().catch(() => {});
      } else {
        await env.DB.prepare("DELETE FROM account_tokens WHERE account_id = ? AND kind = 'verify' AND used_at IS NULL")
          .bind(account.id).run().catch(() => {});
      }
      return jsonResponse({
        ok: false,
        message: "We could not send the email right now. Please try again in a minute.",
      }, 502);
    }

    return jsonResponse({ ok: true, message: CHECK_EMAIL });
  } catch (error) {
    console.error("register failed:", error);
    return jsonResponse({ ok: false, message: "Could not create the account. Please try again." }, 500);
  }
}
