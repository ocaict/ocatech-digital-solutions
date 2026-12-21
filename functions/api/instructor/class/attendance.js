// GET /api/instructor/class/attendance — Bookings and attendance for the current webinar.
// Staff only. Webinar attendance is stored separately from student portal progress.
// Each row is a booking for the current session joined with its email identity.

import { verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import {
  currentWebinarSession,
  formatWebinarPrice,
  isPaidWebinarSession,
} from "../../../lib/webinar.js";

const REGISTRATION_COLUMNS = `r.id, r.name, r.email, b.created_at, r.last_joined_at,
  r.confirmed_at, r.unsubscribed_at,
  b.id AS booking_id, b.session_id AS webinar_session_id, b.is_paid,
  b.verified_at AS seat_verified_at, b.paid_at AS payment_verified_at,
  b.payment_method, b.payment_amount_cents, b.waitlisted_at`;

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse({ ok: false, message: "Staff sign-in required." }, 401);
  }

  try {
    const live = await currentWebinarSession(env.DB);
    const sessionId = Number(live?.id || 0);
    const paidSession = isPaidWebinarSession(live);

    let registrations = { results: [] };
    if (sessionId) {
      registrations = await env.DB.prepare(
        `SELECT ${REGISTRATION_COLUMNS}
         FROM webinar_bookings b
         JOIN webinar_registrations r ON r.id = b.registration_id
         WHERE b.session_id = ? AND b.cancelled_at IS NULL AND r.revoked_at IS NULL
         ORDER BY b.created_at DESC
         LIMIT 1000`,
      )
        .bind(sessionId)
        .all();
    }

    let revokedRegistrations = { results: [] };
    try {
      revokedRegistrations = await env.DB.prepare(
        `SELECT r.id, r.name, r.email, r.created_at, r.last_joined_at, r.confirmed_at,
                r.unsubscribed_at, r.revoked_at,
                COALESCE(b.is_paid, 0) AS is_paid, b.session_id AS webinar_session_id,
                b.id AS booking_id, b.verified_at AS seat_verified_at,
                b.paid_at AS payment_verified_at, b.payment_method, b.payment_amount_cents
         FROM webinar_registrations r
         LEFT JOIN webinar_bookings b
           ON b.registration_id = r.id AND b.session_id = ?
         WHERE r.revoked_at IS NOT NULL
         ORDER BY r.revoked_at DESC
         LIMIT 200`,
      )
        .bind(sessionId)
        .all();
    } catch {}

    let totals = { registered: 0, confirmed: 0, revoked: 0, paid: 0, unpaid: 0 };
    try {
      if (sessionId) {
        const seats = await env.DB.prepare(
          `SELECT
             SUM(CASE WHEN b.cancelled_at IS NULL AND b.waitlisted_at IS NULL AND b.is_paid = 1 THEN 1 ELSE 0 END) AS paid,
             SUM(CASE WHEN b.cancelled_at IS NULL AND b.waitlisted_at IS NULL AND b.is_paid = 0 THEN 1 ELSE 0 END) AS unpaid,
             SUM(CASE WHEN b.cancelled_at IS NULL AND b.waitlisted_at IS NULL
                       AND r.unsubscribed_at IS NULL AND r.confirmed_at IS NOT NULL
                       AND ${paidSession ? "b.is_paid = 1" : "b.verified_at IS NOT NULL"}
                      THEN 1 ELSE 0 END) AS confirmed
           FROM webinar_bookings b
           JOIN webinar_registrations r ON r.id = b.registration_id
           WHERE b.session_id = ? AND r.revoked_at IS NULL`,
        )
          .bind(sessionId)
          .first()
          .catch(() => null);
        totals = {
          registered: Number(seats?.paid || 0) + Number(seats?.unpaid || 0),
          confirmed: Number(seats?.confirmed || 0),
          revoked: 0,
          paid: Number(seats?.paid || 0),
          unpaid: Number(seats?.unpaid || 0),
        };
      }
      const revoked = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM webinar_registrations WHERE revoked_at IS NOT NULL",
      )
        .first()
        .catch(() => null);
      totals.revoked = Number(revoked?.n || 0);
    } catch {}

    let attendance = { results: [] };
    if (sessionId) {
      attendance = await env.DB.prepare(
        `SELECT name, email, joined_at
         FROM webinar_attendance
         WHERE session_id = ?
         ORDER BY joined_at ASC`,
      )
        .bind(sessionId)
        .all();
    }

    return jsonResponse({
      ok: true,
      session: live
        ? {
          id: live.id,
          title: live.title,
          status: live.status,
          startedAt: live.started_at,
          endedAt: live.ended_at,
          isPaid: paidSession,
          priceCents: Math.max(0, Math.round(Number(live?.price_cents || 0))),
          priceDisplay: formatWebinarPrice(live?.price_cents, live?.currency),
        }
        : null,
      registrations: registrations.results || [],
      revokedRegistrations: revokedRegistrations.results || [],
      totals,
      attendance: attendance.results || [],
    });
  } catch (error) {
    console.error("webinar attendance failed:", error);
    return jsonResponse({ ok: false, message: "Failed to get attendance." }, 500);
  }
}
