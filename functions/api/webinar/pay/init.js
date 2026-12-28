// POST /api/webinar/pay/init — Initialize a Paystack payment for a webinar seat.
// Body: { email }
// The visitor must already have a verified registration for the current session.
// Returns { ok: true, authorization_url, reference } or an error.

import { jsonResponse } from "../../../lib/seminar-verify.js";
import {
  countWebinarSeats,
  currentWebinarSession,
  formatWebinarPrice,
  getWebinarBooking,
  isPaidWebinarSession,
  resolveWebinarIdentity,
} from "../../../lib/webinar.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return json({ ok: false, message: "Payments are temporarily unavailable." }, 503);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const email = String(body.email || "").trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ ok: false, message: "Please provide a valid email address." }, 400);
  }

  const session = await currentWebinarSession(env.DB).catch(() => null);
  if (!session || !isPaidWebinarSession(session)) {
    return json({ ok: false, message: "This webinar is not currently accepting payments." }, 400);
  }
  if (session.cancelled_at) {
    return json({ ok: false, message: "This webinar was cancelled. Payments are closed." }, 400);
  }
  if (session.status === "ended") {
    return json({ ok: false, message: "This webinar has ended. Payments are closed." }, 400);
  }
  if (session.status === "scheduled" && !session.scheduled_at) {
    return json({ ok: false, message: "No paid webinar is scheduled right now." }, 400);
  }

  const priceCents = Math.max(0, Math.round(Number(session.price_cents || 0)));
  if (priceCents <= 0) {
    return json({ ok: false, message: "No payment amount configured for this webinar." }, 400);
  }

  // Resolve the visitor's registration: a signed-in account, or the verified
  // webinar email cookie.
  const { attendee: registration } = await resolveWebinarIdentity(env.DB, request, env);
  if (!registration || registration.email.toLowerCase() !== email) {
    return json({
      ok: false,
      message: "Sign in, or verify your email, before paying. Register and confirm your 6-digit code first.",
    }, 403);
  }

  const booking = await getWebinarBooking(env.DB, session.id, registration.id).catch(() => null);
  if (booking && !booking.cancelled_at && booking.waitlisted_at) {
    return json({
      ok: false,
      status: "waitlisted",
      message: "You are on the waitlist for this webinar. We will email you when a seat opens up — then you can pay and join.",
    }, 403);
  }
  if (!booking || booking.cancelled_at || !booking.verified_at) {
    return json({
      ok: false,
      message: "Register for this webinar before paying. Verify your email code first.",
    }, 403);
  }
  if (Number(booking.is_paid || 0) === 1) {
    return json({ ok: false, message: "Your seat is already paid for. You can join the webinar now." }, 400);
  }

  // Capacity is enforced before money moves: a full room sends the unpaid
  // booking to the waitlist instead of overselling seats.
  const maxRegistrants = Math.max(0, Math.floor(Number(session.max_registrants || 0)));
  if (maxRegistrants > 0) {
    const paidSeats = await countWebinarSeats(env.DB, session).catch(() => 0);
    if (paidSeats >= maxRegistrants) {
      await env.DB
        .prepare(
          "UPDATE webinar_bookings SET waitlisted_at = COALESCE(waitlisted_at, datetime('now')) WHERE id = ? AND is_paid = 0",
        )
        .bind(booking.id)
        .run()
        .catch(() => {});
      return json({
        ok: false,
        status: "full",
        message: "This webinar is full. You have been added to the waitlist — we will email you if a seat opens up.",
      }, 409);
    }
  }

  const secretKey = (env.PAYSTACK_SECRET_KEY || "").trim();
  if (!secretKey) {
    return json({
      ok: false,
      message: "Online payments are not configured yet. Please pay by bank transfer and message us on WhatsApp, or contact us to arrange payment.",
    }, 503);
  }

  const amountNaira = priceCents / 100;
  const reference = `WEB-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  // Store the pending payment intent so the webhook can match it to this
  // registration. The payments table is the single source of truth for the
  // reference; registrations no longer carry payment columns.
  try {
    await env.DB.prepare(
      `INSERT INTO webinar_payments
         (registration_id, booking_id, amount_cents, currency, status, payment_method, reference, created_at)
       VALUES (?, ?, ?, ?, 'pending', 'paystack', ?, datetime('now'))`,
    )
      .bind(registration.id, booking.id, priceCents, "NGN", reference)
      .run();
  } catch (error) {
    console.error("webinar pay/init: failed to store payment intent:", error);
    return json({ ok: false, message: "Could not start the payment. Please try again." }, 503);
  }

  const origin = new URL(request.url).origin;
  const callbackUrl = `${origin}/api/webinar/pay/verify`;

  try {
    const paystackRes = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        amount: priceCents, // Paystack expects kobo for NGN
        reference,
        callback_url: callbackUrl,
        metadata: {
          name: registration.name || "",
          email,
          registration_id: registration.id,
          booking_id: booking.id,
          webinar_session_id: session.id,
          amount_naira: amountNaira,
          purpose: "webinar_seat",
        },
      }),
    });

    const data = await paystackRes.json();
    if (!data.status || !data.data?.authorization_url) {
      console.error("webinar pay/init: Paystack init error:", data);
      // Clear the pending intent on failure
      try {
        await env.DB.prepare("DELETE FROM webinar_payments WHERE reference = ?").bind(reference).run();
      } catch {}
      return json({ ok: false, message: data.message || "Could not initialize payment with Paystack. Please try again." }, 502);
    }

    return json({
      ok: true,
      authorization_url: data.data.authorization_url,
      reference,
      access_code: data.data.access_code || null,
    });
  } catch (err) {
    console.error("webinar pay/init: network error calling Paystack:", err);
    return json({ ok: false, message: "Network error connecting to payment gateway." }, 502);
  }
}
