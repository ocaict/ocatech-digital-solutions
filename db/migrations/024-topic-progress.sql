-- 024-topic-progress.sql — course topic ticks belong to the student account.
--
-- Before this, the dashboard kept topic ticks in the browser's localStorage.
-- A tick was lost on another device or after clearing browser data. Now one
-- row is stored per completed topic; unticking deletes the row.
--
-- Run once:
--   npx wrangler d1 execute oatech_db --remote --file=db/migrations/024-topic-progress.sql

CREATE TABLE IF NOT EXISTS topic_progress (
  student_id TEXT NOT NULL,
  enrolment_id TEXT NOT NULL,
  topic_index INTEGER NOT NULL,
  completed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (student_id, enrolment_id, topic_index)
);

CREATE INDEX IF NOT EXISTS idx_topic_progress_enrolment ON topic_progress(enrolment_id);
