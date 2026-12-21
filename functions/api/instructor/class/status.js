// GET /api/instructor/class/status — Staff view of the current webinar.
// Reports whether the signed-in account is the host and how many people registered.

import { verifyAdminSession } from "../../../lib/auth.js";
import { usesAppsScriptRelay } from "../../../lib/email.js";
import { RELAY_DAILY_CAP, relayRemaining } from "../../../lib/relay-budget.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import {
  currentWebinarSession,
  formatWebinarPrice,
  getPublicWebinarSessionId,
  getWebinarManualPaymentSettings,
  isPaidWebinarSession,
  isWebinarHost,
  jaasConfig,
  jaasMissing,
  jaasReady,
  listScheduledSessions,
  publicSessionStatus,
  webinarHostEmail,
} from "../../../lib/webinar.js";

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

    // The host dashboard and host room ping this endpoint, so a live session
    // stays marked alive. A crashed host stops pinging and the cron ends it.
    if (live && live.status === "live") {
      await env.DB.prepare(
        "UPDATE webinar_sessions SET last_activity_at = datetime('now') WHERE id = ?",
      )
        .bind(live.id)
        .run()
        .catch(() => {});
    }
    const status = publicSessionStatus(live);
    const config = jaasConfig(env);

    let registrationCount = 0;
    let identityCount = 0;
    let confirmedCount = 0;
    let attendanceCount = 0;
    let paidCount = 0;
    let unpaidCount = 0;
    let waitlistedCount = 0;
    let emailRemaining = RELAY_DAILY_CAP;
    let scheduledSessions = [];
    let publicSessionId = null;
    try {
      const identities = await env.DB.prepare("SELECT COUNT(*) AS total FROM webinar_registrations WHERE revoked_at IS NULL").first();
      identityCount = Number(identities?.total || 0);
      if (live?.id) {
        const paidSession = isPaidWebinarSession(live);
        const seats = await env.DB.prepare(
          `SELECT
             SUM(CASE WHEN b.cancelled_at IS NULL AND b.waitlisted_at IS NULL THEN 1 ELSE 0 END) AS booked,
             SUM(CASE WHEN b.cancelled_at IS NULL AND b.waitlisted_at IS NULL AND b.is_paid = 1 THEN 1 ELSE 0 END) AS paid,
             SUM(CASE WHEN b.cancelled_at IS NULL AND b.waitlisted_at IS NULL AND b.is_paid = 0 THEN 1 ELSE 0 END) AS unpaid,
             SUM(CASE WHEN b.cancelled_at IS NULL AND b.waitlisted_at IS NOT NULL THEN 1 ELSE 0 END) AS waitlisted
           FROM webinar_bookings b
           JOIN webinar_registrations r ON r.id = b.registration_id
           WHERE b.session_id = ? AND r.revoked_at IS NULL`,
        )
          .bind(live.id)
          .first()
          .catch(() => null);
        registrationCount = Number(seats?.booked || 0);
        paidCount = Number(seats?.paid || 0);
        unpaidCount = Number(seats?.unpaid || 0);
        waitlistedCount = Number(seats?.waitlisted || 0);
        // Reminder recipients for this webinar: booked seats whose email has
        // confirmed webinar emails. Paid webinars only remind paid seats.
        // Waitlist places are never reminded — they hold no seat yet.
        const recipients = await env.DB.prepare(
          `SELECT COUNT(*) AS total FROM webinar_bookings b
           JOIN webinar_registrations r ON r.id = b.registration_id
           WHERE b.session_id = ? AND b.cancelled_at IS NULL AND b.waitlisted_at IS NULL
             AND r.revoked_at IS NULL AND r.unsubscribed_at IS NULL AND r.confirmed_at IS NOT NULL
             AND ${paidSession ? "b.is_paid = 1" : "b.verified_at IS NOT NULL"}`,
        )
          .bind(live.id)
          .first()
          .catch(() => null);
        confirmedCount = Number(recipients?.total || 0);
        const attendance = await env.DB.prepare("SELECT COUNT(*) AS total FROM webinar_attendance WHERE session_id = ?")
          .bind(live.id)
          .first();
        attendanceCount = Number(attendance?.total || 0);
      }
      scheduledSessions = await listScheduledSessions(env.DB);
      publicSessionId = await getPublicWebinarSessionId(env.DB);
      emailRemaining = usesAppsScriptRelay(env) ? await relayRemaining(env.DB) : RELAY_DAILY_CAP;
    } catch {}

    return jsonResponse({
      ok: true,
      status,
      title: live?.title || "",
      scheduledAt: status === "scheduled" ? live?.scheduled_at || null : null,
      scheduledEndAt: status === "scheduled" ? live?.scheduled_end_at || null : null,
      maxRegistrants: Number(live?.max_registrants || 0),
      isPaid: isPaidWebinarSession(live),
      priceCents: Math.max(0, Math.round(Number(live?.price_cents || 0))),
      currency: live?.currency || "NGN",
      priceDisplay: formatWebinarPrice(live?.price_cents, live?.currency),
      paystackAvailable: Boolean(String(env.PAYSTACK_SECRET_KEY || "").trim()),
      manualPayment: await getWebinarManualPaymentSettings(env.DB),
      paidCount,
      unpaidCount,
      waitlistedCount,
      cancelledAt: live?.cancelled_at || null,
      startedAt: live?.started_at || null,
      endedAt: live?.ended_at || null,
      isHost: isWebinarHost(env, session),
      hostEmail: webinarHostEmail(env),
      signedInAs: session.email || session.actor || "shared password",
      joinUrl: `${new URL(request.url).origin}/webinar/`,
      room: config.room,
      domain: config.domain,
      roomReady: jaasReady(env),
      roomMissing: jaasMissing(env),
      registrationCount,
      identityCount,
      confirmedCount,
      bookedCount: registrationCount,
      attendanceCount,
      scheduledSessions,
      publicSessionId,
      relayRemaining: emailRemaining,
      relayDailyCap: RELAY_DAILY_CAP,
      sessionId: live?.id || null,
    });
  } catch (error) {
    console.error("webinar status failed:", error);
    return jsonResponse({ ok: false, message: "Failed to get webinar status." }, 500);
  }
}
