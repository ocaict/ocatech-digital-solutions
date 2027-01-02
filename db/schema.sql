CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  course TEXT,
  service TEXT,
  mode TEXT,
  start_pref TEXT,
  message TEXT,
  source_page TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  referrer TEXT,
  consent_at TEXT,
  policy_version TEXT
);

-- Migration for existing databases:
-- ALTER TABLE leads ADD COLUMN utm_source TEXT;
-- ALTER TABLE leads ADD COLUMN utm_medium TEXT;
-- ALTER TABLE leads ADD COLUMN utm_campaign TEXT;
-- ALTER TABLE leads ADD COLUMN referrer TEXT;

CREATE TABLE IF NOT EXISTS usage (
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, ip_hash)
);

CREATE TABLE IF NOT EXISTS events (
  day TEXT NOT NULL,
  event TEXT NOT NULL,
  page TEXT NOT NULL DEFAULT '/',
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, event, page)
);

CREATE TABLE IF NOT EXISTS certificates (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  course TEXT NOT NULL,
  issued_on TEXT NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0,
  student_id TEXT,
  enrolment_id TEXT
);

CREATE TABLE IF NOT EXISTS payments (
  reference TEXT PRIMARY KEY,
  lead_id INTEGER,
  enrolment_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  course TEXT NOT NULL,
  course_slug TEXT,
  mode TEXT,
  total_fee INTEGER NOT NULL,
  amount_paid INTEGER NOT NULL,
  balance_due INTEGER NOT NULL DEFAULT 0,
  plan TEXT NOT NULL,
  payment_method TEXT DEFAULT 'paystack',
  status TEXT NOT NULL DEFAULT 'pending',
  channel TEXT,
  paid_at TEXT,
  student_id TEXT,
  applied_at TEXT,
  consent_at TEXT,
  policy_version TEXT
);

