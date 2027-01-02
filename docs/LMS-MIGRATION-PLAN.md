# LMS plan

Date: 28 December 2026; updated 30 December 2026. Status: Phases 3.1–3.7, 3.6b and 3.6c are built and deployed. Phase 3.8 (free and paid courses, published-only public courses, `/fees/` and `/prospectus/` retirement, YouTube-only tutorials) was committed as `6c89a50`, pushed to `main` and deployed as Worker version `c43e4e4d-3c78-4467-b682-9eff34756702` on 29 December 2026. Migration 039 is applied to live D1 (backup `backups/ocatech_db-before-039-20261229-211523.sql`). Phase 3.7 was committed as `70bab03` and deployed as Worker version `822cc445-0285-4101-9db7-be77f0c33d32` on 29 December 2026. The browser hand tests for 3.7, 3.8 and 3.9 are still open. Phase 3.9 was built, backed up (`backups/ocatech_db-before-3-9-20261230.sql`), migrated with `040-phase-39.sql` and deployed as Worker version `0b96aa1d-28f9-438e-b8c0-89aeff487027` on 30 December 2026. The live `/courses/` catalogue now runs through the Worker so only published courses show; the catalogue HTML is kept out of uploaded static assets with `dist/.assetsignore`. Learning Paths were removed and the courses page shell was fixed in `6fab2aa`. The Apply page cleanup (published courses only, no mode or payment fields) was committed as `1e926e1` and deployed as Worker version `d79a3e1c-5786-4cce-84f8-ff2d669109ba` on 30 December 2026. Phases 3.10–3.15 are checks, hand checks and pilot work; 3.14 and 3.15 are started and the live browser, keyboard and pilot checks remain open. The course workspace UI plan (`COURSE-UI-PLAN.md`) phases 1–4 are built and deployed. On 1 January 2027 the public pages were rechecked in headless Chrome at 360 px and desktop with JavaScript on and off, and the staff pages were checked with mock data. Catalogue JSON-LD item URLs that used `/courses/courses/...` were fixed in commit `c1ecda4` and deployed as Worker version `6d951c27-472a-47c8-8ee4-5fbe6835d79a`. Remaining work is live browser and keyboard hand checks with real accounts, the one-course pilot and owner decisions.

This is the only plan file for the project. Old plans were removed on 28 December 2026 and are in git history. Remaining open tasks are in §11. Owner decisions are in [OWNER-ACTIONS.md](../OWNER-ACTIONS.md).

## 1. Goal

Turn the site from a training website with a student portal into a small, clear LMS (learning management system) for OCATECH. One account serves everyone: students, webinar attendees and staff. The owner can build courses, run live classes and track learners without a developer. A course can mix self-paced lessons with live classes (hybrid). Quizzes and exams are part of the course, not a separate system.

Keep the project rules:
- $0 services and no framework.
- Fast on a phone and low data use.
- Plain English for the owner and for learners.
- All public pages work without JavaScript.
- No invented facts, prices, dates or claims.

## 2. What an LMS must do here

Smallest useful version:
1. Staff create a course, modules and lessons.
2. Staff add a live class as part of a course (hybrid), or run the course with lessons only.
3. Staff add a quiz or exam to a course, with a pass mark.
4. Staff enrol a learner in a course or a class group (cohort).
5. A learner signs in, sees **My courses**, opens a lesson, marks it done and joins the next live class from the same course page.
6. A learner takes a quiz or exam on the same account and sees the score.
7. Staff see progress, attendance, quiz scores, payments and who is near a certificate.
8. A learner gets a certificate code that can be checked at `/verify/`.

Not needed in the first version: forums, points, badges, mobile app, SCORM packages, multi-school branches, camera proctoring, video hosting of our own for large files.

## 3. Industry standard LMS to copy ideas from

These are references for ideas only. OCATECH stays on its own zero-dependency build.

| Product | What it does well | What to copy | What to skip |
|---|---|---|---|
| **Google Classroom** | Very simple class, stream, classwork, topics | One clear place for class work. Short list of lessons. Simple “done” state | Stream feed, comments, student posting |
| **Moodle** | Open-source, used by many schools; modules, resources, quizzes, assignments, gradebook, cohorts, roles | Course → section → activity structure. Roles: student, instructor, manager. Cohorts | Huge settings screens, plugin marketplace, complex gradebook |
| **Canvas LMS** | Modules with required items, outcomes, rubrics, simple calendar, inbox | Module order and “next item” flow. Rubric with short criteria. Calendar for live classes | SpeedGrader depth, outcomes analytics, parent accounts |
| **Thinkific / Teachable / LearnWorlds** | Course player, chapter list, progress bar, resume where you stopped, drip release, certificate | One page per lesson. Sidebar of chapters. Clear progress. Continue button | Bundles, upsells, funnels, affiliate tools |
| **TalentLMS** | Small teams, simple admin; tests, branches, basic reports | Simple staff dashboard. One page for people, courses, classes. Plain test builder | Gamification points, branches, certificates designer |
| **Skool / Circle** | Community plus courses plus events | Only if the owner later wants discussion. Events are simple | Social feed, chat, leaderboards |
| **Open edX** | Large open courses, learning paths, cohorts | Learning path as an ordered list of courses | Heavy platform, many services, not $0 to run |

Recommended mix: **Google Classroom simplicity** + **Moodle course structure and roles** + **Thinkific course player and progress** + **Google Forms simple quiz flow**. Keep admin closer to TalentLMS than Moodle.

## 4. Page audit (all 55 pages)

Counted from the current build: 47 public pages, 8 portal or staff pages.

### Keep as they are
| Page | Why |
|---|---|
| `/` Home | Main entry; can add “My courses” link when signed in |
| `/courses/` | Course catalogue; feeds the LMS |
| 17 course pages | Marketing pages; keep matching `data/courses.json` |
| `/paths/` | Learning paths; later show same paths inside the LMS |
| `/apply/` | Main lead form |
| `/contact/` | Contact details |
| `/about/` | Trust and location |
| `/corporate-training/` | Business service page |
| `/services/` | Installation services; separate business line |
| `/computer-skills-check/` | Lead tool; can later become a placement check |
| `/webinar/` and `/webinar/join/` | Public live sessions and join gate |
| `/verify/` | Certificate check; needed by the LMS |
| `/privacy/`, `/terms/`, `/refund-policy/` | Legal pages |
| `/success/`, `/payment-success/`, `/404` | Form and payment flow pages |
| `/portal/`, `/portal/login/`, `/portal/register/`, `/portal/reset/` | Account pages |
| `/instructor/dashboard/` | Live class and host tools |

### Remove or merge

| Page | Suggestion | Reason |
|---|---|---|
| `/prospectus/` | **Retire** and redirect to `/courses/` (or keep one downloaded file under `/courses/`) | Repeats course list, fees, paths and apply steps. One more page to keep in sync |
| `/fees/` | **Merge into `/courses/`** or keep as a one-table page linked from courses | Fees already show on every course page; a second list can drift |
| `/meet/` | **Retire**; redirect to `/instructor/dashboard/` | Host room is a second door to the same job. Staff already sign in and use the dashboard |
| `/quote/` | **Merge into `/corporate-training/` or `/services/`** as a section, or keep only if services quotes are active | It serves installation and corporate work, not learning. Fewer forms = fewer leads to chase |
| `/portal/activate/` | **Retire after the LMS invite flow is live** (Phase 3.1) | Desk codes are non-standard. Replace with “Send invite email” from staff area |
| `/portal/admin/` + `/instructor/dashboard/` | **Merge into one staff area** with tabs based on role | Two staff homes cause confusion and duplicate login cards |
| `/tutorials/` + 8 tutorial pages | **Keep for now; decide later** — keep as marketing, or move them into the LMS as free preview lessons | Not LMS content today. Retire only if they get no traffic or are not updated |

### Decide later, not blocking
- `/paths/` may become a learner-facing “Learning paths” inside the LMS. Keep the public page until the LMS path view exists.
- `/webinar/` stays for public marketing even after live classes move inside courses.
- `/success/` and `/payment-success/` can stay separate. They serve different flows.

## 5. Feature audit

### Keep and build on
- One account (email + password, 6-digit email code) for everyone.
- Signed-in staff sign-in on the same form, staff rights from the `staff` table only.
- Live webinars with free or paid seats, Paystack, bank transfer, manual “Mark as paid”, join gate.
- Student records: `students`, `enrolments`, payments, ledger, receipts.
- Attendance, project submissions, module checklist, materials, certificates and `/verify/`.
- Admin tools: students, enquiries, payments, AI model picker, audit log.
- Public lead tools: apply, corporate training, skills check, chatbot (owner-gated).

### Remove (clean-up, small work)
- **Shared owner password fallback** (`ADMIN_PASSWORD`) once a named owner can sign in. It is already blocked while an active owner exists; remove the code path after the first owner login is confirmed.
- **Separate staff sign-in card on `/portal/admin/`** once the single sign-in page is tested with staff. Keep only a link to `/portal/login/`.
- **Desk activation code flow** (`/portal/activate/`, `/api/auth/activate`, `auth_tokens` codes) after staff can send an invite email that sets a password. This removes one code type, one page and one support story.
- **Legacy `portal_sessions` table and old student sign-in branch** after all live sessions end and the account path is verified.
- **Flat topic checklist** (`topic_progress`) once lesson progress replaces it. Migrate each old tick to a completed lesson or module.
- **Separate webinar OTP identity** if the owner agrees that webinar booking needs an account. If public one-time booking stays, keep OTP and accept two flows.

### Do not build
- Forums, chat inside courses, comments, social feed.
- Points, badges, streaks, leaderboards.
- Mobile apps (the site is already phone-first).
- SCORM or xAPI packages.
- Automatic reminder, nudge or summary emails (owner decision; manual sends only).
- Paid 8x8 features (recording, livestreaming) until the owner confirms the plan includes them.
- A separate admin login page.
- Testimonials, ratings or public learner lists.

## 6. LMS migration plan (Stage 3)

Do phases in order. Each phase can ship alone. Check with build, link check and tests before deploy.

### Phase 3.0 — Owner decisions first
Get short answers before building:
1. Which courses get lessons first? Suggest Certificate in Computer Application, then one path course (Frontend Development).
2. Can lessons be text + links + files only at first, or is recorded video needed? Video size and the free R2 limit of 10 GB matter.
3. For hybrid courses: are live classes required to pass, or optional with a self-paced route? How many live classes per course?
4. Which quiz question types at first? Suggest one correct answer and true/false. Add short answer or multi-answer only if needed.
5. What is the default pass mark and how many attempts? Suggest 60% and 2 attempts, set per quiz by staff.
6. Should a certificate need 100% lesson completion, a quiz/exam pass, a project sign-off, or a mix?
7. Can webinar booking stay open without an account?
8. Do tutorials stay a separate public section or become free LMS lessons?

### Phase 3.1 — One staff home and one invite path

**First slice built 28 December 2026** (not deployed yet):
- One `/staff/` page holds the records tools and a **Live classes** tab (the old host dashboard). `/portal/admin/` and `/instructor/dashboard/` now redirect to `/staff/` (the host link goes to `/staff/?tab=live`). The old staff sign-in card is gone; signed-out visitors go to `/portal/login/`.
- New `instructor` role (migration `033-staff-invites.sql`). Instructors see the Live classes tab by default and cannot take payments or edit enquiries. Course assignment is limited to their assigned groups and custom courses they created.
- Staff invite by email: owner fills name, email and role on the Staff tab; the invitee sets a password on `/staff/accept/` and then signs in on the main sign-in page. Invites expire in 7 days, work once, and are revoked on disable or resend. If email is not set up, the owner gets a link to copy.
- **Verified account enrolment implemented 2 January 2027:** Staff can assign a published course to an active, verified account from `/staff/?page=courses`. The flow links an existing same-email student row or creates a linked student record; phone is optional and stored as `NULL` when not supplied. Apply migration `060-optional-student-phone.sql` before deploying this change to an existing D1 database. Instructors are limited to their assigned groups and custom courses they created; payment recording remains with the owner and front desk.
- Still open in 3.1: remove the shared `ADMIN_PASSWORD` path once a named owner signs in; retire the desk activation flow and redirect `/portal/activate/`.

- Merge `/portal/admin/` and `/instructor/dashboard/` into one `/staff/` area with tabs by role: owner, desk, instructor. Keep old URLs redirecting.
- Staff create an account invite by email (same token system as reset codes) and choose the role in the `staff` table.
- Account enrolment is available only after the learner completes registration and verifies the email. Payment records are separate and instructors cannot create them.
- Remove the staff sign-in card, then the shared password path, then desk activation codes.
- Keep `/portal/activate/` redirecting to `/portal/login/` for old links until owner confirms it can go.

### Phase 3.2 — LMS data model (migration 034)

**Built and deployed 28 December 2026:** migration `034-lms-core.sql` (applied to live D1) and `db/schema.sql` add all tables below, the `enrolments.group_id` column and indexes. Tests: `tests/lms-schema.test.mjs`. Next: Phase 3.3 (course player).

Reuse accounts, students, enrolments, payments, certificates, attendance and submissions. Add only what is missing:

```sql
-- One settings row per catalogue course. Course names and copy stay in data/courses.json.
CREATE TABLE IF NOT EXISTS lms_courses (
  course_slug TEXT PRIMARY KEY,
  delivery TEXT NOT NULL DEFAULT 'self_paced'
    CHECK (delivery IN ('self_paced', 'live', 'hybrid')),
  sequential INTEGER NOT NULL DEFAULT 0,
  certificate_rule TEXT,             -- owner-set rule, stored as short JSON or text
  published INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lms_modules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_slug TEXT NOT NULL,
  title TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 1,
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lms_lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  module_id INTEGER NOT NULL REFERENCES lms_modules(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'text'
    CHECK (kind IN ('text', 'video', 'file', 'link', 'live')),
  body TEXT,
  resource_url TEXT,
  session_id INTEGER REFERENCES webinar_sessions(id),  -- for kind 'live'
  duration_minutes INTEGER,
  position INTEGER NOT NULL DEFAULT 1,
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lms_progress (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lms_lessons(id) ON DELETE CASCADE,
  completed_at TEXT NOT NULL DEFAULT (datetime('now')),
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

ALTER TABLE enrolments ADD COLUMN group_id INTEGER REFERENCES lms_groups(id);

-- Quizzes (practice) and exams (graded). Questions and keys live only on the server.
CREATE TABLE IF NOT EXISTS lms_assessments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_slug TEXT NOT NULL,
  module_id INTEGER REFERENCES lms_modules(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'quiz' CHECK (kind IN ('quiz', 'exam')),
  instructions TEXT,
  pass_percent INTEGER NOT NULL DEFAULT 60,
  time_limit_minutes INTEGER,       -- NULL = no timer
  max_attempts INTEGER NOT NULL DEFAULT 2,
  shuffle_questions INTEGER NOT NULL DEFAULT 0,
  show_result TEXT NOT NULL DEFAULT 'score'
    CHECK (show_result IN ('score', 'score_and_answers', 'none')),
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lms_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assessment_id INTEGER NOT NULL REFERENCES lms_assessments(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'single'
    CHECK (kind IN ('single', 'truefalse')),
  prompt TEXT NOT NULL,
  options_json TEXT,                -- choices for 'single'
  correct_json TEXT NOT NULL,       -- answer key; never sent to the browser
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
  extra_attempt_granted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS lms_answers (
  attempt_id INTEGER NOT NULL REFERENCES lms_attempts(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES lms_questions(id) ON DELETE CASCADE,
  response_json TEXT,
  correct INTEGER,
  awarded_points INTEGER,
  PRIMARY KEY (attempt_id, question_id)
);
```

Notes:
- `delivery` is `self_paced` (lessons only), `live` (live classes with materials) or `hybrid` (lessons plus live classes). Most courses will be hybrid. The builder shows this label but the content decides what learners see.
- `enrolments.course_slug` stays the course link. One enrolment per learner per course, as now. `group_id` links the class group.
- A lesson of kind `live` points to a `webinar_sessions` row through `session_id`. It opens the existing join flow with the same account. A recording, when the owner has one, is a normal link or video lesson added after the class, not self-hosted video.
- A lesson of kind `file` stores an R2 key under `lms/{course_slug}/...`. Keep files small; check the Worker static-asset and R2 limits before upload.
- Do not copy content into both `materials` and `lms_lessons`. Import current materials as `file` lessons once, then retire `materials`.
- Migrate `topic_progress` rows to `lms_progress` where the old topic maps to a lesson. Reset the rest once, as done before for Certificate in Computer Application.
- Keep migrations additive and idempotent where possible; back up D1 before remote run.

### Phase 3.3 — Course player (learner side)

**Built 28 December 2026, committed, pushed and deployed 29 December 2026** (worker version `8904b7ac-4b1e-4213-a039-42bd713aec2c`; checks passed). Owner choices: pilot course is Certificate in Computer Application; lesson access rule starts as **enrolled only** (active or completed enrolment); old test enrolments were left as they are. No new migration was needed; this phase reads the tables from 3.2. Files: `functions/lib/lms.js`, `functions/lib/lms-player.js`, `functions/api/portal/lms-page.js`, `lms-progress.js`, `lms-home.js`, `assets/js/lms-player.js`, plus updates to `worker.js`, `files.js`, `portal-dashboard.js`, `tools/build.mjs`, `styles.css` and `tests/lms-player.test.mjs`. Next: Phase 3.4 (staff course builder).

**Goal.** A signed-in learner can open an enrolled course, read lessons, mark lessons done, see a live class linked to the course, and resume where they stopped. Staff build content later in 3.4, so 3.3 shows real data as soon as rows exist.

