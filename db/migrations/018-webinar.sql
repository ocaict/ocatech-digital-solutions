-- Public webinar system: sessions, email registrations, attendance.
-- Replaces the fixed weekly classroom model. The host starts a session on any day.

CREATE TABLE IF NOT EXISTS webinar_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT 'OCATECH live webinar',
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'ended')),
  host_email TEXT,
  started_at TEXT,
  ended_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_webinar_sessions_status ON webinar_sessions(status);

-- One row per registered email. The emailed join token is stored only as a hash.
CREATE TABLE IF NOT EXISTS webinar_registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  ip_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_joined_at TEXT,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_webinar_registrations_token ON webinar_registrations(token_hash);

CREATE TABLE IF NOT EXISTS webinar_attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL,
  registration_id INTEGER,
  email TEXT NOT NULL,
  name TEXT,
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (session_id, email)
);

CREATE INDEX IF NOT EXISTS idx_webinar_attendance_session ON webinar_attendance(session_id);
