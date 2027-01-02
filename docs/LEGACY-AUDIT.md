# Legacy Route & Table Audit (Phase B)

Date: 2 January 2027.

This audit separates **retired public pages** from **shared backend tables/helpers** that the active LMS live-class system still depends on. Nothing was deleted destructively.

## Keep — Actively Used by the LMS

Do **not** drop or remove these while LMS live classes are running:

- `functions/lib/webinar.js` — imported by `functions/lib/lms.js`, `functions/lib/lms-staff.js`, `functions/api/portal/lms-live.js`, and `functions/api/staff/lms-live-page.js` (`formatWebinarWhen`, `parseSqlUtc`, `startWebinarSession`, `endWebinarSession`, `getWebinarSessionById`, `ensureAccountWebinarRegistration`, `mintWebinarJwt`).
- `GET /api/webinar/calendar.ics` — linked directly from learner live-class cards and lesson pages (`?id={sessionId}&class=1&slug={slug}`).
- Tables:
  - `webinar_sessions` (stores LMS live session schedule/status/timestamps)
  - `webinar_attendance` (records learner joins inside LMS live rooms)
  - `webinar_registrations` (used by `ensureAccountWebinarRegistration`)
  - `class_status` (still updated on end by `lms-staff.js`)

## Safe Candidates for Future Retirement (After Backup + Verification)

Before removing any item below, export a full D1 backup into `backups/` and confirm row counts in live D1 are zero or archived:

### API Routes (retired public webinar UI)
- `functions/api/webinar/register.js`, `verify-code.js`, `book.js`, `waitlist.js`, `join.js`, `revoke.js`, `confirm.js`, `unsubscribe.js`, `logout.js`, `status.js`
- `functions/api/webinar/pay/*`
- `functions/api/instructor/class/*`
- `functions/api/seminar/register.js`, `functions/api/tutorial/register.js`

*(Note: `tests/webinar.test.mjs` and `tests/lms-live.test.mjs` currently exercise these handlers — update/archive tests in the same commit when any route is retired.)*

### Legacy Tables (check live D1 row counts before dropping)
- `portal_sessions` (superseded by `account_sessions`)
- `auth_tokens` (superseded by `account_tokens`)
- `topic_progress` (superseded by `lms_progress`)
- `class_attendance` (superseded by `attendance` / `webinar_attendance`)
- `webinar_bookings`, `webinar_payments` (only used by retired paid public webinar UI)
- `verified_emails`, `email_verification_tokens` (check if still referenced by `apply.js` or legacy auth)