**What the learner sees**
- `/portal/` becomes **My home**: My courses (progress bar and Continue button), next live class, My webinars, fee status. The existing account header, ID card and webinars list stay.
- `/portal/courses/{slug}/`: course header from `data/courses.json` plus LMS state; delivery label (self-paced, live or hybrid); progress bar with `done / total`; modules and lessons in order; a **Live classes** block for linked sessions; **Quizzes and exams** and **Certificate** blocks say “Nothing yet” until those phases ship. A link back to My home.
- `/portal/courses/{slug}/lessons/{id}/`: one lesson page with lesson title, body text (paragraphs and lists only, escaped), resource link or file, Previous, **Mark done** / **Mark not done**, Next. After mark done with JS, the button state and progress update in place and move to the next lesson; without JS the form posts and redirects.
- A **live** lesson shows date and time, **Join class** while the room is open (same join gate and account as now), **Add to calendar**, and a plain “This class has ended” note after it. A staff recap link later appears as body text or a resource link.
- Resume: the course page shows **Continue** for the first published lesson not done. If `lms_courses.sequential = 1`, a lesson stays locked until the earlier published lesson is done; live lessons count as done after the session ends.
- Text is short. Mobile first at 360 px. Tap targets 44 px. Keyboard focus visible.

**Access rule (one server check, used by every read and write)**
1. Signed out: redirect to `/portal/login/?next=<path>`.
2. Account must be `active`.
3. The learner must have an `enrolments` row for the course, joined through `students.account_id = account.id`, with status `active` or `completed`. Withdrawn or missing: show a plain “You are not enrolled in this course” page with a link to `/courses/`; return 404 for unknown slug, 403 for not enrolled.
4. Course must be `published`. Module and lesson must be `published`. Hidden rows return 404.
5. Fee rule stays **enrolled only**. Phase 3.8 handles fees before enrolment, so this check does not change.
6. `group_id` on the enrolment is shown on the course page as the class group name when set.

**Routes and APIs**
- Worker renders the two new page types as HTML (already covered by `run_worker_first` for `/portal/*`), using the same head, nav, CSS and footer as the portal. These pages are `noindex` and stay out of the sitemap. Signed-in responses send `Cache-Control: private, no-store`.
- `GET /api/portal/lms/home`: JSON for `/portal/` (My courses list, progress, next live class, fee status). The static `/portal/` page stays JS-enhanced like today.
- `POST /portal/courses/{slug}/lessons/{id}/progress` (form field `done=1|0`): marks done or not done, then 303 redirect to the next lesson (or back to the same page). Works without JS. JSON reply when the request asks for JSON.
- `/api/portal/files/...` (existing R2 endpoint): keep the gate; allow an `lms/{course_slug}/...` key only when the caller can open the lesson that points to it.

**Files to add or change**
- `functions/lib/lms.js`: `canAccessCourse`, published course tree, progress counts, continue target, next live class, fee status, group name.
- `functions/lib/lms-player.js`: HTML for the course page, lesson page, not-enrolled page and progress form; all text escaped.
- `functions/api/portal/lms-home.js`; `functions/api/portal/lms-progress.js`.
- `functions/worker.js`: page routes, progress form route, signed-out redirect with `next`, API routes.
- `tools/build.mjs`: My courses markup on `/portal/`; new private route entries in `tools/check.mjs`.
- `assets/js/portal-dashboard.js`: fetch `/api/portal/lms/home`; enhance the progress form with fetch.
- `assets/css/styles.css`: course list, progress bar, lesson layout, 360 px rules.

**Data used (from 3.2)**
`lms_courses`, `lms_modules`, `lms_lessons`, `lms_progress`, `lms_groups`; existing `accounts`, `students`, `enrolments`, `webinar_sessions`, `webinar_registrations`, `payments`, `certificates`; course names and paths from `data/courses.json`.

**Tests (`tests/lms-player.test.mjs`, `tests/lms-player-api.test.mjs`)**
- Signed-out gets redirect with `next`; not enrolled gets 403 page; withdrawn enrolment blocked; inactive account blocked; hidden course/module/lesson returns 404.
- Order: modules and lessons by position; only published items count in `done / total`.
- Mark done is idempotent; unmark works; one account cannot mark another account’s progress; lesson from course A cannot be opened through course B.
- Sequential lock: locked until previous lesson is done; live lesson unlocks after the session ends.
- Home API lists only the caller’s enrolments; fee status uses real payment data; no other learner’s data leaks.
- Rendered HTML: one H1, escaped titles/body, no inline style or script, progress form has no JS dependency.

**Order of work**
1. `functions/lib/lms.js` access check and queries, with unit tests.
2. Course page and lesson page HTML, worker routes, signed-out redirect.
3. Progress form route and JSON reply; sequential lock and continue logic.
4. Live lesson block using the existing join flow and calendar link.
5. `/portal/` My courses card, home API and JS enhancement; CSS for 360 px.
6. `tools/check.mjs` private routes, full build/check/tests, hand test signed out, enrolled and not enrolled.

**Owner input needed**
- Which course is the pilot (suggest Certificate in Computer Application).
- Tuition rule for lesson access: enrolled only (start here) or paid up to a set amount.
- Link the 2 existing live enrolments to account rows if they are not linked yet.

**Out of scope for 3.3 (next phases)**
Staff course builder and uploads (3.4), scheduling a live class from the builder and adding live classes in sequence (3.5), assignments and certificate rule (3.6), quizzes and exams with timer (3.7), free and paid course enrolment (3.8), import of old `materials` and `topic_progress` (3.9).

**Done when:** a learner signs in, sees My courses, opens a published lesson, marks it done, sees progress change, cannot open a course they are not enrolled in, and the build, check and tests pass. Then hand-test at 360 px and with the keyboard.

### Phase 3.4 — Staff course builder and class management

**Built 29 December 2026, committed, pushed and deployed 29 December 2026** (worker version `250520d2-8df2-4274-8e0a-8ed3550f9080`; migration 035 applied to live D1 after backup `backups/2026-12-29-before-035.sql`; checks passed). Files: `db/migrations/035-lms-builder.sql` (adds `lms_courses.summary`), `functions/lib/lms-staff.js`, `functions/api/staff/lms.js`, `functions/api/staff/lms-preview.js`, `assets/js/staff-lms.js`, plus updates to `functions/lib/lms.js` (publish gate needs a published lesson), `functions/lib/lms-player.js` (preview mode), `functions/api/portal/upload.js` (`purpose=lms` under `lms/<course>/…`), `functions/worker.js` (`/api/staff/lms`, `/api/staff/lms/export`, `/staff/preview/…`), `wrangler.jsonc` (`/staff/preview*` worker-first), `tools/build.mjs` (Courses tab), `assets/css/styles.css` and `tests/lms-staff.test.mjs`.

Built in this slice: a **Courses** tab on `/staff/` with subtabs **Builder**, **Classes and groups** and **Reports**. Builder sets delivery, sequential mode, certificate rule, summary and publish switch; adds, renames, reorders, publishes and deletes modules and lessons (text, video link, file upload to R2, link, live class); a live lesson can pick a scheduled class or schedule a new one in the same form. Class groups cover name, start date, schedule, instructor, mode, capacity and status, with one-action learner assignment. Live-class attendance shows online joins beside a manual present/absent mark saved into `attendance`. Reports show enrolled, active, completed, fees due, next class and groups, with CSV export. “View as learner” opens a staff preview at `/staff/preview/{slug}/` that shows only published content and never saves progress. Publish gate: the server refuses to publish a course until a published module has at least one published lesson or live class, and a published course with no published lesson is hidden from learners again.

Decisions made in this slice: the existing staff tabs stay and Courses is added beside them (the full 10-tab reorg is not done yet). Owner and instructors build courses; all signed-in staff manage groups, attendance and reports. Instructors are not limited to “own courses” yet (there is no course-owner column); owner to confirm staff scopes.

- One staff area, tabs: Dashboard, Students, Enrolments, Courses (builder), Classes, Attendance, Payments, Enquiries, Reports, Staff.
- **Course builder** for a catalogue course: set delivery (self-paced, live or hybrid), sequential mode, certificate rule, summary; add, rename, reorder and publish modules; add lessons with title, kind (text, video link, file, link, live class), body text (plain paragraphs and lists, no raw HTML), resource link or upload, order, published switch. “View as learner” preview.
- A **live** lesson is created by picking a scheduled live class or scheduling a new one in the same form. No separate list of webinars to add by hand.
- **Quizzes and exams** are built in a tab inside the course builder (see Phase 3.7).
- Course publish switch. Nothing shows to learners until a module and at least one lesson or live class are published.
- Class groups: name, start date, schedule text, instructor, mode, capacity. Assign learners to a group in one action.
- Attendance: reuse existing `attendance`. Live webinar attendance stays in `webinar_attendance` and shows beside it. Staff can mark attendance by hand for a live lesson.
- Reports: one screen per course — enrolled, active, completed, quiz/exam pass rate, fees due, next class. CSV export reuses the existing export helper.

### Phase 3.5 — Hybrid live classes on the same account

**Built and deployed 29 December 2026** (commit `95bf483`; worker version `b48aca84-8bb7-4b9d-a54a-ba853f992e62`; migration `036-lms-live-classes.sql` applied to live D1 after backup `backups/2026-12-29-before-036.sql`; checks passed). Migration `db/migrations/036-lms-live-classes.sql` adds `lms_course_sessions` for extra classes. Files: `functions/lib/lms.js` (`getCourseLiveClasses`, `getLiveSessionAccess`, `getLmsLiveList`, `getClassCalendarSession`), `functions/lib/lms-live-html.js` (new: room pages, `/portal/live/`, room CSP), `functions/api/portal/lms-live.js` (new: join + state poll), `functions/api/portal/lms-live-page.js` (new: room page + live list), `functions/api/staff/lms-live-page.js` (new: staff host room), `functions/lib/lms-staff.js` + `functions/api/staff/lms.js` (schedule-class, update-class, cancel-class, host-class, end-class; extra classes in groups view, attendance and report), `functions/lib/lms-player.js` (live-class block, room-page layout, preview hides Join), `functions/api/staff/lms-preview.js`, `functions/api/portal/lms-page.js`, `functions/lib/webinar.js` + `functions/api/webinar/calendar.ics.js` (class calendar mode), `functions/worker.js`, `wrangler.jsonc` (`/staff/live*` worker-first), `assets/js/lms-live.js` (new: room loader/poll), `assets/js/staff-lms.js`, `assets/js/portal-dashboard.js`, `tools/build.mjs`, `assets/css/styles.css`, `tests/lms-live.test.mjs` (new) and updates to `tests/lms-schema.test.mjs`, `tests/lms-player.test.mjs`. Checks: build, link check and all tests pass.

Note: staff start and end a course class from `/staff/live/{sessionId}/` (owner or instructor only). The public webinar host route `/api/instructor/class/start` still requires the configured host email and was not changed.

**Why this phase.** Phase 3.4 can already link a live lesson to a `webinar_sessions` row and create one from the lesson form. But the learner **Join class** button goes to the public `/webinar/join/` page. That page looks up the one public webinar (`currentWebinarSession`) and demands a public webinar booking. It does not know which course class the learner clicked. There is also no way to add an extra live class that is not a lesson, no learner list of all live classes, and calendar files still tell people to verify an email on the webinar page. This phase closes those gaps.

**Goal.** A learner opens one enrolled course, sees its live classes with real date, time and Join, joins with the same signed-in account (no webinar booking, no second sign-in), and staff can schedule, start, cancel and mark attendance for each class from one place. Courses stay self-paced, live or hybrid in the same builder.

**Staff side**
- In `/staff/` → **Courses** → **Classes and groups**, add a **Live classes** list for the picked course. It shows every live lesson class and every extra class with date, group (if any), state (scheduled, live, ended, cancelled) and actions: reschedule, cancel, start class (owner or instructor), join as host.
- Add a **Schedule a live class** form: title, date and time, duration, optional group, optional module. If a module is picked, the class becomes a published or draft `live` lesson in that module (same as the builder form today). If no module is picked, it is saved as an extra class in a new table `lms_course_sessions`. Extra classes show in the course Live classes block but are not in module order.
- Reuse `scheduleWebinarSession` for creating and rescheduling, and the existing cancel, start and host-join routes. Reschedule is refused while a class is live. Cancel keeps the row and shows “This class was cancelled” to learners.
- A class with a group set is visible only to learners whose enrolment has that `group_id`. A class with no group is visible to every learner in the course. Group is optional. A live lesson is always for the whole course at first (no group column on lessons).
- Only owner and instructors can schedule, start and cancel a live class. Front desk can view classes where their staff role allows it, but cannot change or start them.
- Limit to state in the UI: the free JaaS room is single. Only one live class can run at a time. Scheduling is refused while another class is live. If two classes are booked at the same time, the second cannot start until the first ends. Owner to confirm this is acceptable.
- Attendance: extend the 3.4 attendance screen to include extra classes. Online joins come from `webinar_attendance`; manual present/absent marks stay in `attendance`. No automatic mark as done on join.

**Learner side**
- **Course page** Live classes block lists published live lessons and extra classes for this learner's group, upcoming first, then past. Each row shows date, time, state and **Join class** while live, **Add to calendar** while scheduled, or “This class has ended”. A live lesson can carry a short recap text or link in its body (no video hosting here).
- **Lesson page** for a live lesson: Join class opens the new course room page, not `/webinar/join/`. If sequential mode locks the lesson, the Join button is hidden and the page keeps the existing locked note.
- **New room page** `/portal/courses/{slug}/live/{sessionId}/`: signed-out visitors redirect to `/portal/login/?next=…`; not-enrolled visitors get the plain message page; a session that does not belong to the course returns 404. While scheduled, the page shows date, time and “The room opens when the class starts” and checks again every 20 s. When live, it loads the Jitsi room with the account name and shows the room. When ended or cancelled, it says so. The page works without JavaScript for the date, state and a plain refresh link; the room itself needs the Jitsi script, same as the webinar join page today.
- **My home** `/portal/`: the existing next live class block gets a **Join class** button when the selected class is live, and links to the course room page or lesson page otherwise. Keep the calendar link.
- **New page** `/portal/live/`: “Live classes” — upcoming and past classes across all enrolled courses, with Join and Add to calendar. Link it from My home and the course page. This is the start of the learner Live classes menu; the full sidebar comes later.
- **Sequential mode:** a live lesson is done after its session ends, as today. A locked live lesson cannot be joined. An extra class does not block the lesson order and does not count in `done / total`.

**One join check, shared by page, poll and token**
1. Signed in, account `active`.
2. Enrolment for the course is `active` or `completed`.
3. Course is published and has published content.
4. The session belongs to this course: a published live lesson in a published module, or a published `lms_course_sessions` row whose group is empty or equals the learner's `group_id`.
5. For a live lesson, the lesson is not locked by sequential mode, and `lessons.published` and the module are published.
6. Session is not cancelled and is `live` for a token request; scheduled, ended and cancelled return plain state, not a token.
7. No public webinar booking or payment is required. Course access follows enrolment, the same rule as lessons. Phase 3.8 adds free and paid course pricing before enrolment; it does not add a fee gate inside the course. The public webinar flow and its paid seats are untouched.
8. On a successful join: ensure the account has a `webinar_registrations` row (`ensureAccountWebinarRegistration`), mint a JaaS participant token, and record the join in `webinar_attendance` for this session against that registration. Rate limit joins by hashed IP like `/api/webinar/join` (120/day).

**Routes and APIs**
- `POST /api/portal/lms/join` body `{ session_id }`: returns `{ ok, status, token, domain, room, name, title }` or a plain state (`scheduled`, `ended`, `cancelled`) or a clear error. Same-origin check and rate limit.
- `GET /api/portal/lms/live?session={id}`: signed-in state poll for the room page (state, title, when, join page URL). No personal data.
- `GET /portal/live/` and `/portal/courses/{slug}/live/{sessionId}/`: worker-rendered pages, `noindex`, `private, no-store`, covered by `run_worker_first` for `/portal/*`.
- Staff API: extend `/api/staff/lms` with `schedule-class`, `update-class`, `cancel-class`, `host-class` and `end-class`. All five are owner/instructor only and write an audit row.
- Calendar: add an optional class mode to `buildWebinarIcs` and `/api/webinar/calendar.ics` (for example `?id={sessionId}&class=1&slug={slug}`) so the description points to the course room page, not the public webinar email check. Public sessions keep the current text.
- `/api/webinar/join` and the public `/webinar/` page do not change. Staff start and end routes stay as they are.

**Migration 036** (`db/migrations/036-lms-live-classes.sql`, also in `db/schema.sql`; additive, back up D1 before remote run)

```sql
CREATE TABLE IF NOT EXISTS lms_course_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_slug TEXT NOT NULL,
  session_id INTEGER NOT NULL UNIQUE REFERENCES webinar_sessions(id) ON DELETE CASCADE,
  group_id INTEGER REFERENCES lms_groups(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_lms_course_sessions_course ON lms_course_sessions(course_slug);
CREATE INDEX IF NOT EXISTS idx_lms_course_sessions_group ON lms_course_sessions(group_id);
```

