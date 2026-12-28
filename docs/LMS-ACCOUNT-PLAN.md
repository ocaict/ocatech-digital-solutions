# One account plan: webinars now, LMS next

Decision date: 28 December 2026. Status: agreed direction, not built yet.

## Decision

Build **one account for everyone** (earlier called Option C). A person creates one account with email and password. The same account works for the student portal, for webinars and, later, for the LMS. Students and non-students use the same login.

Do not build a second login for webinars. Do not keep two identity systems.

## Why this option

- The site must grow to an LMS. One account is the base for it.
- Non-students can attend webinars. They need an account too.
- Free and paid webinars already work. Accounts only change who books and joins.
- Two systems would need a merge later. That costs more than one clean account now.

## What stays the same

- Desk activation code for walk-in students.
- Email + 6-digit code for webinar visitors who do not want an account.
- Free/paid switch per webinar and the payment checks in the join gate.
- Paystack, bank transfer and "Mark as Paid" in the host dashboard.
- Staff sessions stay separate (`portal_admin_sessions`), but staff use the same sign-in page: `/api/auth/login` checks the `staff` table after the accounts table and sends a staff match to `/instructor/dashboard/`.

## Webinar rules (owner's rule, already supported)

- A webinar can be free or paid. The host picks at schedule time.
- Anyone can register: students and non-students.
- Free webinar: a booked person can join.
- Paid webinar: only a paid booking can join. The join gate checks this on the server.

No change needed here. Stage 2 only removes the extra verify step for signed-in people.

## Who is what

- **Account**: one email + password. Open to anyone who confirms their email.
- **Member**: any account. Sees "My webinars".
- **Student**: an account linked to a `students` row. Sees courses, materials and certificates too.
- **Host / staff**: separate admin table. Accounts never grant host rights.

Open sign-up is the right default. The owner asked for webinars open to non-students. An account on its own shows nothing private. Course content stays hidden until the owner enrols the student.

## Data model (migration 03x)

```sql
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  password_hash TEXT NOT NULL,
  email_verified_at TEXT,
  status TEXT NOT NULL DEFAULT 'active',        -- active, disabled
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_accounts_email ON accounts(lower(trim(email)));

CREATE TABLE IF NOT EXISTS account_sessions (
  token TEXT PRIMARY KEY,                        -- sha256 of the cookie value
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS account_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                            -- verify, reset
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

ALTER TABLE students ADD COLUMN account_id INTEGER REFERENCES accounts(id);
ALTER TABLE webinar_registrations ADD COLUMN account_id INTEGER REFERENCES accounts(id);
```

- Backfill: for each `students` row with an email and a `password_hash`, create an account and set `students.account_id`. Email is unique, so one account per address.
- A student row without an email or password (desk enrolment) gets its account when the student activates with the desk code and sets a password.
- `webinar_registrations` stays the email identity for the webinar flow. `account_id` is filled when the email matches an account. One email, one registration row.
- Keep the cookie name `__Host-ocatech_portal_session` so the front end does not change. Sessions move to `account_sessions`; old sessions end once and people log in again.

## Stage 1 — Account sign-up and sign-in (built 28 December 2026)

Built with these owner defaults: open sign-up, phone optional, Resend with a verified sender for account email (Apps Script relay is the fallback; sign-up returns a clear "temporarily unavailable" reply while no sender works).

What is live: `db/migrations/032-accounts.sql`; `functions/lib/accounts.js` and `functions/lib/account-mail.js`; `/api/auth/register`, `/api/auth/verify-account`, `/api/auth/resend-verification`; account-based `/api/auth/login`, `/forgot`, `/reset`; desk `/activate` creates or links the account; `/portal/logout`, `/portal/change-password`, `/portal/me` and the `/portal/` gate use accounts; `/portal/register/` page; "My account" sign-in copy; members without a student row see "My webinars" and a password form on `/portal/`. Existing verified students are backfilled into accounts, and a verified account claims an unlinked student row with the same email.

Open choice not taken: a new sign-up with an email that already has a verified account gets a sign-in code by email instead of a "you already have an account" note. This avoids a dead end and still proves email ownership.

