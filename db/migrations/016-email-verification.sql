-- Email verification for seminars and tutorials (OCATECH Digital Online Classroom)
-- Reuses the Google Apps Script Gmail relay for delivery; Cloudflare owns auth/verification.

-- Verified participant email records, reusable across seminars and tutorials.
-- Once an email is verified, future registrations skip re-verification.
CREATE TABLE IF NOT EXISTS verified_emails (
  email TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  verified_at TEXT NOT NULL DEFAULT (datetime('now')),
  source TEXT NOT NULL DEFAULT 'seminar' CHECK (source IN ('seminar', 'tutorial')),
  student_id TEXT,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_verified_emails_student ON verified_emails(student_id);

-- Single-use email verification tokens, stored as SHA-256 hashes.
-- Cloudflare generates the token, stores only the hash, sends the plain token by email.
CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('seminar', 'tutorial')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_email ON email_verification_tokens(email);
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_hash ON email_verification_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_expires ON email_verification_tokens(expires_at);
