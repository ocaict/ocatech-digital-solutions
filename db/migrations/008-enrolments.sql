-- 008-enrolments.sql — a student is a person; an enrolment is a course they bought.
--
-- Before this, `students` held exactly one course_slug/total_fee per person, so a
-- second course either overwrote the first or was refused outright.
--
-- Run once:
--   npx wrangler d1 execute oatech_db --remote --file=db/migrations/008-enrolments.sql
--
-- The CREATEs and CREATE INDEXes are idempotent. The ALTER TABLE ADD COLUMNs are
-- not: if this file is re-run they fail with "duplicate column name", which is
-- harmless because every later statement is guarded.
--
-- Take a backup before running:
--   npx wrangler d1 export oatech_db --remote --output=backup-before-008.sql

CREATE TABLE IF NOT EXISTS enrolments (
  enrolment_id   TEXT PRIMARY KEY,          -- OCA-2026-001-WEB
  student_id     TEXT NOT NULL,
  course_slug    TEXT NOT NULL,
  course_title   TEXT NOT NULL,
  batch_schedule TEXT,
  total_fee_kobo INTEGER NOT NULL,
  status         TEXT NOT NULL DEFAULT 'active'
                 CHECK (status IN ('active', 'completed', 'withdrawn', 'transferred')),
  enrolled_at    TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at   TEXT,
  UNIQUE (student_id, course_slug)
);

CREATE INDEX IF NOT EXISTS idx_enrolments_student ON enrolments(student_id, status);
CREATE INDEX IF NOT EXISTS idx_enrolments_course ON enrolments(course_slug, status);

-- ---------------------------------------------------------------------------
-- Backfill: one enrolment per existing student.
-- The 3-letter suffix is the first three letters of the slug with dashes removed:
-- web-development -> WEB, digital-marketing -> DIG. payments.js builds the same id.
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO enrolments
  (enrolment_id, student_id, course_slug, course_title, batch_schedule,
   total_fee_kobo, status, enrolled_at, completed_at)
SELECT student_id || '-' || upper(substr(replace(course_slug, '-', ''), 1, 3)),
       student_id,
       course_slug,
       course_title,
       batch_schedule,
       total_fee * 100,
       CASE status WHEN 'completed' THEN 'completed' ELSE 'active' END,
       enrolled_at,
       CASE status WHEN 'completed' THEN datetime('now') ELSE NULL END
FROM students;

-- ---------------------------------------------------------------------------
-- Scope money to the enrolment it belongs to.
-- ---------------------------------------------------------------------------

ALTER TABLE ledger_entries ADD COLUMN enrolment_id TEXT;
ALTER TABLE payments ADD COLUMN enrolment_id TEXT;

CREATE INDEX IF NOT EXISTS idx_ledger_enrolment ON ledger_entries(enrolment_id, created_at);

-- Every existing student has exactly one enrolment at this point, so every ledger
-- row and payment for that student belongs to it.
UPDATE ledger_entries
   SET enrolment_id = (
     SELECT e.enrolment_id FROM enrolments e
      WHERE e.student_id = ledger_entries.student_id
      ORDER BY e.enrolled_at ASC, e.enrolment_id ASC
      LIMIT 1)
 WHERE enrolment_id IS NULL;

UPDATE payments
   SET enrolment_id = (
     SELECT e.enrolment_id FROM enrolments e
      WHERE e.student_id = payments.student_id
      ORDER BY e.enrolled_at ASC, e.enrolment_id ASC
      LIMIT 1)
 WHERE enrolment_id IS NULL AND student_id IS NOT NULL;

-- The charge reference moves from the student to the enrolment.
--
-- This is not cosmetic: the charge writer uses INSERT OR IGNORE keyed on
-- reference. If an old row still said 'enrol:OCA-2026-001' while the writer now
-- sends 'enrol:OCA-2026-001-WEB', the next payment for an existing student would
-- insert a second charge and bill them twice. Rewrite the old rows here.
UPDATE ledger_entries
   SET reference = 'enrol:' || enrolment_id
 WHERE kind = 'charge'
   AND enrolment_id IS NOT NULL
   AND reference = 'enrol:' || student_id;