**Files to add or change**
- `db/migrations/036-lms-live-classes.sql`, `db/schema.sql`, `tests/lms-schema.test.mjs`.
- `functions/lib/lms.js`: `getCourseLiveClasses`, `canAccessLiveSession`, `getNextLiveClass` using both lesson and extra classes, calendar URL with class mode.
- `functions/lib/lms-player.js`: join button URLs, room page, `/portal/live/` page, group filtering in the course Live classes block.
- `functions/api/portal/lms-live.js` (join + state poll), `functions/api/portal/lms-live-page.js` (room page and `/portal/live/`), `functions/api/staff/lms-live-page.js` (staff host room `/staff/live/{sessionId}/`), `functions/lib/lms-live-html.js` (room and list HTML, room CSP).
- `functions/lib/lms-staff.js`, `functions/api/staff/lms.js`: schedule, update, cancel class; list extra classes; attendance for extra classes.
- `functions/lib/webinar.js`: optional join URL and note in `buildWebinarIcs`; `functions/api/webinar/calendar.ics.js`: class mode.
- `functions/worker.js`: new page and API routes.
- `assets/js/staff-lms.js`: Live classes list and schedule form in Classes and groups.
- `assets/js/lms-live.js` (new, small): room page loader and state poll, reusing the Jitsi embed pattern from `webinar-join.js`; no duplication of the public page logic.
- `assets/css/styles.css`: live class list, room page, `/portal/live/` at 360 px.
- `tools/build.mjs`: link to `/portal/live/` on `/portal/`; asset hashing; `tools/check.mjs` private routes if needed.
- `tests/lms-live.test.mjs`: new tests.

**Tests (`tests/lms-live.test.mjs`)**
- Join gate: signed out 401; not enrolled 403; withdrawn or inactive blocked; unpublished course, module, lesson or extra class hidden; session from course A cannot be joined through course B; locked live lesson refused; cancelled, ended and scheduled sessions return state without a token.
- Group rule: extra class with a group is visible only to learners in that group; no group means whole course.
- Join success records one `webinar_attendance` row per account and session (idempotent), uses the account name and email, and needs no webinar booking or payment.
- Extra class does not count in progress or block sequential order.
- Staff schedule from no module creates `lms_course_sessions`; from a module creates a live lesson; reschedule refused while live; cancel makes learners see “cancelled”.
- Calendar class mode contains the course room page URL; public mode unchanged.
- Rendered HTML: one H1, no inline script or style, escaped titles, room page redirect keeps `next`, `/portal/live/` lists only the caller's courses.
- Existing public webinar join tests stay green.

**Order of work**
1. Migration 036 + schema parity test.
2. Join access check and `getCourseLiveClasses` in `functions/lib/lms.js`, with unit tests.
3. Staff schedule/update/cancel endpoints and Live classes list in the Classes and groups subtab.
4. Room page, join API, state poll and `lms-live.js`; join button on lesson page and course Live classes block.
5. `/portal/live/` page, My home join button, class calendar mode.
6. Attendance for extra classes; CSS for 360 px; full build, check and tests; hand test signed out, enrolled, not enrolled and group mismatch.

**Owner decisions (29 December 2026)**
- Live classes are optional in any course: staff can add them or not. A course can be lessons only.
- Live attendance is **not** required for a certificate. Attendance is still recorded and shown for reports, but it does not block a certificate. Phase 3.6 certificate rules will not require it unless the owner changes this decision.
- Class group is optional. Every live class can be for the whole course or for one group.
- Only the owner and instructors schedule, start and cancel live classes. Front desk cannot. The server checks the role on every class action.
- Working limit (not a preference): the free JaaS room is single and allows 25 monthly active users. Only one class can run at a time. Scheduling is refused while a class is live, and a second class with the same time waits until the first ends. Mention this in the staff UI.

**Out of scope for 3.5 (next phases)**
Assignments and certificate rule enforcement (3.6), quizzes and exams (3.7), free and paid course enrolment (3.8), import of old materials (3.9), recording or livestreaming (owner decision, paid 8x8 features), automatic reminder emails (decided not to build), full learner sidebar (later).

**Done when:** staff schedule a live class from the Classes tab (with or without a module); an enrolled learner sees it on the course page and `/portal/live/`, joins with their signed-in account while live, and the join appears in `webinar_attendance` beside manual attendance; a not-enrolled learner or a locked lesson cannot join; public `/webinar/` still works; build, check and tests pass; hand test at 360 px and with the keyboard.

### Phase 3.6 — Progress, assignments and certificates

**Built and deployed 29 December 2026** (commit `98c7916`; worker version `e3088b68-c91b-4154-a7ba-f9c8438b3b48`; migration `037-lms-project-certificates.sql` applied to live D1 after backup `backups/2026-12-29-before-037.sql`; checks passed). Migration `db/migrations/037-lms-project-certificates.sql` adds the project and rule fields to `lms_courses`. Defaults used because the owner said to use what is applicable to the LMS: one final project per course; owner and instructors review projects; owner and front desk issue certificates when the rule is met; late projects are accepted with a due-date note; lessons and final project are required by default, fees are optional per course, and the exam check stays reserved for Phase 3.7. Build, check and tests pass (321 tests); the browser and keyboard hand test is not done yet.

**Why this phase.** Lesson progress works (`lms_progress`, live lessons done after the class ends). A learner can submit one capstone project on `/portal/` through `/api/portal/submit-project`, stored in `project_submissions` (one row per enrolment). Staff review it in the admin **Projects** tab. Staff issue a certificate with the **Graduate** action in `admin.js`: it marks the enrolment completed and inserts a row in `certificates` with `code = enrolment_id`, which `/verify/` already checks. But the course page still says **Nothing yet** for both assignments and certificates. The builder’s certificate rule is free text only and is not enforced. This phase connects the pieces and keeps the existing code and `/verify/` format.

**Goal.** Staff set the final project (title, instructions, due date, visibility) and the certificate rule for a course. A learner sees the project and certificate checklist on the course page, submits the project with the existing form (link or file), and sees staff feedback. Staff review the project and issue a certificate only when the rule is met. The existing certificate code and `/verify/` page stay the same. No PDF generator.

**Decisions already fixed by the owner**
- Live attendance is **not** required for a certificate. Attendance is still recorded for reports. No live-attendance checkbox.
- Class group is optional and does not affect the certificate rule.
- Live classes and extra classes are optional; extra classes do not count in lesson progress.

**Scope choice: one final project per course first.** `project_submissions` allows one row per enrolment, and the site already calls this the capstone/final project. This phase sets the project task on the course, reuses the existing submission form and `project_submissions`, and adds staff review feedback beside it. Multiple assignments per course are **not** built first (see Owner input).

**Migration 037** (`db/migrations/037-lms-project-certificates.sql`, also in `db/schema.sql`; additive; back up D1 before remote run). `lms_courses.certificate_rule` stays as the plain note shown to learners.

```sql
ALTER TABLE lms_courses ADD COLUMN project_title TEXT;
ALTER TABLE lms_courses ADD COLUMN project_instructions TEXT;
ALTER TABLE lms_courses ADD COLUMN project_due_date TEXT;
ALTER TABLE lms_courses ADD COLUMN project_published INTEGER NOT NULL DEFAULT 0;
ALTER TABLE lms_courses ADD COLUMN require_lessons INTEGER NOT NULL DEFAULT 1;
ALTER TABLE lms_courses ADD COLUMN require_project INTEGER NOT NULL DEFAULT 0;
ALTER TABLE lms_courses ADD COLUMN require_exam INTEGER NOT NULL DEFAULT 0;
ALTER TABLE lms_courses ADD COLUMN require_fees INTEGER NOT NULL DEFAULT 0;
```

Notes:
- `require_exam` is stored now for Phase 3.7 and stays `0`. The staff form hides the checkbox until exams ship and the server refuses `require_exam = 1` before then, so it cannot block a certificate by mistake.
- `require_project = 1` needs a project title; the server refuses to save otherwise.
- No new submission table: the project task lives on `lms_courses`, the learner submission stays in `project_submissions`.

**Certificate rule check (one server function, used by the page, report and issue action)**
`functions/lib/lms-certificates.js` returns `{ eligible, checks: [{ key, label, required, ok, detail }], missing: [] }` for one enrolment:
1. **Lessons done** (`require_lessons`): every published lesson in a published module is complete. Live lessons count as done after the session ends. Extra classes and locked/hidden lessons do not count. Same rule as the course progress bar.
2. **Final project approved** (`require_project`): a `project_submissions` row for this enrolment has `status = 'approved'`. Submitted or needs-work is not enough. Re-submission resets it to `pending` (existing form already does this).
3. **Fees paid in full** (`require_fees`): the existing ledger balance is zero (same calculation as `getFeeStatus`; no fee on record counts as paid).
4. **Exam passed** (`require_exam`): not enforced until Phase 3.7; refused while `0`.
- Live attendance is never a requirement.
- All required checks must be true. There is no staff override in the first build; staff can change the rule or record a payment instead.
- Issuing a certificate uses the existing code format (`code = enrolment_id`), sets `enrolments.status = 'completed'`, inserts or reuses the `certificates` row (idempotent, same as `graduate`), marks the student completed when no course is still open, and writes an audit row.
- The existing `Graduate` action in `admin.js` calls the same check when the course has an LMS rule row and is published. If the rule is not met, it refuses with the list of missing items. Old courses with no LMS rule keep today’s behaviour.

**Staff side**
- In `/staff/` → **Courses** → **Builder** (course settings), add **Final project**: title, instructions (plain text), due date (optional date), and a **Show project to learners** switch. Add **Certificate rule** checkboxes: *All lessons done* (default on), *Final project approved*, *Fees paid in full*, and a disabled note that the exam check arrives in Phase 3.7. Keep the existing certificate note text (shown to learners as the rule wording).
- In **Courses** → **Reports**, add a **Certificate readiness** table for the course: learner, lessons done/total, project status, fees, result (Ready / Not yet + missing items), certificate code if issued, and an **Issue certificate** button when ready. Also add a **Project review** list for this course: learner, project title, link/file, submitted date, current status, short feedback box, **Approve** and **Needs work** buttons. Both are plain forms enhanced by JS.
- Who may do what (suggested, owner to confirm): owner and instructors review the project; owner and front desk issue a certificate when the server check passes. Instructors cannot issue; desk cannot approve a project.
- Reviewing and issuing are audited (`lms-review-project`, `lms-issue-certificate`). The existing admin **Projects** tab and `review-project` action keep working; both paths update the same `project_submissions` row.
- A late project is not blocked. The course page shows “Due date passed” and the form still accepts a submission. No automatic reminder or nudge email (decided not to build).

**Learner side**
- **Course page** gets a **Final project** block: project title, instructions (plain paragraphs and lists, escaped), due date, current status (not submitted, submitted, approved, needs work), and staff feedback when present. A link opens `/portal/?course={slug}#project-submission-wrap` to submit or re-submit with the existing link or file form. If the project is hidden or not set, the block says so quietly.
- **Course page** **Certificate** block replaces “Nothing yet”: the rule note, a plain checklist with tick or plain text for each requirement (for example “Lessons: 6 of 8 done — not yet”, “Final project: approved”), and either the issued certificate code with a link to `/verify/?code=…` or a plain “Not ready yet” message. All server-rendered, so it works without JavaScript.
- **My home** `/portal/`: the existing certificate links stay. The existing capstone form preselects the course from `?course=` when the learner comes from a course page.
- Submission stays as today: link or uploaded file (R2 through the existing upload route and `/api/portal/files/…`). No change to file size or upload limits.
- Live classes stay optional and do not affect readiness.

**Routes and APIs**
- No new public page. The course page renders the project and certificate blocks from existing routes.
- `/api/portal/submit-project`: unchanged input and table; reuse. Only update `/portal/` JS to preselect `?course=` where the form exists.
- Staff API (`/api/staff/lms`): extend `save-course` for project fields and rule flags; add `review-project` (owner or instructor) and `issue-certificate` (owner or desk) actions. Audited.
- `admin.js` `graduate` action calls the shared eligibility check for LMS courses.
- `/api/verify` and `/verify/` do not change.
- Optional small API: report includes `certificates` readiness rows and `projects` pending rows for the picked course.

**Files to add or change**
- `db/migrations/037-lms-project-certificates.sql`, `db/schema.sql`, `tests/lms-schema.test.mjs`.
- `functions/lib/lms-certificates.js` (new): eligibility check, project status helper, issue certificate (shared by staff LMS and `admin.js` graduate).
- `functions/lib/lms.js`: project and certificate data for the learner course page; fee helper reuse; no change to live-class rules.
- `functions/lib/lms-player.js`: Final project block, Certificate checklist block.
- `functions/lib/lms-staff.js`: project fields in course settings, rule flags, project review, certificate readiness in report, issue certificate; audit actions.
- `functions/api/staff/lms.js`: new `review-project` and `issue-certificate` actions; role checks (review: owner/instructor; issue: owner/desk).
- `functions/api/portal/admin.js`: `graduate` uses the shared rule check for LMS courses.
- `functions/api/portal/submit-project.js`: no change unless a small validation update is needed.
- `assets/js/staff-lms.js`, `assets/js/portal-dashboard.js`, `tools/build.mjs`: builder fields, report readiness and review UI, course preselect on `/portal/`.
- `assets/css/styles.css`: checklist, project block, readiness table at 360 px.
- `tests/lms-certificates.test.mjs` (new): eligibility, review, issue, course page and graduate gate.

**Tests (`tests/lms-certificates.test.mjs`)**
- Eligibility: lessons incomplete → not eligible with count; all published lessons done (live ended counts; extra class does not) → lessons pass; hidden lesson does not count.
- Project: no row, pending and needs-work are not eligible; approved is; re-submission resets to pending; feedback shows on the course page escaped.
- Fees: balance due blocks when required; paid in full passes; no fee counts as paid; rule off ignores balance.
- Rule flags: `require_project` without a project title is refused on save; `require_exam = 1` refused before Phase 3.7; changing rule changes eligibility.
- Issue: owner and desk can issue when eligible; instructor and anonymous cannot; not-eligible issue returns 400 with missing list and writes no certificate; issuing twice returns the same code; enrolment becomes completed; audit row written.
- Existing `graduate` action is blocked for an LMS course with a missing rule item, and still works for legacy courses without an LMS rule.
- Project review: owner and instructor can approve or mark needs work with feedback; desk cannot; other course’s submission cannot be reviewed; audit row written.
- Course page: Final project and Certificate blocks render with one H1, escaped text, no inline script or style, and work without JS; My home preselect does not leak another learner’s course.
- `/verify/` still returns the issued code (existing tests stay green).

**Order of work**
1. Migration 037 + schema parity test.
2. `functions/lib/lms-certificates.js` eligibility, project helper and issue function, with unit tests.
3. Staff builder fields and rule flags; extend `save-course` and report data.
4. Staff review project and issue certificate actions + role checks; wire `admin.js` graduate to the shared check.
5. Learner course page Final project and Certificate blocks; `/portal/` course preselect.
6. Staff UI in Courses (Builder fields, Reports readiness and review), CSS at 360 px.
7. Full build, check and tests; hand test learner, staff, and `/verify/`.

**Owner input needed (defaults are live in the builder now; say if you want a change)**
- Confirm the certificate rule per course. Current defaults: *All lessons done* and *Final project approved* are required; *Fees paid in full* is optional per course; *Exam passed* arrives in Phase 3.7. Owner can tick each course differently in the builder.
- Is one final project per course enough at first, or do you need several assignments with separate due dates and feedback? Suggest one now, more later if needed.
- Who reviews the project and who issues the certificate? Suggest owner and instructors review; owner and front desk issue when the rule is met. Instructors cannot issue; front desk cannot approve.
- Should a late project be accepted with a “Due date passed” note (suggested), or blocked after the due date?
- Confirm the short rule text learners see on the course page (for example “All lessons done and final project approved”).

**Out of scope for 3.6 (next phases)**
Quizzes and exams (3.7; `require_exam` is reserved), free and paid course enrolment (3.8), import of old `materials` and `topic_progress` (3.9), multiple assignments/rubrics/gradebook, PDF certificates, automatic certificate issue or email, automatic reminders, plagiarism checks, camera proctoring.

**Done when:** staff set a project and rule in the builder; a learner sees the project and checklist on the course page, submits a link or file, sees feedback; staff approve or return it; the report shows who is ready; staff issue a certificate only when the rule is met; the code checks at `/verify/`; the old admin Graduate flow is gated for LMS courses; build, check and tests pass; hand test at 360 px and with the keyboard.

### Phase 3.6b — Modern LMS dashboard, profile and data cleanup (built 29 December 2026)

**Built 29 December 2026.** Learner account pages use the sidebar shell. See the checklist in §11. The staff shell is Phase 3.6c, next.

**Goal.** Replace the old student portal page with one modern LMS account area. Use a sidebar and tabs on desktop, a top bar and drawer or stacked links on mobile, and real profile settings. Show only LMS data. Remove old portal features, old endpoints and unused data. Then Phase 3.7 adds quizzes and exams to the same shell.

**Current state.** `/portal/` is a 2,100-line legacy page built by `tools/build.mjs` and `assets/js/portal-dashboard.js`. It mixes fees and statements, a virtual ID card, lab attendance, materials, the old syllabus and software toolkit, topic ticks, webinars, the old capstone form and password change, plus a small My courses card from Phase 3.3. Course pages and `/portal/live/` use a different layout with no sidebar. A learner sees three different looks today.

#### New learner account area

