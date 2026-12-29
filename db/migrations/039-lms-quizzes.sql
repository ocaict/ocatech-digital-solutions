-- Phase 3.7: quizzes and exams.
-- Assessment order within a course, and the question order saved for each attempt
-- (so shuffled questions stay in the same order on every page).
ALTER TABLE lms_assessments ADD COLUMN position INTEGER NOT NULL DEFAULT 1;
ALTER TABLE lms_attempts ADD COLUMN question_order_json TEXT;
