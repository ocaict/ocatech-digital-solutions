-- 013-payment-alerts.sql — daily digest alert queue for payment anomalies (Phase 8.2)
--
-- Run once:
--   npx wrangler d1 execute ocatech_db --remote --file=db/migrations/013-payment-alerts.sql

CREATE TABLE IF NOT EXISTS payment_alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  route TEXT NOT NULL,
  reason TEXT NOT NULL,
  reference TEXT,
  detail TEXT,
  digest_sent_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_payment_alerts_unsent ON payment_alerts(digest_sent_at, created_at);
