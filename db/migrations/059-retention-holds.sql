ALTER TABLE storage_objects ADD COLUMN retention_enrolment_id TEXT;
CREATE INDEX IF NOT EXISTS idx_storage_objects_retention_enrolment
  ON storage_objects(retention_enrolment_id, status);

CREATE TABLE IF NOT EXISTS retention_holds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  enrolment_id TEXT NOT NULL REFERENCES enrolments(enrolment_id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  held_by TEXT NOT NULL,
  held_at TEXT NOT NULL DEFAULT (datetime('now')),
  released_by TEXT,
  released_at TEXT,
  CHECK ((released_by IS NULL) = (released_at IS NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_retention_holds_active
  ON retention_holds(enrolment_id)
  WHERE released_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_retention_holds_enrolment
  ON retention_holds(enrolment_id, held_at DESC);
