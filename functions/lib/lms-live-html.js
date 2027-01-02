// Server-rendered HTML for course live classes (Phase 3.5):
// /portal/live/, the learner room page and the staff host room page.
// No inline script or style; the room pages load the Jitsi external API from
// the configured Jitsi domain, same as the public webinar join page.

import { jaasConfig } from "./webinar.js";
import { esc, layout } from "./lms-player.js";

/** CSP for a page that embeds the Jitsi room. */
export function liveCsp(env = {}) {
  const cfg = jaasConfig(env);
  const origin = cfg.domain ? `https://${cfg.domain}` : "";
  const socket = cfg.domain ? `wss://${cfg.domain}` : "";
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    `script-src 'self'${origin ? ` ${origin}` : ""}`,
    "style-src 'self'",
    "img-src 'self' data: https://i.ytimg.com",
    "font-src 'self'",
    `connect-src 'self'${origin ? ` ${origin}` : ""}${socket ? ` ${socket}` : ""}`,
    "form-action 'self'",
    `frame-src ${origin || "'none'"}`,
    "upgrade-insecure-requests",
  ].join("; ");
}

export function livePermissionsPolicy(env = {}, { allowDisplayCapture = false } = {}) {
  const domain = jaasConfig(env).domain.toLowerCase();
  const validDomain = domain.length <= 253 && domain.split(".").every((label) =>
    label.length > 0
    && label.length <= 63
    && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label)
  );
  const allowlist = validDomain ? `(self "https://${domain}")` : "()";
  const displayCapture = allowDisplayCapture ? allowlist : "()";
  return `accelerometer=(), camera=${allowlist}, display-capture=${displayCapture}, fullscreen=${allowlist}, geolocation=(), microphone=${allowlist}, payment=(), usb=()`;
}

function jaasHead(env) {
  const cfg = jaasConfig(env);
  if (!cfg.domain || !cfg.appId) return { extraHead: "", scriptTags: "" };
  const external = `https://${cfg.domain}/${cfg.appId}/external_api.js`;
  return {
    extraHead: [
      `<meta name="jaas-domain" content="${esc(cfg.domain)}">`,
      `<meta name="jaas-appid" content="${esc(cfg.appId)}">`,
      `<meta name="jaas-room" content="${esc(cfg.room)}">`,
    ].join("\n"),
    scriptTags: `<script src="${esc(external)}" defer></script>`,
  };
}

function liveStateText(state, when) {
  if (state === "live") return "This class is live now.";
  if (state === "scheduled") return when ? `Scheduled for ${when}.` : "The date is not set yet.";
  if (state === "cancelled") return "This class was cancelled.";
  return "This class has ended.";
}

function liveStateNote(state) {
  if (state === "scheduled") return "The room opens when the instructor starts the class. Keep this page open. We check every 20 seconds and join you when it starts.";
  if (state === "live") return "Join with your OCATECH account. The room opens in this page.";
  if (state === "cancelled") return "Check the course page for the next class.";
  return "Go back to the course page to see your lessons and other classes.";
}

