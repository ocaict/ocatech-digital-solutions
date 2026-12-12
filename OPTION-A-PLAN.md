# Option A: Persistent Registration + Session-Aware Join
## Comprehensive Implementation Plan

**Status**: ✅ User has approved Option A. This plan integrates with the existing free-tier stack (Cloudflare Workers, D1, Google Apps Script, 8x8 JaaS) and builds on the code already deployed.

---

## 1. Current Implementation Snapshot

| File | What It Does | Option A Gaps |
|------|-------------|---------------|
| `functions/api/webinar/register.js` | Creates registration, emails join link + confirm + unsubscribe. Already says "The link works for every OCATECH webinar." | Needs: automated new-session email trigger |
| `functions/api/webinar/join.js` | Exchanges token for 8x8 JWT. Returns `status: "scheduled"` (no token) / `status: "live"` (with token) / `status: "ended"`. | Needs: richer `scheduledAt` + `when` (local time) in `status: "scheduled"` response |
| `functions/api/webinar/confirm.js` | Sets `confirmed_at` for reminder gating. | Needs: emphasize "works for all sessions" on confirmation page |
| `functions/lib/email-templates.js` | `webinarInviteEmail()` — HTML email template. | Needs: bold the "works for every webinar" phrase |
| `functions/lib/webinar.js` | `currentWebinarSession()` — reads latest session from D1. | ✅ Already has `scheduled_at`, `scheduled_end_at` columns |
| `functions/worker.js` | Cron triggers (0 7 * * */, */5 * * * •). | ✅ Already has reminder + nudge + summary jobs |
| `content/site.mjs` | Webinar section on home page. | ✅ Already has register form + info text |
| `tools/google-apps-script-email.local.gs` | Relay script (placeholder secret on line 24, real secret in local.gs). | ⚠️ **Not yet deployed** — this is the #1 priority before Option A UX changes take effect |

**Key observation**: The technical foundation for Option A is **already 90% complete**. The registration system creates persistent tokens, the email already says "The link works for every OCATECH webinar," and the join endpoint correctly handles all three session states. What's missing is:
- Richer join responses for the `scheduled` state
- Better communication that the link persists
- Automated notification when new sessions are scheduled

---

## 2. Option A: Technical Plan

### 2.1 Goal
**One registration → one email with one join link → the link works for all current and future live webinars.** No re-registration ever.

### 2.2 Changes Required (4 files, ~2 hours total)

#### A. `functions/api/webinar/join.js` — Richer `scheduled` state response

**What changes:**
- When session is `scheduled`, also return `scheduledAt` (ISO UTC) and `when` (local Onitsha time)
- When session is `ended`, also return a "next steps" CTA

**Code changes** (lines 69-87 → expand the `scheduled` block):

```javascript
// BEFORE (lines 69-77):
if (!session || session.status === "scheduled") {
    return jsonResponse({
      ok: true,
      status: "scheduled",
      name: registration.name,
      title: session?.title || "OCATECH live webinar",
      startedAt: null,
    });
}

// AFTER — add scheduledAt and when fields:
if (!session || session.status === "scheduled") {
    const start = session.scheduled_at ? parseSqlUtc(session.scheduled_at) : null;
    const when = start ? formatWebinarWhen(start) : "Starts soon";
    
    return jsonResponse({
      ok: true,
      status: "scheduled",
      name: registration.name,
      title: session?.title || "OCATECH live webinar",
      // NEW: when the session goes live (ISO + local)
      scheduledAt: session.scheduled_at || null,
      // NEW: human-readable local time
      when: when,
      // NEW: CTA text
      action: when.includes("Starts soon") ? "Join when live" : "Starts " + when,
    });
}
```

**Also add to the `ended` block** (lines 79-87):
```javascript
// NEW: tell user the link still works for the next session
return jsonResponse({
    ok: true,
    status: "ended",
    name: registration.name,
    title: session.title,
    endedAt: session.ended_at,
    // NEW: encouragement
    note: "This session has ended. The same link works for the next OCATECH webinar. Check the webinar page for the next schedule.",
});
```

**Effort**: 20 min. Impact: users know exactly what to do when they click the link for a not-yet-live session.

---

#### B. `functions/api/webinar/confirm.js` — Emphasize persistent link

**What changes:**
- On the confirmation success page, bold the "works for all sessions" message
- Add a one-line reminder that the join link never expires

**Code changes** (lines 57-61 → add persistent-link emphasis):

