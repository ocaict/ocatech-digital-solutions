-- Rich text format flags for lesson bodies, project instructions and quiz instructions.
-- Existing rows stay plain text ('text'). No content is rewritten.

ALTER TABLE lms_lessons ADD COLUMN body_format TEXT NOT NULL DEFAULT 'text';
ALTER TABLE lms_courses ADD COLUMN project_instructions_format TEXT NOT NULL DEFAULT 'text';
ALTER TABLE lms_assessments ADD COLUMN instructions_format TEXT NOT NULL DEFAULT 'text';
