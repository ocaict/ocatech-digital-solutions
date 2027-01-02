# Owner decisions and assets

Updated 2 January 2027. Merged from `OPEN-QUESTIONS.md` and `ASSETS-TODO.md`. This is the only file for owner decisions, confirmations, owner-run checks and media. Confirmed rows are live on the site; unconfirmed rows stay hidden or use cautious wording. Answer **later** and the item stays hidden.

Engineering plan: [docs/LMS-MIGRATION-PLAN.md](docs/LMS-MIGRATION-PLAN.md).

## Quick answer checklist

- [ ] Founder visibility.
- [ ] Installation scope and the “one place” claim.
- [ ] Online course split and online class operations.
- [ ] Certificate sample and final wording.
- [ ] Corporate pricing, invoicing/POs, certificate wording, attendance reports, coverage wording, client naming, form and nav sign-off.
- [ ] Computer skills check review: questions, pass mark, time limit, bands, AI note and no-data policy.
- [ ] Webinar recording/livestreaming entitlement *(only if public webinars are restored)*.
- [x] Live-class host surface: keep public `/webinar/`, `/meet/` and `/instructor/dashboard/` retired; improve course live rooms only for now.
- [x] Course live-class access: enrolled users qualify regardless of course fee; free and paid courses follow the same rule (confirmed 2 January 2027).
- [ ] Photo consent and any remaining photos.
- [ ] Account sign-up: confirm open sign-up, optional phone, and the account email sender.
- [ ] Legacy completion: choose Option A (email a 6-digit code) or Option B (remove the code) in `docs/COMPLETE-REGISTRATION-EMAIL-CODE-PLAN.md`.
- [ ] Review the updated "Accounts" section on the privacy page.
- [ ] Review the updated assignment-upload and course-progress retention wording on the privacy page.
- [x] Learner course player (Phase 0): decided 2 January 2027 — course outline sidebar, YouTube unlisted embed, store last viewed and time spent, “Mark done” stays on page. See **Learner course player (Phase 0)** below.

## Still needs your decision or review

| Item | What is needed | Current site behaviour |
|---|---|---|
| Founder visibility | May “Founder & Director: Oluegwu Chigozie” appear on About? | Founder line is hidden (`flags.showFounder=false`) |
| Installation scope | Exactly what software, CCTV and solar jobs include and cover | Short, factual descriptions are shown; no prices or guarantees. **Needs owner confirmation before stronger claims** |
| “One place” claim | Does the centre really teach and do the installation work itself? | Home/About claim is hidden (`flags.showServicesClaim=false`), but `/services/` still describes installation services. **Owner must confirm scope; keep wording factual** |
| Online course list | Confirm the 15/2 split before broader claims | Implemented: 15 courses have `onlineAvailable: true`; Hardware Maintenance & Wi-Fi Networking and CCNA are in person only (`data/courses.json`). `/apply/` no longer asks for a learning mode; mode is agreed after contact. Site says selected courses |
| Online class operations | Which platform hosts live classes, weekly timetable, fee parity, and how projects/assessments run online | Not published. Only “live online classes available for selected courses” is shown |
| Certificate | Exact wording, sample image, and whether it can be verified online | “Certificate of completion” is shown. Course certificates can be verified at `/verify/` by certificate code. **Portal ID card must not claim student-ID verification** |
| Corporate group pricing | Flat fee, per participant, or per day? Minimum/maximum group size? | “Quoted per team” with no figures |
| Invoices and purchase orders | Can OCATECH issue an invoice and accept a PO? | FAQ says written quote + receipt; no invoicing/PO claim |
| Corporate certificate wording | Same certificate of completion or separate wording? Attendance reports? | Same certificate of completion, checkable at `/verify/`. No attendance reports promised |
| Naming clients | Permission to name a past or current corporate client on the site | No client, logo or testimonial is named anywhere |
| Corporate on-site coverage | Should the site say “Onitsha, Nkpor, Obosi, Awka and nearby towns” consistently? | Client-venue training is offered; exact coverage wording awaits confirmation |
| Corporate quote form and nav | Confirm the quote form modes/fields and handoff are right, and Corporate in the header/footer is final | Form collects organisation, team size, topic, format, location and message; lead details are included in the notification. Corporate is in header and footer |
| Computer skills check | Confirm pass mark (80%, 20/25) and 25-minute limit | Built with 80% pass mark and 25-minute limit; result never blocks application |
| Skills check bands | Confirm wording for ready/close/start with basics | Rule-based wording only; below 80% suggests Certificate in Computer Application and still offers wanted course |
| Skills check privacy | Confirm storing no result/name/phone/per-question answer is intended | Nothing is saved (no lead, score or analytics) |
| Skills check instructor note | Review one AI note and fallback wording before wider promotion | Groq writes 70–110 words from topic counts only; written fallback used if Groq is slow/down/timeout |
| Webinar recording | Is recording/livestreaming included in the 8x8 plan? | Not confirmed. Tokens request `false` for recording, livestreaming, transcription and outbound calls. Enable only after 8x8 confirms the entitlement |
| Course live-class access | Confirmed 2 January 2027: only users enrolled in the course may access its live classes, regardless of fee | Current app checks account, enrolment, course/session, group and sequential lesson access. Active and completed enrolment records both qualify |
| Paid webinar payment | Confirm the WhatsApp wording (“I have paid… please confirm my seat”) and how people pay before the host marks them as paid | Free and paid webinars both work. The paid page shows the host-set price and a WhatsApp link; unpaid visitors cannot enter until the host clicks **Mark as Paid**. No bank details, card form, gateway, webhook or refund flow is shown |
| Photo consent | Confirmation that everyone pictured agreed to appear on the website | Supplied photos are used with factual alt text only |
| Account sign-up | Confirm open sign-up for everyone, phone optional, and that a verified email sender (Resend domain or Apps Script relay) is acceptable | Built 28 Dec 2026: anyone can create one account with name, email and password; a 6-digit email code confirms it. Sign-up is closed while no email sender works. Existing students were copied into accounts |
| Privacy wording for accounts | Review the updated "Accounts" section (free accounts, optional phone, email codes) | Published in the privacy draft wording; flagged for owner review, not legal advice |

