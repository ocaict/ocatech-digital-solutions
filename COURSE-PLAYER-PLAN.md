# Learner course player plan

Goal: make the learner course player match a standard LMS. One page shows the lesson and the full course outline. The learner can see where they are, resume where they stopped, and move to the next step without guessing.

No new dependencies. No changes to the strict portal CSP. Every page must still work without JavaScript. Keep HTML under 60 KB per page and CSS under 40 KB compressed.

## What is wrong now

1. A lesson page shows only one lesson and the account sidebar. The learner cannot see the other lessons or modules. They must press “Back to course” to find the next topic.
2. A lesson page does not show its position. The learner does not know if this is lesson 3 of 160.
3. There is no resume point. The course page has “Continue learning”, but the player does not remember which lesson was opened last.
4. “Mark done” moves the learner to the next lesson at once when JavaScript is on. A learner may want to read the lesson again or check it off by hand.
5. A video lesson only shows an “Open video” button to an outside link. The learner leaves the site. The CSP blocks frames, so a video cannot play inside the page today.
6. On phones, the account sidebar is hidden behind a “Menu” button. Inside a lesson, the outline should be easy to reach.
7. Quizzes, live classes and the final project sit on the course page tabs, not in the learning path. The learner cannot see how they fit between lessons.

What is good and must stay: server-rendered HTML, access checks on every request, the no-JavaScript forms, the allowlist sanitizer for rich text, and the sequential lock.

## Phase A enhancement (started 2 January 2027)

- Keep the lesson title and course/module context together at the top.
- Show lesson type, duration and lesson position in one compact meta row.
- Keep Previous, Mark done and Next in one bottom action dock.
- Keep the completed state as “Mark not done”; do not auto-advance.
- At 560 px and below, collapse Previous/Next titles into 44 px icon buttons while keeping an accessible name.
- Preserve the server form, JSON save, live-region status and no-JavaScript behaviour.

## Phase B enhancement (started 2 January 2027)

- Keep private lesson notes out of the normal reading flow.
- Show a Notes button that opens an accessible right-side drawer.
- Save and clear notes with fetch; keep the plain form fallback for no-JavaScript visitors.
- The drawer has a live save status, character count and focus containment.
- Escape closes the drawer and focus returns to the Notes button.
- Keep the existing note privacy and server access checks unchanged.

## Phase C enhancement (started 2 January 2027)

- Add an in-lesson contents panel for rich-text H2 and H3 headings.
- Assign safe heading IDs and keep the links within the lesson page.
- Show reading progress for the lesson body.
- Present file and link resources in a compact resource panel.
- Keep native details and server-rendered links usable without JavaScript.

## Phase E — Mobile and video polish (started 2 January 2027)

- Add safe-area inset support to the learner top bar and lesson dock.
- Keep lesson section headings clear of the sticky top bar.
- Close the in-lesson contents panel after a mobile section link is used.
- Keep video and resource elements within the mobile viewport.
- Preserve reduced-motion behavior for drawers and sticky UI.

## Phase D enhancement (started 2 January 2027)

- Keep the current module open and close other modules when it changes.
- Identify current and completed modules without relying on lesson state alone.
- Preserve module keyboard navigation with Up, Down, Home, End, Left and Right.
- Keep the current lesson visible when opening the mobile outline drawer.
- Keep full server-rendered outline content available without JavaScript.

## Target layout

### Desktop lesson page

- **Top bar**: keep the current bar (brand, “Main website”, account menu). Move the account links (Home, My courses, Live classes, Quizzes and exams, Certificates, Profile, Sign out) into the account menu. Remove the account sidebar from the player.
- **Left sidebar (course outline)**: course title, progress bar, and the full outline. Each module is a group with a heading and a lesson count. Each lesson row shows the title, the kind (Reading, Video, File, Link, Live), the duration, and a state: Done, Current or Locked. The current lesson has `aria-current="page"`.
- **Main column**:
  - Breadcrumb: My courses / Course title / Module title.
  - Eyebrow with the course and module. H1 with the lesson title. One meta line: kind and duration. Lesson position: “Lesson 12 of 160”.
  - Lesson card: body, resource or video, live class block.
  - Action row: “Mark done”. A “Mark not done” button shows when the lesson is done.
  - Bottom bar: “Previous” and “Next” with the next lesson title. “Back to course” link.
