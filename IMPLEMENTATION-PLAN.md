# OCATECH implementation plan

**Status:** active master plan (merged 2026-12-09). Supersedes archived plans in `docs/archive/` (portal rebuild/revision/feature plans + merged online/corporate and pretest plans). Remaining owner confirmations and missing media live in `OPEN-QUESTIONS.md` and `ASSETS-TODO.md`.

**Scope:** the student portal and the money path — enrolment, payment, receipt,
account, admin). Public website is live; portal trust fixes (Phase 11) are the current P0.

**Ground rules for every phase**

1. A phase ships whole or not at all. The site must work after each phase, and
   no existing student may be locked out.
2. Every schema change is a new file in `db/migrations/`, and `db/schema.sql`
   is updated in the same commit so a fresh database matches a migrated one.
3. Every phase adds tests before it is called done. `node --test tests/` must
   pass, plus `node tools/build.mjs` and `node tools/check.mjs`.
4. Owner-facing notes stay plain English. No jargon in `SETUP.md`.
5. Do not open enrolment to real students until **Phase 0 and Phase 1** are
   both deployed.

**Effort figures are estimates for one developer, not commitments.**

---

## Archived/merged plan sources

- docs/archive/STUDENT-PORTAL-PLAN.md (archived, superseded)
- docs/archive/PORTAL-REBUILD-PLAN.md (archived, superseded)
- docs/archive/FEATURE-IMPLEMENTATION-PLAN.md (archived, completed)
- docs/archive/REVISION-01.md (archived, implemented)
- docs/archive/ONLINE-AND-CORPORATE-TRAINING-PLAN.md (merged into Phase 9)
- docs/archive/PRETEST-PLAN.md (merged into Phase 10)

## Phase map

| Phase | Name | Why it exists | Blocks going live? | Est. |
| :---: | :--- | :--- | :---: | :---: |
| 0 | Stop the bleeding | Two reproduced bugs take money without delivering the course | **Yes** | 1 day |
| 1 | One student, many enrolments | The schema cannot represent a second course | **Yes** | 3–4 days |
| 2 | Atomic, correct money | Fulfilment is 6 unbatched writes; overpayment is possible | **Yes** | 3 days |
| 3 | Identity at checkout | Students pay with no email and never get a receipt | **Yes** | 2 days |
| 4 | Refunds and published policy | No refund path exists anywhere in the code | No | 2 days |
| 5 | Account recovery and staff access | No self-service reset; one shared admin password | No | 2–3 days |
| 6 | Privacy and NDPA | `/privacy` covers enquiries only | No | 2 days |
| 7 | Website consolidation | Four competing plan docs, duplicated policy copy | No | 1–2 days |
| 8 | Operating readiness | Nobody has run a backup or a refund drill | Before ~20 students | 2 days |

---

## Phase 0 — Stop the bleeding

**Goal:** a payment can no longer take money and fail to enrol, and a second
course can no longer be sold until the schema supports it.

**What is broken right now (both reproduced against the real `db/schema.sql`):**

- `functions/lib/payments.js` → `ensureStudent()` still inserts a `pin_hash`
  column that `db/schema.sql` does not have. On a fresh database every purchase
  throws `table students has no column named pin_hash`. `db/migrations/006-retire-pins.sql`
  dropped the column; `db/portal-schema.sql` and `db/payments-schema.sql` still
  declare it, which is how the drift survived.
- Buying a second course re-uses `enrol:${studentId}` as the ledger reference.
  The `INSERT OR IGNORE` silently discards the new charge, so the student is
  charged ₦250,000 and pays ₦450,000, keeps the first course, and gets no
  materials for the second.

### Tasks

- [x] **0.1 — One schema, one truth.** Delete `db/portal-schema.sql` and
      `db/payments-schema.sql`. If they are wanted for reference, move them to
      `docs/archive/` with a one-line "do not run" note at the top. `db/schema.sql`
      plus `db/migrations/` is the only runnable schema.
- [x] **0.2 — Fix `ensureStudent`.** Drop `pin_hash` from the column list and
      remove the corresponding `''` value. The student row is created with
      `password_hash` defaulting to `''`, which is already the correct "not yet
      activated" state.
- [x] **0.3 — Retire the stale migration note.** `006-retire-pins.sql` cannot run
      on a fresh database (no `DROP COLUMN IF EXISTS`). `db/migrations/007-schema-drift.sql`
      reconciles indexes and cleans up legacy PIN attempt rows idempotently on
      both fresh and migrated databases.
- [x] **0.4 — Block second-course sales temporarily.** In `functions/api/pay/init.js`,
      after normalising the phone, look up an existing student. If that student
      has an active enrolment for a **different** course, return HTTP 409 with:
      "You are already enrolled on {course}. To add {other course}, talk to the
      front desk on WhatsApp and we will set it up." This is a stopgap; Phase 1
      removes it and supports the real thing.
- [x] **0.5 — Tests that fail today, pass after 0.2.** `tests/enrolment.test.mjs` New `tests/enrolment.test.mjs`
      using the in-memory D1 shim:
      - purchase on a database built from `db/schema.sql` creates exactly one
        student and one charge;
      - a replayed webhook credits once;
      - a second course for the same phone either enrols correctly (Phase 1) or
        is refused with 409 (Phase 0) — assert the current expectation, flip it
        in Phase 1.

### Verification

```bash
node tools/build.mjs
node tools/check.mjs
node --test tests/
```

Manual, once, against a scratch D1: run the pay-init → webhook sequence for one
course and confirm `students`, `ledger_entries` and `payments` all agree.