/** Upcoming and past live classes across the learner's enrolled courses. */
export function renderLiveListPage({ upcoming = [], past = [], account = null }) {
  const itemHtml = (item) => {
    const title = item.state === "live" || !item.lesson_id
      ? `<a class="lms-lesson-title" href="${esc(item.room_url)}">${esc(item.title)}</a>`
      : `<a class="lms-lesson-title" href="${esc(item.room_url)}">${esc(item.title)}</a>`;
    let action = "";
    if (item.state === "live") {
      action = `<a class="button button-small" href="${esc(item.room_url)}">Join class</a>`;
    } else if (item.state === "scheduled" && item.calendar_url) {
      action = `<a class="text-link" href="${esc(item.calendar_url)}" download="ocatech-class-${Number(item.session_id)}.ics">Add to calendar</a>`;
    }
    const stateText =
      item.state === "live"
        ? "Live now"
        : item.state === "scheduled"
          ? item.when || "Date not set"
          : item.state === "cancelled"
            ? "Cancelled"
            : "Ended";
    return `<li class="lms-live-item">
      ${title}
      <span class="lms-lesson-meta">${esc(item.course_title)} · ${esc(stateText)}${item.locked ? " · Locked until earlier lessons are done" : ""}</span>
      ${action}
    </li>`;
  };
  const section = (heading, items, empty) => `<div class="portal-section-card">
    <h2 class="portal-card-heading">${esc(heading)}</h2>
    ${items.length ? `<ul class="lms-live-list">${items.map(itemHtml).join("")}</ul>` : `<p class="text-muted">${esc(empty)}</p>`}
  </div>`;

  const inner = `<section class="page-head wrap portal-hero">
  <div class="portal-head-row">
    <div>
      <h1>Live classes</h1>
      <p class="section-lead">Live classes for the courses you are enrolled in. Live classes are optional; join when one is running.</p>
    </div>
    <div class="portal-head-actions">
      <a class="button button-small button-outline" href="/portal/">Back to My home</a>
    </div>
  </div>
</section>
<section class="section">
  <div class="wrap portal-wrap">
    ${section("Upcoming and live", upcoming, "No live classes are scheduled for your courses yet.")}
    ${section("Past classes", past, "No past classes yet.")}
  </div>
</section>`;
  return layout({ title: "Live classes", inner, activeNav: "live", account });
}

function roomStateLabel(state) {
  if (state === "live") return "Live";
  if (state === "scheduled") return "Scheduled";
  if (state === "cancelled") return "Cancelled";
  return "Ended";
}

