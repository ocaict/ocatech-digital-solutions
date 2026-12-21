// POST /api/instructor/class/refund — Refund a webinar payment and revoke seat access.
// Manual refund flow: the host refunds a transfer outside the site, then records it here.
// Only the configured webinar host may do this.
// Body: { registrationId }
// Returns: { ok: true, message, email, isPaid }

import { verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import {
  currentWebinarSession,
  getWebinarBooking,
  getWebinarRegistration,
  isWebinarHost,
  promoteNextWaitlisted,
  webinarHostEmail,
} from "../../../lib/webinar.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse({ ok: false, message: "Sign in as the webinar host to manage refunds." }, 401);
  }

  if (!isWebinarHost(env, session)) {
    const message = session.email
      ? "Only the configured webinar host can refund webinar payments."
      : `Sign in with ${webinarHostEmail(env)} to refund webinar payments.`;
    return jsonResponse({ ok: false, message }, 403);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const registrationId = Number(body.registrationId);
  if (!Number.isSafeInteger(registrationId) || registrationId <= 0) {
    return jsonResponse({ ok: false, message: "Choose a registrant to refund." }, 400);
  }

  try {
    const registration = await getWebinarRegistration(env.DB, registrationId);
    if (!registration) {
      return jsonResponse({ ok: false, message: "Registrant not found." }, 404);
    }

    const current = await currentWebinarSession(env.DB).catch(() => null);
    const booking = current?.id
      ? await getWebinarBooking(env.DB, current.id, registrationId).catch(() => null)
      : null;

    if (!booking || booking.cancelled_at || Number(booking.is_paid || 0) !== 1) {
      return jsonResponse({
        ok: false,
        message: `${registration.email} is not marked as paid for this webinar, so there is nothing to refund.`,
      }, 400);
    }

    // Revoke the paid seat for this webinar only.
    await env.DB.prepare(
      `UPDATE webinar_bookings
       SET is_paid = 0,
           paid_at = NULL,
           payment_amount_cents = 0,
           payment_method = NULL
       WHERE id = ?`,
    )
      .bind(booking.id)
      .run();

    // Record the refund in the audit table.
    try {
      await env.DB.prepare(
        `INSERT INTO webinar_payments
           (registration_id, booking_id, amount_cents, currency, status, payment_method, paid_at)
         VALUES (?, ?, 0, ?, 'refunded', 'manual', datetime('now'))`,
      )
        .bind(registrationId, booking.id, String(current?.currency || "NGN").trim().toUpperCase().slice(0, 8) || "NGN")
        .run();
    } catch (error) {
      console.error("webinar refund audit insert failed:", error);
    }

    console.log("WEBINAR: payment refunded", {
      registrationId,
      bookingId: booking.id,
      email: registration.email,
    });

    // The refund frees a seat: offer it to the next person on the waitlist.
    let promotedEmail = "";
    try {
      const promoted = await promoteNextWaitlisted(env.DB, current);
      if (promoted?.registration_id) {
        const promotedRow = await env.DB.prepare(
          "SELECT email FROM webinar_registrations WHERE id = ?",
        )
          .bind(promoted.registration_id)
          .first();
        promotedEmail = promotedRow?.email || "";
        if (promotedEmail) {
          console.log("WEBINAR: waitlist promoted after refund", {
            sessionId: current.id,
            registrationId: promoted.registration_id,
            email: promotedEmail,
          });
        }
      }
    } catch (promotionError) {
      console.error("webinar waitlist promotion after refund failed:", promotionError);
    }

    return jsonResponse({
      ok: true,
      email: registration.email,
      isPaid: false,
      promotedEmail,
      message: promotedEmail
        ? `${registration.email} refunded. ${promotedEmail} was moved off the waitlist into the freed seat.`
        : `${registration.email} refunded. Seat access revoked until they pay again.`,
    });
  } catch (error) {
    console.error("webinar refund failed:", error);
    return jsonResponse({ ok: false, message: "Could not process the refund. Please try again." }, 500);
  }
}
