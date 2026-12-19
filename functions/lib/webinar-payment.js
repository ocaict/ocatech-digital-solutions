// Helper for the paid-webinar confirmation email.
// Sending is best effort: a payment is never rolled back because email failed.

import { canEmailStudents, sendTransactionalEmail } from "./email.js";
import { webinarSeatConfirmedEmail } from "./email-templates.js";
import { formatWebinarPrice, formatWebinarWhen, parseSqlUtc } from "./webinar.js";

/**
 * Mark a booking paid for the host manual flow. Creates the booking row when
 * the registrant has none yet (for example a walk-in paid by transfer).
 * Returns `{ booking, alreadyPaid }` or null when the row could not be found.
 */
export async function markWebinarBookingPaid(db, { registrationId, sessionId, amountCents, paymentMethod, paidAt = null }) {
  await db
    .prepare(
      `INSERT OR IGNORE INTO webinar_bookings (session_id, registration_id, verified_at)
       VALUES (?, ?, COALESCE(?, datetime('now')))`,
    )
    .bind(sessionId, registrationId, paidAt)
    .run();
  const booking = await db
    .prepare(
      `SELECT id, session_id, registration_id, is_paid, verified_at, cancelled_at
       FROM webinar_bookings WHERE session_id = ? AND registration_id = ?`,
    )
    .bind(sessionId, registrationId)
    .first();
  if (!booking) return null;
  if (Number(booking.is_paid || 0) === 1 && !booking.cancelled_at) {
    return { booking, alreadyPaid: true };
  }
  await db
    .prepare(
      `UPDATE webinar_bookings
       SET is_paid = 1,
           paid_at = COALESCE(?, datetime('now')),
           payment_method = ?,
           payment_amount_cents = ?,
           verified_at = COALESCE(verified_at, datetime('now')),
           cancelled_at = NULL
       WHERE id = ?`,
    )
    .bind(paidAt, paymentMethod, amountCents, booking.id)
    .run();
  return { booking, alreadyPaid: false };
}

/**
 * Keep one audit row per confirmed payment. A pending bank transfer notice for
 * the same booking is completed instead of adding a second row.
 */
export async function recordWebinarPaymentAudit(db, { registrationId, bookingId, sessionId, amountCents, currency, paymentMethod }) {
  try {
    const reference = `BANK-S${sessionId}-R${registrationId}`;
    const completed = await db
      .prepare(
        `UPDATE webinar_payments
         SET status = 'completed', payment_method = ?, paid_at = datetime('now'),
             booking_id = COALESCE(booking_id, ?)
         WHERE registration_id = ? AND status = 'pending'
           AND payment_method = 'bank_transfer' AND reference = ?`,
      )
      .bind(paymentMethod, bookingId, registrationId, reference)
      .run();
    if (Number(completed?.meta?.changes || 0) === 0) {
      await db
        .prepare(
          `INSERT INTO webinar_payments
             (registration_id, booking_id, amount_cents, currency, status, payment_method, paid_at)
           VALUES (?, ?, ?, ?, 'completed', ?, datetime('now'))`,
        )
        .bind(registrationId, bookingId, amountCents, currency, paymentMethod)
        .run();
    }
  } catch (error) {
    console.error("webinar payment audit failed:", error);
  }
}

export async function sendWebinarSeatConfirmation(env, { registration, session, amountCents } = {}) {
  try {
    if (!registration?.email || !canEmailStudents(env)) return false;
    const title = session?.title || "OCATECH live webinar";
    const start = session?.scheduled_at ? parseSqlUtc(session.scheduled_at) : null;
    const when = start ? formatWebinarWhen(start) : "";
    const amount = formatWebinarPrice(
      Number.isFinite(Number(amountCents)) ? amountCents : session?.price_cents,
      session?.currency,
    );
    const joinPageUrl = "https://ict.ocatech.workers.dev/webinar/";
    const text = [
      `Hello ${registration.name || "there"},`,
      "",
      `We confirmed your payment of ${amount} for ${title}${when ? `, ${when}` : ""}.`,
      "Your seat is confirmed. When the class is live, open the webinar page on this browser:",
      joinPageUrl,
      "",
      "Keep this email for your records.",
    ].join("\n");
    return await sendTransactionalEmail(env, {
      to: registration.email,
      subject: `Seat confirmed: ${title}`,
      text,
      html: webinarSeatConfirmedEmail({
        name: registration.name,
        title,
        when,
        amount,
        joinPageUrl,
      }),
      fromName: "OCATECH Digital Solutions",
    });
  } catch (error) {
    console.error("webinar confirmation email failed:", error);
    return false;
  }
}
