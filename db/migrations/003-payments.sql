-- 003-payments.sql — append-only ledger, atomic student IDs, payment intent metadata
--
-- Run once against the database:
--   npx wrangler d1 execute oatech_db --remote --file=db/migrations/003-payments.sql
--
-- Safe to run on a live database: every statement is additive or idempotent.

-- 1. Append-only money movements. Balance is derived, never stored as the truth.
CREATE TABLE IF NOT EXISTS ledger_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('charge', 'payment', 'waiver', 'refund')),
  reference TEXT UNIQUE,          -- 'enrol:<id>', a Paystack reference, or 'legacy:<id>'
  amount_kobo INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_ledger_student ON ledger_entries(student_id, created_at);

-- 2. Atomic sequence for student IDs. Replaces COUNT(*)+1, which races.
CREATE TABLE IF NOT EXISTS counters (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO counters (name, value)
SELECT 'student_id', COALESCE(MAX(CAST(substr(student_id, 10) AS INTEGER)), 0)
FROM students
WHERE student_id LIKE 'OCA-2026-%';

-- Keep the counter at or above the highest ID that already exists.
UPDATE counters
SET value = MAX(
  value,
  (SELECT COALESCE(MAX(CAST(substr(student_id, 10) AS INTEGER)), 0)
   FROM students WHERE student_id LIKE 'OCA-2026-%')
)
WHERE name = 'student_id';

-- 3. The payment intent needs to remember the course slug, not only the title.
ALTER TABLE payments ADD COLUMN course_slug TEXT;

-- 4. Mark already-fulfilled payments so the new fulfilment path does not credit them twice.
UPDATE payments
SET applied_at = COALESCE(paid_at, created_at)
WHERE status = 'success' AND applied_at IS NULL;

-- 5. Opening balances for students who existed before the ledger.
--    One charge for the full fee, one payment for whatever has been recorded as paid.
INSERT OR IGNORE INTO ledger_entries (student_id, kind, reference, amount_kobo, note)
SELECT student_id, 'charge', 'enrol:' || student_id, total_fee * 100, 'Opening balance'
FROM students;

INSERT OR IGNORE INTO ledger_entries (student_id, kind, reference, amount_kobo, note)
SELECT student_id, 'payment', 'legacy:' || student_id, amount_paid * 100, 'Recorded before ledger'
FROM students
WHERE amount_paid > 0;