### Owner action

None. This is internal.

### Rollback

Revert the commit. No data is destroyed by Phase 0.

---

## Phase 1 — One student, many enrolments

**Status:** complete (December 2026). Migration 015 removed the last course and
money columns from `students`.

**Goal:** a student is a person. A course they bought is an enrolment. Everything
that is per-course (fee, batch, materials, attendance, project, certificate)
hangs off the enrolment, not the student.

This is the single most important change in the plan. Until it lands, every
downstream feature is a special case.

### Migration `db/migrations/008-enrolments.sql`

```sql
-- A student is a person; an enrolment is a course they bought.
CREATE TABLE IF NOT EXISTS enrolments (
  enrolment_id   TEXT PRIMARY KEY,          -- OCA-2026-001-WEB
  student_id     TEXT NOT NULL,
  course_slug    TEXT NOT NULL,
  course_title   TEXT NOT NULL,
  batch_schedule TEXT,
  total_fee_kobo INTEGER NOT NULL,
  status         TEXT NOT NULL DEFAULT 'active'
                 CHECK (status IN ('active','completed','withdrawn','transferred')),
  enrolled_at    TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at   TEXT,
  UNIQUE (student_id, course_slug)
);

CREATE INDEX IF NOT EXISTS idx_enrolments_student ON enrolments(student_id, status);
CREATE INDEX IF NOT EXISTS idx_enrolments_course  ON enrolments(course_slug, status);

-- Backfill: every existing student becomes one enrolment.
INSERT OR IGNORE INTO enrolments
  (enrolment_id, student_id, course_slug, course_title, batch_schedule,
   total_fee_kobo, status, enrolled_at)
SELECT student_id || '-' || upper(substr(replace(course_slug, '-', ''), 1, 3)),
       student_id, course_slug, course_title, batch_schedule,
       total_fee * 100,
       CASE status WHEN 'completed' THEN 'completed' ELSE 'active' END,
       enrolled_at
FROM students;

-- Scope money to the enrolment it belongs to.
ALTER TABLE ledger_entries ADD COLUMN enrolment_id TEXT;
ALTER TABLE payments        ADD COLUMN enrolment_id TEXT;
ALTER TABLE attendance      ADD COLUMN enrolment_id TEXT;

UPDATE ledger_entries
   SET enrolment_id = (SELECT enrolment_id FROM enrolments e
                        WHERE e.student_id = ledger_entries.student_id
                        ORDER BY e.enrolled_at LIMIT 1)
 WHERE kind = 'charge' AND enrolment_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_ledger_enrolment ON ledger_entries(enrolment_id, created_at);
```

`project_submissions.student_id UNIQUE` and `attendance UNIQUE(student_id, date)`
both have to become per-enrolment. SQLite cannot drop a constraint, so the
migration rebuilds those two tables:

```sql
CREATE TABLE project_submissions_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  enrolment_id TEXT NOT NULL UNIQUE,
  student_id TEXT NOT NULL,
  project_title TEXT NOT NULL,
  project_url TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  trainer_feedback TEXT,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT
);

INSERT INTO project_submissions_new
  (enrolment_id, student_id, project_title, project_url, notes, status,
   trainer_feedback, submitted_at, reviewed_at)
SELECT (SELECT enrolment_id FROM enrolments e WHERE e.student_id = s.student_id
         ORDER BY e.enrolled_at LIMIT 1),
       s.student_id, s.project_title, s.project_url, s.notes, s.status,
       s.trainer_feedback, s.submitted_at, s.reviewed_at
FROM project_submissions s;

DROP TABLE project_submissions;
ALTER TABLE project_submissions_new RENAME TO project_submissions;

-- attendance: same pattern, UNIQUE(enrolment_id, date)
```

Do the backfill **before** deploying the code that writes the new columns, so
there is never a window where new rows land with a `NULL` enrolment.

### Code changes

- [x] **1.1 — `students` is identity only.** `db/migrations/015-students-identity.sql`
      backfills any missing enrolment and fee charge, then drops `course_slug`,
      `course_title`, `total_fee`, `amount_paid`, `balance_due` and
      `batch_schedule`. New code writes identity columns only. Course, batch and
      fee are read from `enrolments`; money totals are summed from
      `ledger_entries`. The admin directory and printed statement still return
      the same field names, derived at read time, so no screen changed.
      `recomputeStudentBalance` is now read-only. `db/schema.sql` matches 015.
- [x] **1.2 — `ensureEnrolment(db, payment, courseSlug)`** in `functions/lib/payments.js`:
      find-or-create the student by phone, then `INSERT OR IGNORE` the enrolment,
      then return `{ studentId, enrolmentId, created }`. Enrolment ID is
      `{studentId}-{3-letter course code}`, and a collision means "already
      enrolled on this course", which is the correct idempotent answer.
- [x] **1.3 — Ledger charge is per enrolment:** `reference: 'enrol:' + enrolmentId`,
      `enrolment_id: enrolmentId`, amount `total_fee_kobo`.
      This is what removes the second-course bug at the root.
- [x] **1.4 — `recomputeStudentBalance` takes an enrolment scope.** Two functions:
      `recomputeEnrolmentBalance(db, enrolmentId)` (what the portal shows) and
      `recomputeStudentBalance(db, studentId)` (a sum of the student's enrolments,
      for the desk view).
- [x] **1.5 — `functions/api/pay/init.js` accepts an existing student.** If the
      phone belongs to a student, the intent is for a *new enrolment* on that
      student; otherwise create both. Remove the Phase 0 409 guard.
