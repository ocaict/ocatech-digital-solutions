-- 010-course-records.sql — attendance and capstone belong to one course.
--
-- Before this, a student had one attendance register and one project row. A
-- student holding two courses could only be marked present once per day, and
-- could only submit one capstone.
--
-- Run once:
--   npx wrangler d1 execute oatech_db --remote --file=db/migrations/010-course-records.sql
--
-- Take a backup before running:
--   npx wrangler d1 export oatech_db --remote --output=backup-before-010.sql
--
-- SQLite cannot change a UNIQUE constraint in place, so both tables are rebuilt.
-- Existing rows move to the student's first enrolment. This file is not
-- idempotent: run it once. If it fails halfway, restore the backup and run again.

CREATE TABLE IF NOT EXISTS attendance_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  enrolment_id TEXT,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'present',
  recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(enrolment_id, date)
);

INSERT OR IGNORE INTO attendance_new (student_id, enrolment_id, date, status, recorded_at)
SELECT a.student_id,
       (SELECT e.enrolment_id
        FROM enrolments e
        WHERE e.student_id = a.student_id
        ORDER BY e.enrolled_at ASC, e.enrolment_id ASC
        LIMIT 1),
       a.date,
       a.status,
       a.recorded_at
FROM attendance a;

DROP TABLE attendance;
ALTER TABLE attendance_new RENAME TO attendance;
CREATE INDEX IF NOT EXISTS idx_attendance_enrolment ON attendance(enrolment_id, date);
CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id, date);

CREATE TABLE IF NOT EXISTS project_submissions_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  enrolment_id TEXT,
  project_title TEXT NOT NULL,
  project_url TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  trainer_feedback TEXT,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT,
  UNIQUE(enrolment_id)
);

INSERT OR IGNORE INTO project_submissions_new
  (student_id, enrolment_id, project_title, project_url, notes, status,
   trainer_feedback, submitted_at, reviewed_at)
SELECT p.student_id,
       (SELECT e.enrolment_id
        FROM enrolments e
        WHERE e.student_id = p.student_id
        ORDER BY e.enrolled_at ASC, e.enrolment_id ASC
        LIMIT 1),
       p.project_title,
       p.project_url,
       p.notes,
       p.status,
       p.trainer_feedback,
       p.submitted_at,
       p.reviewed_at
FROM project_submissions p;

DROP TABLE project_submissions;
ALTER TABLE project_submissions_new RENAME TO project_submissions;
CREATE INDEX IF NOT EXISTS idx_project_enrolment ON project_submissions(enrolment_id);
CREATE INDEX IF NOT EXISTS idx_project_student ON project_submissions(student_id);