## Learner course player (Phase 0)

Plan: [COURSE-PLAYER-PLAN.md](COURSE-PLAYER-PLAN.md). Decided 2 January 2027. Phases 1 and 2 are built (not yet deployed).

- [x] **Course outline sidebar: yes.** Lesson pages show the course outline (modules, lessons and states) in place of the account sidebar. The account links (Home, My courses, Live classes, Quizzes and exams, Certificates, Profile, Sign out) move to the top bar account menu. The course page and other account pages keep the account sidebar.
- [x] **Video path: YouTube unlisted embed.** Video lessons play in the page from an unlisted YouTube video. No R2 video storage for now. Phase 3 adds `frame-src https://www.youtube-nocookie.com` to the player CSP and a click-to-load player.
- [x] **Activity tracking: yes, store both.** Store the last viewed lesson and time spent per lesson in `lms_activity`. No name, contact detail or answer is stored in that table. Time spent is an estimate for staff reports only and never blocks a certificate.
- [x] **“Mark done”: stay on the page.** “Mark done” saves and stays. The learner moves on with the “Next” button. No auto-advance.
- [ ] **Review the privacy sentence (added 2 January 2027).** The sentence is now on `/privacy/` in the “Learning activity” section: “When you open a lesson, we store the last lesson you viewed, the time you spent and the video position so you can continue where you stopped. Time spent is an estimate for reports only and does not affect your certificate. Notes you write on lessons are stored on your account and are shown only to you.” Tell us if you want different words.
- Lesson notes (Phase 6): private to the learner, saved from the lesson page as a plain form. Staff activity reports show time spent as an estimate, not proof of attendance.

## Owner-run checks

- [ ] **Refund drill (8.3).** Run the ₦100 Paystack test-mode drill once before launch; steps are in `SETUP.md` §19.
- [x] **Publicise webinars (13.11) is obsolete in the current build.** Public webinar pages are retired: `/webinar/`, `/meet/` and `/instructor/dashboard/` return 404. No action unless the owner asks to restore public webinars.
- [ ] **Account emails (migration 032).** Migration `032-accounts.sql` is applied. Account codes now go through the current Apps Script Gmail relay. Before sharing the sign-up page, test one sign-up with a real email address and check the 6-digit code arrives. Check the relay quota if it does not. A verified Resend sender can replace the relay later.
- [ ] **Growth reviews (8.5).** At 20 active students, review backups, alert emails and whether to add a custom domain and verified Resend sender. At 100 active students, move to Workers Paid and revisit password hashing strength and Cloudflare Access. See `SETUP.md` §19.