- [x] **1.6 — `functions/api/portal/materials.js`** selects by every active
      enrolment plus `'all'`. Each material carries its `course_slug`.
- [x] **1.7 — `functions/api/portal/me.js`** returns
      `{ student: {...}, enrolments: [{ enrolment_id, course_slug, course_title, total_fee, amount_paid, balance_due, batch_schedule, status }] }`.
      The old top-level `course_title`/`balance_due` still point at the primary
      course so a cached dashboard bundle does not break. Each enrolment also
      carries its own `duration`, `level`, `outcomes`, `tools` and
      `final_project`, so two courses never share learning content. Topic
      progress is stored per `enrolment_id` in the browser.
- [x] **1.8 — `assets/js/portal-dashboard.js`** renders one card per enrolment,
      with a pay button for each course. A course picker above the software,
      topics and final-project cards switches the learning path; a student with
      one course sees no picker. The project-submission picker only changes the
      submission form, not the topics card.
- [x] **1.9 — `functions/api/portal/admin.js`** has `add-enrolment`,
      `update-enrolment` (batch, fee, status) and `withdraw-enrolment`. The admin
      directory has a **Courses** button that lists every course, adds one, edits
      one, and withdraws one. **Graduate** sits on each course row.
- [x] **1.10 — Certificates** carry `enrolment_id` (`009-certificates.sql`). The
      certificate code is the enrolment number. `/verify` names the course, the
      dashboard shows a certificate on its course card, and the person only shows
      Graduated when every course is completed.
- [x] **1.11 — `db/schema.sql`** matches the migrated shape, and the two rebuilt
      tables appear in their new form.

### Progress

Done: `008-enrolments.sql`, `009-certificates.sql`, the matching `db/schema.sql`
shape, `ensureEnrolment`, per-enrolment charges, `recomputeEnrolmentBalance`, the
Phase 0 409 removed, the desk paths (`new-student`, `record-payment`, the fee
change in `update-student`) scoped to an enrolment, `enrolments` returned by
`/api/portal/me`, materials for every active course, one dashboard card per
course, the admin **Courses** panel for adding, editing and withdrawing one
course, per-course graduation with one verifiable certificate per course, and
per-course attendance and capstone submissions (`010-course-records.sql`).

Still open: `1.1` (stop writing the course columns on `students` — kept for one
release so cached bundles do not break) and per-course syllabus progress.

A two-course student is now charged, enrolled, displayed, payable, graduated,
marked present and given a capstone review correctly for each course. The
syllabus roadmap and software toolkit still follow the primary course.

### Acceptance

- Two courses, one student: `SELECT * FROM enrolments WHERE student_id = ?`
  returns 2 rows; the ledger has two `charge` rows with distinct references; the
  portal shows two cards with the right materials each.
- Buying the same course twice is idempotent — no second charge, no error.
- Existing students from the backfill can still sign in, see their course, and
  post a project submission.
- `node --test tests/` covers: new student + 1 course; existing student + 2nd
  course; same course twice; backfill correctness on a fixture database.

### Rollback

`enrolments` and the added columns are additive, so the old code keeps working
if `1.5`–`1.8` are reverted. The only irreversible step is the
`project_submissions` rebuild — take a D1 export first.

```bash
npx wrangler d1 export oatech_db --remote --output=backup-before-phase1.sql
```

---

## Phase 2 — Atomic, correct money

**Goal:** a payment either fully applies or does not apply at all, and a student
can never pay more than they owe by accident.

Today `fulfilPayment` performs six separate `await`s: charge, credit, payment
update, lead update, balance recompute, email. A failure between the charge and
the credit leaves a student owing money they have already paid, and there is no
recovery path.

### Tasks

- [x] **2.1 — Wrap the money writes in `env.DB.batch()`.** D1 batches are
      transactional. Put these in one batch, in this order:
      1. `INSERT OR IGNORE` the enrolment charge
      2. `INSERT OR IGNORE` the payment credit
      3. `UPDATE payments SET status='success', applied_at=datetime('now') …`
      4. `UPDATE leads SET status='paid'` (when `lead_id` is present)
      Then recompute the balance and send the email **after** the batch commits.
      Email failure must never undo a payment — log it and continue (that is
      already the behaviour; keep it).
- [x] **2.2 — Flag and surface overpayments.** If `amountKobo > outstanding`,
      still record the payment (the money is real), mark the ledger note
      `(overpaid; refund due)`, warn in logs, and return `{ ok: true, overpaidKobo }`
      so the desk can refund the difference. Never silently absorb it.
- [x] **2.3 — Reject stale intents.** `pay-balance.js` computes the balance from
      the ledger at init time, and `fulfilPayment` fails closed with
      `amount-mismatch` (and alerts `NOTIFY_EMAIL`) if a `balance_clearance`
      intent exceeds the current outstanding balance after a desk payment or waiver.
- [x] **2.4 — Log the fake-email fallback.** While email is still optional
      before Phase 3, `pay/init.js` and `pay-balance.js` log a `payments: no-email`
      warning whenever the `${phone}@student.ocatech.workers.dev` fallback is used.
- [x] **2.5 — A receipt endpoint that reads the ledger.** `/api/pay/receipt.js`
      returns that payment's own ledger amount and the balance immediately after
      it, so a later payment or refund does not rewrite an old receipt. Every
      statement row links to its receipt. Students and the desk see the full
      version; anonymous visitors still get the redacted public view.
