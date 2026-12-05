-- 009-certificates.sql — a certificate belongs to one enrolment (one course).
--
-- Before this, graduation closed the whole student record and issued a single
-- certificate whose code was the student ID. A student who held two courses could
-- only ever show one certificate, and it did not say which course it was for.
--
-- Run once:
--   npx wrangler d1 execute oatech_db --remote --file=db/migrations/009-certificates.sql
--
-- Take a backup before running:
--   npx wrangler d1 export oatech_db --remote --output=backup-before-009.sql
--
-- The ALTER is not idempotent: if this file is re-run it fails with
-- "duplicate column name", which is harmless because every later statement is
-- guarded.

ALTER TABLE certificates ADD COLUMN enrolment_id TEXT;

CREATE INDEX IF NOT EXISTS idx_certificates_enrolment ON certificates(enrolment_id);

-- Backfill legacy certificates (code = student ID) onto the enrolment that
-- matches the certificate's course, or the student's first enrolment when the
-- title no longer matches. New certificates always carry an enrolment_id.
UPDATE certificates
SET enrolment_id = COALESCE(
  (SELECT e.enrolment_id
   FROM enrolments e
   WHERE e.student_id = certificates.student_id
     AND e.course_title = certificates.course
   LIMIT 1),
  (SELECT e.enrolment_id
   FROM enrolments e
   WHERE e.student_id = certificates.student_id
   ORDER BY e.enrolled_at ASC, e.enrolment_id ASC
   LIMIT 1)
)
WHERE enrolment_id IS NULL AND student_id IS NOT NULL;
