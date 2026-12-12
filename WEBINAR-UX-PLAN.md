# Webinar UX plan — viewers and host

Reviewed 11 December 2026. Scope is the webinar system only: `/webinar/`, `/webinar/join/`,
`/instructor/dashboard/`, `/meet/`, `/api/webinar/*` and `/api/instructor/class/*`. Nothing else
on the site was assessed.

The test registration `OCATECH owner test` has been deleted. One real registration
(`manfresh2019@gmail.com`) and two attendance rows from your own tests remain; both sessions
are ended.

This is a plan, not a rebuild. **Phase A is now applied** (11 December 2026): the token survives
a reload, the join page waits and opens on its own, registration shows a confirmation panel,
the host can end from inside the room, the room fills the screen, camera/microphone headers are
allowed on the two room pages, the session title is shown, the “How it works” heading renders,
the WAT note is gone, an invalid link can send a fresh one inline, and the duplicate/dead CSS is
removed. Phase B and the owner decisions in §9 are still open.

---

## 1. What exists today

| Surface | Address | What it does |
| --- | --- | --- |
| Announcement and sign-up | `/webinar/` | Live / not-started / ended notice, name and email form, three steps, WhatsApp help |
| Email | sent by `/api/webinar/register` | Personal join link, one per registered email |
| Viewer room | `/webinar/join/?t=…` | Checks status, then embeds the 8x8 room. Private, `noindex` |
| Host dashboard | `/instructor/dashboard/` | Start, end, copy invitation link, registered list, session attendance |
| Host room | `/meet/?token=…` | The same 8x8 room with the host seat. Private, `noindex` |

Underneath: `webinar_sessions`, `webinar_registrations` (token stored only as a hash) and
`webinar_attendance`, kept separate from portal progress and certificates.
Only `ocatechskill@gmail.com` may start or end a session.

### Verified in the current build

- The public page is fully readable without JavaScript; the status badge and text are
  refreshed every 60 seconds by `assets/js/webinar.js:94-95`.
- The join page strips the token from the address bar before calling the API
  (`assets/js/webinar-join.js:12-16`).
- The join endpoint only mints a seat while a session is live; before that it returns
  `scheduled`, after it `ended` (`functions/api/webinar/join.js`).
- Every token now carries `kid`, `aud: jitsi`, `iss: chat` and `context.features`
  (`functions/lib/webinar.js:60-111`). Live host and guest seats both open a real room.
- `/webinar/`, `/webinar/join/`, `/meet/` and `/instructor/*` are excluded from search;
  only `/webinar/` is in the sitemap.
- 182 tests pass, including token claims and host-only control.

So the machine works. What follows is about the experience around it.

---

## 2. Viewer problems, highest impact first

### P0 — a refresh ends the session

The token is removed from the URL on load and never stored. A phone that reloads the tab —
switching apps, low memory, a mistyped back gesture — lands on “This link is not valid” and
the viewer has to hunt for the email again. This is the single most likely real-world failure,
because it happens mid-class.

Evidence: `assets/js/webinar-join.js:12-16` strips the token; `:41-45` rejects the page when
no token is in the URL.

Fix: keep the token in `sessionStorage` for the tab, and use it on load when the query string
is empty. Clear it when the viewer leaves the room.

### P0 — the page does not wait for the host

If someone opens their link at 5:58 and the class starts at 6:00, the page says “not started”
and stops. They must press **Try again** on their own. Most people will not.

Fix: while not live, poll the public `/api/webinar/status` every 20 seconds and open the room
automatically. Show “Waiting for the host — you can leave this page open.” Poll the status
endpoint, not the join endpoint, so the 60-per-day join limit is untouched.

### P0 — registration gives no reassuring end state

On success the form stays on screen, the email field is cleared, and a green bar appears
above it. It reads like a field was wiped, not like an email was sent. There is no “check your
spam folder”, no “send it again”, and no way to see which address was used.

Fix: replace the form with a confirmation panel — “Your link is on its way to name@example.com.
Check your inbox, and the spam folder if it is not there in two minutes.” Plus **Send it again**
and **Message us on WhatsApp**.

### P0 — a session can stay “Live now” forever

The host starts the session from the dashboard, then works inside `/meet/`. There is no **End
webinar** there. If the tab is closed, the public page keeps advertising a live room that
nobody is hosting, and registered visitors walk into an empty room.

Fix (small): an End webinar button inside `/meet/`, with the same confirmation as the dashboard.
Fix (robust, later): the host room pings a heartbeat, and a session with no host for 5 minutes
stops showing as live.

### P1 — the room is not built for a phone

The meeting frame is a fixed 600 px tall box (`assets/css/styles.css:6030-6038`) sitting below
the site header, page heading, notice and two buttons. On a phone the room is small and the
page scrolls inside a scroll, which is where touch users get stuck. Screen sharing and the
mute controls end up half off-screen.

Fix: when the room is live, drop the page chrome and give the room the whole viewport
(`100dvh`) with one slim bar on top: class title, “Leave room”. Everything else is the room.

