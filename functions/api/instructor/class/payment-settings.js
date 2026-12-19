// POST /api/instructor/class/payment-settings — Save the manual bank transfer details.
// The host enters these in the dashboard. The public webinar page shows them only
// when the host turns the display option on and all required fields are filled.

import { verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import {
  isWebinarHost,
  manualPaymentReady,
  sanitizeManualPaymentSettings,
  saveWebinarManualPaymentSettings,
  webinarHostEmail,
} from "../../../lib/webinar.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse({ ok: false, message: "Sign in as the webinar host to save payment details." }, 401);
  }

  if (!isWebinarHost(env, session)) {
    const message = session.email
      ? "Only the configured webinar host can change payment details."
      : `Sign in with ${webinarHostEmail(env)} to change payment details.`;
    return jsonResponse({ ok: false, message }, 403);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const settings = sanitizeManualPaymentSettings(body?.manualPayment || body);
  if (settings.enabled && !manualPaymentReady(settings)) {
    return jsonResponse({
      ok: false,
      message: "Enter the bank name, account name and account number before showing bank transfer details.",
    }, 400);
  }

  try {
    const saved = await saveWebinarManualPaymentSettings(env.DB, settings);
    return jsonResponse({
      ok: true,
      message: saved.enabled
        ? "Payment details saved and shown on the webinar page."
        : "Payment details saved. Bank transfer details are hidden on the webinar page.",
      manualPayment: saved,
    });
  } catch (error) {
    console.error("webinar payment settings failed:", error);
    return jsonResponse({ ok: false, message: "Could not save payment details. Please try again." }, 500);
  }
}