## Confirmed (no action unless changed)

- Opening hours: Monday–Saturday, 8:00 AM–6:00 PM.
- Address/landmark/maps: 62 New Market Road, Onitsha; beside Glo Office and Mr Bigg’s at Ogbommanu; Maps link set.
- Socials: Facebook and YouTube set.
- Site URL: https://ict.ocatech.workers.dev.
- Fees/durations: values set in `data/courses.json` (`flags.showFees=true`). Course fees were reviewed in December 2026 and stay within ₦30,000–₦250,000.
- Path order (December 2026): Build with AI runs Frontend Development → Python Programming → AI-Assisted Software Development → AI Engineering & Automation. Fix and connect computers runs Hardware Maintenance & Wi-Fi Networking → Cybersecurity → CCNA Networking.
- Course modules: Certificate in Computer Application has 6 modules with week, title, lab and topics. Other courses wait for owner-approved module content.
- Portal module ticks: Certificate in Computer Application uses a grouped module checklist. Old flat Certificate ticks are reset one time at deployment; other courses keep the flat checklist until they get modules.
- Live classes: staff can add a `live` link or `video` resource in the admin materials form. The portal shows a Live classes card only when a live link exists, with action labels for live class, video and downloads.
- Discount: 75% discount badge removed; current + strikethrough prices shown.
- Privacy/retention: enquiries up to 12 months, financial/certificate records 7 years, and analytics off. The retention schedule is six months after enrolment completion, with owner review, optional holds and approval required before cleanup.
- Retention workflow (2 January 2027): assignment uploads and course-progress ticks become eligible for owner review six months after enrolment completion. The owner may place or clear holds and must approve each cleanup; no automatic deletion. Reopening an enrolment resets the completion date. Shared lesson files, lesson notes/activity, receipts, financial records and certificates are excluded. D1 was backed up to `backups/ocatech_db-before-retention-20270102-1618.sql`, migrations 058 and 059 were applied, and the Worker was deployed.
- Learner course player (2 January 2027): course outline sidebar replaces the account sidebar inside lessons; account links move to the top bar menu; video lessons use unlisted YouTube embeds; activity table stores last viewed lesson, time spent and video position; “Mark done” stays on the page and “Next” moves on.
- Refund/deposit policy: tuition and ₦10,000 seat deposit are non-refundable after payment; refunds apply within 3–5 business days only if OCATECH cancels and does not reschedule. Published at `/refund-policy/` and linked from footer, `/courses/` and receipt emails.
- Terms: missed classes cannot be redone; equipment must be handled with care; materials are for personal study only; certificate requires finishing classes, capstone defence and full tuition. Published at `/terms/` and linked from footer and `/courses/`.
- Student sign-in: every enrolled student needs an email address; phone + PIN sign-in retired; students create an account at `/portal/register/` with email and password, then sign in at `/portal/login/`. Desk setup codes use `/portal/reset/`. The old `/portal/activate/` page is retired and redirects to `/portal/reset/`.
- Corporate training at client premises: owner confirmed the team can travel to a client venue; no radius/travel fee published. `/corporate-training/` offers client venue, Onitsha lab and live online (`flags.showCorporateOnsite`).
- Webinar host account: `ocatechskill@gmail.com` is the only account that may start or end a live webinar. Change with `WEBINAR_HOST_EMAIL`. The shared owner password cannot host.
- Webinar schedule: no fixed timetable is published. The host can start any day or schedule a session from `/instructor/dashboard/`; the public page shows the scheduled date and calendar links.
- Paid webinar mechanics: the host chooses free or paid and sets a price greater than zero in Naira. Anyone may register. Paystack payments unlock the seat automatically after payment is confirmed. The host can also enter bank transfer details and tick **Show bank transfer details on the paid webinar page**; until then, bank details stay hidden. For a bank transfer, the host clicks **Mark as paid** after checking the receipt. The server refuses entry until payment is confirmed. The WhatsApp payment wording still needs owner review.
- Webinar attendance: joining a webinar does not count toward portal progress or certificates. Attendance is stored separately in `webinar_attendance`.
- Webinar hosting verified: 8x8 room, host controls and guest seats verified live on 2026-12-11 and again on 2026-12-12; a scheduled class ran end to end.
- Webinar reminders: manual host sends only; automatic reminder, nudge and summary emails are off. Verification/OTP email remains active.
- Cloudflare chat/form/email setup: `GROQ_API_KEY`, `GROQ_MODEL`, `IP_SALT`, D1 binding `DB` and email delivery are configured, and the enquiry form saves to D1 and sends notification email.
- AI model picker: after migration `026-ai-settings.sql`, the owner can choose a free Groq chat model in `/portal/admin/` → **AI model**. The choice is saved in D1 and overrides `GROQ_MODEL`. Paid and enterprise models are not listed.
- AI budget: chat and the computer skills check share 80 Groq calls per day. When the cap is full, chat gives the WhatsApp limit reply and the skills check still grades with the written note.
- Email budget: every successful Gmail relay send counts toward a soft cap of 90 per day. This includes receipts, account setup codes, password resets, owner alerts, verification messages and webinar mail. Resend sends do not use this cap. If the Gmail relay fails for an owner alert and `RESEND_API_KEY` is set, the alert falls back to Resend’s free test sender.
- Provider free limits checked on 18 December 2026: Workers Free 100,000 requests/day and 10 ms CPU; D1 Free 5M reads/day, 100k writes/day, 500 MB per database and 5 GB total; R2 Free 10 GB/month, 1M Class A and 10M Class B operations; Groq Free 10 requests/min, 100 requests/day, 8,000 tokens/min and 200,000 tokens/day per organization and model; Resend Free 100 emails/day and 3,000/month; JaaS Developer 25 monthly active users free, then $0.99 per extra user.
- Paystack fees checked on 18 December 2026: local cards 1.5% + ₦100 (₦100 waived under ₦2,500, capped at ₦2,000); international cards 3.9% + ₦100; Amex 4.5%. Paystack deducts the fee from the payment; the site does not add it to tuition.