- [x] **2.6 — Write the missing ledger kinds.** Admin `refund` and `waiver`
      actions (Phase 4) write `kind='refund'` and `'waiver'` as append-only
      entries. `recomputeStudentBalance` and `recomputeEnrolmentBalance` derive
      `paid`, `waived`, `refunded`, `settled` and `balance` from them.

### Tests (`tests/payments.test.mjs`, expanded from 6 to ~20)

Currently the file only covers `verifyWebhookSignature` and `generateNumericCode`.
There is zero coverage of fulfilment, which is where the money is.

- [x] duplicate webhook (same reference, twice) credits once
- [x] webhook for an unknown reference returns `unknown-reference` and writes nothing
- [x] amount mismatch (under and over) writes nothing
- [x] currency mismatch writes nothing
- [x] second course charges and credits the right enrolment (Phase 1)
- [x] a failure injected mid-batch leaves **no** partial ledger rows
- [x] `balance_due` equals `charge âˆ’ payments âˆ’ waivers + refunds` after each case
- [x] overpayment returns `overpaidKobo` and does not inflate the balance
- [x] stale `balance_clearance` intent fails closed after a desk payment
- [x] a replayed *activation* email does not re-send

### Acceptance

`node --test tests/` green, and one manual Paystack **test-mode** transaction
using `pk_test`/`sk_test` for ₦100 confirmed end to end: intent → pay → webhook →
ledger → portal balance.

---

## Phase 3 — Identity at checkout

**Goal:** every paying student has a real email address, and gets their own
receipt without asking.

Right now `tools/build.mjs` renders the email field without `required`, and
`sendPaymentEmail` only ever mails `NOTIFY_EMAIL`. The student buys a course and
hears nothing.

### Tasks

- [x] **3.1 — Require email in the checkout form** (`required`, `type="email"`,
      `autocomplete="email"`, field-tied error) when paying via Paystack, while
      keeping phone as the primary identifier and allowing optional email for
      non-payment enquiries.
- [x] **3.2 — Validate server-side in `pay/init.js`.** Reject a missing or
      malformed email with a 400 before creating a Paystack intent or lead row,
      and stop sending fake `@student.ocatech.workers.dev` addresses.
- [x] **3.3 — Send the student their own email** on successful fulfilment:
      amount, course, plan, remaining balance, student ID, reference, and a
      "set your password" link. `sendPaymentEmail` sends to `NOTIFY_EMAIL`
      (internal) and `sendStudentReceiptEmail` sends to `payment.email` when a
      verified `RESEND_FROM` sender is configured (not `resend.dev`).
- [x] **3.4 — Activation by email.** `sendStudentReceiptEmail` calls
      `issueAuthToken(kind='activate')` for unactivated students so they can set
      a password from their receipt email at `/portal/activate/` (once `RESEND_FROM`
      is set to a verified domain).
- [x] **3.5 — Never leak personal data on unauthenticated receipts.**
      `/api/pay/receipt.js` strips `name`, `phone`, `email` and `student_id` from
      its redacted public response; full details require the student or desk session.

### Acceptance

Manual, test-mode: a fresh phone + fresh email buys a course, receives the email,
sets a password from the link, signs in, and sees the course. The same flow with
a blank email is refused at `/api/pay/init` with a readable message.

---

## Phase 4 — Refunds and published policy

**Goal:** the centre can give money back and record it, and a student can read
the rules before paying.

There is no `/terms/` or refund page in `dist/` yet. The ledger path exists:
refunds and waivers can be recorded from the admin **Courses** panel.

### Tasks

- [x] **4.1 — Admin `refund` action.** Takes the student, enrolment, amount and
      reason. Writes an append-only `ledger_entries` row with `kind='refund'` and
      a generated reference. Recomputes the enrolment balance. Refuses when the
      amount exceeds cash paid less earlier refunds; a second SQL guard makes two
      rapid clicks safe. **This records a refund done at the desk or in the
      Paystack dashboard; it does not call the Paystack refund API.**
- [x] **4.2 — Admin `waiver` action** for scholarships and staff discounts:
      `kind='waiver'`, same guards, capped at the outstanding balance.
- [x] **4.3 — Publish the policy.** Published at `/refund-policy/` and linked from
      the footer, `/fees/`, and receipt email (omitted from the checkout form per
      owner instruction). Covers the confirmed rules: non-refundable tuition and
      ₦10,000 deposit after payment; refund within 3–5 business days if OCATECH
      cancels without rescheduling; requests via 62 New Market Road or WhatsApp.
- [x] **4.4 — `/terms/`** published at `/terms/` using owner-confirmed rules:
      missed classes cannot be redone; lab computers and equipment must be
      handled with care; materials are for personal study only (no resale or
      redistribution); certificate requires finishing classes, clearing the
      capstone, and settling full tuition.
- [x] **4.5 — Link both from `tools/build.mjs`** footer and add them to
      `tools/check.mjs` link verification.

### Owner action

Completed — both `/refund-policy/` and `/terms/` are confirmed and published.

---

## Phase 5 — Account recovery and staff access

**Goal:** a student who forgets their password is not stuck, and staff actions
are attributable.

### Tasks

- [x] **5.1 — Self-service reset.** Added `functions/api/auth/forgot.js`,
      `functions/api/auth/reset.js`, shared `functions/lib/auth-redeem.js`, and
      `/portal/reset/`. Responds with generic confirmation (zero account
      enumeration), rate-limits per IP and per email, and sends `kind='reset'`
      links automatically once `RESEND_FROM` is a verified domain.
- [x] **5.2 — Add the link to the sign-in page** (`/portal/login/` → `/portal/reset/`,
      keeping WhatsApp beside it) and to student receipt emails.
