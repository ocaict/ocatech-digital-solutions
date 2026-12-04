-- 006-retire-pins.sql — remove the legacy phone + PIN credential
--
-- Run once, and only when the centre has no student who still signs in with a PIN.
-- The project was deployed with zero students before this change, so running it is
-- safe. If you have since enrolled students, check the admin directory first: every
-- active student must have activated an account.
--
--   npx wrangler d1 execute oatech_db --remote --file=db/migrations/006-retire-pins.sql
--
-- SQLite has no "DROP COLUMN IF EXISTS". On a database created from the current
-- db/schema.sql the column does not exist, and this file fails harmlessly on that
-- single statement.

ALTER TABLE students DROP COLUMN pin_hash;

-- PIN attempts are no longer recorded. Clear the historical rows.
DELETE FROM auth_attempts WHERE kind IN ('student', 'student-pin');