- **One shell** for `/portal/` and its pages: brand and sidebar on desktop; top bar with menu button and drawer on mobile. Links work without JavaScript. A small script adds the drawer and tab behaviour.
- **Sidebar menu:** Home, My courses, Live classes, Quizzes and exams (empty state until Phase 3.7), Certificates, Profile. Sign out sits at the bottom of the sidebar and in the profile menu.
- **Real URLs, tabbed feel:** each menu item is a real page or tab (`/portal/`, `/portal/courses/`, `/portal/live/`, `/portal/quizzes/`, `/portal/certificates/`, `/portal/profile/`). The active item is marked. On profile, tabs: **Profile details**, **Password**, **Sign-in and access**. On a course page, tabs: **Overview**, **Lessons**, **Live classes**, **Final project**, **Certificate** (Quizzes tab added in 3.7). Tabs are plain links and sections first; JavaScript upgrades them to accessible tabs with `role="tab"` and `?tab=` in the URL.
- **Home:** greeting, Continue learning card, course cards with progress, next live class, certificate status. No fee statement, ID card, attendance, software, topics or My webinars.
- **My courses:** every active or completed enrolment with progress, delivery, group and certificate state. Continue opens the next lesson.
- **Live classes:** reuses `/portal/live/` with the new shell.
- **Quizzes and exams:** placeholder page until 3.7, ready to list quizzes and exams later.
- **Certificates:** issued certificates with verify code, plus readiness for open courses.
- **Profile:** name and phone editable (updates `accounts` and the linked `students` row together, with unique-phone handling); password change reuses `/api/portal/change-password`; email change uses a confirmation code sent to the new address (or is read-only until that flow is approved); sign out; initials avatar only, no photo upload; account status and linked student ID. No personal data in logs.
- **Project submission:** move the existing form from `/portal/?course={slug}#project-submission-wrap` into the course page **Final project** tab. Reuse `/api/portal/submit-project` and R2 uploads. Old links redirect or update to the course page. The learner no longer needs the legacy dashboard to submit a project.
- **Course page and lesson page** use the same account shell (sidebar + top bar) so moving between dashboard and lessons feels like one LMS. Staff preview keeps the staff layout.
- **Server-rendered:** Worker renders the account pages with the existing `layout` and strict CSP. Remove `assets/js/portal-dashboard.js`, the old `/portal/` markup and its old CSS once the new pages pass checks. Each page stays under the HTML, CSS and JS budgets.

#### Data and features to remove

Remove from the learner dashboard and old portal code:

- Fee breakdown, statement modal, online balance payment button and payment history (keep fee balance and staff payment tools only if confirmed).
- Virtual student ID card and ID badge.
- Lab attendance modal, sparkline and streak.
- Old materials list and `/api/portal/materials` (the LMS uses `lms_lessons` files and links).
- Old learning path picker, software toolkit and flat course topics checklist (`topic_progress`) (the LMS uses modules, lessons and `lms_progress`).
- My webinars list on the LMS dashboard. Public `/webinar/` pages and their tables stay.
- Old capstone status block in the dashboard (replaced by the course page Final project tab).
- Old password card inside the dashboard (replaced by Profile → Password).

Old endpoints and auth to retire after no references remain:

- `/api/portal/me` (replace with small dashboard/profile APIs).
- `/api/portal/materials` and `/api/portal/topic-progress`.
- `/api/portal/pay-balance` only if online balance payment is dropped (confirm).
- Legacy `portal_sessions` sign-in branch after current sessions expire or are revoked. Keep `/portal/activate/` redirecting to sign-in.
- Keep `/api/portal/submit-project`, `/api/portal/upload` (project files and LMS files) and `/api/portal/files/…`.

#### Database cleanup

Do code removal first. Then take a D1 backup and apply one reviewed migration for schema drops. Do not drop tables still used by live features.

**Keep (still used):** `leads`, `usage`, `events`, `certificates`, `payments`, `ledger_entries`, `auth_attempts`, `payment_alerts`, `admin_audit`, `counters`, `staff`, `staff_invites`, `accounts`, `account_sessions`, `account_tokens`, `students`, `enrolments`, `auth_tokens`, `portal_admin_sessions` (staff sign-in still uses it), `attendance` (staff marking and reports), `project_submissions`, `webinar_*` (public webinars and LMS live classes), `relay_usage`, `app_settings`, `verified_emails`, `email_verification_tokens`, `class_status`, `class_attendance`, and all `lms_*` tables.

**Retire after code removal (planned migration 038):**

- `materials`: import any wanted row into `lms_lessons` first (Phase 3.9); current rows are 2.
- `topic_progress`: migrate any real tick to `lms_progress` or reset after owner confirms; current row count is 1 (test student).
- `portal_sessions`: drop only after the legacy session branch is gone and current sessions are revoked or expired; current row count is 4 (test student).
- Any other table must pass a full code search for references and an owner check before it is added to the drop list. Never drop `webinar_*`, payments, attendance or staff sessions in this phase.

#### Dummy and demo data in live D1 (snapshot 29 December 2026)

Delete only after owner confirms. Take `backups/2026-12-29-before-cleanup.sql` first. Put the reviewed SQL in `db/maintenance/` (not an auto-applied migration). Delete child rows before parent rows. Do not log names, emails or phone numbers.

| Area | Live count | Candidate demo or test rows | Action needed |
|---|---|---|---|
| Accounts and students | 1 account, 1 student | `Test student` (`chukwumaemodi1@gmail.com`), student `OCA-2026-001` | Confirm it is test data, even though it uses the owner email. |
| Enrolments | 2 | `OCA-2026-001-AIE`, `OCA-2026-001-CER` (both belong to Test student) | Delete with the test student. |
| Payments and ledger | 8 payments, 4 ledger rows | 2 payments and 4 ledger rows for Test student; 6 payments with no student (3 pending, 3 desk rows from 29 Nov) | Confirm the 6 unlinked rows are test data. |
| Leads | 6 | IDs 1 `Route Test`, 2 `Resend Test`, 4 `Test Student` (`test@example.com`), 5 and 6 `Chukwuma Okoye` (`student@example.com`); ID 8 `its chukwuma` uses the owner email | Delete 1, 2, 4, 5, 6; confirm ID 8. |
| Portal sessions and topic ticks | 4 sessions, 1 topic tick | Both belong to Test student | Delete with the test student. |
| Webinars | 18 sessions, 6 registrations, 14 bookings, 3 payments, 9 attendance | Test identity `ocatestemail@gmail.com` / `OcaTestEmail`; several generic or repeated sessions (for example IDs 2–4 `OCATECH live webinar`, repeated titles) | Delete the test identity and its bookings, attendance and payments. Ask the owner for a list of demo sessions before deleting any session. Keep real attendee records (`aniwve@gmail.com`, `chinazaekeh150@gmail.com`, `aikreative9@gmail.com`, `ifennaprecious910@gmail.com`) unless the owner says otherwise. |
| LMS content | 1 course, 1 module, 1 lesson | Module `weeek 1: introduction` (typo) and lesson `what is computer` in Certificate in Computer Application | Confirm: keep and fix the typo, or clear the draft. |
| Old materials | 2 rows | One YouTube link, one PPTX file | Import to a lesson or delete with `materials`. |
| Staff and audit | 1 owner, 52 audit rows | Owner `OCATECH Host` is real; audit rows include test actions | Keep the owner and audit log. Delete test audit rows only if the owner asks. |

#### Implementation slices

1. **Confirm scope.** Owner answers the decisions below and confirms the demo data list.
2. **New learner shell.** Add sidebar/top bar shell, Home, My courses, Live classes, Quizzes placeholder, Certificates and Profile pages; new profile API; course page tabs; move project submission into the course page. Add tests for access, profile validation, email change, phone conflict, tab URLs and project submission.
3. **Retire legacy dashboard.** Delete old markup, `portal-dashboard.js`, old CSS and retired endpoints; add redirects; update worker routes, build and link check. Confirm no dead links and budgets hold.
4. **Schema cleanup.** Import or drop the 2 `materials` rows; add and apply migration 038 to drop retired tables; update `db/schema.sql` and schema tests.
5. **Data cleanup.** Back up D1, run the confirmed cleanup SQL, check row counts, sign in as owner and a fresh learner, and smoke-test `/portal/`, `/staff/`, `/verify/` and public webinar pages.
6. **Phase 3.7.** Add quizzes and exams inside the new shell and sidebar.

#### Files to add or change

- New: `functions/api/portal/dashboard-page.js`, `functions/api/portal/profile-page.js`, `functions/api/portal/profile.js` (profile update and email-change code), `functions/lib/lms-profile.js` (shared validation and updates), `assets/js/lms-account.js` (drawer and tabs), `tests/lms-dashboard.test.mjs`, `db/migrations/038-retire-legacy-portal.sql`, `db/maintenance/2026-12-29-cleanup-demo.sql`.
- Change: `functions/worker.js` (account page routes, profile API, redirects), `functions/lib/lms.js` (`getLmsHome` adds certificate state and profile shape; remove fee or webinar data only after decision), `functions/lib/lms-player.js` (shared account shell for course, lesson and live pages; course tabs), `functions/lib/lms-live-html.js` (shell on live list and room pages), `tools/build.mjs` (remove old `/portal/` markup and script; add links or redirects as needed), `assets/css/styles.css`, `db/schema.sql`, `tests/lms-schema.test.mjs`.
- Remove after replacement passes: `assets/js/portal-dashboard.js`, old `/portal/` dashboard markup in `tools/build.mjs`, retired `/api/portal/me.js`, `materials.js`, `topic-progress.js`, and `pay-balance.js` only if confirmed.
- Update docs: this plan, `OWNER-ACTIONS.md`, and `docs/LMS-MIGRATION-PLAN.md` §11 open tasks.

#### Decisions needed before build

1. **Demo data:** approve the cleanup table above. Is `Test student` / `its chukwuma` (owner email) test data to delete? Are the 6 unlinked payments and the repeated webinar sessions test data?
2. **Fees and payments:** keep a small fee balance on the course page and staff payment tools, or remove learner-facing fees completely? Suggested: keep staff payments and show fee balance only when the course rule requires fees; remove the old fee dashboard, statement and online pay button.
3. **Webinars:** keep public `/webinar/` pages and tables, but remove My webinars from the LMS dashboard? Suggested: yes; add a link to `/webinar/` from Profile or the footer if needed.
4. **Staff area:** add the sidebar to `/staff/` in this restructure, or do the learner area first and staff after Phase 3.7? Suggested: learner first. **Decided:** learner first. Staff shell is Phase 3.6c, next.
5. **Profile email:** allow email change by confirmation code now, or keep email read-only until later? Suggested: code flow now; name, phone and password change are in the first slice.
6. **LMS draft content and materials:** keep and fix `weeek 1: introduction` / `what is computer`, or clear them? Import the 2 old materials rows into lessons first, or drop them?

**Done when:** a signed-in learner uses one sidebar/tabbed LMS area for Home, courses, live classes, certificates and profile on phone and desktop; profile changes save and sign out works; project submission works from the course page; old portal markup, script and endpoints are gone; retired tables are dropped after a backup; confirmed demo data is deleted; checks and tests pass; hand test at 360 px, desktop and keyboard. Then start Phase 3.7.

### Phase 3.6c — Staff dashboard shell, sidebar and role menus (built 29 December 2026)

**Built 29 December 2026.** `/staff/` now uses the account shell with a sidebar, mobile drawer, page tabs and role menus. Build, check and tests pass (327 tests). Hand test in the browser is not done yet. It is not committed or deployed yet.

**Why this phase.** The learner area has a sidebar and tabs. `/staff/` still uses one long page with a row of tabs. In the owner’s screenshot, the header sits over the page heading and the stat values wrap or clip. The old Classes tab still shows the legacy materials form. Staff need one modern dashboard with a sidebar, tabs inside each page, and a menu that changes by role.

**Goal.** Use the learner account shell style on `/staff/`: sidebar on desktop, top bar with menu button and drawer on mobile, real links that work without JavaScript, the active item marked, and tabs inside each page. Role decides which menu items show. The server still checks every staff action; hiding a link is not security.

**Sidebar (first slice, built from existing panels):**

| Menu item | Content | Owner | Front desk | Instructor |
|---|---|---|---|---|
| Overview | Current stat cards: billed, collected, outstanding, active / graduated; quick links | yes | yes | yes |
| Students | Walk-in registration, student list, payments, certificates | yes | yes | no |
| Courses | Tabs: Builder, Classes and groups, Reports | yes | yes (Builder hidden) | yes |
| Attendance | Daily attendance and live class attendance | yes | yes | yes |
| Projects | Final project review | yes | yes | yes |
| Enquiries | Leads list | yes | yes | no |
| Staff | Staff invites, roles and audit log | yes | no | no |
| AI model | Free Groq model setting | yes | no | no |

- Drop the old **Classes** tab (legacy materials form). Live classes already live in Courses → Classes and groups.
- Default page by role: Overview for owner and desk, Courses for instructor.
- Split **Payments** and **Enrolments** into their own sidebar items later, only when those pages exist. Do not show empty links.
- Sign out sits at the bottom of the sidebar and in the top bar. Show the staff name and role in the top bar.

**Layout and tabs:**
- `/staff/` shell: top bar (brand, menu button on mobile, staff name and role, sign out), sidebar and main content. Do not show the public site header above the staff shell. If it stays, it must not cover the page heading.
- Overview: 4 stat cards in one grid that wraps cleanly at 360 px. Fix the header overlap and clipped or wrapped values shown in the owner’s screenshot.
- Students: tabs **Students** and **Walk-in**; keep payment actions on the student row. Add a **Payments** tab only if the payment tools are split out.
- Courses: keep **Builder**, **Classes and groups** and **Reports** as tabs, with the course picker above them.
- Staff: tabs **Staff**, **Invites** and **Audit log** if the current single view is too long.
- Tab links work without JavaScript. JavaScript adds `role="tab"`, arrow keys and `?tab=` in the URL. Existing `?tab=courses` and `?tab=live` links keep working.
- Reuse the learner shell drawer and tab script (`assets/js/lms-account.js`) or add a small shared helper. No second copy of the drawer code.
- Replace the old `admin-tabs` row with the sidebar. Keep `portal-admin.js` actions working with one visible page at a time, and update the `data-admin-tab` hooks or tests.
- 44 px tap targets, visible focus, one H1, AA contrast. Check 360 px and desktop.

**Role navigation:**
- Owner: all items.
- Front desk: Overview, Students, Courses (Builder hidden), Attendance, Projects, Enquiries.
- Instructor: Overview, Courses, Attendance, Projects. No Students, Enquiries, Staff or AI model.
- If a hidden item is opened by URL, show a plain “Not available” message or go to the role home. The server API must still refuse the action.
- Keep the current role rules until the owner confirms instructor scopes (own courses and groups) and whether desk sees payments. See Phase 3.0.

**Files to add or change:**
- `tools/build.mjs`: replace staff tab markup with shell and sidebar markup; move panels into pages; remove the old Classes/materials tab; update the heading.
- `assets/css/styles.css`: staff shell, sidebar, drawer, page tabs and metric grid fix; remove old `admin-tabs` styles after no use.
- `assets/js/portal-admin.js`: route pages instead of tabs; apply the role menu; keep existing actions; set the default page by role.
- `assets/js/lms-account.js`: shared drawer and tab helper, or a small staff variant if the markup differs.
- `functions/lib/lms-account-html.js` and learner shell CSS: reuse tokens and layout; do not duplicate CSS.
- `tests/admin-tools.test.mjs`, `tests/navigation.test.mjs`, `tests/redirects.test.mjs` (existing `?tab=` links), plus new tests for the role menu and tab links.
- `docs/LMS-MIGRATION-PLAN.md` §9 and §11; `OWNER-ACTIONS.md` if a role decision changes.

**Done when:** `/staff/` uses one sidebar and tabbed shell on phone and desktop; the header no longer covers the heading; stat cards fit at 360 px; each role sees only its links and default page; existing staff tools still work; the old Classes/materials tab is gone; links work without JavaScript; build, check and tests pass; hand test owner, desk and instructor at 360 px, desktop and keyboard. Then start Phase 3.7.

### Phase 3.7 — Quizzes and exams (built and deployed 29 December 2026)

**Built and deployed 29 December 2026.** Commit `70bab03`; Worker version `822cc445-0285-4101-9db7-be77f0c33d32`; migration `039-lms-quizzes.sql` applied to live D1 after backup `backups/ocatech_db-before-039-20261229-211523.sql`. Build and check pass; 331 tests pass, including access gate, attempt limits, timer expiry, grading, answer key absent from learner pages, extra attempt, reset, certificate exam rule and report pass rate. Hand test in the browser is not done yet. Migration `db/migrations/039-lms-quizzes.sql` adds `lms_assessments.position` and `lms_attempts.question_order_json`.

What is built:
- Staff: **Quizzes and exams** tab in the course builder. Create, edit, reorder, publish/hide and delete quizzes and exams. Settings: title, kind, module (optional), position, pass %, attempts (exams), time limit (blank = none), shuffle, show result, instructions, published. Question editor for single choice and true/false: add, edit, delete, reorder. Preview as learner. Attempts view per quiz with learner, group, started, submitted, score and passed; filter by course group; grant one extra attempt or reset attempts (audit row each).
- Learner: **Quizzes and exams** item in the sidebar and `/portal/quizzes/` page; course page **Quizzes and exams** tab with status (not started, best score, passed, attempts left). Attempt page shows one question per page with “Question 3 of 10”, Previous/Next, Submit attempt and plain form POST. Server-side timer uses `started_at + time_limit + 1 min grace`; expired attempts auto-submit saved answers on load, save or start. Grading is server-side; the answer key never goes to the browser. Results follow `show_result`.
- Exam rule: an exam uses `max_attempts + SUM(extra_attempt_granted)`; the best passed attempt counts. The certificate check *Exam passed* requires a passed submitted attempt for every published exam in the course. Quizzes never block the certificate. Module-linked assessments stay locked until all lessons in that module are done when sequential mode is on.
- Report: course report now includes quiz/exam counts and exam pass rate.

Two kinds in one builder, one table (`lms_assessments.kind`):

- **Quiz (practice).** Unlimited attempts, score shown, answers shown after submit if the owner allows. Does not block the certificate unless staff says so.
- **Exam (graded).** Staff-set attempts (default 2), pass mark (default 60%), optional time limit, optional question shuffle. Best passed attempt counts. The pass mark can be part of the certificate rule. Staff can grant an extra attempt or reset attempts (audit log row).

Staff side:
- In the course builder, a **Quizzes and exams** tab. Create, edit, reorder, publish or hide. Pick module (optional) and position. Sequential mode controls when it opens.
- Settings: title, kind, instructions, pass %, attempts, time limit (blank = none), shuffle on/off, show result (score only, score and answers, or nothing), published switch.
- Question editor: single choice (one correct answer) and true or false at first; prompt, choices, correct answer, points, order. Add, edit, delete, reorder. Preview as learner.
- Attempts view per quiz: learner, started, submitted, score, passed. Filter by course group.

