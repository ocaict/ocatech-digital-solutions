# Plan: email-sent code for legacy completion (and email verification)

## Problem

Legacy students (email only, `needs_completion = 1`) currently must type a
10-character reset code (`W6RQH-W6AU9`) on `/portal/complete-registration/`.
That code is created by desk staff or by an admin import and handed out in
person or by WhatsApp. This is slow, leaks codes, and does not prove that the
person owns the email address.

## Goal

Let a legacy student request a code by email, then enter that code (plus name,
phone and password) to complete registration. Reuse the existing 6-digit
verify-code flow where possible, so no new token type is needed.

## Two options (owner to choose)

### Option A — Send the code by email (recommended)

Keep the code step, but issue a 6-digit code on demand and email it, like
`/api/auth/register` and `/api/auth/resend-verification`. The user never needs
a code from desk staff.

### Option B — Remove the code step entirely

Drop the code field from `/portal/complete-registration/`. The server still
requires `needs_completion = 1` and rate-limits by IP. This is faster but
weaker: anyone who knows a legacy email could set its password.

Recommendation: Option A. It matches the rest of the account flow and keeps
proof of email ownership.

## Changes needed (Option A)

### 1. API: send a completion code by email

New endpoint `POST /api/auth/send-completion-code` (or reuse resend-verification
with a new kind):

- Input: `{ email }`.
- Look up account; if `needs_completion !== 1` or not active, reply with the
  generic message and do nothing (no enumeration).
- Rate limit: 10 requests per IP per hour, 3 per email per hour.
- Respect the 60-second resend cooldown via `latestAccountToken` / `cooldownSeconds`.
- Issue a 6-digit code with kind `"completion"` (new kind, or reuse `"verify"`).
  Reusing `"verify"` is simpler but mixes two flows. Prefer a new kind
  `"completion"` for clarity.
- Send the code with a new email template "Complete your OCATECH registration"
  (code + link to `/portal/complete-registration/?email=...&code=...`).
- Reply with the generic message and `retryAfter`.

### 2. API: complete-registration accepts the email code

- Change `complete-registration.js` to accept a 6-digit code instead of the
  10-character reset code.
- Look up `account_tokens` with kind `"completion"` (or `"verify"`).
- Consume the code, set password/name/phone, clear `needs_completion`.
- Keep the same lockout and generic error behaviour.

### 3. Page and JS

- `/portal/complete-registration/`: add a "Send code" button next to the email
  field, like the register page. Show a cooldown timer.
- Code input becomes 6 digits (numeric), not `ABCDE-FGHJK`.
- Keep the manual code entry for desk handout as a fallback (desk staff can
  still issue a code from admin).

### 4. Email template

Add `sendCompletionCodeEmail(env, { account, code })` in
`functions/lib/account-mail.js`, mirroring `sendVerifyCodeEmail`.

### 5. Admin panel

- "Send completion code" action per legacy student (issues + emails a code).
- Keep "Issue reset code" as a fallback for students without email access.

### 6. Tests

- Unit tests for the new endpoint (enumeration, rate limit, cooldown).
- Update `tests/auth-flow.test.mjs` and `tests/accounts.test.mjs`.

## Option B (remove code) — smaller change

- Remove the code field from the form and the API validation.
- Require `needs_completion = 1` and an active account.
- Add stricter rate limiting (e.g. 5 attempts per IP per day per email).
- Add an owner confirmation step: only do this if the owner accepts the risk.

## Email verification link

The user also asked to "make user get reset code through email for email
verification as well". The register flow already emails a 6-digit verify code.
No change needed there unless the owner wants a clickable link instead of a
code. If so, add a signed link in the verify email that calls
`/api/auth/verify-account` with the code prefilled (already supported via
`?code=` query param on the reset page pattern).

## Open questions for the owner

1. Option A or Option B?
2. Should desk handout remain as a fallback?
3. Should the completion code expire in 15 minutes (like verify) or 1 hour
   (like reset)?
4. Should legacy students be auto-enrolled in a course after completion?

## Rollout

1. Owner picks an option.
2. Implement in a feature branch; run `node tools/check.mjs` and tests.
3. Apply any schema change (new token kind needs no schema change).
4. Deploy and test with `ocatestemail@gmail.com`.
5. Update `OWNER-ACTIONS.md` and `docs/LEGACY-STUDENT-REGISTRATION.md`.