## Assets

### Received and prepared

- Logo: `assets/incoming/ocatech-logo.png` → WebP logos, four favicon sizes, share card and video poster.
- Classroom/lab photo: `assets/incoming/training-lab.png` → 480/960/1600 WebP.
- Training photo: `assets/incoming/training.png` → 480/960/1600 WebP.
- Instructor guide photo: `assets/incoming/digital-skill-training-instructor guide.png` → 480/960/1600 WebP.
- Video: `assets/incoming/ict-training.mp4` → H.264 MP4, about 4.1 MB, `preload="none"` with poster.

Originals are in `assets/incoming/` and are git-ignored. EXIF and GPS data were stripped from the generated WebP files. Alt text was written from the filenames because the images could not be inspected closely; please correct it if any photo shows something different.

### Still needed, if available

- Entrance with the OCATECH sign.
- Street frontage.
- Computers in use and hands on keyboards.
- Hardware workbench or networking equipment.
- Confirmation that everyone pictured agreed to appear on the website.
- Review of the current alt text.

If something is not ready, say “later”. No stock photos, AI photos or other people’s logos will be used as if they were OCATECH.

## LMS rollout (Phase 3.4)

- [x] **Staff scopes.** Owner and instructors build courses; all signed-in staff manage groups, attendance and reports. Instructors see only their own custom courses and their own groups; catalogue courses stay shared so content can be built. (Decided and implemented 30 December 2026.)
- [ ] **Pilot content.** Build the first modules and lessons for Certificate in Computer Application, or ask an instructor to do it in `/staff/` → **Courses**.
- [ ] **Certificate rule wording.** Enter the real certificate note per course in the builder (short plain text), and tick the rule checkboxes. The rule is enforced from Phase 3.6.
- [x] **Migration 035 applied** on 29 December 2026 after backup `backups/2026-12-29-before-035.sql`.

### Phase 3.5 live classes (decided 29 December 2026)

- [x] **Live classes are optional.** Staff can add them to a course or not. A course can be lessons only.
- [x] **Live attendance is not required for a certificate.** Attendance is still recorded for reports. Phase 3.6 rules will not require it unless this decision changes.
- [x] **Class group is optional.** A live class can be for the whole course or for one group.
- [x] **Who schedules and starts classes.** Owner and instructors only. Front desk cannot schedule, start or cancel a class.
- [ ] **One live room limit (working limit, not a decision).** The free JaaS room is single and allows 25 monthly active users. Only one class can run at a time. A second class waits until the first ends. Tell us if this becomes a problem.