### P1 — camera and microphone are denied by our own headers

Every response, including the two room pages, carries
`Permissions-Policy: camera=(), microphone=()` (`tools/build.mjs:4167`). Chrome was lenient
enough that your test worked, but Safari and iOS enforce this more strictly, and screen
sharing is the first thing to break.

Fix: allow camera, microphone and display capture for this site and `https://8x8.vc`. A per-path
override is not usable here because Cloudflare appends every matching `Permissions-Policy` rule
and browsers take the strictest, so the allowance has to live in the site-wide rule.

### P1 — the page structure and some of the copy are misleading

- The three numbered steps are the “How it works” copy, but that heading is never rendered.
  The list sits under **Get your join link**, after the form’s intro
  (`tools/build.mjs:3500-3534`, `content/site.mjs:755-761`).
- “Times are West Africa Time (WAT, Africa/Lagos)” appears even though no time is ever shown
  (`tools/build.mjs:3507`). It invites a question the page cannot answer.
- Every session is called “OCATECH live webinar”. The API, database and status endpoint all
  support a title (`functions/api/webinar/status.js:21`) but the dashboard never sends one
  (`assets/js/instructor-dashboard.js:186` posts `{}`), and the page never displays it.
- Someone who registers a second time gets a new token and the previous link silently stops
  working (`functions/api/webinar/register.js:112-122`), while the page promises “the same link
  works for every webinar”. The invalid-link page should offer to send a fresh one inline.
- `recordedLessons` in `content/site.mjs:795-799` promises recordings that do not exist and is
  not rendered anywhere. Recording is deliberately disabled in the token.

### P2 — smaller items

- Two different status styles: `.status-pill` (round, with a dot) on the public page and
  `.status-badge` (square, uppercase) on the dashboard. Use one, in sentence case.
- `assets/css/styles.css:6273-6401` is a duplicate of the block above it, plus dead rules for
  `#join-as-participant-btn`, `.instructor-dashboard-card` and `.instructor-status-meta`.
  About 130 lines that no page uses.
- “Please message us on WhatsApp” on the join page has no link.
- The join limit of 60 per day per hashed IP is shared by a whole office or campus. Thirty
  students behind one Wi-Fi, each retrying once, is already 60. Raise it once polling is moved
  to the status endpoint.

---

## 3. Host problems, highest impact first

### P0 — the session has no name

The dashboard has no field for today’s topic, so every session is “OCATECH live webinar”. That
is what the email subject says and what the public page would show if it displayed a title.
Naming the class is the cheapest credibility gain available.

Fix: a title field on the dashboard with the last title remembered, sent to
`/api/instructor/class/start` (which already accepts `title`).

### P0 — no way to end from inside the room

Covered above. From a host’s point of view: you finish teaching, you close the tab, and the
site keeps telling people you are live.

### P0 — the dashboard has no way back

`/instructor/dashboard/` links to nothing except the site breadcrumb. The host is also the
owner who needs **Staff Accounts**, fees and students at `/portal/admin/`. Add a plain
“Staff area” link in the page head.

### P1 — the dashboard reads as a wall of tiles

Six identical meta tiles (started, ended, signed in as, host email, registered, attendance),
four buttons of equal weight, then two lists. The three things a host actually does at class
time — name it, start it, share it — are not visually first.

Proposed layout, top to bottom:

1. **State row** — badge, one sentence (“The room is closed. Start when you are ready.”),
   and the one primary button for that state.
2. **Session name** — text field, saved on start.
3. **Invitation** — the public link, **Copy**, and **Share on WhatsApp** with a written message.
4. **Three numbers** — registered, joined this session, started at.
5. **Two tabs** — Registered / Joined, with the counts in the tab labels.
6. **Signed in as** and **host email** as small print at the bottom, not tiles.

### P1 — no history and no export

Every past session is in `webinar_sessions` with its attendance, but the dashboard shows only
the latest. A host who wants “who came last week” or “all registered emails” has nothing.
Add a short **Past sessions** list (date, title, registered, joined) and a **Copy emails**
button on the registered tab.

“Copy emails” is the useful one: it lets the owner follow up by hand without any new email
sending.

### P1 — status is only as fresh as the last manual refresh

The host has to press **Refresh** to see registrations arrive while promoting the link. When
the session is live, refresh the counts quietly every 30 seconds and show “Updated just now”.

### P2 — edge cases

- Ending is confirmed (good), but nothing confirms afterwards. Show “Ended after 43 minutes.
  2 people joined.”
- A signed-in staff member who is not the host sees the full dashboard with disabled buttons.
  Redirect them to sign-in with one clear sentence instead.
- With JavaScript off, every button is disabled and nothing explains why. Add a `<noscript>`
  line: “This page needs JavaScript. Start the webinar from a browser with JavaScript on.”

---

## 4. Proposed viewer journey

