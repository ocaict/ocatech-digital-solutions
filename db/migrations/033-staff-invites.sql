-- 033-staff-invites.sql — instructor staff role and email invite tokens.
--
-- Run once, after taking a backup:
--   npx wrangler d1 export ocatech_db --remote --output=backups/before-033.sql
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/033-staff-invites.sql
--
-- SQLite cannot change a CHECK constraint in place, so the staff table is
-- rebuilt. Invited staff start with active = 0 and an empty password_hash
-- until they open the invite link and set a password.

CREATE TABLE IF NOT EXISTS staff_new (
  staff_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'desk' CHECK (role IN ('owner', 'desk', 'instructor')),
  password_hash TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);

INSERT INTO staff_new (staff_id, name, email, role, password_hash, active, created_at, last_login_at)
SELECT staff_id, name, email, role, password_hash, active, created_at, last_login_at FROM staff;

DROP TABLE staff;
ALTER TABLE staff_new RENAME TO staff;

CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_email ON staff(lower(trim(email)));

CREATE TABLE IF NOT EXISTS staff_invites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id TEXT NOT NULL REFERENCES staff(staff_id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_staff_invites_staff ON staff_invites(staff_id);
CREATE INDEX IF NOT EXISTS idx_staff_invites_hash ON staff_invites(token_hash);
