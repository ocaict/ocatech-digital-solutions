-- 028-webinar-paystack.sql — Paystack gateway support for paid webinars
--
-- Run ONCE against the database:
--   npx wrangler d1 execute oatech_db --remote --file=db/migrations/028-webinar-paystack.sql
--
-- Safe to re-run: every statement is additive.
-- Requires: webinar_payments table already exists (from 027-paid-webinar.sql).

-- Track the Paystack reference on each payment record so webhooks can match
-- incoming events to the right registration.
ALTER TABLE webinar_payments ADD COLUMN reference TEXT;
ALTER TABLE webinar_payments ADD COLUMN paystack_access_code TEXT;

-- Index for fast lookup of a payment by Paystack reference.
CREATE INDEX IF NOT EXISTS idx_webinar_payments_reference ON webinar_payments(reference);

-- Store the Paystack reference on the registration so the public page can
-- look up the pending payment before the webhook arrives.
ALTER TABLE webinar_registrations ADD COLUMN paystack_reference TEXT;

CREATE INDEX IF NOT EXISTS idx_webinar_registrations_paystack_ref ON webinar_registrations(paystack_reference);