CREATE TABLE IF NOT EXISTS auth_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  identifier TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  outcome TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_auth_attempts_lookup ON auth_attempts(kind, identifier, created_at);
CREATE INDEX IF NOT EXISTS idx_auth_attempts_ip ON auth_attempts(kind, ip_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_payments_student ON payments(student_id, status);
CREATE INDEX IF NOT EXISTS idx_certificates_student ON certificates(student_id);
CREATE INDEX IF NOT EXISTS idx_certificates_enrolment ON certificates(enrolment_id);

-- Append-only money movements. Student balance is derived from this table.
CREATE TABLE IF NOT EXISTS ledger_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  enrolment_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('charge', 'payment', 'waiver', 'refund')),
  reference TEXT UNIQUE,
  amount_kobo INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_ledger_student ON ledger_entries(student_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ledger_enrolment ON ledger_entries(enrolment_id, created_at);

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

-- Atomic sequences (student IDs). COUNT(*)+1 is not safe under concurrency.
CREATE TABLE IF NOT EXISTS counters (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO counters (name, value) VALUES ('student_id', 0);
INSERT OR IGNORE INTO counters (name, value) VALUES ('staff_id', 0);

-- Named staff accounts (owner vs desk) so every admin action has an attributable actor.
CREATE TABLE IF NOT EXISTS staff (
  staff_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'desk' CHECK (role IN ('owner', 'desk', 'instructor')),
  password_hash TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_email ON staff(lower(trim(email)));

-- One-time email invite links for new staff (migration 033). Invited staff stay
-- active = 0 with an empty password_hash until they set a password.
CREATE TABLE IF NOT EXISTS staff_invites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id TEXT NOT NULL REFERENCES staff(staff_id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_staff_invites_staff ON staff_invites(staff_id);
CREATE INDEX IF NOT EXISTS idx_staff_invites_hash ON staff_invites(token_hash);

-- Portal Tables
-- One account for students and non-students (migration 032). `accounts` is the
-- sign-in identity; `students` is the enrolled-student record linked to it.
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  password_hash TEXT NOT NULL,
  email_verified_at TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT,
  pending_email TEXT,
  needs_completion INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_accounts_email ON accounts(lower(trim(email)));

CREATE TABLE IF NOT EXISTS account_sessions (
  token TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_account_sessions_account ON account_sessions(account_id);

CREATE TABLE IF NOT EXISTS account_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('verify', 'reset', 'completion')),
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_account_tokens_account ON account_tokens(account_id, kind);
CREATE INDEX IF NOT EXISTS idx_account_tokens_hash ON account_tokens(token_hash);

CREATE TABLE IF NOT EXISTS email_change_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  pending_email TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  used_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_email_change_tokens_account ON email_change_tokens(account_id, created_at);
CREATE INDEX IF NOT EXISTS idx_email_change_tokens_hash ON email_change_tokens(token_hash);

-- A student is a person. Course, batch, fee and money live on `enrolments` and
-- `ledger_entries` (migration 015). Never re-add course or money columns here.
CREATE TABLE IF NOT EXISTS students (
  student_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  email TEXT,
  password_hash TEXT NOT NULL DEFAULT '',
  email_verified_at TEXT,
  email_verified_by TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
  notes TEXT,
  account_id INTEGER REFERENCES accounts(id),
  needs_completion INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_students_account
  ON students(account_id) WHERE account_id IS NOT NULL;

-- Email is the sign-in identifier: one account per address.
CREATE UNIQUE INDEX IF NOT EXISTS idx_students_email
  ON students(lower(trim(email)))
  WHERE email IS NOT NULL AND trim(email) != '';

-- A student is a person; an enrolment is a course they bought. Money, batch,
-- materials, attendance and the certificate all belong to the enrolment.
CREATE TABLE IF NOT EXISTS enrolments (
  enrolment_id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  course_slug TEXT NOT NULL,
  course_title TEXT NOT NULL,
  batch_schedule TEXT,
  total_fee_kobo INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'withdrawn', 'transferred')),
  enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  group_id INTEGER REFERENCES lms_groups(id),
  UNIQUE (student_id, course_slug)
);

CREATE INDEX IF NOT EXISTS idx_enrolments_student ON enrolments(student_id, status);
CREATE INDEX IF NOT EXISTS idx_enrolments_course ON enrolments(course_slug, status);

-- One-time activation and password-reset codes. Stored hashed, single use.
CREATE TABLE IF NOT EXISTS auth_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_auth_tokens_student ON auth_tokens(student_id, kind);

CREATE TABLE IF NOT EXISTS portal_sessions (
  token TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  FOREIGN KEY (student_id) REFERENCES students(student_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS portal_admin_sessions (
  token TEXT PRIMARY KEY,
  role TEXT NOT NULL DEFAULT 'admin',
  staff_id TEXT,
  actor TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  enrolment_id TEXT,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'present',
  recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(enrolment_id, date)
);

CREATE TABLE IF NOT EXISTS project_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  enrolment_id TEXT,
  project_title TEXT NOT NULL,
  project_url TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  trainer_feedback TEXT,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT,
  UNIQUE(enrolment_id)
);

CREATE INDEX IF NOT EXISTS idx_attendance_enrolment ON attendance(enrolment_id, date);
CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id, date);
CREATE TABLE IF NOT EXISTS topic_progress (
  student_id TEXT NOT NULL,
  enrolment_id TEXT NOT NULL,
  topic_index INTEGER NOT NULL,
  completed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (student_id, enrolment_id, topic_index)
);

CREATE INDEX IF NOT EXISTS idx_project_enrolment ON project_submissions(enrolment_id);
CREATE INDEX IF NOT EXISTS idx_project_student ON project_submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_topic_progress_enrolment ON topic_progress(enrolment_id);

-- R2 object registry (migration 058). Bytes remain in R2; this table tracks
-- ownership, course scope and links so cleanup does not depend on key parsing.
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
  retention_enrolment_id TEXT,
  CHECK (linked_type IS NOT NULL OR linked_id IS NULL)
);

CREATE INDEX IF NOT EXISTS idx_storage_objects_student
  ON storage_objects(student_id, uploaded_at);
CREATE INDEX IF NOT EXISTS idx_storage_objects_course
  ON storage_objects(course_slug, purpose, uploaded_at);
CREATE INDEX IF NOT EXISTS idx_storage_objects_link
  ON storage_objects(linked_type, linked_id);
CREATE INDEX IF NOT EXISTS idx_storage_objects_retention_enrolment
  ON storage_objects(retention_enrolment_id, status);

-- Owner-managed exceptions to the assignment/progress retention schedule.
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

-- Email verification for seminars and tutorials (OCATECH Digital Online Classroom)
-- Reuses the Google Apps Script Gmail relay for delivery; Cloudflare owns auth/verification.

-- Verified participant email records, reusable across seminars and tutorials.
-- Once an email is verified, future registrations skip re-verification.
CREATE TABLE IF NOT EXISTS verified_emails (
  email TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  verified_at TEXT NOT NULL DEFAULT (datetime('now')),
  source TEXT NOT NULL DEFAULT 'seminar' CHECK (source IN ('seminar', 'tutorial')),
  student_id TEXT,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_verified_emails_student ON verified_emails(student_id);

-- Single-use email verification tokens, stored as SHA-256 hashes.
-- Cloudflare generates the token, stores only the hash, sends the plain token by email.
CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('seminar', 'tutorial')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_email ON email_verification_tokens(email);
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_hash ON email_verification_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_expires ON email_verification_tokens(expires_at);

-- Class status tracking for instructor-admin vs viewer split
-- One row tracks the current live class state

CREATE TABLE IF NOT EXISTS class_status (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'ended')),
  started_at TEXT,
  ended_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Initialize with scheduled status
INSERT OR IGNORE INTO class_status (id, status, updated_at) VALUES (1, 'scheduled', datetime('now'));

-- Attendance tracking for each class session
CREATE TABLE IF NOT EXISTS class_attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  class_id TEXT NOT NULL DEFAULT 'weekly',
  email TEXT NOT NULL,
  name TEXT,
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  left_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_class_attendance_class_email ON class_attendance(class_id, email);
CREATE INDEX IF NOT EXISTS idx_class_attendance_joined_at ON class_attendance(joined_at);

-- Public webinar system: sessions, email registrations, attendance.
CREATE TABLE IF NOT EXISTS webinar_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT 'OCATECH live webinar',
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'ended')),
  host_email TEXT,
  started_at TEXT,
  ended_at TEXT,
  scheduled_at TEXT,
  scheduled_end_at TEXT,
  cancelled_at TEXT,
  reminder_24h_sent INTEGER NOT NULL DEFAULT 0,
  reminder_1h_sent INTEGER NOT NULL DEFAULT 0,
  last_activity_at TEXT,
  last_reminder_at TEXT,
  summary_sent_at TEXT,
  max_registrants INTEGER NOT NULL DEFAULT 0,
  is_paid INTEGER NOT NULL DEFAULT 0,
  price_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT DEFAULT 'NGN',
  price_display TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_webinar_sessions_status ON webinar_sessions(status);
