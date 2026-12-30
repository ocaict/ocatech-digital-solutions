-- 041-instructor-scope.sql — Track who created a course so instructors can see only their own.
-- Run once after backup:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/041-instructor-scope.sql
-- Safe to run more than once? ALTER TABLE is not idempotent; a duplicate error means done.

ALTER TABLE lms_courses ADD COLUMN created_by_staff_id TEXT;

CREATE INDEX IF NOT EXISTS idx_lms_courses_created_by ON lms_courses(created_by_staff_id);