### Phase 3.5 rollout notes

- [x] **Migration 036 applied** on 29 December 2026 after backup `backups/2026-12-29-before-036.sql`. Phase 3.5 deployed on 29 December 2026.
- [ ] **Try one live class.** On `/staff/` → **Courses** → **Classes and groups**, schedule a class (in a module or extra), open **Start class** as owner or instructor, then check the learner sees it on the course page and `/portal/live/` and can join with the same account.
- [ ] **Check the room settings.** Joining a course class needs the same JaaS keys as the public webinar (`JAAS_PRIVATE_KEY`, `JAAS_APP_ID`, `JAAS_KEY_ID`, `JAAS_DOMAIN`). If they are missing, the page says which key is missing.

- [x] **Migration 037 applied** on 29 December 2026 after backup `backups/2026-12-29-before-037.sql`. Phase 3.6 deployed on 29 December 2026 (worker version `e3088b68-c91b-4154-a7ba-f9c8438b3b48`).

### Phase 3.6 projects and certificates (built and deployed 29 December 2026)
- [ ] **Try the project and certificate flow.** In `/staff/` → **Courses** → **Builder**, set the final project and rule for one course. As a learner, submit the project from the course page. In **Reports**, approve the project and issue the certificate when ready. Check the code on `/verify/`.
- [ ] **Certificate rule per course (defaults now used).** Default is *All lessons done* and *Final project approved* required; *Fees paid in full* optional per course; live attendance is not required (already decided); *Exam passed* arrives with Phase 3.7. You can tick each course differently in the builder. Tell us if fees should be required for any course.
- [ ] **One final project per course for now.** Confirm this is enough at first, or ask for several assignments with separate due dates and feedback later.
- [ ] **Who reviews projects and who issues certificates (defaults now used).** Owner and instructors review; owner and front desk issue when the rule is met. Instructors cannot issue; front desk cannot approve. Tell us if this should change.
- [ ] **Late project (default now used).** A late project is accepted with a “Due date passed” note. Tell us if you want late projects blocked.
- [ ] **Certificate note for learners.** Confirm the short text shown on the course page and in the builder for each course (for example “All lessons done and final project approved”).

### Phase 3.6b account pages, cleanup and starter course (29 December 2026)

- [x] **Live demo data deleted.** All demo students, accounts, payments, ledger rows, leads, webinars and LMS test content were removed after backup `backups/2026-12-29-before-cleanup.sql`. The owner staff login (`ocatechskill@gmail.com`) was kept.
- [x] **Starter course added.** **Certificate in Computer** is in the course builder as a draft with a default fee of ₦30,000.
- [ ] **Confirm the starter course details.** Check the title “Certificate in Computer”, the ₦30,000 price and the short summary. Add modules and lessons, then publish it.
- [ ] **Confirm profile settings behaviour.** Learners can change name/phone, password, and email (code to the new email plus a notice to the old email).
- [ ] **Hand-check the new learner pages.** Sign in as a learner and check the sidebar and course tabs on a phone (360 px) and desktop, including keyboard focus.

### Phase 3.6c staff dashboard shell (built 29 December 2026, not deployed yet)

- [ ] **Hand-check the staff dashboard.** Sign in as owner, desk and instructor. Check the menu, pages and tabs on a phone (360 px), desktop and keyboard. Check the stat cards fit and the heading is not covered.
- [x] **Owner decision: instructor scope.** Yes. Instructors see only their own custom courses and their own groups; catalogue courses stay shared. Implemented via `created_by_staff_id` on `lms_courses` and `instructor_staff_id` on `lms_groups` (migration 041).
- [ ] **Owner decision: desk payments.** Should front desk see payment totals and record desk payments? Today desk can open Students and record payments.

### Phase 3.7 quizzes and exams (built and deployed 29 December 2026)

