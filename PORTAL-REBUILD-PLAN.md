# Portal rebuild — task list and status

Standards targeted: **OWASP ASVS Level 1**, **OWASP Authentication Cheat Sheet**,
**OWASP Third-Party Payment Gateway Integration Cheat Sheet**, **PCI DSS SAQ A**.
Enterprise machinery (SAML, SCIM, passkeys, device trust) is deliberately out of scope.

Each phase leaves the site working. No phase locks an existing student out.

---

## Phase 0 — Foundation ✅

- [x] `functions/lib/auth.js` is the single auth module (crypto, sessions, cookies, throttling).
- [x] `functions/api/portal/auth-helper.js` reduced to a re-export shim, so no import churn.
- [x] `functions/lib/authz.js` with a single `can(actor, action, resource)` check.
- [x] `db/migrations/002-auth.sql` and the matching `db/schema.sql` updates.
- [x] Runtime DDL (`ensurePortalTables`) removed from every request path.
- [x] `tests/` with `node --test` and no dependencies.
- [ ] **Owner:** run the migrations against D1 before deploying.

**Acceptance:** `npm test` passes (64 tests); `node tools/check.mjs` passes.

---

## Phase 1 — Credential and session hardening ✅

- [x] PBKDF2-HMAC-SHA256 with a per-user 16-byte salt and PHC-style storage string.
- [x] Legacy SHA-256 verification retained, with lazy rehash on successful login.
- [x] Constant-time hash comparison.
- [x] `normalizePhone` precedence bug fixed; one implementation only.
- [x] No longer tells anyone that the PIN is the last four digits of the phone.
- [x] Generic auth errors: unknown account and wrong secret look identical.
- [x] Suspension checked **after** the secret is verified.
- [x] Per-account lockout (5 failures / 15 min) plus a per-IP ceiling (25 / hour).
- [x] Session tokens hashed at rest; `__Host-` cookie; 14-day absolute expiry.
- [x] Admin login fails closed when `ADMIN_PASSWORD` is unset; no `ocatech2026` fallback.
- [x] `upload.js` admin cookie mismatch fixed.

**Acceptance:** covered by `tests/auth.test.mjs`.

---

## Phase 2 — Authorization ✅

- [x] `me.js`: payments scoped to the student's own `student_id`; no `OR name = ?`.
- [x] `me.js`: certificate lookup scoped to the student (legacy name fallback only when
      `student_id IS NULL`).
- [x] `pay/receipt.js`: anonymous callers get a redacted receipt (no phone, no email).
- [x] `worker.js`: same-origin check on every mutating route (Origin / `Sec-Fetch-Site`).
- [x] `admin.js`: student statement scoped by `student_id`, not name.
- [x] Certificates now carry `student_id`.

---

## Phase 3 — File access ✅

- [x] `GET /api/portal/files/*` requires a student or staff session.
- [x] Keys are `submissions/<student_id>/…`, `receipts/<student_id>/…`, `materials/…`.
- [x] Prefix ownership enforced; staff may read all; unknown keys are staff-only.
- [x] Private objects served with `Cache-Control: private, no-store`.
- [x] `nosniff` plus `Content-Security-Policy: default-src 'none'; sandbox`.
- [x] Only PDF/PNG/JPEG/WebP/GIF render inline; everything else downloads.
- [x] Students may only upload to `submissions/`; content type comes from the extension.
- [x] Range requests supported so PDFs still page correctly.
- [ ] **Owner:** re-upload legacy `submissions/<timestamp>-…` objects under the student's
      ID prefix, or leave them staff-only. They cannot be attributed automatically.

**Acceptance:** `tests/files.test.mjs` covers anonymous, cross-student and staff cases.

---

## Phase 4 — Payments ✅

- [x] `ledger_entries` is append-only; the student balance is derived from it.
- [x] `UNIQUE(reference)` makes a replayed callback impossible at the database level.
- [x] `POST /api/pay/webhook` with `x-paystack-signature` HMAC-SHA512 verification.
- [x] Idempotent fulfilment shared by the webhook and the browser return page.
- [x] `amount` and `currency` checked against the stored intent before fulfilment.
- [x] Success redirect removed from the `catch` block in `pay/verify.js`.
- [x] `pay/verify` no longer writes status directly; it verifies then calls fulfilment.
- [x] `course_slug` stored correctly instead of the course title.
- [x] Raw Paystack payloads are no longer logged.
- [x] Desk payments and balance clearance go through the ledger too.
- [x] Student deletion is now archival; financial records are never destroyed.

**Acceptance:** `tests/payments.test.mjs` covers signature accept/reject and tampering.
Replaying a callback five times credits once because the second ledger insert is ignored.

---

## Phase 5 — Registration vs signup ✅ (partly)

- [x] `apply.js` no longer creates portal accounts. An enquiry is a lead.
- [x] Desk enrolment (`admin?action=new-student`) is the only manual creation path.
- [x] A confirmed payment creates the student record with **no credential**.
- [x] Student IDs come from an atomic counter table, not `COUNT(*)+1`.
- [x] Admin audit log (`admin_audit`) written for every mutating action.
- [x] Desk enrolment issues a one-time activation code, never a phone-derived PIN.
- [x] Email is mandatory at enrolment and is the sign-in identifier.
- [x] Changing a student's email clears the old password, ends all sessions and issues a
      fresh activation code.
- [x] Archiving a student clears their credentials.

**Behaviour change:** a student who pays online no longer gets an instant login. The desk
activates the account and hands over an activation code. Existing students are unaffected.

---

## Phase 6 — Email + password sign-in ✅

