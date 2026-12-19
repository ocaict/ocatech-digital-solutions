// POST /api/instructor/class/mark-paid — Mark a registrant as paid for a paid webinar.
// Host marks a registrant as having completed payment.
// Body: { registrationId }
// Returns: { ok: true, message: "Registrant marked as paid." }

import { verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse({ ok: false, message: "Sign in as the webinar host to manage registrants." }, 401);
  }

  if (!isWebinarHost(env, session)) {
    const message = session.email
      ? "Only the configured webinar host can mark registrants as paid."
      : `Sign in with ${webinarHostEmail(env)} to mark registrants as paid.`;
    return jsonResponse({ ok: false, message }, 403);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const registrationId = body.registrationId;
  if (!registrationId) {
    return jsonResponse({ ok: false, message: "registrationId is required." }, 400);
  }

  try {
    // Update the registrant: mark as paid, set payment token and verified at timestamp
    const result = await env.DB.prepare(
      `UPDATE webinar_registrations
         SET is_paid = TRUE,
             payment_token = ?,
             payment_amount_cents = ?,
             payment_method = ?,
             payment_verified_at = datetime('now')
       WHERE id = ?`,
    ).bind(generateTransactionId(), 0, "host-marked", registrationId).run();

    if (result.changes === 0) {
      return jsonResponse({ ok: false, message: "Registrant not found." }, 404);
    }

    return jsonResponse({
      ok: true,
      message: "Registrant marked as paid.",
    });
  } catch (err) {
    console.error("Mark paid error:", err);
    return jsonResponse({ ok: false, message: "Database error." }, 500);
  }
}

// Generate a simple transaction ID for the payment token
function generateTransactionId() {
  return "pay_" + Math.random().toString(36).substr(2, 15).toUpperCase();
}