- [x] **Migration 039 applied and deployed.** Backup `backups/ocatech_db-before-039-20261229-211523.sql`; migration `039-lms-quizzes.sql` applied to live D1; commit `70bab03`; Worker version `822cc445-0285-4101-9db7-be77f0c33d32`.
- [ ] **Confirm the exam certificate rule.** Current rule: when *Exam passed* is ticked in the course rule, the learner must pass **every published exam** in that course. Practice quizzes never block the certificate. Tell us if you want one main exam only or a different rule.
- [ ] **Confirm exam defaults.** New exams use 2 attempts and a 60% pass mark; staff can change both per exam. Time limit is blank (none) unless staff sets it. Shuffle is off unless staff turns it on.
- [ ] **Confirm open-book wording.** Write a short line in each exam’s instructions to say whether it is open book. There is no camera proctoring or lockdown browser.
- [ ] **Hand-check the quiz builder.** In `/staff/` → **Courses** → **Quizzes and exams** as owner or instructor: create a quiz and an exam, add single-choice and true/false questions, preview as learner, publish, reorder, hide, and check the attempts view with the group filter, grant extra attempt and reset attempts.
- [ ] **Hand-check learner attempts.** As a learner on phone (360 px) and desktop, start a quiz, use Previous/Next and Submit, check the timer on a timed quiz, check the result view and answer display, and check an exam stops after its attempt limit until an extra attempt is granted. Keyboard focus and no-JS form posts should also be checked.
- [ ] **Try the exam certificate check.** Tick *Exam passed* for one course with a published exam, check the certificate is blocked before passing and allowed after a passed attempt. Check the course report shows the exam pass rate.

### Phase 3.15 staff dashboard pages and hand checks (started 30 December 2026)

- [x] **Slice 1 shell and course list.** Grouped sidebar, breadcrumb, page title, role menus, course list, search, new-course panel, workspace tabs, URL state and back-to-list control. Build, check and 352 tests pass. Commit 11c3463 deployed as Worker version 4cb63327-37d4-4a73-87d5-18b3ae22f79e.
- [x] **Slices 2–8 mock browser checks (1 January 2027).** Checked Students (and Walk-in), Attendance, Projects, Enquiries, Staff (and Invites, Audit log), AI model, Email sender and the course workspace tabs (Curriculum, Classes and groups, Quizzes and exams, Reports, Settings) with mock data in headless Chrome at 1280 px and 360 px. Each page showed one H1, the right page, sample rows, no horizontal overflow and no script errors. Keyboard Tab focus was visible on each page. These checks used mock data, not a live account; the real staff flow checks stay open below.
- [ ] **Slice 2 Students page hand check.** Walk-in form, student table, fee status and receipt actions at 360 px, desktop, keyboard and JavaScript off.
- [ ] **Slice 3 Attendance page hand check.** Date and batch filters, reload register, present/absent actions and CSV export.
- [ ] **Slice 4 Projects page hand check.** Submission list, status badges and approve/reject actions.
- [ ] **Slice 5 Enquiries page hand check.** Lead list, status filters, search and refresh.
- [ ] **Slice 6 Staff page hand check.** Invites, role choices, staff table and audit log as owner only.
- [ ] **Slice 7 AI model page hand check.** Free-model list and save action.
- [ ] **Slice 8 Course workspace hand check.** Curriculum, Classes and groups, Quizzes and exams, Reports, keyboard tab movement, URL back/forward and back-to-list.
- [ ] **Slice 9 Pilot.** Back up live D1, run one full course cycle on Certificate in Computer with one group and one real learner, then record owner sign-off.

### Phase 3.10 checks and rollout (started 30 December 2026)

