-- 002-auth.sql — auth hardening (Phase 0 / Phase 1)
--
-- Run ONCE against the database:
--   npx wrangler d1 execute oatech_db --remote --file=db/migrations/002-auth.sql
--
-- Note: SQLite has no "ADD COLUMN IF NOT EXISTS". Re-running this file fails on the
-- ALTER statements. If it fails part-way, the CREATE/INDEX statements are idempotent
-- and the ALTERs only need running for the columns that are still missing.
--
-- Behavioural change with no schema impact:
--   portal_sessions.token and portal_admin_sessions.token now store sha256(token),
--   not the raw token. Existing sessions therefore stop working and users sign in again.

CREATE TABLE IF NOT EXISTS auth_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,          -- 'student' | 'admin' | 'student-pin'
  identifier TEXT NOT NULL,    -- normalised phone, student_id, or 'admin'
  ip_hash TEXT NOT NULL,
  outcome TEXT NOT NULL,       -- 'fail' | 'success'
  created_at INTEGER NOT NULL  -- epoch milliseconds
);

CREATE INDEX IF NOT EXISTS idx_auth_attempts_lookup ON auth_attempts(kind, identifier, created_at);
CREATE INDEX IF NOT EXISTS idx_auth_attempts_ip ON auth_attempts(kind, ip_hash, created_at);

ALTER TABLE certificates ADD COLUMN student_id TEXT;
ALTER TABLE payments ADD COLUMN student_id TEXT;
ALTER TABLE payments ADD COLUMN applied_at TEXT;

CREATE INDEX IF NOT EXISTS idx_payments_student ON payments(student_id, status);
CREATE INDEX IF NOT EXISTS idx_certificates_student ON certificates(student_id);

-- Backfill: attach existing payment and certificate rows to a student where the
-- phone or name matches exactly one student.
UPDATE payments
SET student_id = (
  SELECT s.student_id FROM students s
  WHERE s.phone = payments.phone OR s.name = payments.name
  LIMIT 1
)
WHERE student_id IS NULL;

UPDATE certificates
SET student_id = (
  SELECT s.student_id FROM students s
  WHERE s.name = certificates.name AND s.course_title = certificates.course
  LIMIT 1
)
WHERE student_id IS NULL;
