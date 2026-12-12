-- 020-webinar-optin.sql — Confirmation, unsubscribe and one-off reminders.
--
-- Run once on an existing database:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/020-webinar-optin.sql
--
-- A brand-new database only needs db/schema.sql, which already has these
-- columns. SQLite has no "ADD COLUMN IF NOT EXISTS", so do not run this file
-- twice.
--
-- Existing registrations are grandfathered as confirmed so current subscribers
-- keep receiving reminders. New registrations confirm by clicking the link we
-- email them. Unsubscribing stops reminders but leaves the join link working.

ALTER TABLE webinar_registrations ADD COLUMN confirmed_at TEXT;
ALTER TABLE webinar_registrations ADD COLUMN unsubscribed_at TEXT;

UPDATE webinar_registrations
SET confirmed_at = created_at
WHERE confirmed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_webinar_registrations_optin
  ON webinar_registrations(confirmed_at, unsubscribed_at);

-- Set when the host sends a one-off reminder, so it cannot be spammed.
ALTER TABLE webinar_sessions ADD COLUMN last_reminder_at TEXT;
