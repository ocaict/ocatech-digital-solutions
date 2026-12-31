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
  if (state === "scheduled") return "The room opens when the class starts. Keep this page open; it checks again every 20 seconds.";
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

function roomCard({ mode, course = "", courseSlug = "", sessionId, title, when, state, backHref = "", backLabel = "" }) {
  const canJoin = state === "live";
  const canCheck = state === "scheduled";
  const isHost = mode === "host";
  const joinLabel = isHost ? "Open host room" : "Join class";
  const actions = [];
  if (canJoin || isHost) {
    actions.push(`<button type="button" class="button button-small" data-live-join>${joinLabel}</button>`);
  }
  if (canCheck && !isHost) {
    actions.push('<button type="button" class="button button-small button-outline" data-live-check>Check again</button>');
  }
  if (isHost) {
    actions.push('<button type="button" class="button button-small button-quiet" data-live-end hidden>End class</button>');
  }
  const back = backHref
    ? `<a class="button button-small button-outline" href="${esc(backHref)}">${esc(backLabel || "Back")}</a>`
    : "";
  return `<section class="page-head wrap portal-hero">
  <div class="portal-head-row">
    <div>
      <span class="eyebrow">${isHost ? "Staff host room" : "Live class"}</span>
      <h1>${esc(title)}</h1>
      <p class="section-lead">${course ? `${esc(course)}${when ? ` · ${esc(when)}` : ""}` : when ? esc(when) : ""}</p>
    </div>
    <div class="portal-head-actions">
      ${back}
    </div>
  </div>
</section>
<section class="section">
  <div class="wrap portal-wrap">
    <div class="portal-section-card lms-room-card" data-lms-live data-mode="${esc(mode)}" data-course="${esc(courseSlug)}" data-session="${Number(sessionId)}" data-state="${esc(state)}">
      <h2 class="portal-card-heading">${isHost ? "Host the class" : "Class room"}</h2>
      <p class="lms-room-status" data-live-status role="status" aria-live="polite">${esc(isHost && state !== "ended" && state !== "cancelled" ? "Starting the class and opening the host room…" : liveStateText(state, when))}</p>
      <p class="text-muted" data-live-note>${esc(isHost ? "Only the owner or an instructor can open the host room. Only one live class can run at a time." : liveStateNote(state))}</p>
      <div class="join-actions" data-live-actions>
        ${actions.join("")}
      </div>
      <p class="lms-save-note" data-live-msg role="alert"></p>
      <noscript><p class="text-muted">JavaScript is off. Refresh this page to check the class again. To join the room, turn on JavaScript in your browser.</p></noscript>
    </div>
    <div class="jaas-container-wrap webinar-room-frame" data-live-frame hidden>
      <div class="room-bar">
        <span class="room-bar-title">${esc(title)}</span>
        <div class="room-bar-actions">
          <button type="button" class="button button-small button-quiet" data-live-leave>Leave room</button>
        </div>
      </div>
      <div data-live-container></div>
    </div>
  </div>
</section>`;
}

function roomPage({ title, inner, env, isHost = false, account = null }) {
  const { extraHead, scriptTags } = jaasHead(env);
  return layout({
    title,
    inner,
    withLiveScript: true,
    extraHead,
    scriptTags,
    activeNav: isHost ? "" : "live",
    shell: isHost ? "site" : "account",
    account: isHost ? null : account,
  });
}

/** Learner room page for one course live class. */
export function renderRoomPage({ slug, courseTitle, liveClass, env, account = null }) {
  const state = liveClass.locked ? "locked" : liveClass.state;
  const lockedNote = liveClass.locked
    ? "Finish the earlier lessons first, then come back to this class."
    : "";
  const inner = liveClass.locked
    ? `<section class="page-head wrap portal-hero">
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
</div></section>`
    : roomCard({
        mode: "learner",
        courseSlug: slug,
        sessionId: liveClass.session_id,
        title: liveClass.title,
        when: liveClass.when,
        state,
        backHref: `/portal/courses/${encodeURIComponent(slug)}/`,
        backLabel: "Back to course",
      });
  return roomPage({
    title: `${liveClass.title} | ${courseTitle}`,
    inner,
    env,
    isHost: false,
    account,
  });
}

/** Staff host room page (owner or instructor). */
export function renderStaffRoomPage({ sessionId, title = "Live class", env }) {
  const inner = roomCard({
    mode: "host",
    sessionId,
    title,
    when: "",
    state: "scheduled",
    backHref: "/staff/?tab=courses",
    backLabel: "Back to staff",
  });
  return roomPage({ title: `${title} | Host room`, inner, env, isHost: true });
}
