// GET /api/instructor/class/attendance — Registrations and current-session attendance.
// Staff only. Webinar attendance is stored separately from student portal progress.

import { verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import { currentWebinarSession, formatWebinarPrice, isPaidWebinarSession } from "../../../lib/webinar.js";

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

    const registrations = await env.DB.prepare(
      `SELECT id, name, email, created_at, last_joined_at, confirmed_at, unsubscribed_at,
              is_paid, webinar_session_id, payment_method, payment_verified_at
       FROM webinar_registrations
       WHERE revoked_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1000`,
    ).all();

    let revokedRegistrations = { results: [] };
    try {
      revokedRegistrations = await env.DB.prepare(
        `SELECT id, name, email, created_at, last_joined_at, confirmed_at, unsubscribed_at, revoked_at,
                is_paid, webinar_session_id, payment_method, payment_verified_at
         FROM webinar_registrations
         WHERE revoked_at IS NOT NULL
         ORDER BY revoked_at DESC
         LIMIT 200`,
      ).all();
    } catch {}

    const countsRow = await env.DB.prepare(
      `SELECT
         SUM(CASE WHEN revoked_at IS NULL THEN 1 ELSE 0 END) AS registered,
         SUM(CASE WHEN revoked_at IS NULL AND unsubscribed_at IS NULL AND confirmed_at IS NOT NULL THEN 1 ELSE 0 END) AS confirmed,
         SUM(CASE WHEN revoked_at IS NOT NULL THEN 1 ELSE 0 END) AS revoked,
         SUM(CASE WHEN revoked_at IS NULL AND is_paid = 1 THEN 1 ELSE 0 END) AS paid,
         SUM(CASE WHEN revoked_at IS NULL AND is_paid = 1 THEN 0 ELSE 1 END) AS unpaid
       FROM webinar_registrations`,
    ).first().catch(() => null);

    let attendance = { results: [] };
    if (live?.id) {
      attendance = await env.DB.prepare(
        `SELECT name, email, joined_at
         FROM webinar_attendance
         WHERE session_id = ?
         ORDER BY joined_at ASC`,
      )
        .bind(live.id)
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
          isPaid: isPaidWebinarSession(live),
          priceCents: Math.max(0, Math.round(Number(live?.price_cents || 0))),
          priceDisplay: formatWebinarPrice(live?.price_cents, live?.currency),
        }
        : null,
      registrations: registrations.results || [],
      revokedRegistrations: revokedRegistrations.results || [],
      totals: {
        registered: Number(countsRow?.registered || 0),
        confirmed: Number(countsRow?.confirmed || 0),
        revoked: Number(countsRow?.revoked || 0),
        paid: Number(countsRow?.paid || 0),
        unpaid: Number(countsRow?.unpaid || 0),
      },
      attendance: attendance.results || [],
    });
  } catch (error) {
    console.error("webinar attendance failed:", error);
    return jsonResponse({ ok: false, message: "Failed to get attendance." }, 500);
  }
}
