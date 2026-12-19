-- 029: record when an attendee entered the 6-digit email code.
-- Free webinar capacity counts only verified seats. Paid seats count when paid.
ALTER TABLE webinar_registrations ADD COLUMN verified_at TEXT;

-- Backfill likely verified rows: a confirmed row with no pending OTP code.
-- Reminder opt-ins that never entered a code still have an otp_hash, so they
-- are not backfilled.
UPDATE webinar_registrations
SET verified_at = confirmed_at
WHERE verified_at IS NULL AND confirmed_at IS NOT NULL AND otp_hash IS NULL;