- [x] **5.3 — Password hashing measured against the CPU budget.**
      `functions/lib/auth.js` keeps `DEFAULT_ITERATIONS = 10000`. Measured with
      the same WebCrypto call: 10,000 ≈ 5 ms, 100,000 ≈ 41 ms, 200,000 ≈ 83 ms.
      Workers Free allows about 10 ms CPU per request, so 10,000 is already the
      ceiling; raising it on Free would make sign-in fail. The measured numbers
      and the reason are in the code comment, `.dev.vars.example` and `SETUP.md`
      §19. On Workers Paid set `PIN_ITERATIONS=600000`; the rehash-on-login path
      already upgrades every student the next time they sign in.
- [x] **5.4 — Named admin accounts.** Each staff member signs in with email +
      password under `staff` (`db/migrations/012-staff-accounts.sql`), with two
      roles (`desk` vs `owner`) enforced server-side and in `/portal/admin/`.
      Every action attributes `admin_audit.actor` to `"Name (role)"`. The shared
      `ADMIN_PASSWORD` stays active as an owner fallback until retired.
- [x] **5.5 — `update-student` edits identity only.** It now writes `name`,
      `phone` and `email`; course, batch and fee are changed only through the
      Courses panel (`update-enrolment`), which already audits the change.

---

## Phase 6 — Privacy and NDPA

**Goal:** the privacy page describes what the portal actually stores.

### Tasks

- [x] **6.1 — Rewrite `/privacy`.** Covers enquiries, student accounts (name,
      phone, email, password hash, sessions), Paystack payments & fee ledger,
      attendance, submissions and R2 files, and certificates — with what, why
      (lawful basis), retention, and who can see it.
- [x] **6.2 — Retention periods** published: enquiries 12 months, financial and
      certificate records 7 years after the last payment, R2 uploads for the
      course duration plus 6 months, auth logs/tokens 7 days, sessions 14 days.
- [x] **6.3 — Rights and contact.** Access, correction, deletion, `ocatechskill@gmail.com`
      contact, and the NDPC complaint route.
- [x] **6.4 — Breach note.** States that personal-data breaches are assessed by the
      Centre Director (`ocatechskill@gmail.com`) and reported to the NDPC within
      72 hours of becoming aware.
- [x] **6.5 — Consent at checkout.** Records `consent_at` and `policy_version` on
      both `payments` and `leads` (`db/migrations/011-privacy-consent.sql` +
      `db/schema.sql`).
- [x] **6.6 — Data export and delete per student**, in `/portal/admin/`
      (`export-student` JSON download excluding `password_hash`, and
      `erase-student` scrubbing PII, sessions, leads, attendance, projects,
      certificates and R2 files while keeping legal `ledger_entries`).
- [x] **6.7 — Marked as a draft for owner review** in `OPEN-QUESTIONS.md`, on
      `/privacy/`, and in HTML comments (not formal legal advice).

---

## Phase 7 — Website consolidation

**Goal:** one plan, one set of policy pages, no duplicate sources of truth.

### Tasks

- [x] **7.1 — Archive the superseded docs.** `STUDENT-PORTAL-PLAN.md`,
      `PORTAL-REBUILD-PLAN.md`, `FEATURE-IMPLEMENTATION-PLAN.md` and
      `REVISION-01.md` moved to `docs/archive/` with headers pointing here.
      Four overlapping plans in the repo root is how the `pin_hash` drift
      happened in the first place.
- [x] **7.2 — Delete the duplicate schema files.** Confirmed `db/` holds only
      `db/schema.sql` plus `db/migrations/`.
- [x] **7.3 — Check for duplicated policy copy.** Confirmed `/privacy/`, `/fees/`,
      and `/refund-policy/` keep one source per claim (`content/site.mjs`).
- [x] **7.4 — Tokenise CSS and trim `!important`.** Replaced all 16 hardcoded
      `#012d96` values with `var(--logo-blue)` (expressed once as a custom
      property), replaced footer/contact/about `!important` overrides with scoped
      selectors (dropping total `!important` from 53 to 32), and kept CSS at
      ~24 KB gzipped (under the 40 KB compressed budget).
- [ ] **7.5 — Split `tools/build.mjs`** into `tools/pages/*.mjs` modules
      (carried over from the archived rebuild plan).
- [ ] **7.6 — Cloudflare Access for `/portal/admin*`** (carried over from the
      archived rebuild plan; blocked on pointing a custom domain at Cloudflare).

This phase is housekeeping. Do it last, or whenever the repo gets confusing.

---

## Phase 8 — Operating readiness

**Goal:** the centre can survive a mistake without the developer.

### Tasks

- [x] **8.1 — A backup you have restored once.** Commands are in `SETUP.md`
      §17. The drill was run on 8 December 2026: a live `wrangler d1 export`
      restored into a throwaway local database with 19 tables, 1 student,
      1 enrolment and 3 ledger rows, then the dump was deleted. Repeat the same
      test every Friday with the new export; keep the file off the repo.
- [x] **8.2 — An alert that reaches a human.** Payment anomalies (`bad-intent`,
      `amount-mismatch`, `currency-mismatch`, `stale-balance-intent`,
      `overpayment-refund-due`, and webhook/verify errors) log to `payment_alerts`
      (`db/migrations/013-payment-alerts.sql`). A daily Cloudflare Cron Trigger
      (`0 7 * * *`, plus `admin?action=send-digest`) emails a digest to `NOTIFY_EMAIL`.
