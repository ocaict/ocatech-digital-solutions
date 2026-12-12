-- 022-webinar-max-registrants.sql — Add max_registrants limit to webinar sessions.
--
-- Run once on an existing database:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/022-webinar-max-registrants.sql
--
-- A number of 0 means no limit (unlimited registrations).
-- A positive number sets the maximum registrations allowed.

ALTER TABLE webinar_sessions ADD COLUMN max_registrants INTEGER NOT NULL DEFAULT 0;