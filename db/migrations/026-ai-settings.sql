-- 026-ai-settings.sql — Owner-selected AI model for chat and skills check.
--
-- Run once on an existing database:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/026-ai-settings.sql
--
-- Safe to run more than once. No row is seeded here: until the owner saves a
-- choice, the code uses GROQ_MODEL when it is a free model, then the default.

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
