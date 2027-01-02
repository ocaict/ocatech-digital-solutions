-- Track R2 object ownership and course/project links for reliable cleanup.
CREATE TABLE IF NOT EXISTS storage_objects (
  object_key TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('materials', 'submissions', 'receipts', 'lms')),
  uploader_type TEXT NOT NULL CHECK (uploader_type IN ('student', 'admin')),
  uploader_id TEXT NOT NULL,
  original_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
  student_id TEXT,
  course_slug TEXT,
  linked_type TEXT CHECK (linked_type IS NULL OR linked_type IN ('project_submission', 'lms_lesson')),
  linked_id TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'delete_pending')),
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (linked_type IS NOT NULL OR linked_id IS NULL)
);

CREATE INDEX IF NOT EXISTS idx_storage_objects_student
  ON storage_objects(student_id, uploaded_at);
CREATE INDEX IF NOT EXISTS idx_storage_objects_course
  ON storage_objects(course_slug, purpose, uploaded_at);
CREATE INDEX IF NOT EXISTS idx_storage_objects_link
  ON storage_objects(linked_type, linked_id);
