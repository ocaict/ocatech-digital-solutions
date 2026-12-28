# OCATECH remaining implementation plan

Updated 19 December 2026. This is the only engineering backlog file. It merges the remaining open items from the former master plan, `OPTION-A-PLAN.md` and `WEBINAR-UX-PLAN.md`; those full plans, `CORPORATE-TRAINING-PLAYBOOK.md`, `CORPORATE-OUTREACH.md` and `00-START-PROMPT.md` were cleared into git history.

Owner decisions, confirmations, operational checks and assets are in [OWNER-ACTIONS.md](OWNER-ACTIONS.md).

## Already live

Phases 0–6 (portal, enrolments, money, privacy), the public website and policies, corporate training page, computer skills check, certificate verification, student portal and admin back-office, and the live webinar system are complete. This includes the webinar UX phases A and B, scheduled sessions, manual host reminders, exports and session summaries, plus free and paid webinars. Paid webinars accept Paystack online payments and manual bank transfers; the host can show bank account details and mark attendees as paid from the dashboard. Automatic reminder, nudge and summary emails are disabled by owner decision; verification/OTP email remains active.

## Decided next: one account for webinars and LMS

Agreed 28 December 2026. One account (email + password) for students and non-students, open sign-up, used by the portal, webinars and the future LMS. Full plan and owner decisions: [docs/LMS-ACCOUNT-PLAN.md](docs/LMS-ACCOUNT-PLAN.md). Stage 1 (account sign-up, email confirmation, sign-in, member portal view) and Stage 2 (signed-in webinar booking, account-aware status, join, waitlist and payment, My webinars with calendar links, updated copy) are built. Stage 3 (LMS foundations) is next and needs its own plan.

## Open engineering tasks (optional or deferred)

These are not blocking normal use of the site.

- [ ] **7.5 — Split `tools/build.mjs`** into `tools/pages/*.mjs` modules. Housekeeping only; do last or when the file becomes hard to maintain.
- [ ] **7.6 — Cloudflare Access for `/portal/admin*`** once a custom domain is on Cloudflare. Blocked on the custom domain; revisit at the next growth milestone (see `SETUP.md` §19).
- [ ] **12.2 — Data-driven materials/software catalog.** Deferred: the inline catalog works and is zero-dependency; a runtime fetch would add failure risk.
- [ ] **12.4 — Structured cohort/batch records and reports.** Deferred: needs schema changes; `batch_schedule` is already stored per enrolment.
- [ ] **12.5 — Certificate PDF/download polish.** Deferred: zero-dependency PDF generation is not practical; the certificate code and `/verify/` link already work.
- [ ] **Webinar join-page countdown (optional).** The join page already waits, polls status and opens the room automatically. A visible countdown is optional and must respect `prefers-reduced-motion`; a plain date and time is enough.
- [x] **Paid webinar gateway and manual payments.** Paystack init, browser verification and webhook are live for paid webinars. The host can also show bank transfer details (stored in `app_settings`) and mark a registrant as paid from the dashboard. Refund API exists; refund button in the dashboard is still open.
- [ ] **Refund button in the host dashboard.** The `/api/instructor/class/refund` route is live; add a confirm-and-click button beside paid registrants.

## Owner-blocked checklist

Details and current site behaviour are in [OWNER-ACTIONS.md](OWNER-ACTIONS.md). Do not publish stronger claims until the owner answers. Paid webinar mechanics are live. Owner still needs to add bank account details in the dashboard before bank transfer details show publicly, and confirm the WhatsApp payment wording.

- [ ] **8.3 — Refund drill.** Owner to run the ₦100 Paystack test-mode drill once (steps in `SETUP.md` §19).
- [ ] **8.5 — Growth review point.** Re-read this plan at 20 active students and again at 100; checklist in `SETUP.md` §19.
- [ ] **9.6 — Confirm online course list.** Current split: 15 online; Hardware Maintenance & Wi-Fi Networking and CCNA are in person only.
- [ ] **9.7 — Confirm on-site corporate coverage wording.** Candidate: Onitsha, Nkpor, Obosi, Awka and nearby towns.
- [ ] **9.8 — Confirm corporate quote form and handoff.** The form already collects organisation, team size, topic, format and location; owner to confirm the lead email/WhatsApp details are complete enough.
- [x] **9.9 — Header navigation simplified.** Six top-level items (Courses, Tutorials, Services, Webinars, Verify Certificate, About & Contact), Portal and Apply actions, mobile-only WhatsApp icon, and footer links for all high-intent pages including skills check and quote. Corporate training sits under Services.
- [ ] **10.6–10.8 — Computer skills check review.** Confirm pass mark (80%, 20/25), 25-minute limit, band wording, AI/fallback note tone and the “nothing stored” policy.
- [ ] **13.11 — Publicise `/webinar/`.** Share the page on WhatsApp/Facebook when a session is planned.
- [ ] **13.12 — Recording/livestreaming.** Stay off while 8x8 treats them as paid entitlements. If the account has them, confirm and enable in the host token.

## Decided not to build (unless the owner changes the decision)

- **Automatic “new session scheduled”, “we are live”, reminder, nudge or summary emails.** The owner chose manual host reminders only; verification/OTP email stays functional. The cron keeps only cleanup/stale-session handling and the daily payment digest.
- **Public guest link without registration.** Webinar registration remains mandatory.
- **Paid 8x8 features (recording, livestreaming, transcription, outbound calls).** Tokens keep these `false`.
- **Corporate outreach scripts.** Cleared as optional marketing material; recreate only if the owner wants to run outreach.
- **Marketing add-ons** such as a print-to-PDF corporate proposal; not required for the live page.

## Checks for any change

```bash
node tools/build.mjs
node tools/check.mjs
node --test tests/
```

Update `OWNER-ACTIONS.md` when an owner decision or asset changes; update this file when engineering work ships.
