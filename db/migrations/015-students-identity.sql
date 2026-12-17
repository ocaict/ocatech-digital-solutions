-- 015-students-identity.sql — `students` becomes a person, not a course.
--
-- Completed Phase 1.1 of the former implementation plan. Before this file, `students` still carried
-- course_slug, course_title, total_fee, amount_paid, balance_due and
-- batch_schedule. Every one of those now belongs to `enrolments`, and the money
-- totals are derived from `ledger_entries`. Keeping copies on the student row is
-- how a second course ends up overwriting the first.
--
-- Run once, after taking a backup:
--   npx wrangler d1 export ocatech_db --remote --output=backup-before-015.sql
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/015-students-identity.sql
--
-- This file is not idempotent: a second run fails with "no such column", which
-- means the work is already done.

-- ---------------------------------------------------------------------------
-- 1. Safety net: any student still without an enrolment gets one from the
--    legacy columns. Migration 008 did this already, so this is normally a
--    no-op and only protects a database where a row slipped through.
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
FROM students
WHERE NOT EXISTS (
  SELECT 1 FROM enrolments e WHERE e.student_id = students.student_id
);

-- A batch set on the old student row still applies to courses that never got one.
UPDATE enrolments
   SET batch_schedule = (
     SELECT s.batch_schedule FROM students s
      WHERE s.student_id = enrolments.student_id)
 WHERE batch_schedule IS NULL
   AND EXISTS (
     SELECT 1 FROM students s
      WHERE s.student_id = enrolments.student_id
        AND s.batch_schedule IS NOT NULL);

-- If that safety net created an enrolment, it needs its fee charge or the
-- balance would read as fully paid. This only touches an enrolment whose id is
-- derived from the legacy row and which has no ledger rows at all.
INSERT OR IGNORE INTO ledger_entries
  (student_id, enrolment_id, kind, reference, amount_kobo, note)
SELECT s.student_id,
       e.enrolment_id,
       'charge',
       'enrol:' || e.enrolment_id,
       e.total_fee_kobo,
       'Course fee (backfilled)'
FROM students s
JOIN enrolments e ON e.enrolment_id =
     s.student_id || '-' || upper(substr(replace(s.course_slug, '-', ''), 1, 3))
WHERE s.total_fee > 0
  AND NOT EXISTS (
    SELECT 1 FROM ledger_entries l WHERE l.enrolment_id = e.enrolment_id);

-- ---------------------------------------------------------------------------
-- 2. Drop the duplicated course and money columns.
--    SQLite 3.35+ drops a column in place; none of these are indexed or used in
--    a constraint, so the table does not need rebuilding and the
--    portal_sessions foreign key stays intact.
-- ---------------------------------------------------------------------------

ALTER TABLE students DROP COLUMN course_slug;
ALTER TABLE students DROP COLUMN course_title;
ALTER TABLE students DROP COLUMN total_fee;
ALTER TABLE students DROP COLUMN amount_paid;
ALTER TABLE students DROP COLUMN balance_due;
ALTER TABLE students DROP COLUMN batch_schedule;