- **Course page**: keep the tabs. Add a compact outline sidebar on the Lessons tab as well, or keep the current module cards. The course page stays the place for live classes, quizzes, the final project and the certificate.

### Mobile lesson page

- The outline opens as a drawer from a “Lessons” button in the top bar. It uses the same open, close and focus logic as the current account drawer.
- The drawer shows the outline and the progress bar. The current lesson is scrolled into view when the drawer opens.
- The bottom Previous/Next bar is sticky above the bottom edge of the screen.
- Tap targets are at least 44×44 px.

## Data and API changes

### New table (migration `db/migrations/055-lms-activity.sql`)

```sql
CREATE TABLE IF NOT EXISTS lms_activity (
  account_id TEXT NOT NULL,
  lesson_id INTEGER NOT NULL,
  last_viewed_at TEXT NOT NULL DEFAULT (datetime('now')),
  seconds_spent INTEGER NOT NULL DEFAULT 0,
  media_percent INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_id, lesson_id)
);
```

Add the same table to `db/schema.sql` so the schema stays in sync. Do not store answers, names or contact details.

### New route

`POST /portal/courses/{slug}/lessons/{id}/activity`

- Same checks as `lms-progress.js`: signed-in account, access check, same origin.
- Body: `seconds` (integer, capped per request, for example 0–300) and, for video lessons, `mediaPercent` (0–100).
- Upsert `last_viewed_at = datetime('now')` on the row for this account and lesson.
- Add `seconds` to `seconds_spent`. This is a simple timer for staff reports, not a strict rule.
- Return `{ ok: true }`. A failed save must not block the lesson.
- No-JavaScript users do not send activity. The lesson still works and can be marked done.

### Helper changes in `functions/lib/lms.js`

- `getResumeLesson(tree, states, activityRow)`: return the last viewed lesson if it is open (not locked), else the next open uncompleted lesson, else the first lesson.
- `nextStep(tree, lessonId, states, quizzes, liveClasses)`: return the next item in the path. Order: next lesson, then a quiz or exam for the module after the last lesson in that module, then the final project or certificate when the course is complete. Return `{ url, title, kind }`.
- `getActivityMap(db, accountId, lessonIds)`: return the activity rows for the outline and resume point.

### Page handler changes in `functions/api/portal/lms-page.js`

- The lesson branch already loads `tree`, `doneSet`, `progress` and `states`. Pass `modules`, `states`, `doneSet`, `resumeLessonId`, `nextStep` and `position` to `renderLessonPage`. No new query loop is needed beyond the activity lookup.

## Phases

Each phase ships on its own. Run `npm run build`, `node tools/check.mjs`, and the focused test file before deploy.

### Phase 0 — Owner decisions (decided 2 January 2027)

Recorded in `OWNER-ACTIONS.md`. Phase 1 can start.

1. **Outline sidebar: yes.** Replace the account sidebar inside the player with the course outline. The account links move to the top bar account menu. The course page and other account pages keep the account sidebar.
2. **Video path: YouTube unlisted embed.** Add `frame-src https://www.youtube-nocookie.com` to the player CSP and use a click-to-load player. No R2 video storage for now.
3. **Activity tracking: yes, store both.** Store last viewed lesson and time spent per lesson. Agree one new sentence for `/privacy/` (content in `content/site.mjs`). Draft wording is in `OWNER-ACTIONS.md`. Time spent is an estimate for staff and never blocks a certificate.
4. **“Mark done”: stay on the page.** Save and stay. The “Next” button moves the learner on. No auto-advance.

### Phase 1 — Player shell and course outline (built 2 January 2027; not deployed or browser-checked)

- Add a `renderCourseOutline` helper in `functions/lib/lms-player.js` that renders modules and lesson rows from `modules` and `states`. Mark the current lesson with `aria-current="page"`. Use text labels for state (Done, Locked) and avoid a large SVG on each row.
- Add a `shell: "player"` mode to `layout()`: top bar, outline sidebar, mobile drawer, main column. Keep the existing account shell for the course page and other account pages.
- Move the account links into the account dropdown (`accountTopbar`). Keep “Main website” and “Sign out”.
- Replace the current lesson page header with the breadcrumb, position line and meta line.
- Add the mobile “Lessons” drawer button. Reuse the drawer script pattern from `assets/js/lms-account.js` in `assets/js/lms-player.js` (or a small shared file, hashed by `tools/build.mjs`).
- Add the sticky Previous/Next bar for small screens.
- CSS in `assets/css/styles.css`: outline sidebar, lesson rows, state pills, drawer, sticky bar, breakpoints. Check 160-lesson HTML size against the 60 KB budget.
- Files: `functions/lib/lms-player.js`, `functions/api/portal/lms-page.js`, `assets/js/lms-player.js`, `assets/css/styles.css`, `tests/lms-player.test.mjs`, maybe `tools/check.mjs` for the new markup.
- Tests: outline shows every module and lesson; current lesson has `aria-current`; locked lessons are not links; the account nav is in the top bar menu; no inline script or style.

