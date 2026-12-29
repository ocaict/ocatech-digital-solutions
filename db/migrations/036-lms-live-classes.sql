-- 036-lms-live-classes.sql — extra live classes for a course or one group (Phase 3.5).
--
-- Run once, after taking a backup:
--   npx wrangler d1 export ocatech_db --remote --output=backups/before-036.sql
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/036-lms-live-classes.sql
--
-- Live classes that sit inside a module stay in lms_lessons (kind = 'live').
-- Rows here are extra classes that are not part of the lesson order. group_id
-- is optional: NULL means the whole course sees the class.

CREATE TABLE IF NOT EXISTS lms_course_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_slug TEXT NOT NULL,
  session_id INTEGER NOT NULL UNIQUE REFERENCES webinar_sessions(id) ON DELETE CASCADE,
  group_id INTEGER REFERENCES lms_groups(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_lms_course_sessions_course ON lms_course_sessions(course_slug);
CREATE INDEX IF NOT EXISTS idx_lms_course_sessions_group ON lms_course_sessions(group_id);
