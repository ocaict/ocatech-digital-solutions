-- 035-lms-builder.sql — course summary for the staff course builder (Phase 3.4).
--
-- Run once, after taking a backup:
--   npx wrangler d1 export ocatech_db --remote --output=backups/before-035.sql
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/035-lms-builder.sql
--
-- The ALTER TABLE line is not idempotent: a second run fails with
-- "duplicate column name", which means the work is already done.

ALTER TABLE lms_courses ADD COLUMN summary TEXT;
