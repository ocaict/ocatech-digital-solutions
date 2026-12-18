// Webinar reminders.
//
// The Cloudflare Cron Trigger calls this every five minutes. It looks at the
// next scheduled webinar and emails the people who registered, once for the
// 24-hour reminder and once for the 1-hour reminder. It never creates or stores
// a join link: the reminder points people at the personal link already in their
// inbox, and at the public page if they lost it.
//
// All work is free-tier: D1 reads, the existing email relay, and one cron event.

import { canEmailStudents, sendTransactionalEmail, usesAppsScriptRelay } from "./email.js";
import { webinarReminderEmail } from "./email-templates.js";
import { RELAY_DAILY_CAP, relayRemaining } from "./relay-budget.js";
import {
  currentWebinarSession,
  formatWebinarWhen,
  parseSqlUtc,
  signWebinarAction,
  webinarActionUrl,
} from "./webinar.js";
import { config } from "../generated/chat-facts.mjs";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

async function activeRegistrations(db) {
  try {
    const res = await db
      .prepare(
        `SELECT name, email FROM webinar_registrations
         WHERE revoked_at IS NULL
           AND unsubscribed_at IS NULL
           AND confirmed_at IS NOT NULL
         ORDER BY created_at ASC
         LIMIT ?`,
      )
      .bind(RELAY_DAILY_CAP)
      .all();
    return res?.results || [];
  } catch {
    return [];
  }
}

function siteOrigin(env) {
  return String(env.SITE_URL || config.siteUrl || "https://ict.ocatech.workers.dev").replace(/\/+$/, "");
}

function formatWhen(date) {
  return formatWebinarWhen(date);
}