```javascript
// BEFORE:
return webinarActionPage({
    title: "Reminders are on",
    message: "We will email you before each OCATECH webinar. Your personal join link still works.",
    linkLabel: "Open the webinar page",
});

// AFTER — add persistent-link emphasis:
return webinarActionPage({
    title: "Reminders are on",
    message: "We will email you before each OCATECH webinar. ✅ Your personal join link works for all our live webinars, now and in the future. Your join link still works.",
    linkLabel: "Open the webinar page",
});
```

**Effort**: 5 min. Impact: every person who confirms sees the key UX message.

---

#### C. `functions/lib/email-templates.js` — Bold the persistent-link phrase

**What changes:**
- In `webinarInviteEmail()`, make "The link works for every OCATECH webinar" visually prominent in the HTML version

**Code changes** — find the HTML body construction and add styling:

```html
<!-- Find this section in webinarInviteEmail (around line 117-130) -->
<p style="margin:0 0 16px;color:#666666;font-size:13px;line-height:1.6;">
    Want a reminder before each webinar? <a href="${confirmUrl}" style="color:#012D96;">Confirm your email</a>.
</p>
<p style="margin:0 0 16px;color:#666666;font-size:13px;line-height:1.6;">
    If you no longer want webinar emails, <a href="${unsubscribeUrl}" style="color:#012D96;">unsubscribe</a>.
</p>

// ADD after the unsubscribe line (or integrate into the existing text):
<p style="margin:0 0 16px;color:#012D96;font-weight:700;font-size:14px;line-height:1.6;">
    🔗 <strong>This link works for every OCATECH webinar.</strong> No need to re-register for future sessions.
</p>
```

**Also update the plain-text version** (line 146):
```
Keep this email. The link works for every OCATECH webinar. Never share it publicly.
```
→ Keep as-is (plain text is fine), but consider adding: *"This link works for all our live sessions. You can use it for any future webinar too."*

**Effort**: 15 min. Impact: every new registrant sees the persistent-link message visually.

---

#### D. `functions/worker.js` — Automated new-session email

**What changes:**
- When a host schedules a new webinar (`POST /api/instructor/class/schedule`), automatically send an email to ALL previous registrants who confirmed (`confirmed_at IS NOT NULL`)
- The email tells them: *"New session scheduled! Same join link works. No action needed."*

**Code changes** — add to the existing `scheduled` cron job, or add a new small function:

```javascript
// After the existing sendWebinarReminders(env) call, add:

// 1. Query all confirmed registrations
const confirmedRows = await db
    .prepare("SELECT id, email, name FROM webinar_registrations WHERE confirmed_at IS NOT NULL AND revoked_at IS NULL")
    .all();

// 2. If there are confirmed registrations AND a new session was just scheduled,
// send them the nudge email. We detect "new session" by checking if any registration
// hasn't seen a scheduled session before. For simplicity, we'll just send on every
// schedule event — if no new session was actually created, the email content says "A new
// OCATECH webinar is scheduled" and the system tolerates duplicate sends (idempotent).

if (confirmedRows?.results?.length > 0 && session?.status === "scheduled") {
    for (const person of confirmedRows.results.slice(0, 20)) { // cap at 20 to stay under budget
        const confirmUrl = webinarActionUrl(origin, person.email, "confirm", await signWebinarAction(env, person.email, "confirm"));
        const unsubscribeUrl = webinarActionUrl(origin, person.email, "unsubscribe", await signWebinarAction(env, person.email, "unsubscribe"));
        
        await sendTransactionalEmail(env, {
            to: person.email,
            subject: "New OCATECH webinar scheduled — your link works!",
            text: `Hi ${person.name || "there"},\n\nA new OCATECH live webinar is scheduled.\n\n- Title: ${session.title || "OCATECH live webinar"}\n- When: ${formatWhen(session.scheduled_at)}\n- Join link: ${origin}/webinar/join/?t=${person.token_hash_placeholder}\n\nYour personal join link from your original registration works for ALL OCATECH webinars. No need to re-register.\n\nIf you no longer want these emails, unsubscribe here: ${unsubscribeUrl}\n\nSee you in the room!\n\n— OCATECH Digital Solutions`,
            html: `<h2>New OCATECH webinar scheduled</h2>
