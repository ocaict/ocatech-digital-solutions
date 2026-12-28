// POST /api/webinar/pay/claim — A verified attendee says they paid by bank transfer.
// This does not mark the seat as paid. It records a pending claim so the host
// can check the transfer and the page can show "Payment under review".

import { jsonResponse } from "../../../lib/seminar-verify.js";
import {
  currentWebinarSession,
  isPaidWebinarSession,
  manualPaymentReady,
  getWebinarBooking,
  getWebinarManualPaymentSettings,
  registrationPaidForSession,
  resolveWebinarIdentity,
} from "../../../lib/webinar.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return json({ ok: false, message: "Payments are temporarily unavailable." }, 503);
  }

  const { attendee: registration } = await resolveWebinarIdentity(env.DB, request, env);
  if (!registration) {
    return json({ ok: false, message: "Sign in or verify your email before sending a payment notice." }, 403);
  }

  const session = await currentWebinarSession(env.DB).catch(() => null);
  if (!session || !isPaidWebinarSession(session)) {
    return json({ ok: false, message: "This webinar is not a paid webinar." }, 400);
  }
  if (session.status === "ended") {
    return json({ ok: false, message: "This webinar has ended. Payments are closed." }, 400);
  }
  if (session.status === "scheduled" && !session.scheduled_at) {
    return json({ ok: false, message: "No paid webinar is scheduled right now." }, 400);
  }
  const booking = await getWebinarBooking(env.DB, session.id, registration.id).catch(() => null);
  if (!booking || booking.cancelled_at || !booking.verified_at) {
    return json({
      ok: false,
      message: "Register for this webinar before sending a payment notice.",
    }, 400);
  }
  if (registrationPaidForSession(booking, session)) {
    return json({ ok: true, paymentStatus: "paid", message: "Your seat is already confirmed." });
  }

  const priceCents = Math.max(0, Math.round(Number(session.price_cents || 0)));
  if (priceCents <= 0) {
    return json({ ok: false, message: "No payment amount is configured for this webinar." }, 400);
  }

  const manual = await getWebinarManualPaymentSettings(env.DB);
  if (!manualPaymentReady(manual)) {
    return json({ ok: false, message: "Bank transfer is not available for this webinar. Please pay online with Paystack." }, 400);
  }

  const reference = `BANK-S${session.id}-R${registration.id}`;
  const currency = String(session.currency || "NGN").trim().toUpperCase().slice(0, 8) || "NGN";

  try {
    await env.DB.prepare(
      `INSERT INTO webinar_payments
         (registration_id, booking_id, amount_cents, currency, status, payment_method, reference, created_at)
       SELECT ?, ?, ?, ?, 'pending', 'bank_transfer', ?, datetime('now')
       WHERE NOT EXISTS (
         SELECT 1 FROM webinar_payments
         WHERE registration_id = ? AND status = 'pending'
           AND payment_method = 'bank_transfer' AND reference = ?
       )`,
    )
      .bind(registration.id, booking.id, priceCents, currency, reference, registration.id, reference)
      .run();

    return json({
      ok: true,
      paymentStatus: "under_review",
      message: "Payment under review. We will email you when the host confirms your seat.",
    });
  } catch (error) {
    console.error("webinar pay/claim failed:", error);
    return json({ ok: false, message: "Could not send your payment notice. Please try again." }, 500);
  }
}
