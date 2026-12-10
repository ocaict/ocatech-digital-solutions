-- Class status tracking for instructor-admin vs viewer split
-- One row tracks the current live class state

CREATE TABLE IF NOT EXISTS class_status (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'ended')),
  started_at TEXT,
  ended_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Initialize with scheduled status
INSERT OR IGNORE INTO class_status (id, status, updated_at) VALUES (1, 'scheduled', datetime('now'));

-- Attendance tracking for each class session
CREATE TABLE IF NOT EXISTS class_attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  class_id TEXT NOT NULL DEFAULT 'weekly',
  email TEXT NOT NULL,
  name TEXT,
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  left_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_class_attendance_class_email ON class_attendance(class_id, email);
CREATE INDEX IF NOT EXISTS idx_class_attendance_joined_at ON class_attendance(joined_at);