Learner side:
- Course page shows each quiz/exam with status: not started, best score, passed, attempts left.
- Start an attempt from the course page. One question per page with "Question 3 of 10" and Next/Previous. Plain form POST, so it works without JS.
- The timer is server-side: `started_at + time_limit + 1 min grace` is stored as `expires_at`. When time runs out, the server submits the saved answers as they are. The browser timer is display only.
- Grading is server-side on submit, like the public skills check. The answer key is never sent to the browser. Store attempt and answers for feedback and staff review.
- Show the score only when allowed by `show_result`. Passing an exam is recorded on the attempt and used by the certificate check.

Rules and limits:
- No camera proctoring, no lockdown browser, no anti-cheat claim. Exams are open book; say so in the instructions.
- Do not build at first: question bank with random draw, multi-answer partial credit, short answer or essay with AI grading, question import, per-question feedback text.
- Privacy: attempts and answers belong to the account. Never log answers outside the database. Delete attempts with the account.
- Access check on start, each answer save and submit: enrolled, paid or allowed, quiz published, attempts left.
- Tests: access gate, attempt limit, timer expiry, score and pass mark, extra attempt, answer key absent from API responses.

### Phase 3.8 — Free and paid courses (built and deployed 29 December 2026)

Built in this slice: builder Free/Paid choice with one whole-naira price; free self-enrolment and full-price Paystack self-enrolment at `/portal/enrol/?course={slug}`; no plan or deposit options; desk payments labelled “Desk payment”; fee labels Free course, Paid in full and Balance due with a **Pay balance** form on the course page and My courses; public catalogue and course pages show only published courses with a published lesson, and published custom courses are merged into `/courses/`; `/fees/` and `/prospectus/` are retired with 301 redirects to `/courses/`; tutorials build only when they have a YouTube video. Build passed 49 pages, check passed and 336 tests passed. Browser and keyboard hand test is still open.

**Goal.** Every course is free or paid. A paid course has one price, set when the course is created in the builder. Learners get full access when they enrol: free courses at once, paid courses after they pay the full price. There are no instalments, payment plans, seat deposits or balances that lock lessons. This matches standard LMS apps (Moodle payment enrolment, Teachable, Thinkific): one price per course, paid before enrolment, no fee gate inside the course.

**Why this replaced the earlier 3.8 plan.** The first plan added `access_rule`, `plan_agreed` and `plan_note` to lock lessons inside a course when fees are due. The owner decided: the course is free or paid, the price is set at creation, remove instalment plans and features, and work like an LMS. So:
- Do not add `access_rule`, `plan_agreed` or `plan_note`. **No database migration is needed.** `lms_courses.fee_kobo` (0 = free, above 0 = paid) and `enrolments.total_fee_kobo` already exist.
- Do not add a `fee_due` gate. Payment comes before enrolment on a paid course. `getLmsAccess` keeps its current rule: signed in, active account, active or completed enrolment, published course with at least one published lesson.
- Existing live enrolments keep access, including learners who still owe a balance from the old instalment flow.

**Recommended fee model (standard LMS):**
- **Access belongs to the enrolment.** Once enrolled, the learner opens every lesson, file, live class, quiz and project. A paid course creates an enrolment only after payment is confirmed or staff adds the learner. There is no half-open course.
- **One price per course.** Free saves 0. Paid saves one whole-naira price above 0. A later price change applies to new enrolments only; each learner keeps the fee saved on their enrolment (`enrolments.total_fee_kobo`).
- **Pay before you start on paid courses.** Online, Paystack takes the full price and enrols the learner at once. At the centre, staff enrol after payment (cash, POS or transfer) or mark a full waiver. `/apply/` stays the general application and lead page.
- **No instalments, deposits, plans, subscriptions or coupons.** Remove the old 50% first payment, ₦10,000 seat deposit and payment plan options from the code and the public copy. Staff can still record money received for a course as a payment record, not a plan.
- **Staff handle exceptions by hand.** Staff can add a learner to a paid course before payment (for example, a transfer still clearing). The course is then open because the learner is enrolled, and the fee shows as balance due in records. Staff can record the payment or a full waiver, with an audit row.

**Current state (from the code):**
- `lms_courses.fee_kobo` holds the course fee and is editable in the builder (`createCourse`, `saveCourse` in `functions/lib/lms-staff.js`). `parseFee` already accepts 0. There is no self-enrolment for learners yet: enrolments come from staff, Paystack payment or old portal flows. A learner cannot join a free course by themselves.
- `enrolments.total_fee_kobo` is the fee saved for one learner. Paystack verify/webhook creates the student and enrolment through `ensureEnrolment` in `functions/lib/payments.js`.
- Fee status is ledger-based: `getFeeStatus` in `functions/lib/lms.js` and `recomputeEnrolmentBalance` in `functions/lib/payments.js`. It returns paid or due. `/api/portal/pay-balance` pays the full outstanding balance of one enrolment online.
- Staff record payments, waivers and refunds through `functions/api/portal/admin.js`, opened from the student row on `/staff/` → Students. The course report already shows billed, paid and due. The certificate rule has its own optional `require_fees` switch.
- Old instalment features are still live: the `/apply/` payment plan radios (50% first instalment, ₦10,000 seat deposit, full), half/deposit maths in `functions/api/pay/init.js`, plan labels in `payments.js` and `assets/js/receipt.js`, “Desk installment” in `admin.js`, installment CSS, the 50/50 card and deposit note on course pages, `/fees/` “Installment plans”, prospectus and chat facts, plus “pay in installments” copy in `content/site.mjs` and `data/site.json`.
- Public course pages are worker-first (`/courses/*` in `wrangler.jsonc`), so the price and enrolment button can come from the course record. The catalogue fee in `data/courses.json` is still the source for static list pages, `/fees/` and the prospectus.

**What to build:**
1. **Free or paid at course creation (no migration).**
   - Use `lms_courses.fee_kobo` as the one price: 0 = free, above 0 = paid. Do not add a second free/paid flag that can disagree with the price.
   - Builder create-course form: **Free** or **Paid** choice. Paid shows a required price field in naira (whole number above 0, for example 30000). Free hides the price field and saves 0.
   - Builder course settings: show **Free** or the paid price. Helper text: changing the price affects new enrolments only.
   - Server checks in `createCourse` and `saveCourse`: Free saves 0; Paid needs a whole-naira price above 0; reject negative, decimal or empty paid prices. Price is saved on the course, never trusted from the browser at checkout.
   - Price is read from `lms_courses` for the public course page, the enrolment page and checkout when a course row exists. For the 17 catalogue courses, the first save copies the fee from `data/courses.json`. Static list pages (`/courses/`, `/fees/`, `/prospectus/`) still read `data/courses.json`; moving them to the course record belongs to Phase 3.9. Note this in the builder helper text.
2. **Enrolment flow (learner side).**
   - Course page shows **Free** or **₦X** and one button: **Enrol free** or **Buy course**. The button opens a small enrolment page (`/portal/enrol/?course={slug}`) that needs sign-in. Signed-out visitors sign in or create an account, then return to it. Plain HTML form, works without JavaScript.
   - The enrolment page shows the course title, Free or the price, and what happens next: free opens the course at once; paid goes to Paystack and opens the course after payment is confirmed. Already enrolled → link straight to the course, no second charge.
   - Free enrol: server checks the course is published with content and its price is 0. It finds or creates the student row linked to the account, adds one enrolment with `total_fee_kobo = 0`, writes no ledger row, and opens the course. Enrolling twice does nothing new.
   - Paid enrol: server starts a Paystack payment for the full course price using the account email. The existing verify/webhook flow records the ledger payment and creates the enrolment with the fee saved. If Paystack is not set, the page says to pay at the centre desk or by WhatsApp.
   - `/apply/` stays as the enquiry/application page. Remove the payment plan options; “Pay Online” charges the full course price and leads to the same enrolment. Staff still follow up and can enrol from `/staff/`.
   - Learner home and My courses list only enrolled courses. Add a link to browse the catalogue for a new course.
3. **Access check stays the same.**
   - `getLmsAccess` keeps its rule: signed in → active account → active or completed enrolment → published course and content. No `fee_due`, no plan flags.
   - The gate is at enrolment: a paid course has no enrolment until payment is confirmed or staff adds the learner. Every entry point (course page, lesson, file proxy, live join, quiz/exam, project) already uses this one check.
   - Existing enrolments keep access, including old balances. Staff can still record payments, waivers and refunds against them.
   - Certificate `require_fees` stays a separate per-course rule. For paid courses it is normally off because payment comes first; it still catches staff-enrolled balances.
4. **Fee status in plain words.**
   - `getFeeStatus`: `free` → “Free course” when the fee is 0; `paid` → “Paid in full”; `due` → “Balance due: ₦X”.
   - Learner course page Overview and course card: one short fee line. With a balance, show **Pay balance** (existing `/api/portal/pay-balance`, pays the whole balance; no plan or deposit). Without Paystack, say to pay at the desk or by WhatsApp. Show the receipt link after payment.
   - Staff course report keeps fee, paid and due. Students keeps record payment, mark as paid, full waiver and refund, each with an audit row. No Plan agreed or Remove plan. Rename the desk action to **Record desk payment** and ledger note to “Desk payment”.
5. **Remove the old instalment flow.**
   - Public copy and generated pages: `content/site.mjs`, `data/site.json` (`installmentsAvailable`), `tools/build.mjs` (course page 50/50 card and deposit note, `/fees/` “Installment plans”, prospectus “Fees & installments”, chat facts), generated `functions/generated/chat-facts.mjs`. Replace with single-price wording; no “pay in installments”, “Installments available”, “Installment options”, “50 / 50 installment” or seat deposit note.
   - Terms and refund policy: remove instalment and seat deposit wording. Keep “tuition is non-refundable after payment” and the refund rule for cancelled classes. Mark the new wording for owner review before deploy.
   - Code: remove `payment_plan` radios from the apply form (`tools/build.mjs`), plan preview maths (`assets/js/form.js`), half/deposit maths in `functions/api/pay/init.js` (always full price; only `full` accepted), installment CSS in `assets/css/styles.css`. Update labels in `payments.js`, `receipt.js` and `pay-balance.js`. Keep old plan values readable for old receipts (`half`, `deposit`, `desk_installment`, `balance_clearance`); new rows write `full` or `balance_clearance`.
6. **Rules and limits.**
   - Do not build instalments, payment plans, deposits, subscriptions, coupons, automatic schedules, payment reminders, wallets, tax, multi-currency or a separate fee screen.
   - One payment pays one course. Unique ledger reference and `UNIQUE(student_id, course_slug)` stop double credit or a second enrolment. Paying while already enrolled returns to the course, no charge.
   - Refunds and waivers stay manual and audited. A refund does not remove access by itself; staff can withdraw the enrolment if needed. Say so in the confirm text.
   - No new email is needed for free enrolment. Existing payment receipt and owner alert cover paid enrolment.
   - Learner sees only their own fee. No price or amount is trusted from the browser.
7. **Files (expected).**
   - Pricing and enrolment: `functions/lib/lms-staff.js`, `functions/api/staff/lms.js`, `functions/lib/lms.js`, `functions/lib/lms-player.js`, `functions/lib/lms-account-html.js`, `functions/lib/payments.js`, `functions/api/pay/init.js` (`verify.js`, `webhook.js` reuse), new `functions/api/portal/enrol.js`, new enrolment page handler in `functions/api/portal/` (or `worker.js` route), `worker.js`, `assets/js/staff-lms.js`, `assets/js/lms-account.js`, `tools/build.mjs` (builder form, public course button).
   - Installment cleanup: `functions/api/portal/admin.js`, `functions/api/portal/pay-balance.js`, `assets/js/form.js`, `assets/js/receipt.js`, `assets/css/styles.css`, `content/site.mjs`, `data/site.json`, `tools/build.mjs`, `functions/generated/chat-facts.mjs` (generated).
   - No change to `db/schema.sql`; no new migration.
8. **Tests (`tests/lms-pricing.test.mjs` plus updates to existing tests).**
   - Course create/save: Free saves 0; Paid needs price above 0; negative, decimal and empty paid price refused; owner and instructor can save, desk refused; price edit does not change existing enrolment fee.
   - Free enrol: signed out goes to sign-in; signed in creates one enrolment with 0 fee and no ledger row; second click reuses it; enrolled learner opens lessons; paid course cannot be free-enrolled.
   - Paid enrol: price read from the course record; full price only; half or deposit plan values refused; payment creates enrolment, ledger payment and receipt; webhook and verify both work; no double charge; already enrolled returns to course.
   - Unpaid account on a paid course is refused at every entry point: course page, lesson, file, live join, quiz start/submit, project submit.
   - Staff: add course, record desk payment, waiver, refund, each audit row; payment roles unchanged (owner and desk allowed, instructor refused).
   - Fee labels: free, paid in full, balance due; old balance keeps access; Pay balance pays the full outstanding amount.
   - Certificate `require_fees` unchanged and separate.
   - Cleanup: `/apply/` has no payment plan choices; pay init charges the full price; built pages have no “installment” wording (add to `node tools/check.mjs` or a test).
   - No learner sees another learner's fee data.

**Owner decisions needed (also in `OWNER-ACTIONS.md`):**
1. Which existing courses stay paid, and which (if any) become free? Default: all 17 keep their current fee. New courses choose Free or Paid at creation.
2. Confirm no instalments: remove “pay in installments”, the 50% first payment, the ₦10,000 seat deposit and all payment plans from the site. Existing balances from the old flow stay and learners keep access. Review the new wording on Terms and Refund policy.
3. Confirm the desk rule: front desk can add a learner to a paid course and record payment (or a full waiver). Learners who buy online always pay the full price before they get access.
4. Confirm who records payments, waivers and refunds: owner and front desk today; instructors no.

**Done when:** the builder creates free and paid courses with a price; learners can enrol free in a free course; paid learners pay the full price online or at the desk before enrolment; no instalment wording or plan choices remain; the course page shows Free or the price and the fee status reads Free course, Paid in full or Balance due; `getLmsAccess` still gives one access decision with no fee gate; build, check and tests pass; hand test at 360 px, desktop and keyboard, with JavaScript on and off. Then start Phase 3.9 (data migration and old pages).

### Phase 3.9 — Data import and old pages (built 30 December 2026)

**Built 30 December 2026.** Owner decisions: remove `/quote/` and move the form to `/services/#quote`; publish Certificate in Computer with all topics and brief guide text; remove activation codes and use the account sign-up and login flow; clean old materials. Live `materials` held zero rows, so no import ran. Backup: `backups/ocatech_db-before-3-9-20261230.sql`. Migration `040-phase-39.sql` drops `materials`, adds 6 modules and 18 topic lessons to `certificate-in-computer`, and publishes that course. Code changes: `/quote/` merged into `/services/#quote`; `/portal/activate/`, `/api/auth/activate` and the activation page removed with 301 redirects to `/portal/reset/`; new desk students are told to create an account at `/portal/register/`; desk reset uses account reset codes at `/portal/reset/`; old `/api/portal/materials` endpoint and old materials card removed; `materials` access removed from the file gate. Build, check and 335 tests pass. Browser and keyboard hand tests remain open. The public `/courses/` route also had a live caching fault: static assets served the old unfiltered catalogue. The Worker now serves the catalogue from a generated template and `run_worker_first` is `["/*"]`; the stale `/courses/*` cache header was removed. Live check: `/courses/` lists Certificate in Computer, `/quote/` redirects to `/services/#quote`, and `/portal/activate/` redirects to `/portal/reset/`.

**Already done in 3.8 or earlier (do not reopen):**
- `/fees/` and `/prospectus/` are retired and redirect 301 to `/courses/`.
- `/meet/`, `/webinar/`, `/portal/admin/`, `/instructor/dashboard/`, `/instructor/meet/`, `/online-classroom/`, `/learning-paths/` and `/student-portal/` are not built and return a normal 404. Tests expect 404, so do not add redirects for them.
- `/tutorials/` stays public with YouTube videos only. Do not move tutorials into the LMS in 3.9.

**Current state (checked 30 December 2026):**
- `materials` still holds old rows: `course_slug`, `week_num`, `title`, `description`, `download_url`, `file_type`.
- The `add-material` action in `functions/api/portal/admin.js` still writes to `materials`.
- `/portal/activate/` is still built and used by desk new-student codes, password and email reset messages, the login error text and receipt emails. `/portal/reset/` exists, and `/api/auth/reset` already accepts `activate` and `reset` codes.
- `/quote/` is still built and linked from `/services/` with `?service=` preselection. `/corporate-training/` has its own quote form.
- No database migration is needed for the material import. Dropping old tables later needs a separate migration.

**Owner decisions before remote changes (also in `OWNER-ACTIONS.md`):**
1. Quote page: keep `/quote/` (default) or merge the service quote form into `/services/` and redirect `/quote/` to `/services/#quote`. If there is no answer, keep `/quote/`.
2. Import and publish: confirm that existing courses can get published LMS lessons and appear on `/courses/`. First list every course with materials that has no published `lms_courses` row or is a non-catalogue course. Do not guess its fee or publish it as free.
3. Activation: confirm desk “activation codes” move to `/portal/reset/` as setup codes.
4. Cleanup: confirm the old `materials` table and old material tools can be removed after one pilot course passes.

**Step 1 — Backup and inspect before any remote write**
- Run `npx wrangler d1 export ocatech_db --remote --output=backups/ocatech_db-before-3-9-<date>.sql` and confirm the file is not empty.
- Run count queries: materials per course and week, plus the matching `lms_courses` row, fee and published state for each course slug.
- List rows with `course_slug='all'`, unknown slugs, missing files or empty `download_url`. Stop and ask the owner how to handle them; never guess a course or fee.

