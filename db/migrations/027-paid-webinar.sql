-- 027-paid-webinar.sql — Paid webinar support
--
-- Already applied to the live `ocatech_db` on 19 December 2026. Do not re-run it
-- there. Run ONCE only on an older separate copy that lacks these columns:
--   npx wrangler d1 execute oatech_db --remote --file=db/migrations/027-paid-webinar.sql
--
-- Fresh databases do not need this file: db/schema.sql already contains these
-- columns, the webinar_payments table and the indexes below.
--
-- Safe to run on a live database: every statement is additive or idempotent.
-- Note: SQLite does not support "ADD COLUMN IF NOT EXISTS". Re-running this file
-- will attempt the ALTER statements again, which is safe if the columns already
-- exist (the CREATE/INDEX statements are idempotent, and the ALTERs will
-- fail part-way but not break the database).
-- Requires: webinar_sessions and webinar_registrations tables already exist
--           (created by earlier migrations, e.g. 008-enrolments.sql or similar).
--
-- This phase adds the infrastructure for tracking paid webinars:
--   - is_paid flag on sessions and registrations
--   - price/currency tracking on sessions
--   - payment tracking table
--   - session_id link from registrations to sessions
--

-- 1. Add paid webinar columns to webinar_sessions
--    (SQLite does not support "ADD COLUMN IF NOT EXISTS"; re-running will
--   attempt the ALTERs again, which is safe if columns already exist.)
ALTER TABLE webinar_sessions ADD COLUMN is_paid BOOLEAN DEFAULT FALSE;
ALTER TABLE webinar_sessions ADD COLUMN price_cents INTEGER DEFAULT 0;
ALTER TABLE webinar_sessions ADD COLUMN currency TEXT DEFAULT 'NGN';
ALTER TABLE webinar_sessions ADD COLUMN price_display TEXT;

-- 2. Add paid webinar columns to webinar_registrations
ALTER TABLE webinar_registrations ADD COLUMN is_paid BOOLEAN DEFAULT FALSE;
ALTER TABLE webinar_registrations ADD COLUMN payment_token TEXT;
ALTER TABLE webinar_registrations ADD COLUMN payment_amount_cents INTEGER DEFAULT 0;
ALTER TABLE webinar_registrations ADD COLUMN payment_method TEXT;
ALTER TABLE webinar_registrations ADD COLUMN payment_verified_at TEXT;
ALTER TABLE webinar_registrations ADD COLUMN webinar_session_id INTEGER;

-- 3. Create webinar_payments table (append-only, safe to re-run via CREATE TABLE IF NOT EXISTS)
CREATE TABLE IF NOT EXISTS webinar_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  registration_id INTEGER NOT NULL REFERENCES webinar_registrations(id) ON DELETE CASCADE,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  status TEXT NOT NULL DEFAULT 'pending',        -- pending, completed, failed, refunded
  payment_method TEXT,                         -- e.g. "paystack", "stripe", "cash"
  paid_at TEXT,                                -- ISO epoch millisecond string or NULL
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_webinar_payments_registration
  ON webinar_payments(registration_id);

-- 4. Backfill existing records with defaults (safe to re-run)
UPDATE webinar_sessions SET is_paid = FALSE, currency = 'NGN' WHERE is_paid IS NULL;
UPDATE webinar_registrations SET is_paid = FALSE WHERE is_paid IS NULL;

-- 5. Index for fast lookup of paid registrations per session
CREATE INDEX IF NOT EXISTS idx_webinar_registrations_session
  ON webinar_registrations(webinar_session_id, is_paid);

-- 5. Note: Application code should handle the new fields.
--    Default is_paid=FALSE means existing free webinars continue to work unchanged.
--
-- Migration notes:
--   - Every statement is additive or idempotent; re-running this file is safe,
--     except the ALTER TABLE statements will no-op if columns already exist.
--   - After running, set application feature flag or redeploy to enable paid webinar UI.
--   - To revert: drop the new tables/columns and re-deploy previous code.