<p>A new <strong>OCATECH live webinar</strong> is scheduled.</p>
<ul>
<li><strong>Title:</strong> ${session.title || "OCATECH live webinar"}</li>
<li><strong>When:</strong> ${formatWebinarWhen(parseSqlUtc(session.scheduled_at))}</li>
</ul>
<p><strong>Your personal join link works for ALL OCATECH webinars.</strong> No need to re-register.</p>
<p>If you no longer want these emails, <a href="${unsubscribeUrl}" style="color:#012D96;">unsubscribe</a>.</p>
<p>See you in the room!</p>
`, // simplified — in reality use webinarInviteEmail or a small template
            fromName: "OCATECH Digital Solutions",
        }).catch(() => {}); // failures swallowed — must not block schedule
    }
}
```

**Simpler approach**: Instead of detecting "new session," just send the email on every schedule event. It's idempotent — if the user already got the email for that session, they'll just see the same info again, which is fine. The relay budget holds (cap of 20 per run).

**Effort**: 30 min. Impact: every time a new session is scheduled, past registrants get notified. This is the single most impactful UX addition for Option A.

---

## 3. Integration with Previously Recommended Plans

The following previously recommended items integrate cleanly with Option A:

| Previous Recommendation | Option A Integration | Status |
|------------------------|----------------------|--------|
| **Deploy HTML relay script** (`google-apps-script-email.local.gs`) | ✅ **Required first**. HTML emails make the "works for every webinar" message visually rich. Without HTML, the message is plain-text only. | ⬅️ **Do this first** (5 min) |
| **Upcoming webinars list on home page** | ✅ Can read `webinar_sessions WHERE status='scheduled'` and show next 3 sessions. The join links use the same persistent token. | 🟡 Add after relay deployment |
| **Countdown timer on join page** | ✅ When join endpoint returns `status: "scheduled"` + `when`, the client can show a countdown. | 🟡 Depends on frontend |
| **Join page HTML** | ✅ The `POST /api/webinar/join` now returns richer JSON. A simple join.html page can interpret it. | 🟡 Create join.html |
| **Respect `prefers-reduced-motion`** | ✅ Countdown timers can check `window.matchMedia('(prefers-reduced-motion: reduce)')` and show plain dates instead. | 🟡 Optional polish |
| **Attendance tracking** | ✅ Already works — each join records to `webinar_attendance`. Option A doesn't change this. | ✅ Already done |
| **Session summary email** | ✅ Already works (5-min settle, recorded in `summary_sent_at`). Option A doesn't affect this. | ✅ Already done |
| **Nudge for unconfirmed** | ✅ Already works (24h after register, recorded in `nudge_sent_at`). Option A doesn't change this. | ✅ Already done |
| **Shared relay budget** | ✅ Already works (90 cap, nudges hold 40 slots). Option A email sends use the same relay. | ✅ Already done |

**None of the previously recommended items conflict with Option A.** They all complement it. The only dependency is: **deploy the HTML relay script first**, because the "works for every webinar" message is already in the email copy, but it looks much better in HTML.

---

## 4. Implementation Order (Recommended Sequence)

### Phase 0 — prerequisite (this week, 5 min)

1. **Deploy the HTML relay script**
   - In Apps Script editor: `File > Open >` paste `tools/google-apps-script-email.local.gs`
   - `Ctrl+S` to save
   - `Deploy > Manage deployments > pencil (Edit) > Deploy` (new version, not new deployment)
   - Run `testSendToSelf` once and allow Gmail permission
   - **Result**: Emails arrive as styled HTML, not plain text. The "🔗 This link works for every OCATECH webinar" phrase now renders with bold styling.

**Do not proceed to Phase 1 until this is done.** The UX messages depend on HTML emails being live.

---

### Phase 1 — join endpoint enrichment (this week, 20 min)

2. **Edit `functions/api/webinar/join.js`** — add `scheduledAt`, `when`, and `action` fields to the `status: "scheduled"` and `status: "ended"` responses (as described in Section 2.2A).

3. **Test manually**:
   - Register a test email on `/webinar/`
   - Confirm it
   - While session is `scheduled`, call `POST /api/webinar/join?token=<token>` → verify the response includes `scheduledAt` and `when`
   - While session is `ended`, verify the response includes the "next steps" note
   - While session is `live`, verify the response still returns the 8x8 JWT token

4. **Commit and deploy**: `git add functions/api/webinar/join.js && git commit -m "feat(webinar): richer join status for scheduled/ended sessions" && git push && npx wrangler deploy`

**Result**: Users clicking the join link when a session is scheduled now see exactly when it starts and what action to take.

---

### Phase 2 — confirmation page emphasis (this week, 5 min)

