// GET /api/instructor/class/status — Staff view of the current webinar.
// Reports whether the signed-in account is the host and how many people registered.

import { verifyAdminSession } from "../../../lib/auth.js";
import { usesAppsScriptRelay } from "../../../lib/email.js";
import { RELAY_DAILY_CAP, relayRemaining } from "../../../lib/relay-budget.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import {
  currentWebinarSession,
  formatWebinarPrice,
  getWebinarManualPaymentSettings,
  isPaidWebinarSession,
  isWebinarHost,
  jaasConfig,
  jaasMissing,
  jaasReady,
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
    let confirmedCount = 0;
    let attendanceCount = 0;
    let paidCount = 0;
    let unpaidCount = 0;
    let emailRemaining = RELAY_DAILY_CAP;
    try {
      const registrations = await env.DB.prepare("SELECT COUNT(*) AS total FROM webinar_registrations WHERE revoked_at IS NULL").first();
      registrationCount = Number(registrations?.total || 0);
      const confirmed = await env.DB.prepare(
        "SELECT COUNT(*) AS total FROM webinar_registrations WHERE revoked_at IS NULL AND unsubscribed_at IS NULL AND confirmed_at IS NOT NULL",
      ).first();
      confirmedCount = Number(confirmed?.total || 0);
      const payments = await env.DB.prepare(
        `SELECT SUM(CASE WHEN is_paid = 1 THEN 1 ELSE 0 END) AS paid,
                SUM(CASE WHEN is_paid = 1 THEN 0 ELSE 1 END) AS unpaid
         FROM webinar_registrations WHERE revoked_at IS NULL`,
      ).first().catch(() => null);
      paidCount = Number(payments?.paid || 0);
      unpaidCount = Number(payments?.unpaid || 0);
      if (live?.id) {
        const attendance = await env.DB.prepare("SELECT COUNT(*) AS total FROM webinar_attendance WHERE session_id = ?")
          .bind(live.id)
          .first();
        attendanceCount = Number(attendance?.total || 0);
      }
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
      confirmedCount,
      attendanceCount,
      relayRemaining: emailRemaining,
      relayDailyCap: RELAY_DAILY_CAP,
      sessionId: live?.id || null,
    });
  } catch (error) {
    console.error("webinar status failed:", error);
    return jsonResponse({ ok: false, message: "Failed to get webinar status." }, 500);
  }
}