**Step 2 — Import materials into the LMS (one-time, idempotent)**
- Add `tools/import-materials.mjs` (or a local one-off script). Read a JSON export of `materials`, print a mapping report, then generate a reviewable SQL file under `backups/`. Apply it with `npx wrangler d1 execute ocatech_db --remote --file=<generated.sql>` only after the owner approves the report.
- Module mapping: one module per `week_num` titled `Week N`, position `week_num`, `published=1`.
- Lesson mapping: `title` = material title, `body` = description, `resource_url` = download URL, position = order within the week, `published=1`. File types: `pdf`, `zip`, `software` → `file`; `video` → `video`; `link` → `link`; `live` → `link` (a live lesson needs a scheduled `session_id`, so keep the URL as a resource link).
- For a catalogue course that already has a published `lms_courses` row, keep its existing fee and settings. If a course has no published row, list it for owner decision. Never import a paid catalogue course as free. When confirmed, copy the fee from `data/courses.json`, set `delivery='self_paced'` and `published=1`.
- Idempotency: skip a lesson when the same course, module title and `resource_url` already exist. A second run must add zero rows.
- Freeze old writes on import day: make `add-material` return a message to use the course Builder, and remove it in Step 5.
- Keep the `materials` table and rows until the pilot passes.

**Step 3 — Retire `/portal/activate/`**
- Make `/portal/reset/` the only code page. Desk new-student, reset-password and email-change actions issue a setup/reset code and tell the student to open `/portal/reset/`.
- When the student has an email address and mail is configured, send the code by email too. Keep the on-screen code as the desk handover fallback.
- Update the login “not activated” message, receipt email links in `functions/lib/payments.js`, and privacy wording (“activation code” → “setup code” if needed).
- Remove `/portal/activate/` from the build. Add `/portal/activate` and `/portal/activate/` 301 redirects to `/portal/reset/` in `_redirects`. Update `tools/check.mjs` and tests.
- Remove the `/api/auth/activate` route after the page is gone. Old `activate` tokens still work through `/api/auth/reset` until they expire.
- Update the old wording in `OWNER-ACTIONS.md` from `/portal/activate/` to `/portal/reset/`.

**Step 4 — Settle `/quote/`**
- If the owner keeps it: no page change; check service links and labels.
- If the owner merges it: move the form to `/services/#quote`, update `/services/` links to `/services/?service={slug}#quote` with preselection, add redirects for `/quote` and `/quote/` to `/services/#quote`, update the sitemap, `tools/check.mjs` and tests, and remove the old page from the build. Keep `/api/apply` as the lead endpoint.

**Step 5 — Pilot and cleanup (only after owner sign-off)**
- Pilot one course (default: Certificate in Computer Application) with one enrolled learner. The learner opens the course, opens every imported lesson, marks one done and checks fee status. Staff check the course Builder and the certificate rule.
- After sign-off: remove `/api/portal/materials`, `functions/api/portal/materials.js`, old material UI/CSS/JS references, the `add-material` action and dead old portal code. Audit references before removing each file.
- Drop `materials` and other verified dead old tables in a new migration `040` only after the backup and reference audit. Do not drop `auth_tokens`, `portal_sessions` or old payment tables until tests and code prove they are unused. Keep the backup that allows rollback.
- Update this plan and `OWNER-ACTIONS.md` when the pilot passes.

**Tests and checks:**
- Unit tests for the material mapping, idempotent re-run, `all`/unknown course skip, and preserved paid fee (no accidental free course).
- Redirect test for `/portal/activate/` (and `/quote/` if merged). Build test that the retired page is absent and `dist/` has no old links.
- Login/reset tests: new setup code works on `/portal/reset/`, old activate code still redeems through reset, login error points to the right place.
- `node tools/build.mjs`, `node tools/check.mjs`, `node --test tests/`.
- Live smoke check: backup exists, imported lesson count matches material count, pilot course opens for the learner, retired URLs redirect or 404 as planned.

**Done when:** all `materials` rows are imported or listed with an owner decision; the pilot course is checked end to end; `/portal/activate/` is retired and redirected; `/quote/` is kept or merged as decided; dead code and tables are cleaned up safely; build, check and tests pass; browser and keyboard hand test is done.

### Phase 3.10 — Checks and rollout (next phase)

**Why this phase.** Phases 3.1–3.9 and the Apply page cleanup are built and deployed. The code checks pass (`node --test tests/`: 335 passed on 30 December 2026). The LMS has not yet been checked in a browser or used with one real course and one real learner. This phase adds no new features. It proves the flow works, fixes what fails, runs one pilot and only then opens the rest of the courses.

**State when planning (30 December 2026):**
- Live Worker version `d79a3e1c-5786-4cce-84f8-ff2d669109ba` (commit `1e926e1`): Apply page lists only published courses and has no mode or payment fields.
- Live published courses: `certificate-in-computer` and `ai-app-development`.
- Open from earlier phases: all browser and keyboard hand tests for 3.6b, 3.6c, 3.7, 3.8 and 3.9; the 3.5 live class try-out; and the owner’s Go-live sign-off for the starter course content.
- Owner decisions still open and listed in `OWNER-ACTIONS.md`: instructor scope, desk payment rights, which courses stay paid, certificate and exam defaults, account email sender.

**Slice 1 — Fix known drift and small loose ends**
- `OWNER-ACTIONS.md`: the “Online course list” row still says `/apply/` offers In person / Live online. Update it to match the live page (no mode choice; mode is agreed after contact).
- This file: add the Apply cleanup commit and Worker version to the header line.
- Check and remove the unused paths CSS block in `assets/css/styles.css` if no built page uses it.
- Search built pages and data for links or wording about retired pages (`/fees/`, `/prospectus/`, `/quote/`, `/portal/activate/`, In person / Live online on Apply, instalments) and fix any that remain.
- `node tools/build.mjs`, `node tools/check.mjs`, `node --test tests/` must pass before and after the slice. Do not add new tests unless a fix needs one.

**Slice 2 — Hand checks (browser, 360 px and desktop, keyboard, JavaScript off where it matters)**
- Public: `/courses/` lists published courses only; `/apply/` shows only published courses, sends a lead with JavaScript on and off, and shows field errors by the field; retired URLs redirect or return 404 as planned.
- Learner: create an account (email code arrives), sign in, open Certificate in Computer, open and finish lessons, submit the final project, take a quiz and an exam, check fee status and, after staff action, the certificate and `/verify/` link.
- Staff: sign in as owner, desk and instructor; check menu items and pages match the role table; build a module, lesson and question in the Courses builder; schedule a class, start it as host and join as the learner; check Reports and the CSV export.
- Record each result in `OWNER-ACTIONS.md` ticks and note every defect found.

**Slice 3 — Fix defects from Slice 2**
- Fix only real defects found in the hand checks. Keep changes small and add a focused test for each logic fix.
- Re-run build, check and tests; deploy; repeat the failed hand check on the live site.

**Slice 4 — Pilot with one course and one group**
- Choose one group for Certificate in Computer (default proposed course) and one real learner or staff test account. Back up live D1 before changes (`npx wrangler d1 export ocatech_db --remote`).
- Run one full cycle: enrol, lessons, project, exam if enabled, certificate issue, verify, payment record if paid.
- The owner signs off the wording and flow. Keep the pilot group and learner visible as a record; do not wipe real data without a backup and the owner’s answer.

**Slice 5 — Rollout and owner answers**
- Only after pilot sign-off: add modules and lessons to more catalogue courses as the owner approves. Keep each course fee as set in `data/courses.json`; never publish a paid course as free.
- Get owner answers for the open rows that block policy: instructor scope, desk payment rights, free/paid list, exam rule and defaults, and the account email sender.
- Update `OWNER-ACTIONS.md` and this file when the pilot passes. Revisit the growth checks at 20 and 100 active students (`SETUP.md` §19).

**Not in Phase 3.10 (later only if the owner asks):** moving tutorials into the LMS, community or forum tools, question bank with random draw, AI grading, automatic reminder emails, PDF certificates, instructor per-course scoping, multi-assignment projects, custom domain and Cloudflare Access.

**Done when:**
- No stale wording or links about retired pages or Apply modes remain.
- Every Slice 2 hand check is ticked with a date and name, and all defects found are fixed and re-checked on the live site.
- One pilot course runs end to end (enrol, lessons, project, exam, certificate, verify) and the owner signs off.
- Build, check and all tests pass after the last fix.
- `OWNER-ACTIONS.md` and this plan reflect what is live, and the remaining open items are owner decisions only.

### Phase 3.11 — LMS-style home page (built and deployed 30 December 2026)

**Built 30 December 2026.** New home: hero (“Browse courses”, “Create free account”, Apply and WhatsApp links), “Courses you can start now” grid filled from D1 at request time (`functions/generated/home.mjs`, `patchHomeCoursesHtml`, `patchHomeCoursesHtml` uses `listVisibleCourses` with published module and lesson counts and track names), GET search form and track links, skill picker below the catalogue, “How learning works”, “Your learning account” cards, testimonials, 5 FAQs and closing CTA. `/courses/?q=` filters visible courses on the server; `assets/js/home.js` adds live filtering on the home grid. Removed unused home CSS (facts strip, services, why list, service list). Build, check and 345 tests pass (9 new tests in `tests/home-lms.test.mjs`). Budgets: CSS 32.5 KB gzip; home HTML under 60 KB. Committed as `0013dbe` and deployed. Browser and keyboard hand tests are still open.

**Goal.** Make the public home page work like the front door of a learning platform. It should show a live catalogue of published courses, clear “browse courses / create account” actions and the learning flow. Copy ideas from Thinkific, Teachable, Coursera and Google Classroom, and match our own `/portal/` and `/staff/` app shell. Add no new features to the LMS itself.

**State when planning (30 December 2026).** Commit `8d10516` removed three home sections: “Key facts”, “We also install technology” (stays on `/services/`) and “Why learn at OCATECH”. Home now has: hero, skill picker, six lead courses, how it works, testimonials, FAQ (8) and closing call to action. The `/apply/` page already shows only published courses by patching a generated template from D1 in the Worker (`functions/generated/apply.mjs`, `patchApplyCoursesHtml`). Reuse that pattern for home. The `/courses/` page also patches its template from D1.

**Home structure to build (top to bottom):**
1. **Hero.** Keep the H1 style and instructor photo. Primary button “Browse courses” (`/courses/`). Secondary “Create free account” (`/portal/register/`). Keep a small text link to WhatsApp and the Apply page. No extra facts strip.
2. **Courses you can start now.** Published courses only, filled at request time from D1 with `listVisibleCourses`. Grid of cards in the same style as `/courses/`: title linking to `/courses/{slug}/`, short summary, track name in text, lesson count (“18 lessons”), price or “Free”, primary “View course”, and a small “Enrol free” or “Buy course” link to `/portal/enrol/?course={slug}`. Empty state: “No courses are open for enrolment right now.” Above the grid: a plain GET search form (`action="/courses/"`, `name="q"`) and track links (`/courses/?track={id}`) that work without JavaScript. Below the grid: “See all courses” and “Not sure which course fits? Take the free skills check”. Use `data/course-card` hooks so a small JS filter can narrow the home grid without a reload; the no-JS path still works through `/courses/`.
3. **Skill picker.** Keep it, but move it below the catalogue as “Not sure where to start?” so courses come first.
4. **How learning works.** Four short steps: create account, enrol and pay or start free, learn lessons and join live classes, finish project and exam and get the certificate at `/verify/`. Link each step to the right page (`/portal/register/`, `/courses/`, `/portal/login/`, `/verify/`).
5. **Your learning account.** Three plain cards using the app shell card style: “My courses and progress”, “Live classes, quizzes and exams”, “Certificates and payments”. One button pair: “Create free account” and “Sign in”. No fake counts or progress bars.
6. **Testimonials.** Keep as they are; render nothing if the flag is off or the list is empty.
7. **Common questions.** Cut `homeFaqCount` from 8 to 5: experience needed, how to enrol and pay, in person or online, certificate, and support or combining classes with work. The FAQ JSON-LD uses only the visible 5.
8. **Closing call to action.** “Create free account” and “Browse courses”, with the WhatsApp link.

**Data and serving plan:**
- Extend `listVisibleCourses(db)` in `functions/lib/public-courses.js` to also return `module_count` and `lesson_count` from published modules and lessons (subqueries with `published = 1`). Existing callers (`/courses/`, `/apply/`) ignore the extra fields.
- Add `patchHomeCoursesHtml(html, visibleCourses)` that replaces a `<!--home-course-grid-->` marker with cards built from the visible list. Escape all text. Keep the same card markup and hooks as `customCard` in `public-courses.js` where possible.
- In `tools/build.mjs`, `renderHome()` stays the template source. Record the built home page meta (like `applyPageMeta`) and write `functions/generated/home.mjs` with the full home HTML. Keep a static fallback grid so local preview and no-DB environments still render. Mark the dynamic grid container for the patch.
- In `functions/worker.js`, intercept `GET` and `HEAD` for `/` and `/index.html` when `env.DB` exists: call `listVisibleCourses`, patch the template, and return HTML with `Cache-Control: public, max-age=60`, `Content-Type: text/html; charset=utf-8` and the normal page CSP (same pattern as `/courses/` and `/apply/`). Serve the static asset when `env.DB` is missing.
- For `/courses/?q=` to work without JavaScript, update the Worker catalogue path to filter visible cards by a case-insensitive match on title, summary and track (combine with JS track filter). Keep `track` filter behaviour.

**Copy and content (`content/site.mjs`):**
- Replace `home.h1` and `home.subheading` only if needed; keep them plain and factual. Add `home.catalogue.heading` = “Courses you can start now”, `home.catalogue.empty`, `home.account` cards and `home.heroActions` labels.
- Update `home.how.steps` to mention accounts, lessons and certificates. Keep each line short.
- Set `homeFaqCount = 5` and reorder the `faq` array so the 5 home questions come first. Keep all 12 questions for the `/services/` or contact pages that use them.
- Never show unpublished courses, invented numbers, ratings or testimonials.

**CSS and design:**
- Reuse `.course-card`, `.course-grid`, `.steps`, `.button` and portal card styles. Add only a few home classes (hero action row, account cards, search row). Remove CSS for the sections deleted in `8d10516` if any remains (`.facts-strip`, `.home-services-*`, `.service-list`, `.why-list` and related).
- Keep the navy palette and both site fonts. One orange primary button per section. No new gradients or animation beyond the existing hero load.
- Mobile first at 360 px, 44 px tap targets, one H1, visible focus, labelled search field. Public text works without JavaScript.
- Budgets: home HTML < 60 KB, CSS < 40 KB compressed, core JS < 40 KB. Reuse `assets/js/picker.js`; add at most a tiny inline-free script for the home search filter (no inline JS because of CSP).

**Slices:**
1. **Clean CSS and data helper.** Remove unused home CSS. Extend `listVisibleCourses` with module/lesson counts. Add `patchHomeCoursesHtml` and unit tests for escaping, published-only cards, custom courses and the empty state.
2. **Build new home template.** Update `renderHome()`, `content/site.mjs` copy, FAQ count, `homeJsonLd`/FAQ JSON-LD and the static fallback grid. Write `functions/generated/home.mjs`. Update `tools/build.mjs` so the Worker route gets the template.
3. **Worker route and search.** Add `/` and `/index.html` Worker patch. Add `q` filter to `/courses/`. Keep `/courses/?track=` working. Add tests for the Worker response with a fake D1: only published courses show, prices match `fee_kobo`, empty state shows, `/` without DB still returns the static page.
4. **JS enhancement.** Small script for live filtering of the home grid and keeping the URL search field in step. Optional quick links to tracks. Works only as an enhancement; test with JavaScript off.
5. **Checks and hand test.** Update tests that assert home sections and FAQ count. Run `node tools/build.mjs`, `node tools/check.mjs`, `node --test tests/`. After deploy, hand-check home at 360 px, desktop, keyboard and JavaScript off; check no unpublished course shows; check `?q=` and `?track=` links.

**Files likely touched:** `functions/lib/public-courses.js`, `functions/worker.js`, `functions/generated/home.mjs` (new), `tools/build.mjs`, `content/site.mjs`, `assets/css/styles.css`, `assets/js/home.js` (new, small) or `picker.js`, `templates/layout.mjs` (only if hero/header labels change), `tests/` for home, catalogue and worker.

**Not in Phase 3.11:** new LMS features, learner dashboard redesign, services on home, ratings/reviews, automatic course recommendations, moving tutorials into the LMS, or removing the skill picker.

**Done when:**
- Home shows only published course cards from D1 with title, summary, track, lesson count, price and working links.
- Search (`?q=`) and track links work without JavaScript; home live filter works with JavaScript.
- Home has the new hero actions, catalogue, picker below it, how-it-works, account cards, testimonials, 5 FAQs and closing CTA; removed sections stay gone.
- Home HTML, CSS and JS stay within budget; build, check and all tests pass.
- Live home is hand-checked at 360 px, desktop and keyboard, and the Phase 3.10 checks stay recorded in `OWNER-ACTIONS.md`.

### Phase 3.12 — LMS-style catalogue and course pages (built and deployed 30 December 2026)

**Built 30 December 2026.** `getVisibleCourse` returns one published course with its published module and lesson outline. `/courses/` cards, server-side `q` and `track` filters and `CollectionPage` JSON-LD now come from the visible published list (`patchCatalogueJsonLd`). One `renderCoursePage` template in `functions/lib/course-page.js` serves every published course, catalogue or custom: header, outcomes, published content list, final project and tools, 3 FAQs, sticky enrol card with D1 price and Course/BreadcrumbList/FAQPage JSON-LD. Hidden modules and lessons never show. Removed `functions/lib/custom-course-page.js`. Build, check and 350 tests pass (5 new tests in `tests/course-pages-lms.test.mjs`). Static `dist/courses/*` pages stay as fallback for local preview and no-DB environments. Committed as `58456ec` and deployed. Browser hand test is still open.

