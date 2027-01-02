-- Lesson activity for the learner course player: last viewed lesson, time
-- spent and video position. One row per account and lesson. No names,
-- contact details or answers.

CREATE TABLE IF NOT EXISTS lms_activity (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lms_lessons(id) ON DELETE CASCADE,
  last_viewed_at TEXT NOT NULL DEFAULT (datetime('now')),
  seconds_spent INTEGER NOT NULL DEFAULT 0,
  media_percent INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_id, lesson_id)
);
