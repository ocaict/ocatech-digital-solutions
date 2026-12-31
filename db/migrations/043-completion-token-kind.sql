-- Allow the 'completion' kind in account_tokens so legacy students can get a
-- 6-digit code by email. SQLite cannot change a CHECK constraint in place, so
-- the table is rebuilt with the same columns and indexes.

CREATE TABLE account_tokens_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('verify', 'reset', 'completion')),
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  used_at TEXT
);

INSERT INTO account_tokens_new (id, account_id, kind, token_hash, expires_at, created_at, used_at)
  SELECT id, account_id, kind, token_hash, expires_at, created_at, used_at FROM account_tokens;

DROP TABLE account_tokens;

ALTER TABLE account_tokens_new RENAME TO account_tokens;

CREATE INDEX IF NOT EXISTS idx_account_tokens_account ON account_tokens(account_id, kind);
CREATE INDEX IF NOT EXISTS idx_account_tokens_hash ON account_tokens(token_hash);