Chosen over emailed one-time codes because it needs **no paid email service and no custom
domain**, so the project stays at $0. The code is delivered by the desk (printed or sent on
WhatsApp), which is the same channel the centre already uses.

- [x] `students.email` is unique (case-insensitive) and is the login identifier.
- [x] `students.password_hash`, `email_verified_at`, `email_verified_by`.
- [x] `auth_tokens`: one-time activation/reset codes, hashed at rest, single use, expiring.
- [x] `POST /api/auth/login` — email + password, per-account lockout and per-IP ceiling.
- [x] `POST /api/auth/activate` — email + code + new password; code must belong to that email.
- [x] `POST /api/portal/change-password` — migrates a legacy PIN account to a password and
      signs out every other device.
- [x] Password policy: 12–128 characters, no composition rules, small blocklist, no email
      or centre name (NIST SP 800-63B).
- [x] Identical error for unknown email and wrong password; dummy hash keeps timing equal.
- [x] Admin "Reset password" issues a one-time code; no one can see or set a password.
- [x] `/portal/activate/` page, own CSP, `noindex`.
- [x] Legacy phone + PIN login still works and is now a migration path, not the default.
- [x] PIN sign-in sits behind `flags.portalPinLogin` (now `true`), switchable with the
      `PORTAL_PIN_LOGIN` variable without a rebuild.
- [x] Admin directory shows **Not activated** and a readiness banner with the count of
      students still on a PIN (`?action=pin-status`).
- [ ] **Owner:** reissue activation codes for existing students, then set
      `portalPinLogin: false`, then delete the PIN path and the `pin_hash` column.

### Flipping the flag

1. Copy `PORTAL_PIN_LOGIN=false` into Cloudflare → **Settings → Variables and secrets**.
   The change takes effect on the next deploy and does not need a rebuild of the flag.
2. The old endpoint then answers `410` with a message that points to email sign-in.
   No session is issued and no database row is changed, so it is reversible.
3. Only after every student has signed in once: delete `functions/api/portal/login.js`,
   its route in `worker.js`, the PIN branch in `portal-login.js`, and drop `pin_hash`
   in a new `006-retire-pins.sql`.

**Acceptance:** `tests/email-auth.test.mjs` covers password policy, email normalisation,
code format, single use, wrong student, wrong purpose, expiry and re-issue.
`tests/auth-flow.test.mjs` runs the real handlers against the real schema in SQLite:
activation, replay, unknown-email parity, lockout, suspension, reset, the legacy PIN
migration, and both sides of the PIN flag.

---

## Phase 7 — Staff identity ⛔ blocked

- [ ] Cloudflare Access application on `/portal/admin*`, deny by default.
- [ ] Worker validates `Cf-Access-Jwt-Assertion` (`aud`, `exp`, signature) on every request.
- [ ] Delete `ADMIN_PASSWORD` and `portal_admin_sessions`.
- [ ] Audit rows attribute to the Access email.

**Blocked on:** the domain being on Cloudflare (needed for Access).

---

## Phase 8 — Process

- [ ] Commit `.github/workflows/deploy.yml` (still untracked, so CI is not running).
- [x] Workflow now runs `node tools/check.mjs` and `node --test tests/` before deploying.
- [x] `.wrangler/` added to `.gitignore`.
- [ ] Split `tools/build.mjs` (3,980 lines) into `tools/pages/*.mjs`.

---

## Owner actions (cannot be done in code)

| # | Action | Blocks |
|---|---|---|
| 1 | Buy a domain and point it at the Worker; update `siteUrl`, set `workers_dev: false` | Phase 7, email sending |
| 2 | Verify that domain in Resend (replaces `onboarding@resend.dev`) | optional: automated codes |
| 3 | Create the Cloudflare Access application and set `ACCESS_AUD` | Phase 7 |
| 4 | Run `db/migrations/002-auth.sql` … `005-email-auth.sql` against D1, in order | deploy |
| 5 | Add the webhook URL `<site>/api/pay/webhook` in the Paystack dashboard | Phase 4 live |
| 6 | Confirm course fees in writing | content, not auth |
| 7 | Reissue activation codes for existing students, then retire PINs | Phase 6 cleanup |

---

## Accepted risks (documented, not hidden)

- **PBKDF2 iterations default to 10,000.** The Workers free tier allows about 10 ms CPU
  per request, so OWASP's 600,000 would fail login outright. 10,000 is well below that
  guidance. Passwords are user-chosen, so this is the weakest point in the design.
  Workers Paid ($5/month) allows 100,000+ immediately via `PIN_ITERATIONS`.
  **If you can spare $5/month, set `PIN_ITERATIONS=200000` and redeploy — no other change.**
- **Activation codes are handed over by staff, not emailed.** That keeps the project free
  but means the desk is part of the trust chain. A code is 10 characters from a 32-symbol
  alphabet (~50 bits), single use and expiring, so it is safe to send over WhatsApp.
- **Legacy accounts still have a numeric PIN until they sign in once.** A leaked D1 dump
  exposes short PINs to GPU cracking regardless of iteration count. The change-password
  endpoint upgrades an account on first use; reissuing activation codes completes the job.
  Until the flag is off, PIN sign-in remains a supported door.
- **No idle session timeout yet.** Absolute expiry only. Add rolling expiry later.
- **Sessions are not device-bound.** Acceptable for this threat model.
- **Admin auth is still a shared password** until Phase 7. It now fails closed, is
  lockout-protected and constant-time compared, but it is not per-person.
- **Password reset needs a staff member.** There is no self-service reset while there is no
  verified sending domain. The student messages WhatsApp and the desk issues a code.