- [ ] **8.3 — A refund drill.** Step-by-step ₦100 test-mode drill written in
      `SETUP.md` §19; owner to execute once with `sk_test_` before launch.
- [x] **8.4 — A one-page desk script**: plain-English receptionist guide added
      to `SETUP.md` §18 covering walk-ins, cash/POS payments, password resets,
      refunds, and verifying stuck Paystack receipts.
- [x] **8.5 — Review point decided.** Re-read this plan at 20 active students
      and again at 100. Both milestones, and what to check at each one, are
      recorded in `SETUP.md` §19. The decision is made; the owner still has to
      run the first review when the centre reaches 20.

---

## Deliberately out of scope

Written down so nobody adds them by accident:

- Multi-tenant or multi-branch support.
- Passkeys, SSO, SAML, SCIM, device trust.
- A CMS or admin UI for the public marketing pages.
- Automated Paystack reconciliation beyond the daily digest.
- Native mobile apps. The portal is a phone-first web app and stays one.

---

## Phase 9 - Online & Corporate (merged from online-and-corporate-training-plan.md)

**Status:** mostly implemented (2026-12-09). Plan archived at docs/archive/ONLINE-AND-CORPORATE-TRAINING-PLAN.md.

### Implemented
- [x] **9.1 - Corporate page.** /corporate-training/ is live, in nav/footer/sitemap, with B2B framing, delivery options, process, FAQ and proposal form (	ype=team).
- [x] **9.2 - Delivery/mode data.** data/site.json delivery includes in-person and live online for selected courses.
- [x] **9.3 - Apply mode.** /apply/ offers In person / Live online; unctions/api/apply.js and payment flow validate/store mode and reject online for non-online courses.
- [x] **9.4 - Course online flags.** data/courses.json has onlineAvailable; hardware-maintenance-and-wifi-networking is in-person only.
- [x] **9.5 - Copy alignment.** Home/courses/FAQ/prospectus/chat facts reflect in-person or live online (selected courses).

### Open (owner/cleanup)
- [ ] **9.6 - Owner confirms online course list.** Confirm the current split is accurate (all except hardware lab course / CCNA as listed in data) before broader claims.
- [ ] **9.7 - Owner confirms on-site coverage wording.** Confirm whether to publish "Onitsha, Nkpor, Obosi, Awka & nearby Anambra towns" consistently for on-site corporate training.
- [ ] **9.8 - Corporate form/mode audit.** Confirm corporate quote form exposes the intended modes (center / on-site / live online) and owner email/WhatsApp handoff includes team size, topic, mode and location clearly.
- [ ] **9.9 - Nav placement acceptance.** Corporate training is currently in top nav + footer; confirm this is final.

## Phase 10 - Computer skills check (merged from PRETEST-PLAN.md)

**Status:** implemented (2026-12-09). Plan archived at docs/archive/PRETEST-PLAN.md.

### Implemented
- [x] **10.1 - Public page.** /computer-skills-check/ is live (one question per screen, 25-minute limit, review before submit).
- [x] **10.2 - Question bank.** data/pretest.json contains the pool used by the build/API flow.
- [x] **10.3 - Server grading + AI note.** unctions/api/pretest.js grades server-side, applies rule-based recommendation, and returns a Groq/fallback instructor note.
- [x] **10.4 - Privacy/rate limit.** No result/answer PII stored; hashed-IP rate limiting in place.
- [x] **10.5 - Tests/check pass.** Covered by automated tests and build/check.

### Open (owner/quality)
- [ ] **10.6 - Owner review of question wording/difficulty.** Confirm pass mark (80%, 20/25), 25-minute limit, and band wording.
- [ ] **10.7 - Owner review of AI note/fallback.** Confirm tone and fallback wording before wider promotion.
- [ ] **10.8 - No-data confirmation.** Confirm "no score/name/phone/answers stored" remains the intended policy.

## Phase 11 - P0 trust/correctness (new, from 2026-12-09 review)

**Status:** complete (2026-12-09), pending owner confirmation only for service-scope wording.

- [x] **11.1 - Real certificate verification only.** Student ID card no longer uses /verify/?code=<student_id>. It shows a certificate QR/link only when a certificate code exists; otherwise it shows "No certificate yet" and links to the generic verify page.
- [x] **11.2 - Archive vs erase semantics.** Admin UI now says "Archive" (keeps records, removes portal access) and "Erase personal data (owner only)". API accepts rchive-student (legacy delete-student kept for compatibility) and audits archive actions; NDPA erasure remains separate.
- [x] **11.3 - Portal login indexing.** /portal/login/ is 
oindex,nofollow and removed from sitemap generation/check rules.
- [x] **11.4 - Fees copy typo.** Fixed duplicated "at the center" copy by normalizing payment-method formatting in build output.
- [x] **11.5 - Services claim consistency.** Kept showServicesClaim hidden and softened services/quote copy to avoid claiming work is performed without confirmed scope ("ask for a quote / confirm what is possible / confirm what the job includes").
- [x] **11.6 - Stale tracking/docs cleanup.** Updated OPEN-QUESTIONS.md to point to the master plan, separate confirmed vs pending decisions, and remove stale pending wording for items already confirmed.

## Phase 12 - Portal polish (after P0)

