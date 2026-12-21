-- 031: webinar correctness fixes. Run once, after 030. Export a backup first.
--
-- Only additive/leaf changes are used on purpose: rebuilding webinar_sessions
-- would need DROP TABLE, and D1 enforces foreign keys, so dropping the parent
-- would cascade-delete bookings and payments. Cancellation is therefore a
-- column, not a new status value; publicSessionStatus() maps it to 'cancelled'.

-- 1) Cancellation: a scheduled session can be cancelled (refund/notify path).
--    status stays 'scheduled'; cancelled_at IS NOT NULL means it will not run.
ALTER TABLE webinar_sessions ADD COLUMN cancelled_at TEXT;

-- 2) Waitlist: a booking can hold a waitlist place instead of a seat. Seats
--    free up (refund, revocation) and the first waitlisted person is promoted.
ALTER TABLE webinar_bookings ADD COLUMN waitlisted_at TEXT;

-- 3) Drop the legacy payment columns from webinar_registrations. Payment truth
--    lives in webinar_bookings (per-session seats) and webinar_payments (audit);
--    the code no longer reads or writes these. Two indexes reference these
--    columns, so they are dropped first.
DROP INDEX IF EXISTS idx_webinar_registrations_session;
DROP INDEX IF EXISTS idx_webinar_registrations_paystack_ref;
ALTER TABLE webinar_registrations DROP COLUMN is_paid;
ALTER TABLE webinar_registrations DROP COLUMN payment_token;
ALTER TABLE webinar_registrations DROP COLUMN payment_amount_cents;
ALTER TABLE webinar_registrations DROP COLUMN payment_method;
ALTER TABLE webinar_registrations DROP COLUMN payment_verified_at;
ALTER TABLE webinar_registrations DROP COLUMN webinar_session_id;
ALTER TABLE webinar_registrations DROP COLUMN paystack_reference;