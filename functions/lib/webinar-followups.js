// Two quiet cron jobs that run on the existing five-minute trigger.
//
//   1. sendNudgeEmails      one message to someone who registered but never
//                           confirmed, a day later, so they can switch
//                           reminders on. Skipped once they confirm, opt out,
//                           or their link is revoked.
//   2. sendSessionSummaries one message to the host after a class ends, with
//                           registered/joined/turnout from stored rows.
//
// Both draw from the shared relay budget in relay-budget.js and never create a
// join token: the nudge points at the confirm link and the public page, the
// summary points at the dashboard.

import { canEmailStudents, sendTransactionalEmail, usesAppsScriptRelay } from "./email.js";
import { webinarNudgeEmail, webinarSummaryEmail } from "./email-templates.js";
import { relayRemaining } from "./relay-budget.js";
import {
  currentWebinarSession,
  formatWebinarWhen,
  parseSqlUtc,
  signWebinarAction,
  webinarActionUrl,
  webinarHostEmail,
} from "./webinar.js";
import { config } from "../generated/chat-facts.mjs";

const NUDGE_MAX_PER_RUN = 15;
const NUDGE_MIN_AGE_HOURS = 24;
const NUDGE_MAX_AGE_DAYS = 8;
const REMINDER_RESERVE = 40;
const SUMMARY_SETTLE_MS = 5 * 60 * 1000;
// Do not email summaries for classes that ended long ago (for example the
// sessions that ran before this feature shipped). Stamp them quietly instead.
const SUMMARY_MAX_AGE_MS = 6 * 60 * 60 * 1000;

function siteOrigin(env) {
  return String(env.SITE_URL || config.siteUrl || "https://ict.ocatech.workers.dev").replace(/\/+$/, "");
}

