-- Paystack Payments Table Migration
CREATE TABLE IF NOT EXISTS payments (
  reference TEXT PRIMARY KEY,
  lead_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  course TEXT NOT NULL,
  total_fee INTEGER NOT NULL,
  amount_paid INTEGER NOT NULL,
  balance_due INTEGER NOT NULL DEFAULT 0,
  plan TEXT NOT NULL,
  payment_method TEXT DEFAULT 'paystack',
  status TEXT NOT NULL DEFAULT 'pending',
  channel TEXT,
  paid_at TEXT
);