Acceptance: the learner sees the full outline on every lesson page, on desktop and at 360 px. The page works with JavaScript off.

### Phase 2 — Resume point, position and completion (built 2 January 2027; migration 055 not yet applied; not deployed or browser-checked)

- Create `055-lms-activity.sql` and update `db/schema.sql`.
- Add the activity route and `getActivityMap` in `functions/lib/lms.js`.
- On lesson load, the page handler reads the activity row. `getResumeLesson` chooses the resume target. The course page “Continue learning” button uses the same helper.
- Show “Lesson 12 of 160” and the module count in the lesson header.
- Change the default “Mark done” behaviour: stay on the page, update the progress bar and outline row, show “Saved as done.” The Next button is the move-on action. Remove the auto-redirect in `assets/js/lms-player.js` when the flag in Phase 0 says so. The form POST also stays on the page and returns with `?saved=done` (works without JavaScript).
- In `assets/js/lms-player.js`, send a small activity ping when the lesson is opened and when the page is hidden. Keep it on the same path pattern. Do not log text.
- Add the agreed sentence to the privacy policy in `content/site.mjs` (section “Accounts” or a new “Learning activity” section). Wording is drafted in `OWNER-ACTIONS.md`. Mark it for owner review as usual.
- Outline rows update in place after a save: done pill, progress text and bar.
- Tests: resume target picks the last viewed open lesson; a locked or missing row falls back to the next open lesson; done save keeps the same URL; progress totals update; no answers or names in the activity row.

Acceptance: a learner who closes and reopens the course lands on the right lesson. “Mark done” no longer jumps away by surprise.

### Phase 3 — Video and media lessons (YouTube unlisted embed) (built 2 January 2027; not deployed or browser-checked)

Decided in Phase 0.

- Add `frame-src https://www.youtube-nocookie.com` in `functions/lib/lms-player.js`. Built as a separate `VIDEO_CSP` used only on video lesson pages, so other portal and public pages keep `frame-src 'none'`.
- Add a click-to-load player: a button with the poster image loads the iframe. No YouTube frame loads before the learner clicks play. A `<noscript>` link opens the video on YouTube when JavaScript is off.
- Validate and store only a YouTube video link in `resource_url` (normalised to `https://www.youtube.com/watch?v=ID`). Old non-YouTube video links still show an “Open video” link. `img-src` already allows `https://i.ytimg.com` for thumbnails.
- Update the staff course editor help text and label for video lessons.
- Report `mediaPercent: 90` once the learner stays on the page for about 90% of the lesson duration after pressing play. This is an estimate: no YouTube script is loaded, so the player cannot read exact watch time or pause state. The lesson is not marked done by video alone. Do not auto-mark without an owner decision.
- Files: `functions/lib/lms.js`, `functions/lib/lms-staff.js`, `functions/lib/lms-player.js`, `functions/api/portal/lms-page.js`, `functions/api/staff/lms-preview.js`, `assets/js/lms-player.js`, `assets/js/staff-lms.js`, `assets/css/styles.css`, `tests/lms-player.test.mjs`, `tests/lms-staff.test.mjs`.
- Tests: the embed player renders only for `kind: "video"`; unsafe and non-YouTube URLs are rejected by staff save and fall back on old rows; only video lesson pages get the YouTube frame CSP; the poster loads only from allowed sources.

Acceptance: a learner can play the lesson video inside the page on desktop and phone.

### Phase 4 — Mobile and accessibility polish (code built 2 January 2027; live browser, keyboard and Lighthouse checks still open)