function durationLabel(minutes) {
  if (!minutes || minutes <= 0) return "";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/**
 * One nudge per unconfirmed registration, at least a day after sign-up and at
 * most eight days after it. Returns `{ ok, sent, failed }`.
 */
export async function sendNudgeEmails(env) {
  const db = env?.DB;
  if (!db) return { ok: false, reason: "no-db" };
  if (!canEmailStudents(env)) return { ok: true, sent: 0, reason: "no-email" };

  let rows = [];
  try {
    // Leave room for a reminder round when Gmail is the sender: a nudge must
    // never eat the budget a scheduled class needs. Resend has its own quota.
    const capacity = usesAppsScriptRelay(env)
      ? Math.min(NUDGE_MAX_PER_RUN, Math.max(0, (await relayRemaining(db)) - REMINDER_RESERVE))
      : NUDGE_MAX_PER_RUN;
    if (capacity <= 0) return { ok: true, sent: 0, reason: "budget" };
    const res = await db
      .prepare(
        `SELECT id, name, email FROM webinar_registrations
         WHERE confirmed_at IS NULL
           AND unsubscribed_at IS NULL
           AND revoked_at IS NULL
           AND nudge_sent_at IS NULL
           AND created_at <= datetime('now', ?)
           AND created_at >= datetime('now', ?)
         ORDER BY created_at ASC
         LIMIT ?`,
      )
      .bind(`-${NUDGE_MIN_AGE_HOURS} hours`, `-${NUDGE_MAX_AGE_DAYS} days`, capacity)
      .all();
    rows = res?.results || [];
  } catch {
    // Migration 021 not applied yet, or the table is unavailable.
    return { ok: true, sent: 0, reason: "unavailable" };
  }

  if (rows.length === 0) return { ok: true, sent: 0, reason: "nothing-due" };

  const session = await currentWebinarSession(db).catch(() => null);
  const title = session && session.status !== "ended" ? session.title : "";
  const origin = siteOrigin(env);
  const joinPageUrl = `${origin}/webinar/`;

  let sent = 0;
  let failed = 0;

  for (const person of rows) {
    const confirmUrl = webinarActionUrl(origin, person.email, "confirm", await signWebinarAction(env, person.email, "confirm"));
    const unsubscribeUrl = webinarActionUrl(origin, person.email, "unsubscribe", await signWebinarAction(env, person.email, "unsubscribe"));

    const ok = await sendTransactionalEmail(env, {
      to: person.email,
      subject: "Want a reminder before the next OCATECH webinar?",
      text: [
        `Hello ${person.name || "there"},`,
        "",
        "You started a registration for an OCATECH webinar. Verify your email on the webinar page to book your seat.",
        "If you want a short reminder before each webinar you register for, confirm your email here:",
        confirmUrl,
        "",
        `Prefer not to confirm? That is fine. Register for a webinar on the webinar page: ${joinPageUrl}`,
        "",
        "We only send reminders to people who book a seat and confirm, so this is the only nudge you will get.",
        `Unsubscribe from webinar emails: ${unsubscribeUrl}`,
      ].join("\n"),
      html: webinarNudgeEmail({
        name: person.name,
        title,
        joinPageUrl,
        confirmUrl,
        unsubscribeUrl,
      }),
      fromName: "OCATECH Digital Solutions",
    }).catch(() => false);

    if (ok) {
      sent += 1;
      await db
        .prepare("UPDATE webinar_registrations SET nudge_sent_at = datetime('now') WHERE id = ?")
        .bind(person.id)
        .run()
        .catch(() => {});
    } else {
      failed += 1;
    }
  }

  if (failed > 0) console.error("webinar nudge: some emails failed", { failed });
  return { ok: true, sent, failed };
}

/**
 * One summary to the host, five minutes after a class ends so late joins and
 * the end timestamp have settled. Marked on the session so it sends once.
 */
export async function sendSessionSummaries(env) {
  const db = env?.DB;
  if (!db) return { ok: false, reason: "no-db" };
  if (!canEmailStudents(env)) return { ok: true, sent: 0, reason: "no-email" };

  let session = null;
  try {
    session = await db
      .prepare(
        `SELECT id, title, started_at, ended_at FROM webinar_sessions
         WHERE status = 'ended'
           AND ended_at IS NOT NULL
           AND summary_sent_at IS NULL
         ORDER BY id DESC LIMIT 1`,
      )
      .first();
  } catch {
    return { ok: true, sent: 0, reason: "unavailable" };
  }

  if (!session) return { ok: true, sent: 0, reason: "nothing-ended" };

  const endedAt = parseSqlUtc(session.ended_at);
  if (!endedAt) return { ok: true, sent: 0, reason: "bad-date" };
  if (Date.now() - endedAt.getTime() < SUMMARY_SETTLE_MS) {
    return { ok: true, sent: 0, reason: "too-soon" };
  }

  if (Date.now() - endedAt.getTime() > SUMMARY_MAX_AGE_MS) {
    // A class that ended yesterday is old news. Mark it so the queue moves on
    // without emailing the host about every historical session.
    await db
      .prepare("UPDATE webinar_sessions SET summary_sent_at = datetime('now') WHERE id = ?")
      .bind(session.id)
      .run()
      .catch(() => {});
    return { ok: true, sent: 0, reason: "too-old" };
  }

  let joined = 0;
  let registered = 0;
  try {
    const joinedRow = await db
      .prepare("SELECT COUNT(*) AS n FROM webinar_attendance WHERE session_id = ?")
      .bind(session.id)
      .first();
    joined = Number(joinedRow?.n || 0);

    // Bookings for this session as at the moment it ended, so later sign-ups
    // are not counted against this session's turnout.
    const registeredRow = await db
      .prepare(
        `SELECT COUNT(*) AS n FROM webinar_bookings b
         JOIN webinar_registrations r ON r.id = b.registration_id
         WHERE b.session_id = ? AND b.cancelled_at IS NULL AND b.waitlisted_at IS NULL
           AND r.revoked_at IS NULL AND b.created_at <= ?`,
      )
      .bind(session.id, session.ended_at)
      .first();
    registered = Number(registeredRow?.n || 0);
  } catch {
    // Counts unavailable; still send what we know.
  }

  const startedAt = parseSqlUtc(session.started_at);
  const minutes = startedAt ? Math.max(0, Math.round((endedAt.getTime() - startedAt.getTime()) / 60000)) : 0;
  const duration = durationLabel(minutes);
  const when = startedAt ? formatWebinarWhen(startedAt) : "";
  const rate = registered > 0 ? Math.min(100, Math.round((joined / registered) * 100)) : 0;

  const origin = siteOrigin(env);
  const dashboardUrl = `${origin}/instructor/dashboard/`;
  const exportUrl = `${origin}/api/instructor/class/export?type=attendance&session=${session.id}`;
  const title = session.title || "OCATECH live webinar";

  const ok = await sendTransactionalEmail(env, {
    to: webinarHostEmail(env),
    subject: `Session summary: ${title}`,
    text: [
      "Hello,",
      "",
      `"${title}" has ended.`,
      [when ? `Started ${when}.` : "", duration ? `It ran for ${duration}.` : ""].filter(Boolean).join(" "),
      "",
      `Registered: ${registered}`,
      `Joined: ${joined}`,
      `Turnout: ${registered > 0 ? `${rate}%` : "—"}`,
      "",
      `Dashboard: ${dashboardUrl}`,
      `Attendance CSV: ${exportUrl}`,
    ].join("\n"),
    html: webinarSummaryEmail({
      title,
      when,
      duration,
      registered,
      joined,
      rate,
      dashboardUrl,
      exportUrl,
    }),
    fromName: "OCATECH Digital Solutions",
  }).catch(() => false);

  if (!ok) return { ok: false, sent: 0, reason: "send-failed" };

  await db
    .prepare("UPDATE webinar_sessions SET summary_sent_at = datetime('now') WHERE id = ?")
    .bind(session.id)
    .run()
    .catch(() => {});

  return { ok: true, sent: 1, sessionId: session.id, joined, registered };
}
