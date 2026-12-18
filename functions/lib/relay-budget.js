// Shared daily send budget for the free email relay.
//
// A consumer Gmail account (`ocatechskill@gmail.com`) may send to roughly 100
// recipients per rolling 24 hours. Every successful Apps Script email adds one
// to this counter: receipts, activation codes, password resets, owner alerts,
// verification messages and webinar mail. Resend sends do not use this budget.
// Webinar reminders, nudges and summaries leave room for transactional email,
// so one busy class cannot silently starve receipts and password resets.
//
// The counter lives in `relay_usage` (migration 021). If the table has not been
// applied yet every call degrades to a no-op and the cap is treated as free,
// which keeps a deploy ahead of the migration working.

export const RELAY_DAILY_CAP = 90;

export async function relayUsedToday(db) {
  if (!db) return 0;
  try {
    const row = await db
      .prepare("SELECT sent FROM relay_usage WHERE day = date('now')")
      .first();
    return Number(row?.sent || 0);
  } catch {
    return 0;
  }
}

/** How many more Apps Script emails may go out today. */
export async function relayRemaining(db) {
  const used = await relayUsedToday(db);
  return Math.max(0, RELAY_DAILY_CAP - used);
}

/** Record actual sends. Failures are swallowed: a missing counter must not break email. */
export async function recordRelaySends(db, count) {
  const amount = Number(count) || 0;
  if (!db || amount <= 0) return;
  try {
    await db
      .prepare(
        `INSERT INTO relay_usage (day, sent) VALUES (date('now'), ?)
         ON CONFLICT(day) DO UPDATE SET sent = sent + excluded.sent`,
      )
      .bind(amount)
      .run();
  } catch {
    // Counter unavailable: keep sending rather than dropping a message.
  }
}
