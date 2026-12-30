# Legacy student registration plan

## Goal
Old webinar and pre-LMS students exist with an email only. They need a way to
become full learners: set a password, add name and phone, and (later) enrol in
courses. The user enters an email on a screen. If the email matches a manually
added legacy student, the user gets the option to complete registration.

## Recommended approach (best practice)
- Reuse the existing reset-code mechanism instead of inventing a new token type.
  A legacy account has an empty password and `needs_completion = 1`. The
  complete-registration screen verifies the reset code, sets the password, name
  and phone, and signs the user in.
- Do not reveal whether an email exists. The screen always says the same thing:
  "If this email is pending registration, we sent a code." This avoids leaking
  which addresses are on file.
- Rate limit by hashed IP (reuse the `usage` table, kind
  `complete-registration`, limit 10/day).
- Send the code by email when a sender is configured; otherwise desk staff hand
  out the code from the admin panel. Never show the code on the public screen.
- Keep one source of truth: the `accounts` + `students` rows with
  `needs_completion = 1`.

## Data change
Migration `db/migrations/042-legacy-registration.sql` (not yet applied):
- Add `needs_completion INTEGER NOT NULL DEFAULT 0` to `accounts` and
  `students`.
- Mark the test legacy account (`ocatestemail@gmail.com`) as
  `needs_completion = 1`.

## Unified login screen (email-first)
- The login page now hides the password field at first.
- The user types their email and clicks Continue.
- The server checks the email status (rate-limited, generic messages).
  - Legacy account (needs_completion = 1): show a "Complete your registration" link.
  - Fully registered account: reveal the password field.
  - Unknown email: reveal the password field (same as registered, to avoid leaking existence).

## New screen: /portal/complete-registration/
Single page, three steps in one form, like the reset page:
1. Email. User types the email used at the centre.
2. Code. User types the reset code (from email or desk staff).
3. Details. User types full name, phone, new password and confirm.

On submit, the server checks:
- The email maps to an account with `needs_completion = 1`.
- The code is valid and not expired (`account_tokens`, kind `reset`).
- Password passes `validatePassword`; name 2-80 chars; phone optional but
  validated if given.

On success the server:
- Sets `password_hash`, `name`, `phone` on the account and the linked student.
- Sets `needs_completion = 0` and `email_verified_at = now`.
- Creates a session and signs the user in, redirecting to `/portal/`.

If the email is not pending, the server returns the same generic message and
does not send a code. The user can fall back to `/portal/register/` or
`/portal/reset/`.

## API: POST /api/auth/complete-registration
- Body: `{ email, code, password, name, phone }`.
- Reuses `findAccountByEmail`, `consumeAccountCode`, `hashSecret`,
  `createAccountSession`, `revokeAccountSessions` from `functions/lib`.
- Returns `{ ok, message }` and a session cookie on success.
- Logs only status and timing, never the email or code.

## Admin import (later)
- Admin action `import-legacy-students`: paste a list of emails (and optional
  names). Creates account + student rows with `needs_completion = 1` and issues
  a reset code for each.
- Students table shows a "Needs completion" badge and a "Send reset code"
  action.
- Option to email the code or print it for desk handout.

## Login behaviour
- Add a link on `/portal/login/`: "Were you added by the centre? Complete your
  registration."
- After sign-in, if `needs_completion = 1` (should not happen once complete),
  redirect to `/portal/complete-registration/`.

## Current state (30 December 2026)
- `ocatestemail@gmail.com` added as a test legacy student:
  - account id 2, password empty, email verified, `needs_completion` to be set
    after migration 042 is applied
  - student row `OCA-LEGACY-OCATEST` linked to account 2
  - reset code `W6RQH-W6AU9` (expires 2027-01-06) already issued
- Today the user can use `/portal/reset/` with that code to set a password, then
  update name and phone on the account page. The dedicated complete-registration
  screen is the planned improvement.

## Open questions for the owner
- Should legacy students be auto-enrolled in any course, or only get an
  account?
- Should the reset code be emailed automatically during import, or handed out
  by desk staff?
- Is a placeholder phone acceptable until the learner completes the profile?

## Next steps
1. Apply migration 042 to local and remote D1.
2. Update `db/schema.sql` with the new column.
3. Build `/portal/complete-registration/` page, JS and API endpoint.
4. Add the login-page link and the admin import action.
5. Test with `ocatestemail@gmail.com`.