- [x] **12.1 - Syllabus progress truth.** Labelled clearly as "Progress is saved on this device only" (localStorage remains; no server-side progress table added).
- [ ] **12.2 - Data-driven materials/software catalog.** Deferred: inline catalog works and is zero-dependency; adding a runtime fetch introduces failure risk for a section that already renders.
- [x] **12.3 - Legacy naming cleanup.** Replaced pin-current/pin-new/pin-confirm/pin-submit-btn/change-pin-form/wa-reset-pin-link and JS variables with password-reset terminology.
- [ ] **12.4 - Structured cohort/batch + reports.** Deferred: requires schema changes; batch_schedule already stored per enrolment.
- [ ] **12.5 - Certificate PDF/download polish.** Deferred: zero-dependency PDF generation not feasible; certificate code/verify link already shown.

## Phase 13 - Public webinar system (2026-12-11)

**Status:** implemented. Replaces the fixed Monday/Tuesday/Sunday classroom model.

- [x] **13.1 - Public announcement.** `/webinar/` explains the webinar, shows live/not-started/ended status, and offers an email form. `/online-classroom/` permanently redirects here.
- [x] **13.2 - Email registration.** `POST /api/webinar/register` stores a name/email and a SHA-256 hash of a long-lived join token, then emails a personal link. The token is never returned in the response. Rate limited to 10/day per hashed IP. No-JavaScript form posts get a readable confirmation page.
- [x] **13.3 - Personal join link.** `/webinar/join/?t=…` strips the token from the address bar, asks `POST /api/webinar/join` whether the session is live, and only then mints a 4-hour JAAS participant JWT. Before start it shows a notice with a retry button; after the end it says so.
- [x] **13.4 - Host-only control.** `WEBINAR_HOST_EMAIL` (default `ocatechskill@gmail.com`) is the only account that can start or end. The shared `ADMIN_PASSWORD` login is refused with a clear message.
- [x] **13.5 - Any-day sessions.** `/instructor/dashboard/` starts a session on any day, copies the public invitation link, and shows registrations and per-session attendance.
- [x] **13.6 - Separate attendance.** `webinar_attendance` is separate from portal progress, attendance and certificates; joining a webinar never changes student records.
- [x] **13.7 - Schema/tests/docs.** `db/migrations/018-webinar.sql`, `tests/webinar.test.mjs`, `SETUP.md`, `.dev.vars.example` and the privacy policy updated.
- [x] **13.8 - Host email confirmed.** `ocatechskill@gmail.com` is the host (staff `STF-002`, role `owner`). Change with `WEBINAR_HOST_EMAIL`.
- [x] **13.9 - Live end-to-end test (2026-12-11).** Host room and guest seat both joined a real 8x8 room; video, microphone and screen share confirmed working.
- [x] **13.10 - 8x8 token requirements.** JaaS needs `kid` in the header, `aud: "jitsi"`, `iss: "chat"` and a `context.features` object. `JAAS_KEY_ID` is now a required secret; tokens are signed in one place (`mintWebinarJwt` in `functions/lib/webinar.js`).
- [x] **13.11 - Webinar UX pass, Phase A (2026-12-11).** Join token kept in `sessionStorage` so a reload rejoins; the join page polls `/api/webinar/status` and opens itself when the host starts; registration swaps to a confirmation panel (address, spam hint, resend, WhatsApp); End webinar lives inside `/meet/`; the room fills the viewport while live; `/webinar/join/` and `/meet/` use camera, microphone and screen capture; because Cloudflare appends every matching `Permissions-Policy` rule, the allowance sits in the site-wide policy for self and `https://8x8.vc`; the host can name a session and the public page shows that title; the unused WAT note is gone; “How it works” renders under its own heading; an invalid link can send a fresh one inline; duplicate/dead CSS removed; `<noscript>` notes and a Staff area link added. Join limit raised to 120/day per hashed IP because polling uses the status endpoint. Plan: `WEBINAR-UX-PLAN.md`.
- [x] **13.12 - Dashboard polish, Phase B (2026-12-13).** All free-tier, no new services:
  - `GET /api/instructor/class/past-sessions` lists ended sessions with joined counts (staff only). Dashboard shows a Past sessions block.
  - **Copy registered emails** now reads the real registration list from the attendance API instead of a placeholder array.
  - **Share on WhatsApp** button builds `wa.me` message from the live link and session title; copies it or opens it.
  - **End summary**: status line reads “Ended after 43 min. 2 people joined.” on the dashboard.
  - **Non-host staff** see only the host notice; action buttons and the lists hide instead of showing disabled controls.
  - **Revoke link** per registration: `POST /api/webinar/revoke` (host only) sets `revoked_at`; `revoked_at` already existed in `018-webinar.sql`, so no migration.
  - **Host room free JaaS controls** (`/meet/`): Mute all / Unmute all, Share screen / Stop sharing, Lock room password, per-participant mute and remove, raised-hands queue with Lower hand, participant list, and a peak-concurrent counter. All use the JaaS External API (`executeCommand`, events) — no paid entitlement.
  - Tests: `tests/webinar.test.mjs` adds revoke and past-sessions coverage. 184 tests pass.