function roomCard({ mode, course = "", courseSlug = "", sessionId, title, when, startAt = "", state, backHref = "", backLabel = "" }) {
  const isHost = mode === "host";
  const active = state === "live" || state === "scheduled";
  const joinLabel = isHost ? "Open host room" : "Join class";
  const initialStatus = isHost && active
    ? "Starting the class and opening the host room…"
    : liveStateText(state, when);
  const initialNote = isHost
    ? (active ? "Only the owner or an instructor can open the host room. Only one live class can run at a time." : liveStateNote(state))
    : liveStateNote(state);
  const initialHeading = isHost && active
    ? "Starting the class"
    : state === "scheduled"
      ? "Waiting for the class"
      : state === "live"
        ? (isHost ? "Live class" : "Joining the class")
        : (state === "cancelled" ? "Class cancelled" : "Class ended");
  const meta = [course, when].filter(Boolean).join(" · ");
  const scheduleHref = courseSlug
    ? `/staff/?page=courses&course=${encodeURIComponent(courseSlug)}&view=classes`
    : "";
  return `<div class="lms-room" data-lms-live data-mode="${esc(mode)}" data-course="${esc(courseSlug)}" data-session="${Number(sessionId)}" data-state="${esc(state)}" data-title="${esc(title)}" data-course-title="${esc(course)}" data-when="${esc(when)}" data-start="${esc(startAt)}">
  <header class="lms-room-bar">
    <div class="lms-room-bar-lead">
      <a class="lms-room-brand" href="/" aria-label="OCATECH Digital Solutions home">
        <img src="/assets/img/logo-96.webp" alt="" width="96" height="99">
      </a>
      ${backHref ? `<a class="button button-small button-quiet lms-room-back" href="${esc(backHref)}">${esc(backLabel || "Back")}</a>` : ""}
      <div class="lms-room-heading">
        <h1 class="lms-room-title" title="${esc(title)}">${esc(title)}</h1>
        ${meta ? `<p class="lms-room-meta">${esc(meta)}</p>` : ""}
      </div>
    </div>
    <div class="lms-room-bar-actions">
      <span class="room-pill${state === "live" ? " is-live" : ""}" data-live-pill>${esc(isHost && active ? "Starting…" : roomStateLabel(state))}</span>
      <span class="room-pill room-pill-timer" data-live-timer hidden>00:00</span>
      <button type="button" class="button button-small" data-live-join hidden>${esc(joinLabel)}</button>
      ${isHost ? `<div class="lms-room-tools" data-live-host-tools hidden>
        <button type="button" class="button button-small button-quiet" data-live-people aria-expanded="false" aria-controls="lms-room-sidebar">People (<span data-live-people-count>0</span>)</button>
        <details class="lms-room-menu">
          <summary class="button button-small button-quiet">Tools</summary>
          <div class="lms-room-menu-list">
            <button type="button" class="button button-small button-quiet" data-live-copy-link>Copy learner link</button>
            <button type="button" class="button button-small button-quiet" data-live-copy-invite>Copy invitation text</button>
            <button type="button" class="button button-small button-quiet" data-live-mute-all disabled>Mute all</button>
            <button type="button" class="button button-small button-quiet" data-live-share-screen disabled>Share screen</button>
            <button type="button" class="button button-small button-quiet" data-live-lock disabled>Lock room</button>
            <button type="button" class="button button-small button-quiet" data-live-lobby disabled>Turn lobby on</button>
          </div>
        </details>
      </div>` : ""}
      <button type="button" class="button button-small button-quiet" data-live-leave hidden>${isHost ? '<span class="lms-room-label-long">Leave room (class stays live)</span><span class="lms-room-label-short">Leave room</span>' : "Leave room"}</button>
      ${isHost ? '<button type="button" class="button button-small button-end-class" data-live-end hidden>End class</button>' : ""}
    </div>
  </header>
  ${isHost ? `<div class="lms-room-lockbar" data-live-lockbar hidden>
    <form class="lms-room-lockform" data-live-lockform>
      <label class="sr-only" for="lms-room-lock-password">Room passcode</label>
      <input type="text" id="lms-room-lock-password" maxlength="40" placeholder="Enter a passcode to lock the room" autocomplete="off" required>
      <button type="submit" class="button button-small">Apply lock</button>
      <button type="button" class="button button-small button-quiet" data-live-lock-cancel>Cancel</button>
    </form>
  </div>` : ""}
  <div class="lms-room-workspace">
    <div class="lms-room-panel" data-live-panel>
      <div class="lms-room-panel-card">
        <h2 class="lms-room-panel-title" data-live-heading>${esc(initialHeading)}</h2>
        <p class="lms-room-status" data-live-status role="status" aria-live="polite">${esc(initialStatus)}</p>
        <p class="lms-room-countdown" data-live-countdown hidden></p>
        <p class="lms-room-note" data-live-note>${esc(initialNote)}</p>
        <p class="lms-room-panel-actions">
          ${isHost ? "" : '<button type="button" class="button button-small button-outline" data-live-check hidden>Check again</button>'}
          <button type="button" class="button button-small" data-live-retry hidden>Retry</button>
          ${isHost && scheduleHref ? `<a class="button button-small button-outline" href="${esc(scheduleHref)}" data-live-schedule hidden>Schedule another class</a>` : ""}
        </p>
        ${isHost ? "" : `<details class="lms-room-help">
          <summary>Need help joining?</summary>
          <ul>
            <li>Keep this page open. It checks for the start and joins you at once.</li>
            <li>Use a modern browser such as Chrome, Edge, Firefox or Safari.</li>
            <li>Your microphone starts muted and your camera off. Use the controls in the room to turn them on; your browser may ask for permission. You can join with your camera off.</li>
            <li>Use headphones to stop echo.</li>
            <li>If the room does not open, refresh the page and check your internet connection.</li>
            <li>Still stuck? <a class="text-link" href="/contact/">Contact us</a> and tell us the class name.</li>
          </ul>
        </details>`}
        <noscript><p class="text-muted">${isHost ? "JavaScript is off. Turn on JavaScript in your browser to host the class." : "JavaScript is off. Refresh this page to check the class again. To join the room, turn on JavaScript in your browser."}</p></noscript>
      </div>
    </div>
    <div class="lms-room-frame" data-live-frame hidden>
      <div class="lms-room-canvas" data-live-container></div>
    </div>
    ${isHost ? `<aside id="lms-room-sidebar" class="meet-sidebar lms-room-sidebar" data-live-sidebar hidden aria-label="Participants and raised hands">
      <div class="meet-sidebar-header">
        <h3>Participants <span class="badge" data-live-side-count>0</span></h3>
        <button type="button" class="meet-sidebar-close" data-live-sidebar-close aria-label="Close participants panel">&times;</button>
      </div>
      <div class="meet-participants-list" data-live-people-list><p class="text-muted small-text">No attendees in the room yet.</p></div>
      <div class="meet-sidebar-divider"></div>
      <div class="meet-sidebar-header">
        <h3>Raised hands <span class="badge" data-live-hands-count>0</span></h3>
        <button type="button" class="button button-small button-quiet" data-live-lower-all hidden>Lower all</button>
      </div>
      <div class="meet-hand-raise-list" data-live-hands-list><p class="text-muted small-text">No raised hands.</p></div>
      <div class="meet-sidebar-footer"><small>Peak concurrent: <span data-live-peak>0</span></small></div>
    </aside>` : ""}
  </div>
  <p class="lms-room-msg lms-save-note" data-live-msg role="alert"></p>
</div>`;
}

