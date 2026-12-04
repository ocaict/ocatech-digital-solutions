-- 005-email-auth.sql — email + password sign-in
--
-- Run once:
--   npx wrangler d1 execute oatech_db --remote --file=db/migrations/005-email-auth.sql
--
-- Accounts are created at the desk. The student activates with a one-time code
-- issued by staff, so no paid email service or custom domain is required.

ALTER TABLE students ADD COLUMN password_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE students ADD COLUMN email_verified_at TEXT;
ALTER TABLE students ADD COLUMN email_verified_by TEXT;

-- Keep one row per email before the unique index is created. Later duplicates keep
-- their account but lose the email, so the desk can re-enter it deliberately.
UPDATE students
SET email = NULL
WHERE email IS NOT NULL
  AND trim(email) != ''
  AND student_id NOT IN (
    SELECT MIN(student_id)
    FROM students
    WHERE email IS NOT NULL AND trim(email) != ''
    GROUP BY lower(trim(email))
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_students_email
  ON students(lower(trim(email)))
  WHERE email IS NOT NULL AND trim(email) != '';

CREATE TABLE IF NOT EXISTS auth_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  kind TEXT NOT NULL,              -- 'activate' | 'reset'
  token_hash TEXT NOT NULL UNIQUE, -- sha256 of the normalised code
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_auth_tokens_student ON auth_tokens(student_id, kind);

-- Every account must have an email to sign in.
CREATE INDEX IF NOT EXISTS idx_students_phone ON students(phone);
