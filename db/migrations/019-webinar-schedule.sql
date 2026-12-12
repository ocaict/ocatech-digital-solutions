-- 019-webinar-schedule.sql — Schedule a future webinar and send reminders.
--
-- Run once:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/019-webinar-schedule.sql
--
-- SQLite has no "ADD COLUMN IF NOT EXISTS"; this file is safe to run once.
-- `db/schema.sql` already includes these columns for a fresh database.

-- When the host has scheduled the class. Stored as a UTC ISO timestamp.
ALTER TABLE webinar_sessions ADD COLUMN scheduled_at TEXT;
ALTER TABLE webinar_sessions ADD COLUMN scheduled_end_at TEXT;

-- 0/1 flags so a reminder is sent once per session.
ALTER TABLE webinar_sessions ADD COLUMN reminder_24h_sent INTEGER NOT NULL DEFAULT 0;
ALTER TABLE webinar_sessions ADD COLUMN reminder_1h_sent INTEGER NOT NULL DEFAULT 0;

-- Written while the host room is open so a crashed host can be auto-ended.
ALTER TABLE webinar_sessions ADD COLUMN last_activity_at TEXT;

CREATE INDEX IF NOT EXISTS idx_webinar_sessions_scheduled ON webinar_sessions(scheduled_at);
