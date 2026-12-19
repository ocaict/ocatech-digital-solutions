// POST /api/instructor/class/mark-paid — Mark a webinar registrant as paid.
// Manual verification flow: the host confirms a transfer outside the site, then
// records it here. Only the configured webinar host may do this.
// Body: { registrationId, amountCents?, paymentMethod? }
// Returns: { ok: true, message, email, isPaid }

import { verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import {
  currentWebinarSession,
  getWebinarRegistration,
  isWebinarHost,
  webinarHostEmail,
} from "../../../lib/webinar.js";
import { sendWebinarSeatConfirmation } from "../../../lib/webinar-payment.js";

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

  const registrationId = Number(body.registrationId);
  if (!Number.isSafeInteger(registrationId) || registrationId <= 0) {
    return jsonResponse({ ok: false, message: "Choose a registrant to mark as paid." }, 400);
  }

  try {
    const registration = await getWebinarRegistration(env.DB, registrationId);
    if (!registration) {
      return jsonResponse({ ok: false, message: "Registrant not found." }, 404);
    }

    if (Number(registration.is_paid || 0) === 1) {
      return jsonResponse({
        ok: true,
        alreadyPaid: true,
        email: registration.email,
        message: `${registration.email} is already marked as paid.`,
      });
    }

    const current = await currentWebinarSession(env.DB).catch(() => null);
    const amountCents = Number.isFinite(Number(body.amountCents))
      ? Math.max(0, Math.round(Number(body.amountCents)))
      : Math.max(0, Math.round(Number(current?.price_cents || 0)));
    const currency = String(current?.currency || "NGN").trim().toUpperCase().slice(0, 8) || "NGN";
    const paymentMethod = String(body.paymentMethod || "manual").replace(/[<>\r\n]+/g, " ").trim().slice(0, 40) || "manual";
    const paymentToken = `pay_${crypto.randomUUID()}`;

    await env.DB.prepare(
      `UPDATE webinar_registrations
       SET is_paid = 1,
           payment_token = ?,
           payment_amount_cents = ?,
           payment_method = ?,
           payment_verified_at = datetime('now'),
           webinar_session_id = COALESCE(?, webinar_session_id)
       WHERE id = ?`,
    )
      .bind(paymentToken, amountCents, paymentMethod, current?.id ?? null, registrationId)
      .run();

    // Keep an audit row, but a bookkeeping failure must not undo the host's
    // decision that this person has paid. If the attendee already sent a bank
    // transfer notice, complete that row instead of adding a second one.
    try {
      const reference = `BANK-S${current?.id}-R${registrationId}`;
      const completed = await env.DB.prepare(
        `UPDATE webinar_payments
         SET status = 'completed', payment_method = ?, paid_at = datetime('now')
         WHERE registration_id = ? AND status = 'pending'
           AND payment_method = 'bank_transfer' AND reference = ?`,
      )
        .bind(paymentMethod, registrationId, reference)
        .run();
      if (Number(completed?.meta?.changes || 0) === 0) {
        await env.DB.prepare(
          `INSERT INTO webinar_payments
             (registration_id, amount_cents, currency, status, payment_method, paid_at)
           VALUES (?, ?, ?, 'completed', ?, datetime('now'))`,
        )
          .bind(registrationId, amountCents, currency, paymentMethod)
          .run();
      }
    } catch (error) {
      console.error("webinar payment audit insert failed:", error);
    }

    console.log("WEBINAR: registrant marked as paid", {
      registrationId,
      email: registration.email,
      amountCents,
      currency,
      paymentMethod,
    });

    await sendWebinarSeatConfirmation(env, {
      registration,
      session: current,
      amountCents,
    });

    return jsonResponse({
      ok: true,
      email: registration.email,
      isPaid: true,
      message: `${registration.email} marked as paid.`,
    });
  } catch (error) {
    console.error("mark paid failed:", error);
    return jsonResponse({ ok: false, message: "Could not mark as paid. Please try again." }, 500);
  }
}
