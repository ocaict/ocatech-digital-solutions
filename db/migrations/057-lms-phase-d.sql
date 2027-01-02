-- Phase D: multi-select quiz questions, module drip dates, project rubrics, and course announcements.

PRAGMA defer_foreign_keys = ON;

CREATE TABLE IF NOT EXISTS lms_questions_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assessment_id INTEGER NOT NULL REFERENCES lms_assessments(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'single'
    CHECK (kind IN ('single', 'truefalse', 'multi')),
  prompt TEXT NOT NULL,
  options_json TEXT,
  correct_json TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 1
);

INSERT INTO lms_questions_new (id, assessment_id, kind, prompt, options_json, correct_json, points, position)
SELECT id, assessment_id, kind, prompt, options_json, correct_json, points, position FROM lms_questions;

DROP TABLE lms_questions;
ALTER TABLE lms_questions_new RENAME TO lms_questions;
CREATE INDEX IF NOT EXISTS idx_lms_questions_assessment ON lms_questions(assessment_id, position);

ALTER TABLE lms_modules ADD COLUMN unlock_at TEXT;
ALTER TABLE lms_modules ADD COLUMN unlock_after_days INTEGER;
ALTER TABLE lms_courses ADD COLUMN project_rubric_json TEXT;

CREATE TABLE IF NOT EXISTS lms_announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_slug TEXT NOT NULL,
  group_id INTEGER REFERENCES lms_groups(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  author_name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_lms_announcements_course ON lms_announcements(course_slug, created_at DESC);