CREATE INDEX IF NOT EXISTS idx_webinar_sessions_scheduled ON webinar_sessions(scheduled_at);

CREATE TABLE IF NOT EXISTS webinar_registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  ip_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_joined_at TEXT,
  confirmed_at TEXT,
  verified_at TEXT,
  unsubscribed_at TEXT,
  nudge_sent_at TEXT,
  revoked_at TEXT,
  otp_hash TEXT,
  otp_expires_at TEXT,
  otp_attempts INTEGER NOT NULL DEFAULT 0,
  otp_sent_at TEXT,
  account_id INTEGER REFERENCES accounts(id)
);

CREATE INDEX IF NOT EXISTS idx_webinar_registrations_account ON webinar_registrations(account_id);

CREATE INDEX IF NOT EXISTS idx_webinar_registrations_token ON webinar_registrations(token_hash);
CREATE INDEX IF NOT EXISTS idx_webinar_registrations_optin ON webinar_registrations(confirmed_at, unsubscribed_at);

-- One seat for one webinar. Registrations hold the email identity; bookings
-- hold the seat, verification and payment state for a single session.
CREATE TABLE IF NOT EXISTS webinar_bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES webinar_sessions(id) ON DELETE CASCADE,
  registration_id INTEGER NOT NULL REFERENCES webinar_registrations(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  verified_at TEXT,
  is_paid INTEGER NOT NULL DEFAULT 0,
  paid_at TEXT,
  payment_method TEXT,
  payment_amount_cents INTEGER DEFAULT 0,
  cancelled_at TEXT,
  waitlisted_at TEXT,
  UNIQUE (session_id, registration_id)
);

