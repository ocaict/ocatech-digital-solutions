-- Phase 3.6: final project fields and certificate rule flags on courses.
-- Additive only. Run once on D1 after a backup.

ALTER TABLE lms_courses ADD COLUMN project_title TEXT;
ALTER TABLE lms_courses ADD COLUMN project_instructions TEXT;
ALTER TABLE lms_courses ADD COLUMN project_due_date TEXT;
ALTER TABLE lms_courses ADD COLUMN project_published INTEGER NOT NULL DEFAULT 0;
ALTER TABLE lms_courses ADD COLUMN require_lessons INTEGER NOT NULL DEFAULT 1;
ALTER TABLE lms_courses ADD COLUMN require_project INTEGER NOT NULL DEFAULT 0;
ALTER TABLE lms_courses ADD COLUMN require_exam INTEGER NOT NULL DEFAULT 0;
ALTER TABLE lms_courses ADD COLUMN require_fees INTEGER NOT NULL DEFAULT 0;
