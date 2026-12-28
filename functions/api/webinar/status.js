// GET /api/webinar/status — Public webinar status.
// Returns no personal data, so the announcement page can show live/scheduled/ended.

import { jsonResponse } from "../../lib/seminar-verify.js";
import {
  countWebinarSeats,
  currentWebinarSession,
  formatWebinarPrice,
  getWaitlistPosition,
  getWebinarBooking,
  getWebinarManualPaymentSettings,
  isPaidWebinarSession,
  jaasReady,
  manualPaymentReady,
  publicSessionStatus,
  registrationPaidForSession,
  resolveWebinarIdentity,
} from "../../lib/webinar.js";

function manualPublicPayload(settings) {
  const available = manualPaymentReady(settings);
  return {
    available,
    bankName: available ? settings.bankName : "",
    accountName: available ? settings.accountName : "",
    accountNumber: available ? settings.accountNumber : "",
    instructions: available ? settings.instructions : "",
  };
}

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Webinar status is unavailable." }, 503);
  }

  try {
    const session = await currentWebinarSession(env.DB);
    const status = publicSessionStatus(session);
    const { attendee, account } = await resolveWebinarIdentity(env.DB, request, env);
    const hasScheduledSession = status === "scheduled" && Boolean(session?.scheduled_at);
    const activeSession = Boolean(session && (status === "live" || hasScheduledSession));
    const maxRegistrants = activeSession ? Math.max(0, Number(session?.max_registrants || 0)) : 0;
    let activeCount = 0;
    if (maxRegistrants > 0) {
      activeCount = await countWebinarSeats(env.DB, session);
    }
    const isPaid = activeSession && isPaidWebinarSession(session);
    const priceCents = activeSession ? Math.max(0, Math.round(Number(session?.price_cents || 0))) : 0;
    const priceDisplay = activeSession
      ? formatWebinarPrice(session?.price_cents, session?.currency)
      : "";
    const booking = attendee && session
      ? await getWebinarBooking(env.DB, session.id, attendee.id).catch(() => null)
      : null;
    const booked = Boolean(
      booking
      && !booking.cancelled_at
      && (booking.verified_at || Number(booking.is_paid || 0) === 1),
    );
    const waitlisted = Boolean(booking && !booking.cancelled_at && booking.waitlisted_at);
    let waitlistPosition = null;
    let waitlistCount = 0;
    if (session?.id && (waitlisted || maxRegistrants > 0)) {
      try {
        const counts = await env.DB.prepare(
          `SELECT COUNT(*) AS total FROM webinar_bookings
           WHERE session_id = ? AND cancelled_at IS NULL AND waitlisted_at IS NOT NULL`,
        )
          .bind(session.id)
          .first();
        waitlistCount = Number(counts?.total || 0);
        if (waitlisted && attendee) {
          waitlistPosition = await getWaitlistPosition(env.DB, session, attendee.id);
        }
      } catch {}
    }
    const paidSeat = Boolean(isPaid && booked && registrationPaidForSession(booking, session));
    let paymentStatus = "not_required";
    if (isPaid) {
      if (!attendee) {
        paymentStatus = "unverified";
      } else if (paidSeat) {
        paymentStatus = "paid";
      } else {
        paymentStatus = "unpaid";
        if (booking) {
          try {
            const reference = `BANK-S${session.id}-R${attendee.id}`;
            const claim = await env.DB.prepare(
              "SELECT id FROM webinar_payments WHERE registration_id = ? AND status = 'pending' AND payment_method = 'bank_transfer' AND reference = ?",
            )
              .bind(attendee.id, reference)
              .first();
            if (claim) paymentStatus = "under_review";
          } catch {}
        }
      }
    }

    const payload = {
      ok: true,
      status,
      hasScheduledSession,
      title: activeSession || status === "ended" || status === "cancelled" ? session?.title || "" : "",
      scheduledAt: hasScheduledSession ? session?.scheduled_at || null : null,
      scheduledEndAt: hasScheduledSession ? session?.scheduled_end_at || null : null,
      startedAt: status === "live" ? session.started_at : null,
      endedAt: status === "ended" ? session.ended_at : null,
      cancelledAt: status === "cancelled" ? session?.cancelled_at || null : null,
      maxRegistrants,
      spotsRemaining: maxRegistrants > 0 ? Math.max(0, maxRegistrants - activeCount) : null,
      isFull: maxRegistrants > 0 && activeCount >= maxRegistrants,
      verified: Boolean(attendee),
      booked,
      waitlisted,
      waitlistPosition,
      waitlistCount,
      canBook: Boolean(attendee && activeSession && !booked && !waitlisted),
      bookingVerified: Boolean(booking && booking.verified_at && !booking.cancelled_at && !booking.waitlisted_at),
      configured: jaasReady(env),
      isPaid,
      priceCents,
      currency: activeSession ? session?.currency || "NGN" : "NGN",
      priceDisplay,
      paymentRequired: Boolean(attendee && isPaid && !paidSeat),
      paymentStatus,
      paymentUnderReview: paymentStatus === "under_review",
      paystackAvailable: Boolean(String(env.PAYSTACK_SECRET_KEY || "").trim()),
      manualPayment: manualPublicPayload(await getWebinarManualPaymentSettings(env.DB)),
    };
    if (attendee) {
      payload.signedInEmail = attendee.email;
      payload.signedInName = attendee.name || account?.name || "";
    }
    payload.accountSignedIn = Boolean(account);

    return jsonResponse(payload);
  } catch (error) {
    console.error("webinar status failed:", error);
    return jsonResponse({ ok: false, message: "Webinar status is unavailable." }, 500);
  }
}