- [x] **Slice 1 drift fixes (30 December 2026).** Updated the Online course list row in this file. Removed unused Learning Paths, Fees and Prospectus CSS from `assets/css/styles.css`. Scanned built pages for links and wording about retired pages (`/fees/`, `/prospectus/`, `/quote/`, `/portal/activate/`) and instalments; none found. Build, check and 335 tests pass.
- [x] **Public live checks by HTTP (30 December 2026).** `/courses/` and `/apply/` return 200; `/apply/` lists only `ai-app-development`, `certificate-in-computer` and “Not sure yet”. `/fees/`, `/fees`, `/prospectus/` redirect 301 to `/courses/`; `/quote/` and `/quote` redirect 301 to `/services/#quote`; `/portal/activate/` redirects 301 to `/portal/reset/`. `/portal/reset/`, `/portal/register/`, `/portal/login/`, `/tutorials/` and `/verify/` return 200; `/staff/` redirects to login when signed out.
- [x] **Live HTTP checks after Phases 3.11 and 3.12 (30 December 2026).** Home shows the new LMS sections and only published course cards; `/courses/` lists only published courses and its JSON-LD matches; `/courses/certificate-in-computer/` shows Enrol free with Free price; `/courses/ai-app-development/` shows Buy course with ₦75,000; unpublished `/courses/frontend-development/` returns 404. Sitemap from D1 is built and waits for deploy.
- [x] **Public visual check with headless Chrome (30 December 2026).** Home and `/courses/certificate-in-computer/` checked at a true 360 px viewport and at 1280 px desktop. No horizontal overflow (`scrollWidth` = 360 on mobile). Mobile layout, search, course outline and enrol card render and read correctly.
- [x] **Public browser checks (1 January 2027).** Checked 18 public paths in headless Chrome: home, `/courses/`, search, track filter, both published course pages, `/apply/`, `/tutorials/`, `/verify/`, legal pages, contact, about, services, corporate training, skills check and 404. Ran 72 loads across 1280 px and 360 px with JavaScript on and off. Every page showed one H1, no horizontal overflow, no blank page, no script errors and no broken course links. Fixed the catalogue JSON-LD item URLs that used `/courses/courses/...` (commit `c1ecda4`, Worker version `6d951c27-472a-47c8-8ee4-5fbe6835d79a`).
- [ ] **Browser and keyboard hand checks.** Still open: learner flow (account code email, lessons, project, quiz/exam, certificate verify); staff flow as owner, desk and instructor; live class host and join; Apply form submit with JavaScript on and off. Public page layout and keyboard focus checks passed in headless Chrome (see above).
- [ ] **Pilot with one course and one group.** Not started. Needs a real learner account and owner sign-off on Certificate in Computer.
- [x] **Catalogue JSON-LD matches the visible list (1 January 2027).** The `/courses/` `CollectionPage` item list now lists only published courses, de-duplicated, with correct `/courses/{slug}/` URLs. Test added in `tests/course-pages-lms.test.mjs`.

### Phase 3.9 data import and old pages (built 30 December 2026)

- [x] **Quote page:** `/quote/` is removed. The service quote form now sits on `/services/#quote`, and old quote links redirect there.
- [x] **Certificate in Computer published:** the course is published with 6 weekly modules and 18 topic lessons. Each lesson has a short guide and a practice task. Old `materials` rows were already empty, so no import was needed.
- [x] **Activation page removed:** `/portal/activate/` is retired and redirects to `/portal/reset/`. Desk staff now ask new students to create an account at `/portal/register/` with their email. Account setup and resets use `/portal/reset/`.
- [x] **Old materials cleaned:** the old `materials` table, `/api/portal/materials` endpoint and old materials card are removed. Students use LMS lessons in their course.

### Phase 3.8 free and paid courses (built and deployed 29 December 2026)

- [ ] **Hand-check the new pricing and enrolment flow.** In `/staff/` → **Courses** → **Builder**, create a free course and a paid course, publish both with a lesson, then check `/courses/` shows only published courses. As a learner, enrol free in the free course and buy the paid course with a Paystack test key. Check the fee status and **Pay balance** on the course page and My courses. Check the `/fees/` and `/prospectus/` links redirect to `/courses/`. Check tutorials show only YouTube videos. Test at 360 px, desktop and keyboard.

- [ ] **Which courses are free or paid?** Default: all 17 courses keep their current fee as paid courses. New courses choose Free or Paid when they are created, and a paid course needs one price above ₦0. Tell us if any course should become free.
- [ ] **Confirm no instalments.** The plan removes “pay in installments”, 50% first payment, the ₦10,000 seat deposit and all payment plans from the site and the app. Learners pay the full course price before they get access. Existing balances from the old flow stay on record and learners keep access. Confirm this is what you want.
- [ ] **Confirm the desk rule.** Front desk can add a learner to a paid course and record a payment (cash, POS or transfer), or mark a full waiver. Learners who buy online pay the full price before they get access. Is that right?
- [ ] **Confirm who records payments.** Owner and front desk can record payments, waivers and refunds. Instructors cannot. This matches today’s rule; tell us if it should change.
- [ ] **Review the new Terms and Refund policy wording.** Instalment and seat deposit wording comes out. “Tuition is non-refundable after payment” and the refund rule for cancelled classes stay. Read the updated pages before they go live.
