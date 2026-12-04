-- 004-audit.sql — staff action log
--
-- Run once:
--   npx wrangler d1 execute oatech_db --remote --file=db/migrations/004-audit.sql
--
-- Every mutating staff action writes one row: who, what, which record, when.

CREATE TABLE IF NOT EXISTS admin_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT,
  detail TEXT
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_at ON admin_audit(at);
CREATE INDEX IF NOT EXISTS idx_admin_audit_target ON admin_audit(target, at);
