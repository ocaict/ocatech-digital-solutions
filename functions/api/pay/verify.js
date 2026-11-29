import { config } from "../../generated/chat-facts.mjs";

const htmlRedirect = (location, status = 303) => new Response(null, {
  status,
  headers: { Location: location, "Cache-Control": "no-store" },
});

async function sendPaymentEmail(env, payment, channel) {
  if (!env.RESEND_API_KEY || !env.NOTIFY_EMAIL) return false;
  const planLabel = payment.plan === "half"
    ? "50% 1st Installment"
    : payment.plan === "deposit"
    ? "Seat Reservation Deposit"
    : "Full Tuition Fee";

  const lines = [
    `Payment Confirmed via Paystack:`,
    `Reference: ${payment.reference}`,
    `Student: ${payment.name}`,
    `Phone: ${payment.phone}`,
    `Email: ${payment.email || "not supplied"}`,
    `Course: ${payment.course}`,
    `Payment Plan: ${planLabel}`,
    `Amount Paid Today: ₦${Number(payment.amount_paid).toLocaleString()}`,
    `Remaining Balance: ₦${Number(payment.balance_due).toLocaleString()}`,
    `Payment Channel: ${channel || "online"}`,
    `Time: ${new Date().toISOString()}`,
  ];

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.RESEND_FROM || "OCATECH Payments <onboarding@resend.dev>",
        to: [env.NOTIFY_EMAIL],
        reply_to: payment.email || undefined,
        subject: `Payment Confirmed: ₦${Number(payment.amount_paid).toLocaleString()} from ${payment.name} (${payment.course})`,
        text: lines.join("\n"),
      }),
    });
    return res.ok;
  } catch (err) {
    console.error("Resend payment email error:", err);
    return false;
  }
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const reference = url.searchParams.get("reference") || url.searchParams.get("trxref") || "";

  if (!reference) {
    return htmlRedirect("/apply/?error=no_reference");
  }

  const secretKey = (env.PAYSTACK_SECRET_KEY || "").trim();
  if (!secretKey) {
    // Secret key not present: fallback redirect to success with reference
    return htmlRedirect(`/payment-success/?ref=${encodeURIComponent(reference)}`);
  }

  try {
    const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
    });

    const result = await verifyRes.json();

    if (result.status && result.data?.status === "success") {
      const channel = result.data.channel || "card";
      const paidAt = result.data.paid_at || new Date().toISOString();

      let payment = null;
      if (env.DB) {
        try {
          await env.DB.prepare(`
            UPDATE payments
            SET status = 'success', channel = ?, paid_at = ?
            WHERE reference = ?
          `).bind(channel, paidAt, reference).run();

          const row = await env.DB.prepare(`
            SELECT * FROM payments WHERE reference = ?
          `).bind(reference).first();

          payment = row;

          if (row && row.lead_id) {
            await env.DB.prepare(`
              UPDATE leads SET status = 'paid' WHERE id = ?
            `).bind(row.lead_id).run();
          }
        } catch (dbErr) {
          console.error("D1 update error in pay/verify:", dbErr);
        }
      }

      // If D1 record was fetched, send email notification
      if (payment) {
        await sendPaymentEmail(env, payment, channel).catch(() => {});
      }

      return htmlRedirect(`/payment-success/?ref=${encodeURIComponent(reference)}`);
    } else {
      console.warn("Paystack verification was not successful:", result);
      return htmlRedirect("/apply/?error=payment_failed");
    }
  } catch (err) {
    console.error("Error in pay/verify:", err);
    return htmlRedirect(`/payment-success/?ref=${encodeURIComponent(reference)}`);
  }
}
