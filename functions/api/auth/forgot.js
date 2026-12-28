// Self-service password reset request.
//
// Always responds with a generic confirmation for valid syntax so strangers
// cannot probe which email addresses have accounts. Rate-limited per IP and per email.
// Works for accounts (the sign-in identity) and falls back to a legacy student
// row without an account yet.

import { config } from "../../generated/chat-facts.mjs";
import {
  jsonResponse,
  normalizeEmail,
  isValidEmail,
  findStudentByEmail,
  issueAuthToken,
  hashIp,
  logAttempt,
} from "../../lib/auth.js";
import { findAccountByEmail, issueAccountResetCode } from "../../lib/accounts.js";
import { canEmailStudents, sendTransactionalEmail } from "../../lib/email.js";

const GENERIC_OK =
  "If that email address is registered, we have sent a password reset link and code. Check your inbox (and spam folder).";
const IP_RESET_LIMIT = 10;
const EMAIL_RESET_LIMIT = 3;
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
    return jsonResponse({ ok: false, message: "Password reset is temporarily unavailable." }, 503);
  }

  const body = await readBody(request);
  const email = normalizeEmail(body.email);

  if (!isValidEmail(email)) {
    return jsonResponse({ ok: false, message: "Enter a valid email address." }, 400);
  }

  const ipHash = await hashIp(request, env.IP_SALT || "local");
  const cutoff = Date.now() - WINDOW_MS;

  try {
    const ipRow = await env.DB
      .prepare("SELECT COUNT(*) AS total FROM auth_attempts WHERE kind = 'forgot' AND ip_hash = ? AND created_at > ?")
      .bind(ipHash, cutoff)
      .first();
    if (Number(ipRow?.total || 0) >= IP_RESET_LIMIT) {
      return jsonResponse({
        ok: false,
        message: "Too many reset requests from this connection. Wait an hour or message us on WhatsApp.",
      }, 429, { "Retry-After": "3600" });
    }
  } catch (error) {
    console.error("forgot ip throttle check failed:", error);
  }

  let emailThrottled = false;
  try {
    const emailRow = await env.DB
      .prepare("SELECT COUNT(*) AS total FROM auth_attempts WHERE kind = 'forgot' AND identifier = ? AND created_at > ?")
      .bind(email, cutoff)
      .first();
    emailThrottled = Number(emailRow?.total || 0) >= EMAIL_RESET_LIMIT;
  } catch {}

  await logAttempt(env.DB, "forgot", email, ipHash, emailThrottled ? "throttled" : "request");

  const emailEnabled = canEmailStudents(env);

  if (!emailThrottled && emailEnabled) {
    try {
      let recipient = null;
      let code = "";

      const account = await findAccountByEmail(env.DB, email);
      if (account) {
        if (account.status === "active") {
          recipient = { email: account.email, name: account.name };
          ({ code } = await issueAccountResetCode(env.DB, account.id));
        }
      } else {
        const student = await findStudentByEmail(env.DB, email);
        if (student && student.status !== "suspended" && student.status !== "archived") {
          recipient = { email: student.email, name: student.name };
          ({ code } = await issueAuthToken(env.DB, student.student_id, "reset", 60 * 60 * 1000));
        }
      }

      if (recipient) {
        const siteUrl = config.siteUrl || "https://ict.ocatech.workers.dev";
        const resetUrl = `${siteUrl}/portal/reset/?email=${encodeURIComponent(recipient.email)}&code=${encodeURIComponent(code)}`;

        await sendTransactionalEmail(env, {
          from: env.RESEND_FROM ? env.RESEND_FROM.trim() : undefined,
          fromName: "OCATECH Digital Solutions",
          to: recipient.email,
          subject: "Reset your OCATECH account password",
          text: [
            `Hello ${recipient.name || "there"},`,
            "",
            "We received a request to reset your OCATECH account password.",
            "",
            `Open this link to choose a new password: ${resetUrl}`,
            `Or enter this reset code manually: ${code}`,
            "",
            "This code works once and expires in 1 hour. If you did not request a reset, you can ignore this email.",
            "",
            "Need help? Message us on WhatsApp: https://wa.me/2348165321429",
            "OCATECH Digital Solutions · 62 New Market Road, Onitsha",
          ].join("\n"),
        }).catch((err) => {
          console.error("auth/forgot email send error:", { message: err?.message });
        });
      }
    } catch (error) {
      console.error("auth/forgot lookup/send error:", { message: error?.message });
    }
  }

  return jsonResponse({
    ok: true,
    message: GENERIC_OK,
    emailEnabled,
  });
}
