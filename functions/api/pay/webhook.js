// Paystack webhook: the source of truth for payment fulfilment.
//
// Configure this URL in the Paystack dashboard: <site>/api/pay/webhook
// Signature: x-paystack-signature = HMAC-SHA512(raw body, PAYSTACK_SECRET_KEY)
//
// Responses: 200 means "handled, do not retry". 5xx asks Paystack to retry.
// 401 means the signature was wrong and the request is dropped.

import { verifyWebhookSignature, fulfilPayment, recordPaymentAlert } from "../../lib/payments.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});

export async function onRequestPost(context) {
  const { request, env } = context;

  const secret = String(env.PAYSTACK_SECRET_KEY || "").trim();
  if (!secret) {
    console.error("pay/webhook: PAYSTACK_SECRET_KEY is not configured");
    return json({ ok: false }, 503);
  }

  // The raw body must be read before any parsing: the signature covers exact bytes.
  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature") || "";

  if (!(await verifyWebhookSignature(rawBody, signature, secret))) {
    console.warn("pay/webhook: rejected a request with an invalid signature");
    return json({ ok: false }, 401);
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return json({ ok: false, message: "Invalid payload." }, 400);
  }

  // Only successful charges move money. Everything else is acknowledged and ignored.
  if (event?.event !== "charge.success") {
    return json({ ok: true, ignored: true });
  }

  const data = event.data || {};
  const reference = String(data.reference || "");
  if (!reference) return json({ ok: true, ignored: true });

  try {
    const result = await fulfilPayment(env, {
      reference,
      channel: data.channel,
      paidAt: data.paid_at,
      amountKobo: data.amount,
      currency: data.currency,
    });

    if (result.ok) {
      return json({ ok: true, applied: !result.alreadyApplied });
    }

    if (result.reason === "unknown-reference") {
      // A transaction created outside this system. Acknowledge so Paystack stops retrying.
      console.warn("pay/webhook: unknown reference received", { reference });
      return json({ ok: true, ignored: true });
    }

    if (result.reason === "amount-mismatch" || result.reason === "currency-mismatch") {
      // Never fulfil a tampered or mispriced charge. Keep the record for manual review.
      return json({ ok: true, flagged: result.reason });
    }

    console.error("pay/webhook: fulfilment failed", { reference, reason: result.reason });
    await recordPaymentAlert(env, { route: "pay/webhook", reason: result.reason || "fulfilment-failed", reference });
    return json({ ok: false, reason: result.reason }, 500);
  } catch (error) {
    console.error("pay/webhook: unexpected error", { reference, message: error?.message });
    await recordPaymentAlert(env, { route: "pay/webhook", reason: "unexpected-error", reference, detail: { message: error?.message } });
    return json({ ok: false }, 500);
  }
}