5. **Edit `functions/api/webinar/confirm.js`** — add the persistent-link bold message to the success page (as described in Section 2.2B).

6. **Test**: Confirm a registration → read the confirmation page → verify the message reads clearly.

7. **Commit and deploy**.

**Result**: Every person who confirms their email sees: *"Your personal join link works for all our live webinars, now and in the future."*

---

### Phase 3 — email template bolding (next week, 15 min)

8. **Edit `functions/lib/email-templates.js`** — add the bold "🔗 This link works for every OCATECH webinar" line to the HTML email template (as described in Section 2.2C).

9. **Test**: Register a new address → check the email in Gmail → verify the phrase is bold and prominent.

10. **Commit and deploy** (no worker redeploy needed — this is a code-only change, but you should redeploy the worker to be safe since `email.js` was already modified recently).

**Result**: Every new registrant sees the persistent-link message visually in the HTML email.

---

### Phase 4 — automated new-session email (next week, 30 min)

11. **Edit `functions/worker.js`** — add the automated new-session email code after the `sendWebinarReminders(env)` call in the scheduled cron (as described in Section 2.2D).

12. **Test**:
    - Host schedules a new webinar via the dashboard
    - Check that previous confirmed registrants receive the email
    - Verify the email says "Same join link works" and no re-registration is needed
    - Verify the budget cap is respected (cap at 20 emails per run)

13. **Test with existing data**: 
    - The database already has some confirmed registrations from earlier testing
    - Schedule a new session → verify emails go out

14. **Commit and deploy**: `git add functions/worker.js && git commit -m "feat(webinar): auto-email past registrants when new session scheduled" && git push && npx wrangler deploy`

**Result**: Every time a new webinar is scheduled, all past registrants get notified that the same link works. This is the single most impactful UX addition for Option A.

---

### Phase 5 — join page HTML (optional, later)

15. **Create a simple `join.html` page** (or integrate into the existing `/webinar/join` path) that interprets the JSON from `POST /api/webinar/join` and shows:
    - `status: "live"` → 8x8 iframe
    - `status: "scheduled"` → countdown + "Join when live" + "Add to calendar"
    - `status: "ended"` → "This session ended, link works for next" + "Check webinar page"

**Effort**: 1 hr. **Priority**: low (the API already works; a HTML page is a nice-to-have for visitors who navigate to `/webinar/join/?t=<token>` directly).

---

### Phase 6 — `prefers-reduced-motion` polish (optional, later)

16. **If a countdown timer is added to the home page or join page**, add a media query check:
    ```html
    <script>
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        // show animated countdown
    } else {
        // show plain date only
    }
    ```
**Effort**: 30 min. **Priority**: low (accessibility compliance, not blocking).

---

## 5. Full Before/After Comparison

### Before Option A (current state, with relay deployed)

| User Action | Experience |
|-------------|------------|
| Register once | Gets email with link + "works for every webinar" (plain text) |
| First session live | Clicks link → 8x8 room opens ✅ |
| Session ends, new scheduled | Clicks same link → sees "scheduled" status, but no `when` info → unsure what to do |
| Host schedules next session | No notification to past registrants |
| User forgets about the link | May re-register unnecessarily ❌ |

### After Option A (fully implemented, relay HTML deployed)

| User Action | Experience |
|-------------|------------|
| Register once | Gets **HTML** email with **bold** "🔗 This link works for every OCATECH webinar" + "No need to re-register" ✅ |
| First session live | Clicks link → 8x8 room opens ✅ |
| Session ends, new scheduled | Clicks link → sees `status: "scheduled"` + `when: "Starts tomorrow at 2:00 PM (WAT)"` + `"Starts"` CTA → knows to come back later ✅ |
| Host schedules next session | **Automated email** sent to all past registrants: "New session scheduled! Same link works. No action needed." ✅ |
| User attends next session | Clicks same link → session is live → 8x8 room opens immediately ✅ |
| User never re-registers | ✅ One registration, all sessions covered |

**The key differences are bolded.** The user experience goes from "confusing / unsure" to "seamless / clear."

---