CREATE INDEX IF NOT EXISTS idx_webinar_bookings_session ON webinar_bookings(session_id, is_paid);
CREATE INDEX IF NOT EXISTS idx_webinar_bookings_registration ON webinar_bookings(registration_id);

CREATE TABLE IF NOT EXISTS webinar_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  registration_id INTEGER NOT NULL REFERENCES webinar_registrations(id) ON DELETE CASCADE,
  booking_id INTEGER,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  status TEXT NOT NULL DEFAULT 'pending', -- pending, completed, failed, refunded
  payment_method TEXT,
  paid_at TEXT,
  reference TEXT,
  paystack_access_code TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_webinar_payments_registration ON webinar_payments(registration_id);
CREATE INDEX IF NOT EXISTS idx_webinar_payments_booking ON webinar_payments(booking_id);

CREATE TABLE IF NOT EXISTS webinar_attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL,
  registration_id INTEGER,
  email TEXT NOT NULL,
  name TEXT,
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (session_id, email)
);

CREATE INDEX IF NOT EXISTS idx_webinar_attendance_session ON webinar_attendance(session_id);

-- Shared daily recipient counter for the free Gmail relay.
CREATE TABLE IF NOT EXISTS relay_usage (
  day TEXT PRIMARY KEY,
  sent INTEGER NOT NULL DEFAULT 0
);


-- Owner-editable settings, such as the free Groq model used by chat and pretest.
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- LMS course content, progress, groups, quizzes and exams (migration 034).
-- Course names and public copy stay in data/courses.json.
CREATE TABLE IF NOT EXISTS lms_courses (
  course_slug TEXT PRIMARY KEY,
  delivery TEXT NOT NULL DEFAULT 'self_paced'
    CHECK (delivery IN ('self_paced', 'live', 'hybrid')),
  sequential INTEGER NOT NULL DEFAULT 0,
  certificate_rule TEXT,
  published INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  summary TEXT,
  project_title TEXT,
  project_instructions TEXT,
  project_due_date TEXT,
  project_published INTEGER NOT NULL DEFAULT 0,
  require_lessons INTEGER NOT NULL DEFAULT 1,
  require_project INTEGER NOT NULL DEFAULT 0,
  require_exam INTEGER NOT NULL DEFAULT 0,
  require_fees INTEGER NOT NULL DEFAULT 0,
  title TEXT,
  fee_kobo INTEGER NOT NULL DEFAULT 0,
  level TEXT,
  duration TEXT,
  track TEXT,
  is_custom INTEGER NOT NULL DEFAULT 0,
  created_by_staff_id TEXT,
  project_instructions_format TEXT NOT NULL DEFAULT 'text',
  project_rubric_json TEXT
);

CREATE TABLE IF NOT EXISTS lms_modules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_slug TEXT NOT NULL,
  title TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 1,
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  unlock_at TEXT,
  unlock_after_days INTEGER
);

CREATE TABLE IF NOT EXISTS lms_lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  module_id INTEGER NOT NULL REFERENCES lms_modules(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'text'
    CHECK (kind IN ('text', 'video', 'file', 'link', 'live')),
  body TEXT,
  resource_url TEXT,
  session_id INTEGER REFERENCES webinar_sessions(id),
  duration_minutes INTEGER,
  position INTEGER NOT NULL DEFAULT 1,
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  body_format TEXT NOT NULL DEFAULT 'text'
);