async function sendRound(env, session, registrations, { kind, startsIn, live = false, note = "" }) {
  if (registrations.length === 0) return { sent: 0, failed: 0, skipped: true };
  if (!canEmailStudents(env)) return { sent: 0, failed: 0, skipped: true };

  // Reminders, nudges and summaries share one daily relay budget when Gmail
  // is the sender. Verified Resend sends do not use that budget.
  let batch = registrations;
  if (usesAppsScriptRelay(env)) {
    const capacity = await relayRemaining(env.DB);
    if (capacity <= 0) return { sent: 0, failed: 0, skipped: true, reason: "budget" };
    batch = registrations.slice(0, capacity);
  }

  const start = parseSqlUtc(session.scheduled_at);
  const when = start ? formatWhen(start) : "";
  const origin = siteOrigin(env);
  const joinPageUrl = `${origin}/webinar/`;

  let sent = 0;
  let failed = 0;
  for (const person of batch) {
    const signature = await signWebinarAction(env, person.email, "unsubscribe");
    const unsubscribeUrl = webinarActionUrl(origin, person.email, "unsubscribe", signature);
    const ok = await sendTransactionalEmail(env, {
      to: person.email,
      subject: live
        ? `We are live now: ${session.title || "OCATECH live webinar"}`
        : `${kind} reminder: ${session.title || "OCATECH live webinar"}`,
      text: [
        `Hello ${person.name || "there"},`,
        "",
        live
          ? `${session.title || "OCATECH live webinar"} is live now.`
          : `A reminder that ${session.title || "OCATECH live webinar"} starts in about ${startsIn}${when ? `, on ${when}` : ""}.`,
        ...(note ? ["", `Note from instructor: ${note}`] : []),
        "",
        live
          ? `Open ${joinPageUrl} on your verified browser to join right away.`
          : `When the class starts, open ${joinPageUrl} to join directly on your verified browser.`,
        "Need a fresh 6-digit code on a new device? Enter your registered email on that page anytime.",
        "",
        "You are receiving this because you confirmed your email for OCATECH webinar reminders.",
        `Unsubscribe: ${unsubscribeUrl}`,
      ].join("\n"),
      html: webinarReminderEmail({
        name: person.name,
        title: session.title,
        when,
        startsIn,
        joinPageUrl,
        live,
        note,
        unsubscribeUrl,
      }),
      headers: {
        "List-Unsubscribe": `<${unsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
      fromName: "OCATECH Digital Solutions",
    }).catch(() => false);
    if (ok) sent += 1;
    else failed += 1;
  }

  const capped = Math.max(0, registrations.length - batch.length);
  return { sent, failed, capped, skipped: false };
}

/**
 * Send any reminder that is due. Safe to call often: each round is recorded on
 * the session row so a second cron tick does not email anyone twice.
 */
export async function sendWebinarReminders(env) {
  const db = env?.DB;
  if (!db) return { ok: false, reason: "no-db" };

  const session = await currentWebinarSession(db).catch(() => null);
  if (!session || session.status !== "scheduled" || !session.scheduled_at) {
    return { ok: true, sent: 0, reason: "nothing-scheduled" };
  }

  const start = parseSqlUtc(session.scheduled_at);
  if (!start) return { ok: true, sent: 0, reason: "bad-date" };

  const msUntil = start.getTime() - Date.now();
  if (msUntil <= 0) return { ok: true, sent: 0, reason: "already-started" };

  const registrations = await activeRegistrations(db);
  const rounds = [];

  // The 24-hour reminder only fires inside a real day-ahead window, so a class
  // scheduled two hours from now does not get a misleading "tomorrow" email.
  if (!Number(session.reminder_24h_sent) && msUntil <= 25 * HOUR_MS && msUntil >= 20 * HOUR_MS) {
    rounds.push({ kind: "24-hour", startsIn: "24 hours", flag: "reminder_24h_sent" });
  } else if (!Number(session.reminder_1h_sent) && msUntil <= 75 * 60 * 1000 && msUntil > 0) {
    rounds.push({ kind: "1-hour", startsIn: "an hour", flag: "reminder_1h_sent" });
  }

  let totalSent = 0;
  for (const round of rounds) {
    const result = await sendRound(env, session, registrations, round);
    totalSent += result.sent;
    // Record the attempt even when every send failed, so the cron does not
    // hammer the relay every five minutes. A rescheduled class resets the flags.
    if (!result.skipped) {
      await db
        .prepare(`UPDATE webinar_sessions SET ${round.flag} = 1, updated_at = datetime('now') WHERE id = ?`)
        .bind(session.id)
        .run()
        .catch(() => {});
    }
    if (result.failed > 0) {
      console.error("webinar reminder: some emails failed", { kind: round.kind, failed: result.failed });
    }
  }

  return { ok: true, sent: totalSent, rounds: rounds.map((round) => round.kind) };
}

const REMIND_NOW_COOLDOWN_MS = 10 * 60 * 1000;

function manualTiming(session) {
  if (session.status === "live") return { live: true, startsIn: "" };
  const start = parseSqlUtc(session.scheduled_at);
  const msUntil = start ? start.getTime() - Date.now() : 0;
  if (!Number.isFinite(msUntil) || msUntil <= 0) return { live: false, startsIn: "a few minutes" };
  const minutes = Math.max(1, Math.round(msUntil / 60000));
  if (minutes < 60) return { live: false, startsIn: minutes === 1 ? "a minute" : `${minutes} minutes` };
  const hours = Math.round(minutes / 60);
  if (hours < 24) return { live: false, startsIn: `${hours} ${hours === 1 ? "hour" : "hours"}` };
  const days = Math.round(hours / 24);
  return { live: false, startsIn: `${days} ${days === 1 ? "day" : "days"}` };
}

/**
 * Send a one-off reminder from the host dashboard. Works while scheduled or
 * live and is rate-limited per session so the button cannot spam the list.
 */
export async function sendWebinarReminderNow(env, { note = "" } = {}) {
  const db = env?.DB;
  if (!db) return { ok: false, reason: "no-db" };

  const session = await currentWebinarSession(db).catch(() => null);
  if (!session || (session.status !== "live" && session.status !== "scheduled")) {
    return { ok: false, reason: "not-open" };
  }

  const last = parseSqlUtc(session.last_reminder_at);
  if (last && Date.now() - last.getTime() < REMIND_NOW_COOLDOWN_MS) {
    const waitMinutes = Math.max(1, Math.ceil((REMIND_NOW_COOLDOWN_MS - (Date.now() - last.getTime())) / 60000));
    return { ok: false, reason: "too-soon", waitMinutes };
  }

  const registrations = await activeRegistrations(db);
  if (registrations.length === 0) {
    return { ok: true, sent: 0, reason: "no-recipients" };
  }

  const cleanNote = String(note || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
  const timing = manualTiming(session);
  const result = await sendRound(env, session, registrations, {
    kind: "Webinar",
    startsIn: timing.startsIn,
    live: timing.live,
    note: cleanNote,
  });

  if (result.skipped && result.reason === "budget") {
    return { ok: false, reason: "budget" };
  }

  await db
    .prepare("UPDATE webinar_sessions SET last_reminder_at = datetime('now'), updated_at = datetime('now') WHERE id = ?")
    .bind(session.id)
    .run()
    .catch(() => {});

  return { ok: true, sent: result.sent, failed: result.failed, capped: result.capped || 0 };
}

/**
 * Send a one-off reminder to one confirmed registrant chosen by the host.
 * Does not touch the whole-list cooldown so the host can follow up with
 * individuals without blocking a later broadcast.
 */
export async function sendWebinarReminderTo(env, { email = "", note = "" } = {}) {
  const db = env?.DB;
  if (!db) return { ok: false, reason: "no-db" };

  const target = String(email || "").trim().toLowerCase().slice(0, 200);
  if (!target) return { ok: false, reason: "no-email" };

  const session = await currentWebinarSession(db).catch(() => null);
  if (!session || (session.status !== "live" && session.status !== "scheduled")) {
    return { ok: false, reason: "not-open" };
  }

  let person = null;
  try {
    person = await db
      .prepare(
        `SELECT name, email, confirmed_at, revoked_at, unsubscribed_at
         FROM webinar_registrations
         WHERE email = ?`,
      )
      .bind(target)
      .first();
  } catch {
    return { ok: false, reason: "no-db" };
  }

  if (!person) return { ok: false, reason: "not-found" };
  if (person.revoked_at) return { ok: false, reason: "revoked" };
  if (person.unsubscribed_at) return { ok: false, reason: "unsubscribed" };
  if (!person.confirmed_at) return { ok: false, reason: "not-confirmed" };

  const cleanNote = String(note || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
  const timing = manualTiming(session);
  const result = await sendRound(env, session, [person], {
    kind: "Webinar",
    startsIn: timing.startsIn,
    live: timing.live,
    note: cleanNote,
  });

  if (result.skipped && result.reason === "budget") {
    return { ok: false, reason: "budget" };
  }
  if (result.skipped) return { ok: false, reason: "email-unavailable" };
  if (!result.sent) return { ok: false, reason: "send-failed" };

  return { ok: true, sent: result.sent, failed: result.failed || 0, email: person.email };
}
