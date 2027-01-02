-- Allow verified portal accounts to be enrolled before they provide a phone number.
-- Rebuild students because SQLite cannot remove NOT NULL on older D1 runtimes.
-- Keep portal sessions across the parent-table rebuild; dropping students would
-- otherwise cascade-delete them.
-- Back up the database, then run once:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/060-optional-student-phone.sql

CREATE TABLE portal_sessions_060_backup AS
SELECT token, student_id, created_at, expires_at
FROM portal_sessions;

CREATE TABLE students_060 (
  student_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT UNIQUE,
  email TEXT,
  password_hash TEXT NOT NULL DEFAULT '',
  email_verified_at TEXT,
  email_verified_by TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
  notes TEXT,
  account_id INTEGER REFERENCES accounts(id),
  needs_completion INTEGER NOT NULL DEFAULT 0
);

INSERT INTO students_060 (
  student_id, name, phone, email, password_hash, email_verified_at,
  email_verified_by, status, enrolled_at, notes, account_id, needs_completion
)
SELECT
  student_id, name, phone, email, password_hash, email_verified_at,
  email_verified_by, status, enrolled_at, notes, account_id, needs_completion
FROM students;

DROP TABLE students;
ALTER TABLE students_060 RENAME TO students;

CREATE INDEX IF NOT EXISTS idx_students_phone ON students(phone);
CREATE UNIQUE INDEX IF NOT EXISTS idx_students_account
  ON students(account_id) WHERE account_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_students_email
  ON students(lower(trim(email)))
  WHERE email IS NOT NULL AND trim(email) != '';

INSERT OR IGNORE INTO portal_sessions (token, student_id, created_at, expires_at)
SELECT token, student_id, created_at, expires_at
FROM portal_sessions_060_backup;

DROP TABLE portal_sessions_060_backup;