**Goal.** Carry the LMS look from the new home page into `/courses/` and every public course page. Use the clear course-overview pattern from Coursera, Thinkific and Teachable: course header, short outcomes, a visible course-content list, one enrol card and a short FAQ. Remove heavy marketing blocks. Keep the public pages useful for search. No new LMS features.

**State when planning (30 December 2026).** Phase 3.11 deployed as commit `0013dbe`: home shows published courses from D1 with lesson counts, search and account actions. `/courses/` still builds 17 catalogue cards from `data/courses.json`, hides unpublished ones in the Worker and adds custom courses. Its JSON-LD still lists all 17 courses while the page shows published ones only. The course page for a catalogue course is still the old long page (hero, specs grid, curriculum cards, tools, project, audience, tuition, next steps, FAQ). A custom published course uses a separate short page in the Worker. Track filters on `/courses/?track=` only work with JavaScript.

**Public catalogue (`/courses/`) plan:**
1. **Cards from D1 at request time.** Build the catalogue template with a static fallback (like home) and patch the grid in the Worker from `listVisibleCourses` for both catalogue and custom courses. Card fields: title, summary, track name, level or duration when set, lesson count, price or Free, “View course” and “Enrol free” or “Buy course”.
2. **Server-side filters.** Read `q` and `track` in the Worker and filter the visible list in SQL or in JS before cards are patched. Both links work without JavaScript; keep the client track chips and add a small form reset link (“Clear search”).
3. **JSON-LD matches the visible list.** Build the `CollectionPage` `ItemList` from the visible published courses in the Worker (or remove the static item list and emit it from the patched data). Never list unpublished courses in structured data.
4. **Calm page frame.** One heading, short intro, search field, track chips, grid, empty state, WhatsApp help line. No banner blocks.

**Public course page (`/courses/{slug}/`) plan:**
1. **One template for all published courses.** Remove the split between catalogue pages and custom pages. Render the page from the `lms_courses` row plus published modules and lessons (titles, kind labels, lesson count; never lesson bodies or files). Keep a generated static fallback for catalogue courses.
2. **Header.** Breadcrumb, track tag in text, H1, one-paragraph summary, meta row in plain words: level, duration when set, lesson count, “Certificate of completion”, price or Free. One primary button: “Enrol free” or “Buy course” linking to `/portal/enrol/?course={slug}`. Secondary: “Chat on WhatsApp”.
3. **Enrol card.** Sticky on desktop, normal on mobile: price from `lms_courses.fee_kobo`, “What you get” short list (lessons, live classes when present, final project, certificate), enrol button and a note that payment is one time at the centre or online.
4. **Course content section.** Published modules in order, each with its lesson titles and kind labels (reading, video, file, link, live class when present). Do not show hidden modules or lessons. If the course has no published module yet, show one plain line and keep the Apply/WhatsApp link.
5. **Tabs or short sections.** Overview (what you will learn), Course content, Final project and certificate, Questions. Keep the current SEO copy, Course JSON-LD with OCATECH as provider, and breadcrumb JSON-LD. Do not repeat the same facts in a specs grid, hero, and FAQ.
6. **Unpublished or unknown slug.** Keep the 404 page.

**Design rules:**
- Reuse the home and portal card style, buttons, spacing and dark navy palette. One orange primary button per area. Remove old course-page CSS that is no longer used after the change.
- Mobile first at 360 px, 44 px tap targets, one H1, visible focus, works without JavaScript.
- No invented numbers, ratings or testimonials. Fees come from D1 in the Worker for both cards and pages.
- Budgets: course page HTML under 60 KB, CSS under 40 KB compressed, core JS under 40 KB.

**Data and files:**
- `functions/lib/public-courses.js`: add `getVisibleCourse(db, slug)` (course row plus published modules and lessons, ordered) and `patchCoursePageHtml(html, course, modules)`; keep `listVisibleCourses` as the shared source.
- `functions/worker.js`: patch `/courses/` and `/courses/{slug}/` from generated templates; keep `/courses/{slug}` to `/courses/{slug}/` redirect; keep 404 for unpublished.
- `tools/build.mjs`: build the new catalogue and course templates (fallback), emit `functions/generated/catalogue.mjs` and a course template module; update `renderCourse` copy and JSON-LD.
- `assets/css/styles.css`: new course-page layout, remove unused old course sections after the build check.
- `tests/`: update catalogue tests for JSON-LD and server-side `track` filter; add course-page tests for published-only access, module/lesson outline, hidden lesson exclusion, D1 price and custom course layout.

**Slices:**
1. **Data helpers and tests.** `getVisibleCourse` with module/lesson outline; unit tests for order and hiding unpublished rows.
2. **Catalogue.** D1-patched cards for all visible courses, server-side `q` and `track`, matching JSON-LD, clear-search link. Update tests.
3. **Course page template.** One Worker-rendered template for catalogue and custom courses with header, enrol card, content list, project/certificate, FAQ and JSON-LD. Static fallback for local preview.
4. **CSS clean-up and polish.** Reuse home/portal styles, remove unused course CSS, check 360 px, keyboard and budgets.
5. **Checks and hand test.** Build, check, full tests; after deploy check one published catalogue course, one custom course, one unpublished slug (404), search, track filter and JavaScript off.

**Done when:** `/courses/` shows only published courses from D1 with working search and track filters, and its structured data matches; each published course page uses one LMS-style layout with live price, enrol button and published module/lesson outline; unpublished slugs still return 404; build, check and all tests pass; live hand check is recorded.

### Phase 3.13 — Published-only sitemap, SEO checks and launch checklist (built and deployed 30 December 2026)

**Built 30 December 2026.** Build writes `functions/generated/sitemap.mjs` with `siteUrl` and the static indexable paths (tutorials included, catalogue course paths removed). Worker serves `/sitemap.xml` from static paths plus `listVisibleCourses` from D1, so published custom courses are included and unpublished courses are left out; no-DB environments still get the static fallback. `tools/check.mjs` now allows dynamic course URLs and checks every indexable non-course page is listed. Tests: 2 new sitemap tests in `tests/course-pages-lms.test.mjs`; 352 tests pass, build and check pass. Committed as `6941316` and deployed. Browser checks and pilot remain open.

**Goal.** Make search engines see only the pages that are live, then finish the launch checks. No new learner features.

**Why now (checked 30 December 2026).** Live `/sitemap.xml` still lists all 17 catalogue course URLs from `data/courses.json`, but only 2 courses are published. 15 of those URLs return 404 to crawlers, and the published custom course `certificate-in-computer` is missing from the sitemap. The site already serves published-only catalogue cards, course pages and JSON-LD from D1, so the sitemap is now the gap.

**Slice 1 — Sitemap from D1 in the Worker**
- In `tools/build.mjs`, write `functions/generated/sitemap.mjs` with `siteUrl`, the static indexable paths (home, courses, services, corporate training, about, apply, contact, privacy, refund policy, terms, computer-skills-check, verify), and the tutorial paths. Keep the static `dist/sitemap.xml` as a build fallback for local preview and no-DB environments.
- In `functions/worker.js`, handle `GET` and `HEAD` for `/sitemap.xml` when `env.DB` exists: build the XML from the generated static paths plus `listVisibleCourses(env.DB)` (catalogue and custom), de-duplicate, escape URLs, and return `application/xml; charset=utf-8` with `Cache-Control: public, max-age=3600`. Keep `robots.txt` pointing at the sitemap.
- Include the published custom course `certificate-in-computer` and any future custom course. Exclude unpublished and draft courses. Do not include noindex pages (`/staff/`, `/portal/` areas, `/payment-success/`, `/success/`, `/404.html`).
- Tests: Worker sitemap includes `/`, `/courses/`, tutorials and published courses; excludes unpublished `frontend-development`; valid XML; existing static build check still passes.

**Slice 2 — Update `tools/check.mjs` for live sitemap rules**
- The build still emits the 17 static course fallback pages. Keep that rule, but change the sitemap rule so course URLs in the sitemap must be one of the known course slugs, and every non-course indexable page must be in the sitemap. Add a test that the live sitemap page set equals the live published set.
- Confirm canonical and `og:url` on patched home, catalogue and course pages use `siteUrl` (`https://ict.ocatech.workers.dev`). No change if already correct.

**Slice 3 — Public launch smoke checks**
- Live HTTP checks: `/`, `/courses/`, `/courses/?q=`, `/courses/?track=`, one published catalogue course, one published custom course, one unpublished course (404), `/apply/`, `/tutorials/`, `/verify/`, `/sitemap.xml`, `/robots.txt`.
- Check that titles, descriptions, canonical links, one H1 each and JSON-LD are present on home, catalogue and both published course pages. Record results in `OWNER-ACTIONS.md` under Phase 3.10 checks.
- Note data issues for the owner instead of guessing: for example the live D1 title `AI APP DEVELOPMENT` is in capitals while catalogue names use title case. Ask the owner to confirm the title, summary and price in `/staff/` → Courses → Builder.

**Slice 4 — Hand checks and pilot (owner or staff with a browser)**
- Run the open Phase 3.10 browser and keyboard checks at 360 px, desktop and JavaScript off: home, catalogue, course page, Apply, learner flow (account code, lessons, quiz/exam, project, certificate, verify) and staff flow (builder, class, reports) as owner, desk and instructor.
- Run the one-course pilot on `certificate-in-computer` with one group and one real learner after a D1 backup. Record sign-off in `OWNER-ACTIONS.md`.
- Do not publish more courses until the pilot passes.

**Done when:**
- Live `/sitemap.xml` lists only live indexable pages and includes published custom courses.
- Build, check and all tests pass; new tests cover the Worker sitemap.
- Public launch smoke checks are recorded, and remaining open items are browser hand checks, pilot sign-off and owner decisions only.

### Phase 3.14 — Launch readiness and pilot (started 30 December 2026)

- **Refund button check.** The deferred item is obsolete: the old host dashboard page was removed in `c19630e`, and `/webinar/`, `/meet/` and `/instructor/dashboard/` return 404. The refund API and tests remain; no dead UI button was added. See the updated deferred note in section 11.
- **Live smoke checks (HTTP, 30 December 2026).** `/`, `/courses/`, `/courses/certificate-in-computer/`, `/courses/ai-app-development/`, `/apply/`, `/tutorials/`, `/verify/`, `/sitemap.xml` and `/robots.txt` return 200. `/webinar/` and `/instructor/dashboard/` return 404 as expected. Home, catalogue, course pages, search, track filter, Apply dropdown, JSON-LD and sitemap were checked by HTTP across Phases 3.10–3.13.
- **Still needs a person with a browser and login.** 360 px, desktop and keyboard checks for public pages, learner flow (email code, lessons, quiz/exam, project, certificate, verify) and staff flow (owner, desk, instructor), plus the one-course pilot on `certificate-in-computer` after a D1 backup. Sign-up email delivery also needs one real test.
- **Owner data issues to confirm.** Live D1 title “AI APP DEVELOPMENT” is in capitals while catalogue names use title case. Ask the owner to fix it in `/staff/` → Courses → Builder if wanted. Review `OWNER-ACTIONS.md` for stale webinar rows: public webinar pages are retired in the current build.

### Phase 3.15 — Staff dashboard pages and hand checks (started 30 December 2026)

**Goal.** Finish the LMS-style staff experience that Phase 3.14 started: every staff page uses the grouped sidebar, top bar, breadcrumb and one H1; the course workspace keeps its tabs and URL state; and the browser, keyboard and pilot hand checks prove the whole flow.

**State when planning (30 December 2026).** Phase 3.14 shipped the grouped sidebar, page title and breadcrumb, and the course list plus tabbed course workspace. Commit 11c3463 added a back-to-course-list control, initial title/breadcrumb updates and tab keyboard support. Build, check and 352 tests pass. The live staff account is ocatechskill@gmail.com (role owner, active). Manual browser, keyboard and pilot checks are still open.

**Slice 1 — Shell and course list (done).** Grouped sidebar, icons, breadcrumb, role menus, course list, search, new-course panel, workspace tabs, URL state and back-to-list control. Build, check and tests pass.

**Slice 2 — Students page.** Keep the Students / Walk-in sub-tabs. Check the walk-in form, student table, fee status and receipt actions at 360 px and desktop, with JavaScript on and off.

**Slice 3 — Attendance page.** Check the date and batch filters, reload register, present/absent actions and CSV export at 360 px and desktop.

**Slice 4 — Projects page.** Check project submission list, status badges and owner/desk approve or reject actions.

**Slice 5 — Enquiries page.** Check lead list, status filters, search and refresh.

**Slice 6 — Staff page.** Check invites, role choices, staff table and audit log as owner only.

**Slice 7 — AI model page.** Check the free-model list and save action.

**Slice 8 — Course workspace.** Check Curriculum, Classes and groups, Quizzes and exams, Reports, keyboard tab movement, URL back/forward and the back-to-list button.

**Slice 9 — Pilot.** Back up live D1, run one full course cycle on Certificate in Computer with one group and one real learner, then record owner sign-off in OWNER-ACTIONS.md.

**Done when:** all hand checks are ticked with date and name; build, check and tests pass after the last fix; and remaining open items are owner decisions only.

### Phase 3.16 — Live-class media access and instructor controls

**Current implementation.** Learners join a course class from the signed-in course room. Owners and instructors host from `/staff/live/{sessionId}/`. The host room already has participant count/list, mute/remove, raised hands, lower-all, mute-all, screen share, room lock/lobby, invitation links, elapsed time, and separate Leave / End actions. Learners keep mic, camera, chat, raise hand, participants, settings, fullscreen and leave controls; learner invite and screen-share controls are hidden.

- [x] Deployed room-only mic/camera policy for the site and configured JaaS origin; other pages remain restrictive. Display capture is allowed only on host room pages.
- [x] Learner and host audio start muted and video starts off; learner guidance explains the browser permission prompt.
- [x] Keep learner status checks running after the room opens, so the learner closes the Jitsi room and sees the ended state when the instructor ends class.
- [x] Owner confirmed on 2 January 2027 that mic and camera now work in the production room.
- [ ] Hand-check permission denial and recovery, mobile layout, and host/learner flows at 360 px and desktop.
- [ ] Add a host device check before class starts: preview camera, select available devices, test microphone, show a clear permission/error state, then let the instructor explicitly open the room.
- [ ] Make host status more reliable and actionable: show participant camera/mic state, distinguish mute from request-to-unmute (never force-enable a participant’s mic), and make mute-all/lobby/lock state visible with clear failure feedback.
- [ ] Review the mobile host layout: keep the call status and primary actions reachable, make participants a usable drawer, preserve 44 px targets and keyboard/screen-reader labels.
- [ ] Browser-check host and learner at 360 px and desktop, including join/leave/end, screen share, lock/lobby, raised hands, and permission recovery. Recording and livestreaming stay off until the owner confirms the 8x8 entitlement.
- **Scope confirmed:** improve course-linked live rooms only. Keep `/webinar/`, `/meet/` and `/instructor/dashboard/` retired; do not restore the public webinar flow as part of this phase.

### Phase 3.17 — Course-enrolment access and participant controls (planned)

**Review (2 January 2027).**

- **Confirmed rule:** live classes in course modules are for an account enrolled in that course, regardless of whether the course is free or paid. The page, status API and join-token API call `getLiveSessionAccess()` → `getLmsAccess()` before returning a room or token. Access also requires a published course and the requested session to belong to that course. Group-specific extra classes are filtered by the learner’s enrolment group, and sequential lesson locks apply.
- Enrolment records with status `active` **and** `completed` qualify. If “enrolled” should mean active only, that needs a separate owner decision.
- Existing tests cover signed-out, not-enrolled, disabled-account, cross-course, wrong-group and sequential-lock cases. A test explicitly confirms course live joins need no webinar booking or payment rows.
- The host-only “Copy learner link” and “Copy invitation text” controls copy the course room URL, not a join token. Learners can copy or share the page URL manually; the app still checks their account and enrolment. Removing a copy button cannot prevent URL sharing.
- Learner invite and screen-share controls are omitted from the Jitsi toolbar, and the learner response denies display capture. Mic/camera, chat and raise hand remain available; the host retains screen sharing.
- JaaS JWTs currently use `room: "*"` and a four-hour lifetime, and the configured room name is shared across course sessions. The browser must receive the JWT to join, so a learner can inspect and share it. The app’s enrollment check runs when a token is issued; it cannot re-check a copied token at JaaS.
- The host “End class” action updates the LMS session and closes the host’s local iframe. Learners close their iframe when the status poll sees the ended state. The code does not currently request JaaS to terminate the conference or revoke already-issued tokens.

**Recommended implementation order.**

1. **Keep the server-side enrolment gate as the authority.** Make sure every room page, status poll and token-issuing join path continues to use the same course/session/group/sequence check. The copied course URL should remain safe to share because it is not an access token.
2. **Scope tokens to one class.** Give each course session a distinct JaaS room name and issue an exact-room JWT instead of `room: "*"`. Keep tokens out of URLs and shorten expiry to the class window plus a small reconnection grace period. Confirm JaaS requires JWTs for direct room joins and verify room-claim/expiry behavior before changing the shared JWT helper.
3. **Reduce student-side sharing controls where supported.** Implemented locally: hide learner invite and screen-share, deny learner display capture, and retain mic/camera, chat and raise hand. Preserve host screen-share, participant management and room controls. Verify the JaaS toolbar and browser policy in a live learner/host test; toolbar hiding is UX, not authorization.
4. **End the provider room, not only the LMS record.** Check the supported JaaS host command/API for ending a conference and removing participants. If available, trigger it when the instructor ends class; retain the status poll as a fallback. Verify that old tokens cannot rejoin after the class ends.
5. **Add focused checks.** Test active and completed enrolments; free and paid courses; signed-out, unenrolled, disabled-account, cross-course, wrong-group and sequential-lock cases; token scope/expiry; and host/learner end behavior. A shared URL must never mint a token for the wrong account/course.

