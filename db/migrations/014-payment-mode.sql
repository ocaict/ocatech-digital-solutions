-- 014-payment-mode.sql — record in-person vs live-online on each payment intent
--
-- Run once:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/014-payment-mode.sql

ALTER TABLE payments ADD COLUMN mode TEXT;
