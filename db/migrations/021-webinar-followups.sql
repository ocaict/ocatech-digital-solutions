-- 021-webinar-followups.sql — Nudge unconfirmed people, summarise each class.
--
-- Run once on an existing database:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/021-webinar-followups.sql
--
-- A brand-new database only needs db/schema.sql. SQLite has no
-- "ADD COLUMN IF NOT EXISTS", so do not run this file twice.

-- Set when the single "you never confirmed" nudge was sent.
ALTER TABLE webinar_registrations ADD COLUMN nudge_sent_at TEXT;

-- Set when the host summary email went out for an ended session.
ALTER TABLE webinar_sessions ADD COLUMN summary_sent_at TEXT;

-- Shared daily counter for the free Gmail relay, so reminders, nudges and
-- summaries cannot together exceed the roughly 100 recipients a day.
CREATE TABLE IF NOT EXISTS relay_usage (
  day TEXT PRIMARY KEY,
  sent INTEGER NOT NULL DEFAULT 0
);
