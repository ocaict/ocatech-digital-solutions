-- OCATECH Student Portal Schema

-- 1. Enrolled Students Table
CREATE TABLE IF NOT EXISTS students (
  student_id TEXT PRIMARY KEY,               -- e.g. 'OCA-2026-001'
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,                -- Main login identifier (normalized)
  email TEXT,
  course_slug TEXT NOT NULL,
  course_title TEXT NOT NULL,
  pin_hash TEXT NOT NULL,                    -- SHA-256 hash of 4-digit PIN
  total_fee INTEGER NOT NULL,                -- Full course tuition in Naira
  amount_paid INTEGER NOT NULL DEFAULT 0,    -- Total paid to date
  balance_due INTEGER NOT NULL DEFAULT 0,    -- Remaining balance
  batch_schedule TEXT,                       -- e.g. 'Mon/Wed/Fri (10am–12pm)'
  status TEXT NOT NULL DEFAULT 'active',     -- 'active', 'completed', 'paused'
  enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
  notes TEXT
);

-- 2. Course Materials & Practice Resources
CREATE TABLE IF NOT EXISTS materials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_slug TEXT NOT NULL,
  week_num INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  description TEXT,
  download_url TEXT NOT NULL,
  file_type TEXT DEFAULT 'pdf',             -- 'pdf', 'zip', 'doc', 'link'
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Student Session Tokens (HttpOnly Cookie Auth)
CREATE TABLE IF NOT EXISTS portal_sessions (
  token TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  FOREIGN KEY (student_id) REFERENCES students(student_id) ON DELETE CASCADE
);

-- 4. Admin Session Tokens
CREATE TABLE IF NOT EXISTS portal_admin_sessions (
  token TEXT PRIMARY KEY,
  role TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

-- 5. Daily Attendance Register (Lab Check-In)
CREATE TABLE IF NOT EXISTS attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'present',     -- 'present', 'absent'
  recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(student_id, date)
);

-- 6. Capstone Project & Defense Submissions
CREATE TABLE IF NOT EXISTS project_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL UNIQUE,
  project_title TEXT NOT NULL,
  project_url TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending',     -- 'pending', 'approved', 'revision_requested'
  trainer_feedback TEXT,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT
);
