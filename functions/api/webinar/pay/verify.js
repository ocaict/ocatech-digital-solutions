// GET /api/webinar/pay/verify — Browser return page from Paystack for webinar seat payments.
//
// This route verifies the transaction with Paystack server-to-server, then marks the
// registration as paid for the webinar session in the payment metadata. A failed check
// never grants access.

import { jsonResponse } from "../../../lib/seminar-verify.js";
import { currentWebinarSession } from "../../../lib/webinar.js";
import { sendWebinarSeatConfirmation } from "../../../lib/webinar-payment.js";

const redirect = (location) => new Response(null, {
  status: 303,
  headers: { Location: location, "Cache-Control": "no-store" },
});

const successUrl = () => "/webinar/?paid=1";
const failureUrl = (error) => `/webinar/?error=${encodeURIComponent(error || "payment_failed")}`;

async function resolvePaidSessionId(db, data, payment) {
  const fromMeta = Number(data?.metadata?.webinar_session_id || 0);
  if (Number.isSafeInteger(fromMeta) && fromMeta > 0) return fromMeta;
  const paymentRef = String(payment?.reference || "").trim();
  if (paymentRef) {
    // Older pending intents stored no session id in metadata; fall back to the
    // session that was current when the payment was started if it still exists.
    const row = await db
      .prepare("SELECT id FROM webinar_sessions WHERE id = (SELECT MAX(id) FROM webinar_sessions)")
      .first()
      .catch(() => null);
    if (row?.id) return Number(row.id);
  }
  const current = await currentWebinarSession(db).catch(() => null);
  return current?.id ? Number(current.id) : null;
}

export async function onRequestGet(context) {
  const { request, env } = context;

  const url = new URL(request.url);
  const reference = url.searchParams.get("reference") || url.searchParams.get("trxref") || "";
  if (!reference) return redirect(failureUrl("no_reference"));

  const secretKey = String(env.PAYSTACK_SECRET_KEY || "").trim();
  if (!secretKey) {
    console.error("webinar/pay/verify: PAYSTACK_SECRET_KEY is not configured");
    return redirect(failureUrl("payment_unconfirmed"));
  }

  // Ask Paystack server-to-server what happened. Never trust the client-side
  // redirect alone.
  let payload;
  try {
    const response = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${secretKey}`, "Content-Type": "application/json" } },
    );
    payload = await response.json();
  } catch (error) {
    console.error("webinar/pay/verify: Paystack verify request failed", { message: error?.message });
    return redirect(failureUrl("payment_unconfirmed"));
  }

  if (!payload?.status || payload?.data?.status !== "success") {
    console.warn("webinar/pay/verify: transaction not successful", {
      reference,
      status: payload?.data?.status || "unknown",
    });
    return redirect(failureUrl("payment_failed"));
  }

  const data = payload.data;

  try {
    const payment = await env.DB.prepare(
      "SELECT * FROM webinar_payments WHERE reference = ?",
    ).bind(reference).first();

    if (!payment) {
      console.warn("webinar/pay/verify: no payment for reference", { reference });
      return redirect(failureUrl("payment_review"));
    }

    // The webhook may have completed this payment a moment before the browser
    // returned. Treat that as success instead of showing a false error.
    if (payment.status === "completed") {
      return redirect(successUrl());
    }
    if (payment.status !== "pending") {
      return redirect(failureUrl("payment_failed"));
    }

    const expectedKobo = Math.round(Number(payment.amount_cents));
    const receivedKobo = Number(data.amount || 0);
    if (!Number.isFinite(expectedKobo) || expectedKobo <= 0 || receivedKobo !== expectedKobo) {
      console.error("webinar/pay/verify: amount mismatch", { reference, expectedKobo, receivedKobo });
      return redirect(failureUrl("payment_review"));
    }

    const paidCurrency = String(data.currency || payment.currency || "NGN").trim().toUpperCase();
    if (paidCurrency !== String(payment.currency || "NGN").trim().toUpperCase()) {
      console.error("webinar/pay/verify: currency mismatch", { reference, paidCurrency, expected: payment.currency });
      return redirect(failureUrl("payment_review"));
    }

    // Mark the booking for this payment as paid. Older payment rows have no
    // booking_id, so find the session and create or reuse its booking.
    let booking = null;
    if (payment.booking_id) {
      booking = await env.DB.prepare(
        "SELECT id, session_id FROM webinar_bookings WHERE id = ?",
      ).bind(payment.booking_id).first().catch(() => null);
    }
    const sessionId = Number(booking?.session_id || 0) || await resolvePaidSessionId(env.DB, data, payment);
    let bookingId = Number(booking?.id || 0);
    if (!bookingId && sessionId) {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO webinar_bookings (session_id, registration_id, verified_at)
         VALUES (?, ?, datetime('now'))`,
      ).bind(sessionId, payment.registration_id).run();
      const created = await env.DB.prepare(
        "SELECT id FROM webinar_bookings WHERE session_id = ? AND registration_id = ?",
      ).bind(sessionId, payment.registration_id).first().catch(() => null);
      bookingId = Number(created?.id || 0);
    }
    if (bookingId) {
      await env.DB.prepare(
        `UPDATE webinar_bookings
         SET is_paid = 1,
             paid_at = COALESCE(?, datetime('now')),
             payment_method = 'paystack',
             payment_amount_cents = ?,
             verified_at = COALESCE(verified_at, datetime('now')),
             cancelled_at = NULL
         WHERE id = ?`,
      ).bind(data.paid_at || null, expectedKobo, bookingId).run();
      if (!payment.booking_id) {
        await env.DB.prepare("UPDATE webinar_payments SET booking_id = ? WHERE id = ?")
          .bind(bookingId, payment.id)
          .run()
          .catch(() => {});
      }
    }

    // Mark the payment as completed. Only one request wins the pending row,
    // so the confirmation email is sent once even if the webhook races us.
    const completed = await env.DB.prepare(
      `UPDATE webinar_payments
       SET status = 'completed', payment_method = 'paystack', paid_at = ?
       WHERE id = ? AND status = 'pending'`,
    )
      .bind(data.paid_at || new Date().toISOString(), payment.id)
      .run();

    if (Number(completed?.meta?.changes || 0) > 0) {
      try {
        const registration = await env.DB.prepare(
          "SELECT id, email, name FROM webinar_registrations WHERE id = ?",
        ).bind(payment.registration_id).first();
        const session = sessionId
          ? await env.DB.prepare(
              "SELECT id, title, scheduled_at, currency, price_cents FROM webinar_sessions WHERE id = ?",
            ).bind(sessionId).first()
          : await currentWebinarSession(env.DB).catch(() => null);
        await sendWebinarSeatConfirmation(env, {
          registration,
          session,
          amountCents: expectedKobo,
        });
      } catch (emailError) {
        console.error("webinar/pay/verify: confirmation email failed", { message: emailError?.message });
      }
    }

    return redirect(successUrl());
  } catch (error) {
    console.error("webinar/pay/verify: unexpected error", {
      reference,
      message: error?.message,
    });
    return redirect(failureUrl("payment_review"));
  }
}
