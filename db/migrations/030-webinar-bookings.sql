-- 030-webinar-bookings.sql — Per-webinar bookings.
--
-- Run ONCE against the database:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/030-webinar-bookings.sql
--
-- Fresh databases do not need this file: db/schema.sql already has the table.
--
-- Before this migration, one email row in webinar_registrations held the seat
-- and payment state for whatever the latest webinar was. After it:
--   * webinar_registrations is the verified email identity (one row per email).
--   * webinar_bookings is one seat for one webinar (one row per email + session).
--   * webinar_payments can point at the booking it pays for.
--
-- Existing registrations are copied to bookings for the latest session row so
-- no current seat or paid status is lost. The old columns stay in place while
-- the server moves to bookings, then nothing reads them as the source of truth.

CREATE TABLE IF NOT EXISTS webinar_bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES webinar_sessions(id) ON DELETE CASCADE,
  registration_id INTEGER NOT NULL REFERENCES webinar_registrations(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  -- Set when the email identity is verified for this booking.
  verified_at TEXT,
  -- Payment state for this booking only. A new webinar starts all bookings unpaid.
  is_paid INTEGER NOT NULL DEFAULT 0,
  paid_at TEXT,
  payment_method TEXT,
  payment_amount_cents INTEGER DEFAULT 0,
  -- Set when the booking is cancelled; cancelled rows never hold a seat.
  cancelled_at TEXT,
  UNIQUE (session_id, registration_id)
);

CREATE INDEX IF NOT EXISTS idx_webinar_bookings_session
  ON webinar_bookings(session_id, is_paid);
CREATE INDEX IF NOT EXISTS idx_webinar_bookings_registration
  ON webinar_bookings(registration_id);

-- Tie each payment record to the booking it pays for.
ALTER TABLE webinar_payments ADD COLUMN booking_id INTEGER;
CREATE INDEX IF NOT EXISTS idx_webinar_payments_booking
  ON webinar_payments(booking_id);

-- Backfill: every active registration gets a booking for the latest session.
-- Verified and confirmed state is copied; paid state is copied only when the
-- payment belongs to that session (or has no session link, as in older rows).
INSERT OR IGNORE INTO webinar_bookings
  (session_id, registration_id, created_at, verified_at, is_paid, paid_at, payment_method, payment_amount_cents)
SELECT
  s.id,
  r.id,
  COALESCE(r.created_at, datetime('now')),
  CASE
    WHEN r.verified_at IS NOT NULL THEN r.verified_at
    WHEN r.confirmed_at IS NOT NULL AND r.otp_hash IS NULL THEN r.confirmed_at
    ELSE NULL
  END,
  CASE
    WHEN r.is_paid = 1 AND (r.webinar_session_id IS NULL OR r.webinar_session_id = s.id) THEN 1
    ELSE 0
  END,
  CASE
    WHEN r.is_paid = 1 AND (r.webinar_session_id IS NULL OR r.webinar_session_id = s.id) THEN r.payment_verified_at
    ELSE NULL
  END,
  CASE
    WHEN r.is_paid = 1 AND (r.webinar_session_id IS NULL OR r.webinar_session_id = s.id) THEN r.payment_method
    ELSE NULL
  END,
  CASE
    WHEN r.is_paid = 1 AND (r.webinar_session_id IS NULL OR r.webinar_session_id = s.id) THEN COALESCE(r.payment_amount_cents, 0)
    ELSE 0
  END
FROM webinar_registrations r
CROSS JOIN (SELECT id FROM webinar_sessions ORDER BY id DESC LIMIT 1) s
WHERE r.revoked_at IS NULL;

-- Link pending and completed bank transfer rows to the booking named in their
-- reference (BANK-S{sessionId}-R{registrationId}).
UPDATE webinar_payments
SET booking_id = (
  SELECT b.id FROM webinar_bookings b
  WHERE b.registration_id = webinar_payments.registration_id
    AND 'BANK-S' || b.session_id || '-R' || b.registration_id = webinar_payments.reference
  LIMIT 1
)
WHERE booking_id IS NULL
  AND payment_method = 'bank_transfer'
  AND reference IS NOT NULL;

-- Link online payments to the paid booking for that registration when the
-- booking is for the latest session. Older completed rows may stay unlinked.
UPDATE webinar_payments
SET booking_id = (
  SELECT b.id FROM webinar_bookings b
  WHERE b.registration_id = webinar_payments.registration_id
    AND b.is_paid = 1
  ORDER BY b.id DESC
  LIMIT 1
)
WHERE booking_id IS NULL
  AND payment_method = 'paystack'
  AND status = 'completed';