**Limitations.** No web app can prevent someone from copying a normal URL, taking a screenshot, or sharing account credentials. The important distinction is that a URL is not a credential: every app join must re-check account and course enrolment, and JaaS must require a short-lived token scoped to that class. Concurrent-session limits and attendance alerts can discourage account sharing, but cannot eliminate it and should be a later, owner-approved measure.

**JaaS references checked 2 January 2027:** [8x8 JaaS IFrame API overview](https://developer.8x8.com/jaas/docs/iframe-api-overview) and [Jitsi IFrame API options](https://jitsi.github.io/handbook/docs/dev-guide/dev-guide-iframe/). The latter documents `configOverwrite` and `interfaceConfigOverwrite`; validate the exact options supported by the current JaaS deployment before implementation.

## 7. Free-tier limits to respect in this plan

Based on the values checked on 18 December 2026 (see `OWNER-ACTIONS.md`):
- Workers Free: 100,000 requests/day, 10 ms CPU. Keep lesson pages static or simple D1 reads.
- D1 Free: 5M reads/day, 100k writes/day, 500 MB. Lesson progress writes are small; avoid write on every scroll.
- R2 Free: 10 GB storage, 1M Class A and 10M Class B operations per month. Large videos will use this up fast. Prefer links to YouTube/other host for long recordings, or click-to-load embeds.
- Email: Apps Script relay soft cap 90 sends/day. Invite and reset emails count. Do not add automatic reminder blasts.
- JaaS: 25 monthly active users free. Live classes above that cost per user.
- Groq: shared 80-call daily cap. Do not use AI in the core lesson flow; keep it for chat and the skills check.

## 8. Suggested build order (smallest useful LMS)

1. **3.1** One staff home + invite by email. This removes the most confusion for the least work.
2. **3.2–3.3** Modules, lessons, live lesson type, progress, My courses. One pilot hybrid course.
3. **3.4** Course builder, class groups and reports.
4. **3.5** Hybrid live classes inside the course page.
5. **3.6** Assignments and certificate rule.
6. **3.6b** Learner account shell, profile and data cleanup (built).
7. **3.6c** Staff dashboard shell, sidebar and role menus.
8. **3.7** Quizzes and exams.
9. **3.8–3.9** Free and paid courses, data import and retire old pages (`/prospectus/`, `/meet/`, `/portal/activate/`, merge `/fees/` and `/quote/`).
10. Tutorials move, community tools, question bank and AI grading: only if the owner asks.

## 9. App layout and full feature list

Design rule: do not copy Moodle. Use a modern app shell: a left **sidebar** for the main areas, and **tabs** inside each page for sub-views. The same shell serves learners and staff. Staff see extra menu items based on their role. On a phone the sidebar becomes a bottom bar or a slide-out menu.

Learn from **Thinkific** (course builder and player), **Google Classroom** (simple class work), **TalentLMS** (small admin), **Teachable** (clean dashboard) and **Google Forms** (simple quiz flow). Skip Moodle settings walls, plugin screens and deep gradebooks.

### Course builder instead of a course list

Staff do not see a flat list of 17 courses. They open **Courses → Builder**. Pick a course, then build it from modules, lessons and quizzes:

1. **Course step** — choose a catalogue course (from `data/courses.json`), add a short description, set delivery (self-paced, live or hybrid), set sequential mode on or off, set the certificate rule, publish or keep draft.
2. **Modules** — add, rename, reorder (up/down buttons, no drag-only), publish or hide one module.
3. **Lessons** — add a lesson to a module: type (text, video link, file, link, live class), title, body text (plain paragraphs and lists), resource link or upload, optional duration, order, publish switch. A live class lesson links a scheduled session, so hybrid is built in the same list.
4. **Quizzes and exams tab** — create a quiz (practice) or exam (graded), set pass mark, attempts, timer and result view, write single-choice and true/false questions, reorder, publish and preview.
5. **Preview** — “View as learner” opens the course exactly as a learner sees it.
6. **Publish switch** — nothing is visible to learners until a module and at least one lesson, live class or quiz are published.

Not in the builder at first: certificate designer, badges, prerequisite graphs, SCORM, bulk import, question bank with random draw.

### What to do with the 17 courses and learning paths

- Keep the 17 public course pages. They are the marketing catalogue and feed search. No change.
- Every catalogue course can be built in the builder. Courses with no lessons yet still show the learner: next live class, fee status and materials.
- **Learning paths** stay as ordered lists of courses (`data/courses.json` paths). In the LMS a learner sees a path as a checklist of its courses with progress per course. Path progress = sum of course progress. No new “path builder” at first; staff edit paths in `data/courses.json`.
- Do not duplicate course names. The builder picks the existing catalogue course; it does not create a second course record.

### Learner sidebar

| Menu item | What it shows |
|---|---|
| Home | Next live class, resume last lesson, fee status, shortcuts |
| My courses | Enrolled courses with progress bar and continue button |
| Learning paths | Enrolled or open paths, ordered course checklist with progress |
| Live classes | Upcoming and past classes, join button |
| Quizzes and exams | All quizzes and exams across enrolled courses with status |
| Certificates | Issued certificates with verify code |
| Payments | Fee balance, receipts, payment history |
| Profile | Name, email, phone, password reset by email, sign out |

Course page tabs: **Overview · Lessons · Live classes · Quizzes & exams · Assignments · Certificate**.

### Staff sidebar (by role)

| Menu item | Owner | Front desk | Instructor |
|---|---|---|---|
| Overview | yes | yes | yes |
| Students (walk-in, records, payments) | yes | yes | no |
| Courses (Builder, Classes and groups, Reports) | yes | yes, Builder hidden | yes |
| Attendance | yes | yes | yes |
| Projects | yes | yes | yes |
| Enquiries | yes | yes | no |
| Staff | yes | no | no |
| AI model | yes | no | no |

Payments and Enrolments split into their own sidebar items only when those pages exist. Instructor scopes (own courses and groups) are still open until the owner confirms them.

### Full feature list to include

**Accounts and access**
1. One account for students, webinar attendees and staff (email + password, 6-digit email code).
2. Email confirmation at sign-up. Phone optional.
3. One sign-in page. Staff role comes from the `staff` table.
4. Reset password by email only.
5. Staff invite by email (replaces desk activation codes).
6. Server-side access check on every lesson, live join, quiz start and submit, file and class join (enrolled, paid or allowed by rule).

**Learner area**
7. My courses with progress and resume.
8. Course page with modules and lessons; delivery label for self-paced, live or hybrid.
9. Lesson page with Previous / Mark done / Next; works without JavaScript.
10. Learning paths with per-course progress.
11. Live classes inside the course and in the Live classes menu; date, time, Join and Add to calendar.
12. Quizzes and exams: practice quiz or graded exam, server-side timer, score, pass status, attempts left; works without JavaScript.
13. Assignments: submit a link or file, see staff feedback.
14. Certificates with verify code at `/verify/`.
15. Payments: balance due, receipts, Paystack or bank transfer.
16. Profile and password reset.

**Course builder (staff)**
17. Pick an existing catalogue course.
18. Set delivery (self-paced, live or hybrid), sequential mode, certificate rule and publish switch.
19. Add, rename, reorder and publish modules.
20. Add, edit, reorder and publish lessons: text, video link, file, link, live class.
21. Plain-text editor (paragraphs and lists, no raw HTML).
22. Upload small files to R2 under `lms/{course_slug}/…`.
23. “View as learner” preview.
24. Quizzes and exams builder: quiz or exam, pass mark, attempts, timer, shuffle, result view, single-choice and true/false questions, reorder, publish, preview, attempts list, grant extra attempt.

**Classes and teaching (staff)**
25. Class groups: name, start date, schedule, instructor, mode, capacity, status.
26. Assign learners to a group in one action.
27. Schedule a live class for a group or course; join with the same account. It can be a live lesson in the module order.
28. Attendance per class and per learner, online or marked by hand.
29. Mark lessons done on a learner’s behalf (with an audit log entry).

**Money and records (staff)**
30. Enrolments list with fee status.
31. Payments: ledger, receipts, manual mark as paid, Paystack.
32. Enquiries and leads from the public forms.
33. Reports per course: enrolled, active, completed, quiz/exam pass rate, fees due, next class; CSV export.

**Public site**
34. Catalogue, course pages and paths stay public and work without JavaScript.
35. Public webinars stay open to people without an account.
36. Apply, corporate training and skills check stay as lead tools.
37. Chatbot stays owner-gated; no AI in the core lesson flow.

**Explicitly not included**
- Forums, chat inside courses, comments, social feed.
- Points, badges, streaks, leaderboards.
- Mobile app.
- SCORM, xAPI, plugin marketplace.
- Automatic reminder or summary emails.
- Heavy video hosting of our own; use links or click-to-load embeds.
- Question bank with random draw, multi-answer partial credit, essay or AI grading, camera proctoring, lockdown browser.
- Moodle-style question types, gradebook formulas and plugin settings.
- Public learner lists, ratings or testimonials.

## 10. Open questions for the owner

All owner questions are in Phase 3.0. In short:

- Which course is the pilot? Suggest a hybrid course (Certificate in Computer Application) and one path course (Frontend Development).
- Are text, links and small files enough at first, or is recorded video a must?
- For hybrid courses: are live classes required to pass, or optional? How many live classes per course?
- Which quiz question types at first (suggest single choice and true/false)? Suggest pass mark 60% and 2 attempts, set per quiz by staff.
- What is the exact certificate rule (lessons done, exam passed, live attendance, project approved, fees settled)?
- Do we keep public webinar booking without an account?
- Do we retire the tutorials section or move it into the LMS as free lessons?
- Keep the installation services and corporate quote as separate business pages?
- Who are the staff roles: owner, front desk, instructor? Who can publish content and mark payments?

## 11. Other open engineering tasks (from the old implementation plan)

The old plans were removed. Their still-open items are kept here.

### R2 file registry and retention (started 2 January 2027)

- [x] Add migration `058-storage-registry.sql` and matching `storage_objects` table to `db/schema.sql`. R2 remains the byte store; D1 records object key, purpose, uploader, original name, content type, size, student/course scope and project link.
- [x] New uploads write the registry after the R2 put. If D1 registration fails, the Worker attempts to remove the just-uploaded object and reports a storage error.
- [x] Project submissions accept only a registered upload owned by that learner, then link it to the enrolment. External HTTPS links continue to work.
- [x] Student erasure reads registered keys and retains failed deletions as `delete_pending`; legacy submission keys are still found by R2 listing.
- [x] LMS lesson saves link registered course files to the lesson; replacing a file or deleting the lesson clears the registry link without deleting the R2 object.
- [x] Add the staff Files page with name/course/key search, status filtering and a 100-result cap. Instructors see catalogue files plus files for courses they own or teach; the owner can see learner uploads. Only unlinked LMS files can be removed, and the owner can retry pending R2 cleanup after the API confirms there are no lesson or project references.
- [x] Implement the owner-approved retention rule: assignment uploads and course-progress ticks become eligible six months after `enrolments.completed_at`. Reopening an enrolment clears the completion date; completing it again starts a fresh period. Only files linked to that enrolment are eligible; progress shared with another enrolment is retained.
- [x] Add owner-only retention review, hold/release history, and per-enrolment cleanup approval. Cleanup is never automatic; shared lesson materials, lesson notes/activity, receipts, financial records and certificates are excluded.
- [x] Mark assignment objects pending before R2 deletion and deny learner downloads while pending. Failed R2 deletion remains retryable from the Files page; progress is preserved until the deletion succeeds.
- [x] Add migration `059-retention-holds.sql` for owner holds and per-enrolment cleanup tracking, with matching fresh-schema coverage.
- [x] Export a D1 backup, apply migrations 058 and 059 in order, and deploy the Worker on 2 January 2027.
- [ ] Consider direct-to-R2 uploads only if the existing 4 MB Worker-proxy limit becomes a real owner requirement; do not add S3 credentials now.

### Deferred or optional

- [ ] **Split `tools/build.mjs`** into `tools/pages/*.mjs` modules. Housekeeping only; do last or when the file becomes hard to maintain.
- [ ] **Cloudflare Access for `/portal/admin*`** once a custom domain is on Cloudflare. Blocked on the custom domain; see `SETUP.md` §19.
- [ ] **Data-driven materials and software catalog.** Deferred: the inline catalog works and is zero-dependency.
- [ ] **Certificate PDF download polish.** Deferred: zero-dependency PDF generation is not practical; the certificate code and `/verify/` link already work.
- [ ] **Webinar join-page countdown (optional).** The join page already waits, polls status and opens the room. A plain date and time is enough; any countdown must respect `prefers-reduced-motion`.
- [x] **Refund button in the host dashboard (obsolete).** The old host dashboard was removed in `c19630e`, and `/webinar/`, `/meet/` and `/instructor/dashboard/` return 404. The `/api/instructor/class/refund` route and its tests stay for now. Add a refund button only if the owner asks to restore public webinars and a host screen.

### Owner-blocked

Details and current site behaviour are in [OWNER-ACTIONS.md](../OWNER-ACTIONS.md). Do not publish stronger claims until the owner answers.

- [ ] **Refund drill.** Owner to run the ₦100 Paystack test-mode drill once (steps in `SETUP.md` §19).
- [ ] **Growth review point.** Re-read this plan at 20 active students and again at 100.
- [ ] **Confirm online course list.** Current split: 15 online; Hardware Maintenance & Wi-Fi Networking and CCNA are in person only.
- [ ] **Confirm on-site corporate coverage wording.** Candidate: Onitsha, Nkpor, Obosi, Awka and nearby towns.
- [ ] **Confirm corporate quote form and handoff.** The form collects organisation, team size, topic, format and location; owner to confirm the lead email/WhatsApp details are complete.
- [ ] **Computer skills check review.** Confirm pass mark (80%, 20/25), 25-minute limit, band wording, AI/fallback note tone and the “nothing stored” policy.
- [ ] **Publicise `/webinar/`.** Share the page on WhatsApp or Facebook when a session is planned.
- [ ] **Recording and livestreaming.** Stay off while 8x8 treats them as paid entitlements. If the account has them, confirm and enable in the host token.

### Decided not to build (unless the owner changes the decision)

- Automatic “new session scheduled”, “we are live”, reminder, nudge or summary emails. Manual host reminders only; verification, account and invite email stays.
- Public guest link without registration.
- Paid 8x8 features (recording, livestreaming, transcription, outbound calls). Tokens keep these `false`.
- Corporate outreach scripts and marketing add-ons such as a print-to-PDF proposal.

### Checks for any change

```bash
node tools/build.mjs
node tools/check.mjs
node --test tests/
```

Update `OWNER-ACTIONS.md` when an owner decision or asset changes; update this file when engineering work ships.

### Phase 3.6b modern learner dashboard and cleanup (built 29 December 2026)

- [x] **Account pages with sidebar and tabs.** `/portal/`, `/portal/courses/`, `/portal/live/`, `/portal/quizzes/`, `/portal/certificates/` and `/portal/profile/` are rendered by the Worker with one shared account sign-in. Course pages use tabs: Overview, Lessons, Live classes, Final project, Certificate.
- [x] **Profile settings.** Name and phone edit; password change with current password; email change by current password, code to the new address, notice to the old address, and other sessions signed out.
- [x] **Old dashboard removed.** The old fee/webinar dashboard page and asset are no longer built. Old webinar pages redirect to `/portal/live/`.
- [x] **Custom courses from the builder.** Staff can create a custom course with title and price, add content, then publish. Price can be edited on any course. Custom course pages are served by the Worker at `/courses/{slug}/`.
- [x] **Demo data removed from live D1** after backup `backups/2026-12-29-before-cleanup.sql`. Cleanup SQL is `db/maintenance/2026-12-29-clean-demo-data.sql`. Migration 038 applied.
- [x] **Certificate in Computer created as a draft** with default fee ₦30,000 (`lms_courses.is_custom = 1`). Publish it from the builder after adding content.
- [ ] **Owner confirm the starter course.** Confirm the title “Certificate in Computer”, the default fee ₦30,000, the summary and the content before publishing.
- [ ] **Hand-check layout.** Check the sidebar and tabs at 360 px, desktop, and keyboard focus.

### Phase 3.6c staff dashboard shell (built 29 December 2026)

- [x] **Sidebar and top bar on `/staff/`.** The old tab row is replaced by a sidebar on desktop and a top bar with drawer on mobile. Links are real links with `/staff/?page=` URLs. The public site header is not shown above the staff shell.
- [x] **Overview page.** The 4 stat cards use a grid that fits at 360 px, with wrapping values. The header no longer sits over the heading.
- [x] **Pages and tabs.** Overview, Students (Students, Walk-in), Courses (Builder, Classes and groups, Reports), Attendance, Projects, Enquiries, Staff (Staff, Invites, Audit log) and AI model. Existing `?tab=courses` and `?tab=live` links open Courses.
- [x] **Role menus.** Owner sees all. Desk sees Overview, Students, Courses (no Builder), Attendance, Projects and Enquiries. Instructor sees Overview, Courses, Attendance and Projects. A hidden page URL opens the role home. APIs still refuse the action.
- [x] **Remove old Classes tab.** The legacy materials form is gone. Live classes stay in Courses → Classes and groups.
- [ ] **Hand-check layout.** Check owner, desk and instructor at 360 px, desktop and keyboard focus. Check every existing staff tool still works.