- Sticky outline drawer and sticky Previous/Next bar at 360 px: built. The sticky bar spans the card, includes safe-area padding and a top shadow.
- Keyboard: the “Lessons” button is a native button (Enter/Space opens it), Escape closes it, focus returns to the button, and Tab stays inside the open drawer. Built and code-reviewed; needs a real keyboard check.
- Screen reader: progress saves use a `role="status"` live region with the new progress count; outline state is text (Done, Current, Locked), not colour only; the outline nav has its own “Lessons” label and each module list is labelled. Module titles stay paragraph text inside the outline nav, so no `h2` appears before the page `h1`.
- Contrast: calculated AA pass for outline text and pills: muted on surface 10.17:1, green Done 6.19:1, orange Current 5.84:1 (4.98:1 on the tinted current row), white title 14.61:1, text 16.28:1. No colour change was needed.
- Sequential courses: after “Mark done” saves, the Next link and the newly unlocked outline row update in place.
- 60 KB HTML limit with a 160-lesson fixture: test exists and passes.
- Lighthouse mobile on one lesson page and one course page: not run. Needs a signed-in live page after deploy. Portal pages are `noindex`, so the SEO category is expected to flag indexing; check Performance and Accessibility ≥90 instead.

Acceptance: keyboard, phone and Lighthouse checks pass after deploy.

### Phase 5 — Assessments in the learning path (built 2 January 2027; not deployed or browser-checked)

- Use `nextStep` to put module quizzes and exams after the last lesson in a module. Show a row in the outline with type and state (Not started, In progress, Passed, Locked).
- Add a “Next” target from the last lesson to the module quiz when one exists; otherwise to the next module.
- On the result page, add a “Next lesson” button that uses `nextStep`.
- Keep the course page tabs as they are.
- Tests: `nextStep` order; locked quiz rows do not link; result page offers the next lesson.

### Phase 6 — Lesson notes, outline search and staff activity reports (built 2 January 2027; migration 056 not yet applied; not deployed or browser-checked)

- Lesson notes: a private note per lesson (`lms_notes`, migration `056-lms-notes.sql`), shown under the lesson. Saves as a plain form and as a JSON fetch. Clearing the box removes the note. Only the learner who wrote it can read it. No-JavaScript form works.
- Search the course outline: the sidebar text input is hidden without JavaScript; with JavaScript it filters lesson and quiz rows and shows “No lessons match.” when nothing matches.
- Staff reports: the Reports tab shows `lms_activity` totals per learner and per lesson. Time spent is labelled an estimate, not proof of attendance. Draft lessons are left out.
- Privacy: the “Learning activity” section on `/privacy/` adds a sentence about private notes (owner review pending in `OWNER-ACTIONS.md`).
- Files: `db/migrations/056-lms-notes.sql`, `db/schema.sql`, `functions/lib/lms.js`, `functions/api/portal/lms-note.js`, `functions/worker.js`, `functions/api/portal/lms-page.js`, `functions/lib/lms-player.js`, `assets/js/lms-player.js`, `functions/lib/lms-staff.js`, `assets/js/staff-lms.js`, `tools/build.mjs`, `assets/css/styles.css`, `content/site.mjs`, `tests/lms-player.test.mjs`, `tests/lms-staff.test.mjs`.
- Tests: note save/clear/access checks and escaping; outline search hidden without JS; staff activity totals per learner and per lesson; draft lessons excluded.

## Order and checks

1. Phase 0 decisions — done 2 January 2027.
2. Phase 1 outline shell — built.
3. Phase 2 resume, position and completion — built; apply migration `055-lms-activity.sql` before deploy.
4. Phase 3 YouTube unlisted video embed — built.
5. Phase 4 mobile and accessibility — code built; browser and Lighthouse checks pending.
6. Phase 5 assessments in the path — built.
7. Phase 6 notes, outline search and staff activity reports — built; apply migration `056-lms-notes.sql` before deploy.

After each phase: `npm run build`, `node tools/check.mjs`, the changed test file (for example `node --test tests/lms-player.test.mjs`), then a 360 px and desktop check, keyboard focus, and a no-JavaScript check on a lesson page. Update `COURSE-PLAYER-PLAN.md` and `OWNER-ACTIONS.md` as items close.

## Out of scope

- New UI frameworks or paid services.
- Offline mode or a mobile app.
- Auto-marking lessons done from video progress without an owner decision.
- Changing the access rules for paid or sequential courses.