Tests: `tests/accounts.test.mjs`.

New and changed pages:

- `/portal/register/` — name, email, password, phone (optional). Clear copy: "Create your OCATECH account". Links to login.
- `/portal/login/` — same page as now, plus "Create account" link. Heading changes from "Student portal" to "My account".
- `/portal/` — dashboard. Signed-out or non-student visitors see "My webinars" and a link to courses. Enrolled students see the current portal content as now.

New and changed APIs:

- `POST /api/auth/register` — validates name, email, password (existing `validatePassword`), optional phone; honeypot; hashed-IP rate limit; creates account; emails a 6-digit code. Always returns the same "check your email" reply so the reply does not reveal existing emails.
- `POST /api/auth/verify-account` — checks the code, sets `email_verified_at`, links a matching unlinked `students` row, starts a session.
- `POST /api/auth/resend-verification` — cooldown, same as webinar OTP.
- `POST /api/auth/login` — reads `accounts`, checks password with `verifySecret`, lockout as now, creates an `account_sessions` row.
- `POST /api/auth/forgot` and `/api/auth/reset` — point at accounts instead of `students`.
- `GET /api/portal/me` — returns account plus linked student profile (or none).

Linking rule: link an existing student row only after the email is verified. Never link on an unverified email. This stops account takeover.

Security: reuse `functions/lib/auth.js` (PBKDF2, lockout, same-origin check, cookies). Add the same security headers and `no-store` as other APIs. No new secrets.

## Stage 2 — Webinar uses the account (built 28 December 2026)

- `/webinar/` and `/api/webinar/status`: a signed-in account gets its name and email back (`signedInEmail`, `signedInName`, `accountSignedIn`). The page skips the email + OTP form and shows "Book my seat" for the chosen session, hides "Use a different email", and links to My account.
- `resolveWebinarIdentity` in `functions/lib/webinar.js`: a signed-in account first, then the webinar email cookie. `ensureAccountWebinarRegistration` finds or creates the account's verified registration row, links `account_id`, and never revives a revoked row. Used by status, book, waitlist, join, pay init and pay claim.
- Visitors who are not signed in keep the email + OTP flow. After they verify, the page offers "Create a free account" with their email prefilled.
- If a signed-in person books, and `webinar_registrations.account_id` is empty, it is filled.
- `/portal/` **My webinars**: upcoming booked sessions, free/paid state, Join button when live, and an "Add to calendar" link. `GET /api/webinar/calendar.ics?id=<session>` returns one session's calendar file.
- Webinar copy in `content/site.mjs`, the instructor invite hint and the chat facts now say each webinar needs its own booking; the old "verify once and stay signed in" wording is gone.
- Join gate unchanged: booking exists, payment when paid, waitlist rules. The `/portal/login/` page accepts a safe same-site `?next=` path.

Tests: `tests/webinar-account.test.mjs`.

## Stage 3 — LMS foundations (later, separate plan)

Do not build now. Stage 1 and 2 make it possible.

- Courses and cohorts in D1, linked to `accounts` and the existing enrolments table.
- "My courses" in the portal: lessons, materials, progress, next live class, certificate.
- Live class join uses the same account, not a separate list.
- Instructor rights come from the staff table, never from an account.
- Recorded lessons use R2 (`BUCKET`) and only go live when the owner has the storage and the right plan.

## Owner decisions used for Stage 1

1. **Email sender.** For now the current Apps Script Gmail relay sends all account and site email. A verified Resend sender is the backup and can replace the relay later. If no sender is set, sign-up stays closed. Decision updated 28 December 2026.
2. **Open or invite-only sign-up.** Used: open, with email confirmation.
3. **Sign-up fields.** Used: name, email and password required; phone optional.
4. **Privacy wording.** The "Accounts" section on `/privacy/` now covers free accounts, optional phone and email codes; it needs owner review.

## Checks before done

```bash
node tools/build.mjs
node tools/check.mjs
node --test tests/
```

Add tests for register, verify, login, reset, link-to-student, and the signed-in webinar booking path. Hand-test at 360 px and desktop, with keyboard only.
