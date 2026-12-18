-- Reset old flat outcome ticks before the Certificate in Computer Application
-- checklist moves to module topics (18 topics instead of 6 outcomes).
DELETE FROM topic_progress
WHERE enrolment_id IN (
  SELECT enrolment_id FROM enrolments
  WHERE course_slug = 'certificate-in-computer-application'
);