- [x] **13.13 - Scheduled sessions, calendar links and reminders, Phase C (2026-12-13).** Still free-tier: one D1 migration, one cron trigger already in `wrangler.jsonc`.
  - `db/migrations/019-webinar-schedule.sql` adds `scheduled_at`, `scheduled_end_at`, `reminder_24h_sent`, `reminder_1h_sent` and `last_activity_at`. `db/schema.sql` matches a fresh database.
  - `POST /api/instructor/class/schedule` (host only) saves or clears the next start time and length. Scheduling while live is refused; ended history is kept by creating a fresh scheduled row.
  - The dashboard now has a date/time field, a length field, Save schedule and Clear schedule. It shows the next session in the status card and survives a refresh.
  - `GET /api/webinar/status` exposes `scheduledAt` and `scheduledEndAt` with no personal data. `/webinar/` shows the real date in the visitor’s local time and offers **Add to calendar** plus **Google Calendar**.
  - `GET /api/webinar/calendar.ics` builds a public `.ics` file, so no-timezone hand-entry and no paid calendar service.
  - `sendWebinarReminders` runs from the five-minute cron, emailing the 24-hour and 1-hour rounds once per session using the existing email relay. It never creates a new join token: it points people to the personal link already in their inbox.
  - `autoEndStaleSessions` now runs on the cron too. The host room sends a one-minute heartbeat, so a crashed host is ended after five quiet minutes but an open class is not.
  - Tests: schedule + calendar + non-host refusal + clear, one-shot reminder, and stale-session cleanup. 187 tests pass.
- [x] **13.14 - Opt-in, unsubscribe, exports and host remind-now, Phase D (2026-12-13).** Still free-tier: one additive migration and the existing Gmail relay.
  - `db/migrations/020-webinar-optin.sql` adds `confirmed_at` and `unsubscribed_at` to `webinar_registrations` and `last_reminder_at` to `webinar_sessions`. Existing registrations are grandfathered as confirmed, so current subscribers keep their reminders.
  - **Double opt-in:** a new registration gets the join link immediately, but reminders only start after the reader taps **Confirm your email**. Unconfirmed addresses are skipped by both cron rounds, so a mistyped or borrowed address never receives reminders.
  - **Signed links, no login:** `GET /api/webinar/confirm` and `GET|POST /api/webinar/unsubscribe` use an HMAC signature over `action:email` so the mail client needs no session. The unsubscribe route accepts a one-click `POST` without an `Origin` header. The signature is the credential; a forged one returns 400.
  - **Unsubscribe keeps the join link.** Only reminders stop; the personal link and attendance still work, and registering again turns reminders back on.
  - **`List-Unsubscribe` + `List-Unsubscribe-Post`** are sent with each reminder. The free relay now uses `GmailApp` when headers are present and falls back to `MailApp` if Gmail access was not granted, so nothing is dropped.
  - **Host “Send reminder now”**: `POST /api/instructor/class/remind` (host only) sends one round while scheduled or live, with a 10-minute per-session cooldown. It reuses the same recipient filter.
  - **Recipient cap:** each round stops at 40 confirmed people, so two rounds stay under a consumer Gmail account’s roughly 100-recipient daily budget. Above that the list needs a paid relay or a second sender; the rest keep their join link and can register again for a fresh one.
  - **CSV exports**: `GET /api/instructor/class/export?type=registrations|attendance` (staff only) returns a UTF-8 BOM CSV so Excel reads names correctly. Attendance accepts `?session=<id>` and defaults to the current session.
  - **Lobby toggle** in `/meet/` via the free JaaS `toggleLobby` command, with a friendly notice if the room build refuses it.
  - Tests: unconfirmed addresses are skipped until they confirm, the reminder round is recorded once, unsubscribe stops reminders but keeps the link, forged signatures are refused, remind-now sends once then returns 429, and CSV exports are staff only. 190 tests pass.
- [x] **13.15 - Confirmation nudge and session summary, Phase E (2026-12-13).** Two more cron jobs on the existing five-minute trigger; still free-tier.
  - `db/migrations/021-webinar-followups.sql` adds `nudge_sent_at`, `summary_sent_at` and a `relay_usage` counter table.
  - **Nudge:** a confirmation reminder to anyone who registered but never confirmed, sent 24 hours after sign-up and never after 8 days, once only. It keeps the join link working either way and stops the moment they confirm, unsubscribe or have their link revoked.
  - **Session summary:** five minutes after a class ends, the host gets one email with registered, joined and turnout, plus links to the dashboard and the attendance CSV. It is settled for five minutes so late joins are counted, and recorded on the session so it sends once.
  - **Shared relay budget:** `functions/lib/relay-budget.js` keeps a per-day recipient counter so reminders, nudges and summaries cannot together exceed the consumer Gmail limit of about 100 a day. Nudges hold back 40 slots for reminders and stop first.
  - `functions/lib/webinar-followups.js` holds both jobs; the cron calls them after reminders. Tests: nudge fires once after a day, confirmed and unsubscribed people are skipped, the summary sends once with correct counts, and a full budget is respected. 194 tests pass.
  - Summaries older than six hours are stamped without emailing, so classes that ran before the feature shipped never produce a backlog of stale messages. 195 tests pass.
  - **Verified live 2026-12-12:** a scheduled class ran 10:25–10:57 with one attendee, screen share worked, and the host summary was sent and recorded on the session.

### Open (owner)
- [ ] **13.11 - Publicise the invitation link.** Share `/webinar/` on WhatsApp/Facebook when a session is planned.
- [ ] **13.12 - Recording/livestreaming.** Features are sent as `false` because they are paid 8x8 entitlements. If the account has them, say so and the host token can enable them.

## Phase gate checklist


Copy this into the commit message or the phase PR description.

```
Phase N — <name>

[ ] Migration added and run on a scratch D1
[ ] db/schema.sql matches a freshly migrated database
[ ] node tools/build.mjs        exit 0
[ ] node tools/check.mjs        exit 0
[ ] node --test tests/          all pass, new tests included
[ ] Existing student can still sign in and see their course
[ ] Owner-facing notes updated (SETUP.md / OPEN-QUESTIONS.md)
[ ] Rollback path written down
[ ] Backup taken before any destructive migration
```




