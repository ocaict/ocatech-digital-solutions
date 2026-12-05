-- 012-staff-accounts.sql — named staff accounts with owner/desk roles (Phase 5.4)
--
-- Run once:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/012-staff-accounts.sql

CREATE TABLE IF NOT EXISTS staff (
  staff_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'desk' CHECK (role IN ('owner', 'desk')),
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_email ON staff(lower(trim(email)));

ALTER TABLE portal_admin_sessions ADD COLUMN staff_id TEXT;
ALTER TABLE portal_admin_sessions ADD COLUMN actor TEXT;

INSERT OR IGNORE INTO counters (name, value) VALUES ('staff_id', 0);
