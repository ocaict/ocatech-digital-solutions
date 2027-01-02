-- Private learner lesson notes: one row per account and lesson. Only the
-- learner who wrote the note can read it on their lesson page.

CREATE TABLE IF NOT EXISTS lms_notes (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lms_lessons(id) ON DELETE CASCADE,
  note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (account_id, lesson_id)
);
