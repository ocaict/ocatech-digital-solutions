-- 034-lms-core.sql — LMS course content, progress, groups, quizzes and exams.
--
-- Run once, after taking a backup:
--   npx wrangler d1 export ocatech_db --remote --output=backups/before-034.sql
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/034-lms-core.sql
--
-- The ALTER TABLE line is not idempotent: a second run fails with
-- "duplicate column name", which means the work is already done.
-- Course names and public copy stay in data/courses.json; these tables hold
-- what staff build in the course builder and what learners do.

-- One settings row per catalogue course.
CREATE TABLE IF NOT EXISTS lms_courses (
  course_slug TEXT PRIMARY KEY,
  delivery TEXT NOT NULL DEFAULT 'self_paced'
    CHECK (delivery IN ('self_paced', 'live', 'hybrid')),
  sequential INTEGER NOT NULL DEFAULT 0,
  certificate_rule TEXT,
  published INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lms_modules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_slug TEXT NOT NULL,
  title TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 1,
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lms_lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  module_id INTEGER NOT NULL REFERENCES lms_modules(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'text'
    CHECK (kind IN ('text', 'video', 'file', 'link', 'live')),
  body TEXT,
  resource_url TEXT,
  session_id INTEGER REFERENCES webinar_sessions(id),
  duration_minutes INTEGER,
  position INTEGER NOT NULL DEFAULT 1,
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lms_progress (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lms_lessons(id) ON DELETE CASCADE,
  completed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (account_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS lms_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_slug TEXT NOT NULL,
  name TEXT NOT NULL,
  start_date TEXT,
  schedule TEXT,
  instructor_staff_id TEXT,
  mode TEXT,
  capacity INTEGER,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('planned', 'active', 'finished', 'cancelled'))
);

ALTER TABLE enrolments ADD COLUMN group_id INTEGER REFERENCES lms_groups(id);

-- Quizzes (practice) and exams (graded). Questions and answer keys stay on the server.
CREATE TABLE IF NOT EXISTS lms_assessments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_slug TEXT NOT NULL,
  module_id INTEGER REFERENCES lms_modules(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'quiz' CHECK (kind IN ('quiz', 'exam')),
  instructions TEXT,
  pass_percent INTEGER NOT NULL DEFAULT 60,
  time_limit_minutes INTEGER,
  max_attempts INTEGER NOT NULL DEFAULT 2,
  shuffle_questions INTEGER NOT NULL DEFAULT 0,
  show_result TEXT NOT NULL DEFAULT 'score'
    CHECK (show_result IN ('score', 'score_and_answers', 'none')),
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lms_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assessment_id INTEGER NOT NULL REFERENCES lms_assessments(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'single'
    CHECK (kind IN ('single', 'truefalse')),
  prompt TEXT NOT NULL,
  options_json TEXT,
  correct_json TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS lms_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assessment_id INTEGER NOT NULL REFERENCES lms_assessments(id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT,
  submitted_at TEXT,
  score_points INTEGER,
  total_points INTEGER,
  score_percent INTEGER,
  passed INTEGER,
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'submitted')),
  extra_attempt_granted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS lms_answers (
  attempt_id INTEGER NOT NULL REFERENCES lms_attempts(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES lms_questions(id) ON DELETE CASCADE,
  response_json TEXT,
  correct INTEGER,
  awarded_points INTEGER,
  PRIMARY KEY (attempt_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_lms_modules_course ON lms_modules(course_slug, position);
CREATE INDEX IF NOT EXISTS idx_lms_lessons_module ON lms_lessons(module_id, position);
CREATE INDEX IF NOT EXISTS idx_lms_lessons_session ON lms_lessons(session_id);
CREATE INDEX IF NOT EXISTS idx_lms_groups_course ON lms_groups(course_slug, status);
CREATE INDEX IF NOT EXISTS idx_lms_assessments_course ON lms_assessments(course_slug, published);
CREATE INDEX IF NOT EXISTS idx_lms_questions_assessment ON lms_questions(assessment_id, position);
CREATE INDEX IF NOT EXISTS idx_lms_attempts_assessment ON lms_attempts(assessment_id, account_id);
CREATE INDEX IF NOT EXISTS idx_lms_attempts_account ON lms_attempts(account_id);
CREATE INDEX IF NOT EXISTS idx_enrolments_group ON enrolments(group_id);
