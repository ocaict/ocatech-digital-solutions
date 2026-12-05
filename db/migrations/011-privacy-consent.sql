-- 011-privacy-consent.sql — record privacy policy consent timestamps and versions (Phase 6.5)
--
-- Run once:
--   npx wrangler d1 execute oatech_db --remote --file=db/migrations/011-privacy-consent.sql

ALTER TABLE leads ADD COLUMN consent_at TEXT;
ALTER TABLE leads ADD COLUMN policy_version TEXT;

ALTER TABLE payments ADD COLUMN consent_at TEXT;
ALTER TABLE payments ADD COLUMN policy_version TEXT;
