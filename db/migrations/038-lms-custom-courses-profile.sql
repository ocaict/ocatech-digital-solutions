-- Phase 3.6b: custom courses built in the course builder, course price,
-- and secure email change (pending email). Additive only. Back up D1 first.

ALTER TABLE lms_courses ADD COLUMN title TEXT;
ALTER TABLE lms_courses ADD COLUMN fee_kobo INTEGER NOT NULL DEFAULT 0;
ALTER TABLE lms_courses ADD COLUMN level TEXT;
ALTER TABLE lms_courses ADD COLUMN duration TEXT;
ALTER TABLE lms_courses ADD COLUMN track TEXT;
ALTER TABLE lms_courses ADD COLUMN is_custom INTEGER NOT NULL DEFAULT 0;

ALTER TABLE accounts ADD COLUMN pending_email TEXT;

CREATE TABLE IF NOT EXISTS email_change_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  pending_email TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  used_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_email_change_tokens_account ON email_change_tokens(account_id, created_at);
CREATE INDEX IF NOT EXISTS idx_email_change_tokens_hash ON email_change_tokens(token_hash);
