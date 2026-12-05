-- 007-schema-drift.sql — reconcile schema drift after PIN retirement (Task 0.3)
--
-- Background: 006-retire-pins.sql runs `ALTER TABLE students DROP COLUMN pin_hash`,
-- which fails on a fresh database because db/schema.sql no longer defines pin_hash
-- (SQLite has no `DROP COLUMN IF EXISTS`).
--
-- This migration is safe to run on both fresh and migrated databases and safe to
-- run twice. All statements are idempotent.
--
--   npx wrangler d1 execute oatech_db --remote --file=db/migrations/007-schema-drift.sql

CREATE INDEX IF NOT EXISTS idx_students_phone ON students(phone);
CREATE UNIQUE INDEX IF NOT EXISTS idx_students_email
  ON students(lower(trim(email)))
  WHERE email IS NOT NULL AND trim(email) != '';

CREATE INDEX IF NOT EXISTS idx_payments_student ON payments(student_id, status);
CREATE INDEX IF NOT EXISTS idx_certificates_student ON certificates(student_id);

DELETE FROM auth_attempts WHERE kind IN ('student', 'student-pin');