function roomPage({ title, inner, env }) {
  const { extraHead, scriptTags } = jaasHead(env);
  return layout({
    title,
    inner,
    withLiveScript: true,
    extraHead,
    scriptTags,
    shell: "room",
  });
}

/** Learner room page for one course live class. */
export function renderRoomPage({ slug, courseTitle, liveClass, env, account = null }) {
  const state = liveClass.locked ? "locked" : liveClass.state;
  const lockedNote = liveClass.locked
    ? "Finish the earlier lessons first, then come back to this class."
    : "";
  if (liveClass.locked) {
    const inner = `<section class="page-head wrap portal-hero">
  <div class="portal-head-row">
    <div>
      <span class="eyebrow">Live class</span>
      <h1>${esc(liveClass.title)}</h1>
      <p class="section-lead">${esc(courseTitle)}${liveClass.when ? ` · ${esc(liveClass.when)}` : ""}</p>
    </div>
    <div class="portal-head-actions">
      <a class="button button-small button-outline" href="/portal/courses/${encodeURIComponent(slug)}/">Back to course</a>
    </div>
  </div>
</section>
<section class="section"><div class="wrap portal-wrap">
  <div class="portal-section-card">
    <h2 class="portal-card-heading">This class is locked</h2>
    <p>${esc(lockedNote)}</p>
    <p><a class="button button-small" href="/portal/courses/${encodeURIComponent(slug)}/">Back to course</a></p>
  </div>
</div></section>`;
    return layout({
      title: `${liveClass.title} | ${courseTitle}`,
      inner,
      activeNav: "live",
      account,
    });
  }
  const inner = roomCard({
    mode: "learner",
    course: courseTitle,
    courseSlug: slug,
    sessionId: liveClass.session_id,
    title: liveClass.title,
    when: liveClass.when,
    startAt: liveClass.session_scheduled_at || "",
    state,
    backHref: `/portal/courses/${encodeURIComponent(slug)}/`,
    backLabel: "Back to course",
  });
  return roomPage({
    title: `${liveClass.title} | ${courseTitle}`,
    inner,
    env,
  });
}

/** Staff host room page (owner or instructor). */
export function renderStaffRoomPage({ sessionId, title = "Live class", courseSlug = "", courseTitle = "", when = "", state = "scheduled", env }) {
  const inner = roomCard({
    mode: "host",
    course: courseTitle,
    courseSlug,
    sessionId,
    title,
    when,
    state,
    backHref: "/staff/?tab=courses",
    backLabel: "Back to staff",
  });
  return roomPage({ title: `${title} | Host room`, inner, env });
}
