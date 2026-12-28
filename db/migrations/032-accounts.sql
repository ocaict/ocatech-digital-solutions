-- 032-accounts.sql — one account for students and non-students.
--
-- See docs/LMS-ACCOUNT-PLAN.md. `accounts` is the sign-in identity.
-- `students` stays the enrolled-student record and links to one account.
-- `webinar_registrations` stays the webinar email identity and links to an account.
--
-- Run once, after taking a backup:
--   npx wrangler d1 export ocatech_db --remote --output=backup-before-032.sql
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/032-accounts.sql
--
-- The ALTER TABLE lines are not idempotent: a second run fails with
-- "duplicate column name", which means the work is already done.

CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  password_hash TEXT NOT NULL,
  email_verified_at TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_accounts_email ON accounts(lower(trim(email)));

CREATE TABLE IF NOT EXISTS account_sessions (
  token TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_account_sessions_account ON account_sessions(account_id);

CREATE TABLE IF NOT EXISTS account_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('verify', 'reset')),
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_account_tokens_account ON account_tokens(account_id, kind);
CREATE INDEX IF NOT EXISTS idx_account_tokens_hash ON account_tokens(token_hash);

ALTER TABLE students ADD COLUMN account_id INTEGER REFERENCES accounts(id);
ALTER TABLE webinar_registrations ADD COLUMN account_id INTEGER REFERENCES accounts(id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_students_account ON students(account_id) WHERE account_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_webinar_registrations_account ON webinar_registrations(account_id);

-- Backfill: every activated student becomes an account. Students waiting for
-- desk activation get their account when they activate or sign up.
INSERT INTO accounts (email, name, phone, password_hash, email_verified_at, status, created_at)
SELECT lower(trim(s.email)),
       s.name,
       NULLIF(trim(s.phone), ''),
       s.password_hash,
       s.email_verified_at,
       CASE WHEN s.status IN ('suspended', 'archived') THEN 'disabled' ELSE 'active' END,
       COALESCE(s.enrolled_at, datetime('now'))
FROM students s
WHERE s.email IS NOT NULL
  AND trim(s.email) != ''
  AND s.password_hash IS NOT NULL
  AND s.password_hash != ''
  AND NOT EXISTS (
    SELECT 1 FROM accounts a WHERE lower(trim(a.email)) = lower(trim(s.email))
  );

UPDATE students
SET account_id = (SELECT a.id FROM accounts a WHERE lower(trim(a.email)) = lower(trim(students.email)))
WHERE account_id IS NULL
  AND email IS NOT NULL
  AND trim(email) != '';

UPDATE webinar_registrations
SET account_id = (SELECT a.id FROM accounts a WHERE lower(trim(a.email)) = lower(trim(webinar_registrations.email)))
WHERE account_id IS NULL;
