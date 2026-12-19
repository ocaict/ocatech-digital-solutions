// GET /api/webinar/pay/verify — Browser return page from Paystack for webinar seat payments.
//
// This route verifies the transaction with Paystack server-to-server, then marks the
// registration as paid. A failed check never grants access.

import { hmacSha512Hex, timingSafeEqualHex } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";

const redirect = (location) => new Response(null, {
  status: 303,
  headers: { Location: location, "Cache-Control": "no-store" },
});

const successUrl = () => "/webinar/?paid=1";
const failureUrl = (error) => `/webinar/?error=${encodeURIComponent(error || "payment_failed")}`;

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

  // Verify the amount matches the stored intent.
  try {
    const payment = await env.DB.prepare(
      "SELECT * FROM webinar_payments WHERE reference = ? AND status = 'pending'",
    ).bind(reference).first();

    if (!payment) {
      console.warn("webinar/pay/verify: no pending payment for reference", { reference });
      return redirect(failureUrl("payment_review"));
    }

    const expectedKobo = Math.round(Number(payment.amount_cents));
    const receivedKobo = Number(data.amount || 0);
    if (receivedKobo !== expectedKobo) {
      console.error("webinar/pay/verify: amount mismatch", { reference, expectedKobo, receivedKobo });
      return redirect(failureUrl("payment_review"));
    }

    // Mark the registration as paid.
    await env.DB.prepare(
      `UPDATE webinar_registrations
       SET is_paid = 1,
           payment_token = COALESCE(payment_token, ?),
           payment_amount_cents = ?,
           payment_method = 'paystack',
           payment_verified_at = datetime('now')
       WHERE id = ?`,
    )
      .bind(`pay_${reference.slice(-12)}`, expectedKobo, payment.registration_id)
      .run();

    // Mark the payment as completed.
    await env.DB.prepare(
      `UPDATE webinar_payments
       SET status = 'completed', payment_method = 'paystack', paid_at = ?
       WHERE id = ?`,
    )
      .bind(data.paid_at || new Date().toISOString(), payment.id)
      .run();

    return redirect(successUrl());
  } catch (error) {
    console.error("webinar/pay/verify: unexpected error", {
      reference,
      message: error?.message,
    });
    return redirect(failureUrl("payment_review"));
  }
}
