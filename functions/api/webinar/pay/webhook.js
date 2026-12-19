// POST /api/webinar/pay/webhook — Paystack webhook for webinar seat payments.
//
// Configure this URL in the Paystack dashboard: <site>/api/webinar/pay/webhook
// Signature: x-paystack-signature = HMAC-SHA512(raw body, PAYSTACK_SECRET_KEY)
//
// Only successful charges mark a registrant as paid. Everything else is
// acknowledged so Paystack stops retrying.

import { hmacSha512Hex, timingSafeEqualHex } from "../../../lib/auth.js";
import { currentWebinarSession } from "../../../lib/webinar.js";
import { sendWebinarSeatConfirmation } from "../../../lib/webinar-payment.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});

async function resolvePaidSessionId(db, data) {
  const fromMeta = Number(data?.metadata?.webinar_session_id || 0);
  if (Number.isSafeInteger(fromMeta) && fromMeta > 0) return fromMeta;
  const current = await currentWebinarSession(db).catch(() => null);
  return current?.id ? Number(current.id) : null;
}

export async function onRequestPost(context) {
  const { request, env } = context;

  const secret = String(env.PAYSTACK_SECRET_KEY || "").trim();
  if (!secret) {
    console.error("webinar/pay/webhook: PAYSTACK_SECRET_KEY is not configured");
    return json({ ok: false }, 503);
  }

  // The raw body must be read before any parsing: the signature covers exact bytes.
  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature") || "";

  const expected = await hmacSha512Hex(secret, rawBody);
  if (!timingSafeEqualHex(expected, signature)) {
    console.warn("webinar/pay/webhook: rejected a request with an invalid signature");
    return json({ ok: false }, 401);
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return json({ ok: false, message: "Invalid payload." }, 400);
  }

  // Only successful charges move state. Everything else is acknowledged and ignored.
  if (event?.event !== "charge.success") {
    return json({ ok: true, ignored: true });
  }

  const data = event.data || {};
  const reference = String(data.reference || "");
  if (!reference) return json({ ok: true, ignored: true });

  const amountKobo = Number(data.amount || 0);
  const paidAt = data.paid_at || new Date().toISOString();

  try {
    const payment = await env.DB.prepare(
      "SELECT * FROM webinar_payments WHERE reference = ?",
    ).bind(reference).first();

    if (!payment) {
      console.warn("webinar/pay/webhook: no payment for reference", { reference });
      return json({ ok: true, ignored: true });
    }

    if (payment.status !== "pending") {
      return json({ ok: true, ignored: true, status: payment.status });
    }

    const expectedKobo = Math.round(Number(payment.amount_cents));
    if (!Number.isFinite(expectedKobo) || expectedKobo <= 0) {
      console.error("webinar/pay/webhook: bad intent amount", { reference, amount_cents: payment.amount_cents });
      return json({ ok: true, flagged: "bad-intent" });
    }
    if (amountKobo !== expectedKobo) {
      console.error("webinar/pay/webhook: amount mismatch", {
        reference,
        expectedKobo,
        receivedKobo: amountKobo,
      });
      return json({ ok: true, flagged: "amount-mismatch" });
    }

    const paidCurrency = String(data.currency || payment.currency || "NGN").trim().toUpperCase();
    if (paidCurrency !== String(payment.currency || "NGN").trim().toUpperCase()) {
      console.error("webinar/pay/webhook: currency mismatch", {
        reference,
        paidCurrency,
        expected: payment.currency,
      });
      return json({ ok: true, flagged: "currency-mismatch" });
    }

    // Mark the booking for this payment as paid. Older payment rows have no
    // booking_id, so find the session and create or reuse its booking.
    let booking = null;
    if (payment.booking_id) {
      booking = await env.DB.prepare(
        "SELECT id, session_id FROM webinar_bookings WHERE id = ?",
      ).bind(payment.booking_id).first().catch(() => null);
    }
    const sessionId = Number(booking?.session_id || 0) || await resolvePaidSessionId(env.DB, data);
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
      ).bind(paidAt || null, expectedKobo, bookingId).run();
      if (!payment.booking_id) {
        await env.DB.prepare("UPDATE webinar_payments SET booking_id = ? WHERE id = ?")
          .bind(bookingId, payment.id)
          .run()
          .catch(() => {});
      }
    }

    // Mark the payment as completed. Only one request wins the pending row.
    const completed = await env.DB.prepare(
      `UPDATE webinar_payments
       SET status = 'completed', payment_method = 'paystack', paid_at = ?
       WHERE id = ? AND status = 'pending'`,
    )
      .bind(paidAt, payment.id)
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
        console.error("webinar/pay/webhook: confirmation email failed", { message: emailError?.message });
      }
    }

    return json({ ok: true, applied: true });
  } catch (error) {
    console.error("webinar/pay/webhook: unexpected error", {
      reference,
      message: error?.message,
    });
    return json({ ok: false }, 500);
  }
}
