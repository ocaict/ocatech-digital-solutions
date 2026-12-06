// Browser return page from Paystack.
//
// This route never writes money state on its own. It asks Paystack (server-to-server)
// what happened, then calls the same idempotent fulfilment used by the webhook, so a
// closed tab, a refresh, or a duplicated callback all produce the same result.
//
// A failed check never redirects to a success page.

import { fulfilPayment, recordPaymentAlert } from "../../lib/payments.js";

const redirect = (location) => new Response(null, {
  status: 303,
  headers: { Location: location, "Cache-Control": "no-store" },
});

const successUrl = (reference) => `/payment-success/?ref=${encodeURIComponent(reference)}`;

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const reference = url.searchParams.get("reference") || url.searchParams.get("trxref") || "";

  if (!reference) return redirect("/apply/?error=no_reference");

  const secretKey = String(env.PAYSTACK_SECRET_KEY || "").trim();
  if (!secretKey) {
    // Without a secret we cannot verify anything, so we must not claim success.
    console.error("pay/verify: PAYSTACK_SECRET_KEY is not configured");
    return redirect("/apply/?error=payment_unconfirmed");
  }

  let payload;
  try {
    const response = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${secretKey}`, "Content-Type": "application/json" } },
    );
    payload = await response.json();
  } catch (error) {
    console.error("pay/verify: Paystack verify request failed", { message: error?.message });
    await recordPaymentAlert(env, { route: "pay/verify", reason: "paystack-request-failed", reference, detail: { message: error?.message } });
    return redirect("/apply/?error=payment_unconfirmed");
  }

  if (!payload?.status || payload?.data?.status !== "success") {
    // Log the status only: the payload contains customer details.
    console.warn("pay/verify: transaction not successful", {
      reference,
      status: payload?.data?.status || "unknown",
    });
    return redirect("/apply/?error=payment_failed");
  }

  const data = payload.data;
  try {
    const result = await fulfilPayment(env, {
      reference: data.reference || reference,
      channel: data.channel,
      paidAt: data.paid_at,
      amountKobo: data.amount,
      currency: data.currency,
    });

    if (!result.ok) {
      console.error("pay/verify: fulfilment refused", { reference, reason: result.reason });
      await recordPaymentAlert(env, { route: "pay/verify", reason: result.reason || "fulfilment-refused", reference });
      return redirect("/apply/?error=payment_review");
    }

    return redirect(successUrl(reference));
  } catch (error) {
    console.error("pay/verify: fulfilment error", { reference, message: error?.message });
    await recordPaymentAlert(env, { route: "pay/verify", reason: "fulfilment-error", reference, detail: { message: error?.message } });
    return redirect("/apply/?error=payment_unconfirmed");
  }
}