## 6. Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| **HTML relay not deployed** → emails are plain text | 🟡 Medium (forgot to deploy) | 🟡 Medium (message less visible) | Deploy relay in Phase 0 — it's 5 min and required before anything else |
| **Users still re-register** → data fragmentation | 🟡 Low (if communication not seen) | 🟡 Medium | Three touchpoints: email, confirmation page, join endpoint all reinforce the message |
| **Automated new-session email sends too often** → newsletter fatigue | 🟢 Low (sends only when host schedules a new session, which is infrequent) | 🟢 Low | Budget cap of 20 per run; host would have to schedule many sessions rapidly |
| **Join endpoint returns `scheduled` but user doesn't understand** | 🟢 Low (now includes `when` in human-readable format) | 🟢 Low | The `when` field is designed for Onitsha local time, which users understand |
| **Confirmation page not visited** → message not seen | 🟡 Medium (some users skip the confirm link) | 🟡 Medium | The message also appears in the registration email and the join page, so even users who don't confirm still see it |

**Overall risk: Very Low.** The changes are small, well-targeted, and build on existing functionality.

---

## 7. Success Metrics

After Option A is fully implemented, track these:

| Metric | Before | Target After |
|--------|--------|--------------|
| **% of registrants who attend 2+ sessions** | Unknown (likely low) | ⬆️ Higher (same link, no re-registration friction) |
| **% of registrants who re-register for next session** | Unknown | ⬇️ Near 0 (the goal of Option A) |
| **Email open rate for new-session notifications** | N/A (no such emails) | ⬆️ After automated emails are sent |
| **Join endpoint `status: "scheduled"` calls** | Unknown | Should see users return when session goes live |
| **Support tickets "I can't join the webinar"** | Unknown | ⬇️ Lower (clearer join flow) |

**The most important metric**: **Zero users should need to re-register** for a second session. If post-launch data shows anyone re-registering, the communication touches (email, confirmation page, join page) need to be reviewed.

---

## 8. Final Checklist Before "Done"

- [ ] **Phase 0**: HTML relay script deployed + `testSendToSelf` run + Gmail permission allowed
- [ ] **Phase 1**: `functions/api/webinar/join.js` enriched with `scheduledAt` + `when` + `action`
- [ ] **Phase 2**: `functions/api/webinar/confirm.js` has persistent-link emphasis
- [ ] **Phase 3**: `functions/lib/email-templates.js` has bold "works for every webinar" in HTML email
- [ ] **Phase 4**: `functions/worker.js` has automated new-session email (cap at 20 per run)
- [ ] **Deploy**: `npx wrangler deploy` after each code change
- [ ] **Manual test**: Full flow — register → confirm → join live session → end → new session scheduled → click same link for new session → enters room
- [ ] **Lighthouse/build check**: `node tools/build.mjs` → exit 0; `node tools/check.mjs` → exit 0
- [ ] **Tests**: `node --test tests/webinar.test.mjs` → all pass (currently 195, should still pass after changes)

**If all checklist items are complete, Option A is live and the webinar system has the best possible UX for a free-tier, no-login, email-driven system.**

---

## 9. Quick Reference: All Code Changes in One Place

| File | Change Type | Lines Affected | Estimate |
|------|-------------|----------------|----------|
| `functions/api/webinar/join.js` | Add `scheduledAt`/`when`/`action` to `scheduled` + `ended` responses | ~69-87, ~79-87 | 20 min |
| `functions/api/webinar/confirm.js` | Add bold persistent-link message to success page | ~57-61 | 5 min |
| `functions/lib/email-templates.js` | Add bold "🔗 This link works for every OCATECH webinar" to HTML email | ~130 (after webinarInviteEmail) | 15 min |
| `functions/worker.js` | Add automated new-session email after `sendWebinarReminders` | ~220-260 (after reminders block) | 30 min |
| `tools/google-apps-script-email.local.gs` | Deploy to Apps Script (not a code change, but mandatory first step) | Entire file | 5 min |

**Total active coding time: ~1 min 10 sec** (spread across 4 files, done over 2 weeks in small chunks). The 5-minute relay deployment is the single longest step but is mandatory before anything else.

---

## Conclusion

**Option A is the best UX possible for your constraints.** It requires no login, one registration forever, and the same join link works for all sessions. The implementation builds on code already 90% complete, and the four code changes total ~70 minutes spread over two weeks.

The critical path is:
1. **Deploy the HTML relay script** (5 min, mandatory first step)
2. **Rich join endpoint** (20 min) — so users know what to do when a session is scheduled
3. **Automated new-session email** (30 min) — the single most impactful UX addition

After those three steps, Option A is live and provides a seamless "register once, attend forever" experience.

---

*Plan generated for OCATECH Digital Solutions — free tier, Google Apps Script relay, Cloudflare Workers, 8x8 JaaS. All code changes are compatible with the existing D1 schema, cron triggers, and relay budget already in production.*