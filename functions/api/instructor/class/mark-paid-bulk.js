// POST /api/instructor/class/mark-paid-bulk — Mark multiple webinar registrants as paid.
// Manual verification flow: the host confirms transfers outside the site, then records
// them here. Only the configured webinar host may do this.
// Body: { registrationIds: number[], amountCents?, paymentMethod? }
// Returns: { ok: true, marked: [{ id, email }], count, message }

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

  const registrationIds = Array.isArray(body.registrationIds)
    ? body.registrationIds.map((id) => Number(id)).filter((id) => Number.isSafeInteger(id) && id > 0)
    : [];

  if (registrationIds.length === 0) {
    return jsonResponse({ ok: false, message: "Choose at least one registrant to mark as paid." }, 400);
  }

  if (registrationIds.length > 100) {
    return jsonResponse({ ok: false, message: "Too many registrants at once. Mark them in smaller batches." }, 400);
  }

  try {
    const current = await currentWebinarSession(env.DB).catch(() => null);
    const amountCents = Number.isFinite(Number(body.amountCents))
      ? Math.max(0, Math.round(Number(body.amountCents)))
      : Math.max(0, Math.round(Number(current?.price_cents || 0)));
    const currency = String(current?.currency || "NGN").trim().toUpperCase().slice(0, 8) || "NGN";
    const paymentMethod = String(body.paymentMethod || "manual").replace(/[<>\r\n]+/g, " ").trim().slice(0, 40) || "manual";

    const marked = [];
    const skipped = [];

    for (const registrationId of registrationIds) {
      const registration = await getWebinarRegistration(env.DB, registrationId);
      if (!registration) {
        skipped.push({ id: registrationId, reason: "not found" });
        continue;
      }
      if (Number(registration.is_paid || 0) === 1) {
        skipped.push({ id: registrationId, email: registration.email, reason: "already paid" });
        continue;
      }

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

      marked.push({ id: registrationId, email: registration.email });
      await sendWebinarSeatConfirmation(env, {
        registration,
        session: current,
        amountCents,
      });
    }

    return jsonResponse({
      ok: true,
      marked,
      skipped,
      count: marked.length,
      message: marked.length === 1
        ? `${marked[0]?.email} marked as paid.`
        : `${marked.length} registrant${marked.length === 1 ? "" : "s"} marked as paid.${skipped.length > 0 ? ` ${skipped.length} skipped.` : ""}`,
    });
  } catch (error) {
    console.error("mark paid bulk failed:", error);
    return jsonResponse({ ok: false, message: "Could not mark registrants as paid. Please try again." }, 500);
  }
}