CREATE TABLE IF NOT EXISTS lms_progress (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lms_lessons(id) ON DELETE CASCADE,
  completed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (account_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS lms_activity (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lms_lessons(id) ON DELETE CASCADE,
  last_viewed_at TEXT NOT NULL DEFAULT (datetime('now')),
  seconds_spent INTEGER NOT NULL DEFAULT 0,
  media_percent INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS lms_notes (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lms_lessons(id) ON DELETE CASCADE,
  note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (account_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS lms_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_slug TEXT NOT NULL,
  name TEXT NOT NULL,
  start_date TEXT,
  schedule TEXT,
  instructor_staff_id TEXT,
  mode TEXT,
  capacity INTEGER,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('planned', 'active', 'finished', 'cancelled'))
);

CREATE TABLE IF NOT EXISTS lms_course_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_slug TEXT NOT NULL,
  session_id INTEGER NOT NULL UNIQUE REFERENCES webinar_sessions(id) ON DELETE CASCADE,
  group_id INTEGER REFERENCES lms_groups(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lms_assessments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_slug TEXT NOT NULL,
  module_id INTEGER REFERENCES lms_modules(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'quiz' CHECK (kind IN ('quiz', 'exam')),
  instructions TEXT,
  pass_percent INTEGER NOT NULL DEFAULT 60,
  time_limit_minutes INTEGER,
  max_attempts INTEGER NOT NULL DEFAULT 2,
  shuffle_questions INTEGER NOT NULL DEFAULT 0,
  show_result TEXT NOT NULL DEFAULT 'score'
    CHECK (show_result IN ('score', 'score_and_answers', 'none')),
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  position INTEGER NOT NULL DEFAULT 1,
  instructions_format TEXT NOT NULL DEFAULT 'text'
);

CREATE TABLE IF NOT EXISTS lms_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assessment_id INTEGER NOT NULL REFERENCES lms_assessments(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'single'
    CHECK (kind IN ('single', 'truefalse', 'multi')),
  prompt TEXT NOT NULL,
  options_json TEXT,
  correct_json TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS lms_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assessment_id INTEGER NOT NULL REFERENCES lms_assessments(id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT,
  submitted_at TEXT,
  score_points INTEGER,
  total_points INTEGER,
  score_percent INTEGER,
  passed INTEGER,
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'submitted')),
  extra_attempt_granted INTEGER NOT NULL DEFAULT 0,
  question_order_json TEXT
);

CREATE TABLE IF NOT EXISTS lms_answers (
  attempt_id INTEGER NOT NULL REFERENCES lms_attempts(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES lms_questions(id) ON DELETE CASCADE,
  response_json TEXT,
  correct INTEGER,
  awarded_points INTEGER,
  PRIMARY KEY (attempt_id, question_id)
);

CREATE TABLE IF NOT EXISTS lms_announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_slug TEXT NOT NULL,
  group_id INTEGER REFERENCES lms_groups(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  author_name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_lms_modules_course ON lms_modules(course_slug, position);
CREATE INDEX IF NOT EXISTS idx_lms_lessons_module ON lms_lessons(module_id, position);
CREATE INDEX IF NOT EXISTS idx_lms_lessons_session ON lms_lessons(session_id);
CREATE INDEX IF NOT EXISTS idx_lms_groups_course ON lms_groups(course_slug, status);
CREATE INDEX IF NOT EXISTS idx_lms_course_sessions_course ON lms_course_sessions(course_slug);
CREATE INDEX IF NOT EXISTS idx_lms_course_sessions_group ON lms_course_sessions(group_id);
CREATE INDEX IF NOT EXISTS idx_lms_assessments_course ON lms_assessments(course_slug, published);
CREATE INDEX IF NOT EXISTS idx_lms_questions_assessment ON lms_questions(assessment_id, position);
CREATE INDEX IF NOT EXISTS idx_lms_attempts_assessment ON lms_attempts(assessment_id, account_id);
CREATE INDEX IF NOT EXISTS idx_lms_attempts_account ON lms_attempts(account_id);
CREATE INDEX IF NOT EXISTS idx_enrolments_group ON enrolments(group_id);
CREATE INDEX IF NOT EXISTS idx_lms_announcements_course ON lms_announcements(course_slug, created_at DESC);
