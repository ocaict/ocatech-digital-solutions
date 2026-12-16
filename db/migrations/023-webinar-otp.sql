-- 023-webinar-otp.sql — Add 6-digit email verification code columns to webinar_registrations.
--
-- Run once on an existing database:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/023-webinar-otp.sql

ALTER TABLE webinar_registrations ADD COLUMN otp_hash TEXT;
ALTER TABLE webinar_registrations ADD COLUMN otp_expires_at TEXT;
ALTER TABLE webinar_registrations ADD COLUMN otp_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE webinar_registrations ADD COLUMN otp_sent_at TEXT;
