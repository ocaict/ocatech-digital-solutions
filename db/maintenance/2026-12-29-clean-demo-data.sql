-- Clean all demo/test data from live D1 after backup (29 December 2026).
-- Keeps the owner staff row, settings, counters and audit log.
-- Applies after migration 038.

DELETE FROM lms_answers;
DELETE FROM lms_attempts;
DELETE FROM lms_questions;
DELETE FROM lms_assessments;
DELETE FROM lms_progress;
DELETE FROM lms_lessons;
DELETE FROM lms_modules;
DELETE FROM lms_course_sessions;
DELETE FROM lms_groups;
DELETE FROM lms_courses;

DELETE FROM project_submissions;
DELETE FROM attendance;
DELETE FROM class_attendance;
DELETE FROM class_status;
DELETE FROM certificates;
DELETE FROM ledger_entries;
DELETE FROM payments;
DELETE FROM payment_alerts;
DELETE FROM enrolments;
DELETE FROM students;

DELETE FROM webinar_attendance;
DELETE FROM webinar_payments;
DELETE FROM webinar_bookings;
DELETE FROM webinar_registrations;
DELETE FROM webinar_sessions;

DELETE FROM materials;
DELETE FROM topic_progress;
DELETE FROM portal_sessions;
DELETE FROM portal_admin_sessions;
DELETE FROM auth_tokens;
DELETE FROM auth_attempts;
DELETE FROM account_sessions;
DELETE FROM account_tokens;
DELETE FROM email_change_tokens;
DELETE FROM staff_invites;

DELETE FROM leads;
DELETE FROM events;
DELETE FROM usage;
DELETE FROM verified_emails;
DELETE FROM email_verification_tokens;
DELETE FROM relay_usage;

DELETE FROM accounts;

-- New starter course requested by the owner. Starts as a draft; staff can edit
-- the title, price and content in the course builder and then publish it.
INSERT INTO lms_courses
  (course_slug, title, fee_kobo, level, duration, track, is_custom, delivery,
   sequential, certificate_rule, published, summary, updated_at)
VALUES
  ('certificate-in-computer', 'Certificate in Computer', 3000000, 'Beginner', 'Flexible pace', 'foundation', 1, 'hybrid',
   0, 'All lessons done and final project approved', 0, 'Computer basics', datetime('now'));