```
/webinar/  (shared on WhatsApp)
  ├─ status banner ....... No session live · Live now: <title> · Last session ended
  ├─ what we'll cover .... host-written couple of lines (hidden until written)
  ├─ register card ....... form → confirmation panel (spam hint, resend, WhatsApp)
  ├─ how it works ........ three numbered steps, own heading
  └─ need help ........... WhatsApp button

email  →  /webinar/join/?t=…
  ├─ opening ............. "Opening your seat…"
  ├─ waiting ............. "Waiting for the host" + auto-open when live
  ├─ live ................ full-screen room, slim bar: title · Leave room
  ├─ ended ............... "This has ended" + next steps
  └─ invalid ............. "This link no longer works" + send a fresh link here
```

## 5. Proposed host journey

```
/portal/admin/  (sign in)
  └─ /instructor/dashboard/
       ├─ state + primary action (Start / Open room / End)
       ├─ session name
       ├─ share: copy link · WhatsApp
       ├─ numbers: registered · joined · started
       ├─ tabs: Registered (copy emails) | Joined
       └─ past sessions

start  →  /meet/?token=…
             room fills the screen, bar: title · End webinar · back to dashboard
```

---

## 6. Add, remove, keep

| Change | Why | Effort |
| --- | --- | --- |
| Store the join token for the tab | Survives a phone reload | S |
| Auto-open when the host starts | Nobody should have to press Try again | S |
| Registration confirmation panel | Proves the email was sent; covers spam | S |
| End webinar inside `/meet/` | Stops a stale “Live now” | S |
| Full-screen room while live | Usable on a phone | M |
| Camera/microphone header override | Safari, iOS, screen share | S |
| Session title field | “Live now: Excel formulas” | S |
| Show the title publicly | Uses data we already have | S |
| Render the “How it works” heading | Structure matches the copy | S |
| Remove the WAT note | No time is shown | S |
| Inline “send a fresh link” on invalid token | Replaces a dead end | S |
| Remove duplicate and dead CSS | Smaller, one status style | S |
| Dashboard restructure | Class-time actions come first | M |
| Copy registered emails | Manual follow-up without new email | S |
| Past sessions list | History already in the database | M |
| Quiet auto-refresh while live | Registrations arrive without a click | S |
| Host heartbeat / auto-end | Stops abandoned live sessions | M |
| “We are live” email to everyone registered | Fills the room | M |
| Recording / livestreaming toggles | Paid 8x8 entitlement | L, owner-gated |
| Remove `recordedLessons` copy | Promises what does not exist | S |
| Raise the join limit, poll status instead | Shared campus IPs | S |

Nothing needs to be removed from the public flow. The removals are dead copy, a misleading
time note, and unused CSS.

---

## 7. Order of work

**Phase A — stop the bleeding (one sitting).** ✅ Fully complete 13 December 2026. All owner decisions confirmed: 1=next-session line live, 2=title each time retained, 3=no auto-email on go-live, 4=recording/livestreaming kept off (free 8x8 plan), 5=2-hour class limit OK, 6=registration mandatory. All 20 Phase A items implemented and deployed (v162103a5).
confirmation panel; End webinar in the room; full-screen room; camera/microphone header
override; remove the WAT note; render “How it works”; show the session title; inline resend on
an invalid link; delete the duplicate CSS; `<noscript>` notes; “Staff area” link.

**Phase B — the host surface.** Session title field; dashboard restructure; WhatsApp share
button; copy registered emails; past sessions list; quiet auto-refresh; end summary.

**Phase C — later, if wanted.** “We are live” email; host heartbeat; longer than four hours;
recording and livestreaming when 8x8 confirms the entitlement.

## 8. How it will be tested

- 360 px, 768 px and desktop for each of the five surfaces.
- Reload the join page mid-class on a phone; the seat must come back.
- Open a join link before the host starts; the room must open on its own when the host starts.
- Screenshare and microphone in Chrome, Firefox and iOS Safari (or ask one student with an
  iPhone to try).
- Registration with JavaScript on and off; wrong email; a second registration with the same
  email; an old, replaced link.
- Host: start, name a session, end from the room, end from the dashboard, start again.
- Keyboard only through the dashboard and the join page; status changes announced.
- Lighthouse on `/webinar/` and mobile data throttled.

## 9. Decisions I need from you

1. **A “next session” line?** The public page cannot say when the class is. Do you want an
   optional line you type on the dashboard (“Saturday, 6pm — Excel formulas”), shown on the
   page until you clear it? It is free text, so nothing is invented.
2. **A session title each time?** Recommended; otherwise it stays “OCATECH live webinar”.
3. **Email everyone when you go live?** It fills rooms, but Gmail relay is roughly 100 a day.
   Fine for a normal class, not for a big campaign.
4. **Do you have recording or livestreaming on your 8x8 plan?** Both are currently switched off
   in the token.
5. **Can a class run longer than four hours?** A seat lasts four hours today; I can raise it.
6. **Keep registration mandatory?** Today every viewer needs an email link. The alternative is
   a public link while live, which is simpler for viewers and easier to leak.
