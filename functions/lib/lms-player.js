// Server-rendered HTML for the learner course player (Phase 3.3).
// Every value from the database or URL is escaped. No inline script or style,
// so the page works under the strict portal Content-Security-Policy.

import { CSS, LMS_CSS, HEADER, FOOTER, MAIN, LMS_JS, LIVE_JS, ACCOUNT_JS } from "../generated/lms-shell.mjs";
import { deliveryLabel, kindLabel, sessionView, youtubeVideoId } from "./lms.js";
import { sanitizeRichHtml } from "./lms-html.js";
import { projectStatusLabel } from "./lms-certificates.js";

export const PORTAL_CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: https://i.ytimg.com",
  "font-src 'self'",
  "connect-src 'self'",
  "form-action 'self' https://wa.me https://checkout.paystack.com",
  "frame-src 'none'",
  "upgrade-insecure-requests",
].join("; ");

// Learner lesson pages with a video lesson may embed the YouTube player after a
// click. Other portal and public pages keep frame-src 'none'.
export const VIDEO_CSP = PORTAL_CSP.replace("frame-src 'none'", "frame-src https://www.youtube-nocookie.com");

export function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

export function htmlResponse(body, status = 200, extraHeaders = {}) {
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": PORTAL_CSP,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "X-Robots-Tag": "noindex, nofollow",
    ...extraHeaders,
  });
  return new Response(body, { status, headers });
}

export function redirectResponse(location, status = 302) {
  return new Response(null, {
    status,
    headers: {
      Location: location,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

const NAV_ICON = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  courses: '<path d="M4 5a2 2 0 0 1 2-2h14v18H6a2 2 0 0 1-2-2z"/><path d="M8 7h8M8 11h6"/>',
  live: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3z"/>',
  quizzes: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2"/><path d="M9 13l2 2 4-4"/>',
  certificates: '<circle cx="12" cy="9" r="5"/><path d="M8.5 13.5L7 22l5-2.5L17 22l-1.5-8.5"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>',
};

const ACCOUNT_NAV = [
  { key: "home", label: "Home", href: "/portal/" },
  { key: "courses", label: "My courses", href: "/portal/courses/" },
  { key: "live", label: "Live classes", href: "/portal/live/" },
  { key: "quizzes", label: "Quizzes and exams", href: "/portal/quizzes/" },
  { key: "certificates", label: "Certificates", href: "/portal/certificates/" },
  { key: "profile", label: "Profile", href: "/portal/profile/" },
];

function navIcon(key) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NAV_ICON[key] || ""}</svg>`;
}

function accountInitial(account) {
  const text = String(account?.name || account?.email || "").trim();
  return text ? text.slice(0, 1).toUpperCase() : "A";
}

function accountSidebar(activeNav, account = null) {
  const links = ACCOUNT_NAV.map((item) => {
    const current = item.key === activeNav ? ' aria-current="page" class="is-active"' : "";
    return `<a${current} href="${item.href}">${navIcon(item.key)}<span>${esc(item.label)}</span></a>`;
  }).join("");
  const name = account?.name || "My account";
  const email = account?.email || "";
  return `<aside class="lms-sidebar" id="lms-sidebar" aria-label="Account menu">
  <div class="lms-sidebar-user">
    <span class="lms-avatar lms-avatar-sm" data-account-initial aria-hidden="true">${esc(accountInitial(account))}</span>
    <div class="lms-sidebar-user-text">
      <strong data-account-name>${esc(name)}</strong>
      <span data-account-email>${esc(email)}</span>
    </div>
  </div>
  <p class="lms-sidebar-title">My learning</p>
  <nav class="lms-sidebar-nav" aria-label="Account pages">${links}</nav>
  <div class="lms-sidebar-foot">
    <form method="post" action="/portal/logout">
      <button type="submit" class="lms-sidebar-signout"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></svg><span>Sign out</span></button>
    </form>
  </div>
</aside>
<div class="lms-sidebar-backdrop" data-account-close hidden></div>`;
}

function accountTopbar(account = null, { menuLabel = "Menu", menuAttr = "data-account-menu", menuControls = "lms-sidebar" } = {}) {
  const name = account?.name || "My account";
  const email = account?.email || "";
  const links = ACCOUNT_NAV.map((item) => `<a href="${item.href}">${esc(item.label)}</a>`).join("");
  return `<header class="lms-topbar">
  <a class="lms-topbar-brand" href="/portal/" aria-label="OCATECH learning home">
    <img src="/assets/img/logo-192.webp" alt="" width="34" height="35">
    <span><strong>OCA<span>TECH</span></strong><small>Learning</small></span>
  </a>
  <button type="button" class="lms-menu-btn" aria-expanded="false" aria-controls="${esc(menuControls)}" ${menuAttr}>${esc(menuLabel)}</button>
  <div class="lms-topbar-actions">
    <a class="lms-topbar-site" href="/">Main website</a>
    <details class="lms-user" data-user-menu>
      <summary class="lms-user-btn" aria-label="Account menu">
        <span class="lms-avatar lms-avatar-sm" data-account-initial aria-hidden="true">${esc(accountInitial(account))}</span>
        <span class="lms-user-name" data-account-name>${esc(name)}</span>
        <svg class="lms-user-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
      </summary>
      <div class="lms-user-menu">
        <p class="lms-user-hello"><span data-account-email>${esc(email)}</span></p>
        <nav aria-label="Account pages">${links}</nav>
        <form method="post" action="/portal/logout">
          <button type="submit">Sign out</button>
        </form>
      </div>
    </details>
  </div>
</header>`;
}

export function layout({
  title,
  inner,
  withPlayerScript = false,
  withLiveScript = false,
  extraHead = "",
  scriptTags = "",
  activeNav = "",
  shell = "account",
  account = null,
  outline = null,
  activityUrl = "",
}) {
  if (shell === "room") {
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#071125">
<title>${esc(title)}</title>
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="/assets/img/favicon-32.png" sizes="32x32">
<link rel="icon" href="/assets/img/favicon-192.png" sizes="192x192">
<link rel="preload" href="/assets/fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${CSS}">
<link rel="stylesheet" href="${LMS_CSS}">
${extraHead}
</head>
<body class="lms-room-body" data-lms-room-shell>
<a class="skip-link" href="#main">Skip to main content</a>
<main id="main" class="lms-room-main">
${inner}
</main>
${scriptTags}
${withLiveScript ? `<script src="${LIVE_JS}" defer></script>` : ""}
</body>
</html>`;
  }
  if (shell === "site") {
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | OCATECH account</title>
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="/assets/img/favicon-32.png" sizes="32x32">
<link rel="icon" href="/assets/img/favicon-192.png" sizes="192x192">
<link rel="preload" href="/assets/fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${CSS}">
<link rel="stylesheet" href="${LMS_CSS}">
${extraHead}
</head>
<body>
<a class="skip-link" href="#main">Skip to main content</a>
${HEADER}
<main id="main">
${inner}
</main>
${FOOTER}
<script src="${MAIN}" defer></script>
${scriptTags}
${withPlayerScript ? `<script src="${LMS_JS}" defer></script>` : ""}
${withLiveScript ? `<script src="${LIVE_JS}" defer></script>` : ""}
</body>
</html>`;
  }
  if (shell === "player") {
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | OCATECH account</title>
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="/assets/img/favicon-32.png" sizes="32x32">
<link rel="icon" href="/assets/img/favicon-192.png" sizes="192x192">
<link rel="preload" href="/assets/fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${CSS}">
<link rel="stylesheet" href="${LMS_CSS}">
${extraHead}
</head>
<body class="lms-account-body lms-player-body" data-lms-player-shell${activityUrl ? ` data-lms-activity-url="${esc(activityUrl)}"` : ""}>
<a class="skip-link" href="#main">Skip to main content</a>
${accountTopbar(account, { menuLabel: "Lessons", menuAttr: "data-outline-menu", menuControls: "lms-outline" })}
<div class="lms-player-shell">
<aside class="lms-outline" id="lms-outline" aria-label="Course outline">${outline || ""}</aside>
<div class="lms-outline-backdrop" data-outline-close hidden></div>
<main id="main" class="lms-account-main lms-player-main">
${inner}
</main>
</div>
${scriptTags}
${withPlayerScript ? `<script src="${LMS_JS}" defer></script>` : ""}
${withLiveScript ? `<script src="${LIVE_JS}" defer></script>` : ""}
<script src="${ACCOUNT_JS}" defer></script>
</body>
</html>`;
  }
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | OCATECH account</title>
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="/assets/img/favicon-32.png" sizes="32x32">
<link rel="icon" href="/assets/img/favicon-192.png" sizes="192x192">
<link rel="preload" href="/assets/fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${CSS}">
<link rel="stylesheet" href="${LMS_CSS}">
${extraHead}
</head>
<body class="lms-account-body" data-lms-account>
<a class="skip-link" href="#main">Skip to main content</a>
${accountTopbar(account)}
<div class="lms-account-shell">
${accountSidebar(activeNav, account)}
<main id="main" class="lms-account-main">
${inner}
</main>
</div>
${scriptTags}
${withPlayerScript ? `<script src="${LMS_JS}" defer></script>` : ""}
${withLiveScript ? `<script src="${LIVE_JS}" defer></script>` : ""}
<script src="${ACCOUNT_JS}" defer></script>
</body>
</html>`;
}

function progressBlock(progress) {
  const { done, total, percent } = progress;
  const text = total ? `${done} of ${total} lessons done` : "No lessons published yet.";
  return `<div class="lms-progress-wrap" data-lms-progress data-done="${done}" data-total="${total}">
  <p class="lms-progress-text" data-lms-progress-text>${text}</p>
  <progress class="lms-progress" max="${total || 1}" value="${done}" aria-label="Course progress (${percent}%)">${done} of ${total}</progress>
</div>`;
}

/**
 * Lesson body text. Plain text becomes paragraphs and simple hyphen lists.
 * Rich text uses the shared allowlist sanitizer.
 */
export function renderLessonBody(body, format = "text") {
  if (format === "html") return sanitizeRichHtml(body);
  const text = String(body || "").replace(/\r\n?/g, "\n").trim();
  if (!text) return "";
  const blocks = text.split(/\n{2,}/);
  const out = [];
  for (const block of blocks) {
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
    if (!lines.length) continue;
    if (lines.every((line) => /^[-*]\s+/.test(line))) {
      const items = lines.map((line) => `<li>${esc(line.replace(/^[-*]\s+/, ""))}</li>`).join("");
      out.push(`<ul class="lms-body-list">${items}</ul>`);
    } else {
      out.push(`<p>${lines.map((line) => esc(line)).join("<br>")}</p>`);
    }
  }
  return out.join("\n");
}

function lessonHeadingIndex(bodyHtml) {
  const headings = [];
  const used = new Set();
  let index = 0;
  const withIds = String(bodyHtml || "").replace(/<(h2|h3)([^>]*)>([\s\S]*?)<\/\1>/gi, (match, tag, attrs, inner) => {
    const plain = inner
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\s+/g, " ")
      .trim();
    if (!plain) return match;
    let slug = plain
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 72) || `section-${index + 1}`;
    let unique = slug;
    let suffix = 2;
    while (used.has(unique)) {
      unique = `${slug}-${suffix}`;
      suffix += 1;
    }
    used.add(unique);
    index += 1;
    headings.push({ tag: tag.toLowerCase(), id: unique, title: plain });
    const cleanAttrs = String(attrs || "").replace(/\s+id\s*=("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
    return `<${tag}${cleanAttrs} id="${esc(unique)}">${inner}</${tag}>`;
  });
  return { bodyHtml: withIds, headings };
}

function formatDueDate(value) {
  const text = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const date = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return text;
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

function safeHttpUrl(value) {
  const text = String(value || "").trim();
  if (!/^https?:\/\//i.test(text)) return "";
  return text;
}

function fileHref(value) {
  const key = String(value || "").trim();
  if (!key) return "";
  if (/^https?:\/\//i.test(key)) return key;
  if (key.startsWith("lms/") && !key.includes("..")) {
    return `/api/portal/files/${key.split("/").map(encodeURIComponent).join("/")}`;
  }
  return "";
}

function videoBlock(lesson) {
  const id = youtubeVideoId(lesson.resource_url);
  if (!id) return "";
  const title = lesson.title || "Lesson video";
  const minutes = Number(lesson.duration_minutes || 0);
  const seconds = minutes > 0 ? Math.round(minutes * 60) : 0;
  const watchUrl = `https://www.youtube.com/watch?v=${id}`;
  return `<div class="lms-video" data-lms-video data-video-id="${id}" data-video-title="${esc(title)}"${seconds ? ` data-video-seconds="${seconds}"` : ""}>
    <button type="button" class="lms-video-play" data-lms-video-play aria-label="Play video: ${esc(title)}">
      <img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" width="480" height="360" loading="lazy">
      <span class="lms-video-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>
    </button>
    <noscript><p class="lms-video-fallback"><a class="button button-small button-outline" href="${watchUrl}" target="_blank" rel="noopener noreferrer">Open video on YouTube<span class="sr-only"> (opens in a new tab)</span></a></p></noscript>
  </div>`;
}

function resourceBlock(lesson) {
  if (lesson.kind === "video") {
    const embed = videoBlock(lesson);
    if (embed) return embed;
    // A saved non-YouTube link still opens in a new tab.
    const href = safeHttpUrl(lesson.resource_url);
    if (!href) return "";
    return `<p class="lms-resource"><a class="button button-small button-outline" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Open video<span class="sr-only"> (opens in a new tab)</span></a></p>`;
  }
  if (lesson.kind === "link") {
    const href = safeHttpUrl(lesson.resource_url);
    if (!href) return "";
    return `<aside class="lms-resource-panel" aria-label="Lesson resource">
      <span class="lms-resource-kind">Resource</span>
      <a class="button button-small button-outline" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Open resource<span class="sr-only"> (opens in a new tab)</span></a>
    </aside>`;
  }
  if (lesson.kind === "file") {
    const href = fileHref(lesson.resource_url);
    if (!href) return "";
    const external = /^https?:\/\//i.test(href);
    return `<aside class="lms-resource-panel" aria-label="Lesson file">
      <span class="lms-resource-kind">Download</span>
      <a class="button button-small button-outline" href="${esc(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ""}>Open file${external ? '<span class="sr-only"> (opens in a new tab)</span>' : ""}</a>
    </aside>`;
  }
  return "";
}

function sessionBlock(session, { roomUrl = null, calendarUrl = null, preview = false } = {}) {
  const view = sessionView(session, { roomUrl: preview ? null : roomUrl, calendarUrl });
  const when = view.when ? `<p class="lms-session-when"><strong>When:</strong> ${esc(view.when)}</p>` : "";
  let action = "";
  if (view.state === "live") {
    action = preview
      ? '<p class="text-muted">Learners see <strong>Join class</strong> here while the class is live.</p>'
      : `<p><a class="button button-small" href="${esc(view.joinUrl)}">Join class</a></p>`;
  } else if (view.state === "scheduled") {
    action = view.calendarUrl
      ? `<p><a class="button button-small button-outline" href="${esc(view.calendarUrl)}" download="ocatech-class-${Number(session.id)}.ics">Add to calendar</a></p>`
      : "";
    if (!preview && roomUrl) {
      action += `<p><a class="text-link" href="${esc(roomUrl)}">Open the class page</a></p>`;
    }
    if (!view.when) action += '<p class="text-muted">The date is not set yet.</p>';
  } else if (view.state === "ended") {
    action = '<p class="text-muted">This class has ended.</p>';
  } else if (view.state === "cancelled") {
    action = '<p class="text-muted">This class was cancelled.</p>';
  } else {
    action = '<p class="text-muted">This class is not scheduled yet.</p>';
  }
  return `<div class="lms-session" data-lms-session="${esc(view.state)}">
  <h2 class="portal-card-heading">Live class</h2>
  ${when}
  ${action}
</div>`;
}

/** Page for a course the learner cannot open (not enrolled, hidden, missing). */
export function renderMessagePage({ heading, text, courseTitle = "", courseSlug = "", account = null }) {
  const courseLink =
    courseTitle && courseSlug
      ? `<p><a class="button button-small button-outline" href="/courses/${esc(courseSlug)}/">See the course page</a></p>`
      : "";
  const inner = `<section class="page-head wrap portal-hero">
  <div class="portal-head-row">
    <div>
      <h1>${esc(heading)}</h1>
    </div>
  </div>
</section>
<section class="section">
  <div class="wrap portal-wrap">
    <div class="portal-section-card">
      <p>${esc(text)}</p>
      <p><a class="button button-small" href="/portal/">Back to My home</a> <a class="button button-small button-outline" href="/courses/">Browse courses</a></p>
      ${courseLink}
    </div>
  </div>
</section>`;
  return layout({ title: heading, inner, account });
}

/** Course overview page: progress, modules, lessons, live classes, project, certificate. */
export function renderCoursePage({ slug, title, summary = "", delivery, enrolment, modules, progress, states, liveClasses = [], quizzes = [], announcements = [], fee = null, certificateState = null, basePath = null, preview = false, notice = "", tab = "overview", continueUrl = null, account = null }) {
  const base = basePath || `/portal/courses/${encodeURIComponent(slug)}`;
  const group = enrolment?.group_name
    ? `<p class="text-muted">Class group: ${esc(enrolment.group_name)}</p>`
    : "";
  const previewNote = preview
    ? '<p class="alert-box alert-info" role="status">Preview: this is what learners see. Progress is not saved here.</p>'
    : "";
  const homeHref = preview ? `/staff/?tab=courses&course=${encodeURIComponent(slug)}` : "/portal/";
  const homeLabel = preview ? "Back to builder" : "My home";
  const moduleCards = modules.length
    ? modules
        .map((module) => {
          const items = module.lessons.length
            ? module.lessons
                .map((lesson) => {
                  const state = states.get(lesson.id) || { locked: false, complete: false };
                  const href = `${base}/lessons/${lesson.id}/`;
                  const meta = `${kindLabel(lesson.kind)}${lesson.duration_minutes ? `, ${Number(lesson.duration_minutes)} min` : ""}`;
                  if (state.locked) {
                    return `<li class="lms-lesson-item is-locked">
                      <span class="lms-lesson-title">${esc(lesson.title)}</span>
                      <span class="lms-lesson-meta">${esc(meta)}</span>
                      <span class="lms-pill">Locked</span>
                      <span class="lms-lock-note">${esc(state.unlockNote || "Finish the earlier lessons first.")}</span>
                    </li>`;
                  }
                  const doneTag = state.complete ? '<span class="lms-pill lms-pill-done">Done</span>' : "";
                  return `<li class="lms-lesson-item">
                    <a class="lms-lesson-title" href="${href}">${esc(lesson.title)}</a>
                    <span class="lms-lesson-meta">${esc(meta)}</span>
                    ${doneTag}
                  </li>`;
                })
                .join("")
            : '<li class="lms-lesson-item is-empty">No lessons in this module yet.</li>';
          return `<div class="portal-section-card">
            <h2 class="portal-card-heading">${esc(module.title)}</h2>
            <ol class="lms-lesson-list">${items}</ol>
          </div>`;
        })
        .join("")
    : `<div class="portal-section-card">
        <h2 class="portal-card-heading">Lessons</h2>
        <p class="text-muted">No lessons are published for this course yet.</p>
      </div>`;

  const liveBlock = liveClasses.length
    ? `<ul class="lms-live-list">${liveClasses
        .map((item) => {
          const view = sessionView(
            {
              id: item.session_id,
              status: item.session_status,
              cancelled_at: item.session_cancelled_at,
              scheduled_at: item.session_scheduled_at,
              scheduled_end_at: item.session_scheduled_end_at,
            },
            { roomUrl: item.room_url, calendarUrl: item.calendar_url },
          );
          const stateText =
            view.state === "live"
              ? "Live now"
              : view.state === "scheduled"
                ? view.when || "Date not set"
                : view.state === "cancelled"
                  ? "Cancelled"
                  : "Ended";
          const meta = `${esc(stateText)}${item.duration_minutes ? `, ${Number(item.duration_minutes)} min` : ""}`;
          if (item.locked) {
            return `<li class="lms-live-item is-locked">
              <span class="lms-lesson-title">${esc(item.title)}</span>
              <span class="lms-lesson-meta">${meta}</span>
              <span class="lms-pill">Locked</span>
              <span class="lms-lock-note">Finish the earlier lessons first.</span>
            </li>`;
          }
          const titleHtml = item.lesson_id
            ? `<a class="lms-lesson-title" href="${base}/lessons/${item.lesson_id}/">${esc(item.title)}</a>`
            : `<a class="lms-lesson-title" href="${esc(item.room_url)}">${esc(item.title)}</a>`;
          let action = "";
          if (view.state === "live") {
            action = preview
              ? '<span class="text-muted">Join class appears here while live.</span>'
              : `<a class="button button-small" href="${esc(item.room_url)}">Join class</a>`;
          } else if (view.state === "scheduled" && item.calendar_url) {
            action = `<a class="text-link" href="${esc(item.calendar_url)}" download="ocatech-class-${Number(item.session_id)}.ics">Add to calendar</a>`;
          }
          return `<li class="lms-live-item">
            ${titleHtml}
            <span class="lms-lesson-meta">${meta}</span>
            ${action}
          </li>`;
        })
        .join("")}</ul>`
    : '<p class="text-muted">No live classes are attached to this course yet.</p>';
  const allLiveLink = preview
    ? ""
    : '<p class="lms-live-more"><a class="text-link" href="/portal/live/">See all my live classes</a></p>';

  const quizBlock = quizzes.length
    ? `<ul class="lms-quiz-list">${quizzes
        .map((item) => {
          const kindText = item.kind === "exam" ? "Exam" : "Practice quiz";
          const metaParts = [`${Number(item.question_count || 0)} question${Number(item.question_count || 0) === 1 ? "" : "s"}`];
          if (item.kind === "exam") metaParts.push(`Pass mark ${Number(item.pass_percent || 60)}%`);
          if (item.time_limit_minutes) metaParts.push(`${Number(item.time_limit_minutes)} min`);
          const meta = `${kindText} · ${metaParts.join(" · ")}`;
          if (item.locked) {
            return `<li class="lms-quiz-item is-locked">
              <span class="lms-lesson-title">${esc(item.title)}</span>
              <span class="lms-lesson-meta">${esc(meta)}</span>
              <span class="lms-pill">Locked</span>
              <span class="lms-lock-note">Finish the lessons in this module first.</span>
            </li>`;
          }
          const quizHref = `${base}/quizzes/${item.id}/`;
          const stateBits = [];
          if (preview) {
            stateBits.push('<span class="text-muted">Preview: learners start from here.</span>');
          } else if (item.in_progress_id) {
            stateBits.push(`<a class="button button-small" href="${quizHref}attempt/${item.in_progress_id}/">Continue ${item.kind === "exam" ? "exam" : "quiz"}</a>`);
          } else if (item.kind === "exam" && Number(item.attempts_left || 0) <= 0) {
            stateBits.push('<span class="lms-pill">No attempts left</span>');
          } else {
            stateBits.push(`<a class="button button-small" href="${quizHref}">${item.attempts_used > 0 ? (item.kind === "exam" ? "Start new attempt" : "Retake quiz") : (item.kind === "exam" ? "Start exam" : "Start quiz")}</a>`);
          }
          if (item.latest_submitted_id) {
            stateBits.push(`<a class="text-link" href="${quizHref}attempt/${item.latest_submitted_id}/">View last result</a>`);
          }
          const tags = [];
          if (item.kind === "exam" && item.passed) tags.push('<span class="lms-pill lms-pill-done">Passed</span>');
          if (item.best_percent != null) tags.push(`<span class="lms-pill">Best score: ${Number(item.best_percent)}%</span>`);
          if (!preview && item.kind === "exam") {
            tags.push(`<span class="lms-lesson-meta">Attempts left: ${Number(item.attempts_left || 0)} of ${Number(item.attempts_allowed || 0)}</span>`);
          }
          return `<li class="lms-quiz-item">
            <a class="lms-lesson-title" href="${quizHref}">${esc(item.title)}</a>
            <span class="lms-lesson-meta">${esc(meta)}</span>
            <span class="lms-quiz-tags">${tags.join(" ")}</span>
            <span class="lms-quiz-actions">${stateBits.join(" ")}</span>
          </li>`;
        })
        .join("")}</ul>`
    : '<p class="text-muted">No quizzes or exams are published for this course yet.</p>';

  const projectSettings = certificateState?.project_settings || { title: "", instructions: "", due_date: "", published: false };
  const project = certificateState?.project || null;
  let projectBlock;
  if (!projectSettings.published || !projectSettings.title) {
    projectBlock = '<p class="text-muted">No final project is posted for this course yet.</p>';
  } else {
    const dueText = projectSettings.due_date ? formatDueDate(projectSettings.due_date) : "";
    const duePassed = Boolean(projectSettings.due_date && /^\d{4}-\d{2}-\d{2}$/.test(projectSettings.due_date) && projectSettings.due_date < new Date().toISOString().slice(0, 10));
    const dueHtml = dueText
      ? `<p class="lms-project-meta">Due date: ${esc(dueText)}${duePassed ? ". The due date passed. You can still submit." : ""}</p>`
      : "";
    const instructionsHtml = projectSettings.instructions
      ? `<div class="lms-project-instructions">${renderLessonBody(projectSettings.instructions, projectSettings.instructions_format)}</div>`
      : "";
    const rubricHtml = Array.isArray(projectSettings.rubric) && projectSettings.rubric.length
      ? `<div class="lms-project-rubric"><h4 class="lms-subhead">Grading criteria</h4><ul class="lms-rubric-list">${projectSettings.rubric.map((item) => `<li>${esc(item)}</li>`).join("")}</ul></div>`
      : "";
    let statusHtml = "";
    if (preview) {
      statusHtml = '<p class="text-muted">Preview: learner submissions, status and feedback show here.</p>';
    } else if (!project) {
      statusHtml = '<p class="lms-project-status"><strong>Status:</strong> Not submitted</p>';
    } else {
      const feedback = project.trainer_feedback
        ? `<p class="lms-project-feedback"><strong>Instructor feedback:</strong> ${esc(project.trainer_feedback)}</p>`
        : "";
      const submitted = project.project_title
        ? `<p class="lms-project-meta">Your submission: ${esc(project.project_title)}</p>`
        : "";
      statusHtml = `<p class="lms-project-status"><strong>Status:</strong> ${esc(projectStatusLabel(project.status))}</p>${submitted}${feedback}`;
    }
    const submitLabel = project
      ? project.status === "approved"
        ? "Update project"
        : "Resubmit project"
      : "Submit project";
    let submitForm = "";
    if (preview) {
      submitForm = '<p class="text-muted">Learners submit from this tab.</p>';
    } else if (enrolment?.status !== "active") {
      submitForm = '<p class="text-muted">This course is not active, so the project form is closed.</p>';
    } else {
      submitForm = `<form method="post" action="${base}/project" class="lms-project-form admin-form-grid" data-project-form>
        <input type="hidden" name="enrolment_id" value="${esc(enrolment?.enrolment_id || "")}">
        <input type="hidden" name="project_url" value="${esc(project?.project_url || "")}" data-project-url>
        <div class="form-group form-col-full">
          <label for="project-title">Project title *</label>
          <input type="text" id="project-title" name="project_title" maxlength="120" required value="${esc(project?.project_title || "")}">
        </div>
        <div class="form-group form-col-full">
          <label for="project-link">Project link (https://) *</label>
          <input type="url" id="project-link" name="project_link" maxlength="400" placeholder="https://…" value="${esc(/^https?:\/\//i.test(project?.project_url || "") ? project.project_url : "")}" data-project-link>
          <small class="form-help">Paste a link to your work, or upload a file below.</small>
        </div>
        <div class="form-group form-col-full">
          <label for="project-file">Or upload a file (optional, max 4 MB)</label>
          <input type="file" id="project-file" accept=".pdf,.docx,.xlsx,.pptx,.png,.jpg,.jpeg" data-project-file>
          <p class="form-help" data-project-upload-note role="status"></p>
        </div>
        <div class="form-group form-col-full">
          <label for="project-notes">Notes for your instructor</label>
          <textarea id="project-notes" name="notes" rows="2" maxlength="500">${esc(project?.notes || "")}</textarea>
        </div>
        <div class="form-group-btn">
          <button type="submit" class="button button-small">${submitLabel}</button>
        </div>
      </form>`;
    }
    projectBlock = `<h3 class="lms-project-title">${esc(projectSettings.title)}</h3>
      ${dueHtml}
      ${instructionsHtml}
      ${rubricHtml}
      ${statusHtml}
      ${submitForm}`;
  }

  const cert = certificateState?.certificate || null;
  const ruleChecks = (certificateState?.checks || []).filter((check) => check.required);
  const ruleNote = certificateState?.rule_note
    ? `<p class="text-muted">${esc(certificateState.rule_note)}</p>`
    : "";
  let certificateBlock;
  if (cert) {
    certificateBlock = `<p>Certificate code: <strong>${esc(cert.code)}</strong></p>
      <p><a class="button button-small" href="/verify/?code=${encodeURIComponent(cert.code)}">View certificate</a></p>`;
  } else if (!ruleChecks.length) {
    certificateBlock = '<p class="text-muted">No certificate requirements are set for this course yet.</p>';
  } else if (preview) {
    certificateBlock = `<ul class="lms-check-list">${ruleChecks
      .map((check) => `<li class="lms-check-item is-preview"><span class="lms-check-name">${esc(check.label)}</span></li>`)
      .join("")}</ul>
      <p class="text-muted">Readiness is checked on each learner's account.</p>`;
  } else {
    const items = ruleChecks
      .map((check) => `<li class="lms-check-item ${check.ok ? "is-ok" : "is-missing"}">
        <span class="lms-check-mark">${check.ok ? "Done" : "Not yet"}</span>
        <span class="lms-check-name">${esc(check.label)}</span>
        <span class="lms-check-detail">${esc(check.detail)}</span>
      </li>`)
      .join("");
    const readyNote = certificateState.eligible
      ? '<p><strong>Ready for your certificate.</strong> Staff will issue it from your record.</p>'
      : '<p class="text-muted">Not ready yet. Finish the items marked Not yet.</p>';
    certificateBlock = `<ul class="lms-check-list">${items}</ul>${readyNote}`;
  }

  const tabs = [
    ["overview", "Overview"],
    ["lessons", "Lessons"],
    ["live", "Live classes"],
    ["quizzes", "Quizzes and exams"],
    ["project", "Final project"],
    ["certificate", "Certificate"],
  ];
  const currentTab = tabs.some(([key]) => key === tab) ? tab : "overview";
  const tabLinks = tabs
    .map(([key, label]) => `<a href="${base}/?tab=${key}"${key === currentTab ? ' class="is-active" aria-current="page"' : ""}>${esc(label)}</a>`)
    .join("");

  const announcementsBlock = announcements.length
    ? `<div class="portal-section-card lms-announcements-card">
        <h2 class="portal-card-heading">Announcements</h2>
        <ul class="lms-announcements-list">${announcements
          .map((item) => `<li class="lms-announcement-item">
            <p class="lms-announcement-title"><strong>${esc(item.title)}</strong>${item.created_at ? ` <span class="text-muted small-text">· ${esc(String(item.created_at).slice(0, 10))}</span>` : ""}</p>
            <p class="lms-announcement-body">${esc(item.body)}</p>
          </li>`)
          .join("")}</ul>
      </div>`
    : "";
  const overviewPanel = `<div class="portal-section-card">
    <h2 class="portal-card-heading">Your progress</h2>
    ${summary ? `<p class="lms-course-summary">${esc(summary)}</p>` : ""}
    ${progressBlock(progress)}
    ${continueUrl && !preview ? `<p class="lms-continue-action"><a class="button button-small" href="${esc(continueUrl)}">Continue learning</a></p>` : ""}
    ${fee ? `<div class="lms-fee-line">
      <p class="text-muted">Fee status: ${esc(fee.label)}</p>
      ${!preview && Number(fee.balance || 0) > 0 ? `
      <form method="post" action="${esc(base)}/pay">
        <button type="submit" class="button button-small">Pay balance</button>
      </form>
      <p class="text-muted">Pay the full balance once. You can also pay at the centre desk or message us on WhatsApp.</p>` : ""}
    </div>` : ""}
    <p class="text-muted">${esc(deliveryLabel(delivery))}</p>
    ${group}
  </div>${announcementsBlock}`;
  const lessonsPanel = modules.length
    ? moduleCards
    : `<div class="portal-section-card"><h2 class="portal-card-heading">Lessons</h2><p class="text-muted">No lessons are published for this course yet.</p></div>`;
  const livePanel = `<div class="portal-section-card">
    <h2 class="portal-card-heading">Live classes</h2>
    ${liveBlock}
    ${allLiveLink}
  </div>`;
  const quizzesPanel = `<div class="portal-section-card">
    <h2 class="portal-card-heading">Quizzes and exams</h2>
    ${quizBlock}
  </div>`;
  const projectPanel = `<div class="portal-section-card">
    <h2 class="portal-card-heading">Final project</h2>
    ${projectBlock}
  </div>`;
  const certificatePanel = `<div class="portal-section-card">
    <h2 class="portal-card-heading">Certificate</h2>
    ${ruleNote}
    ${certificateBlock}
  </div>`;
  const panels = {
    overview: overviewPanel,
    lessons: lessonsPanel,
    live: livePanel,
    quizzes: quizzesPanel,
    project: projectPanel,
    certificate: certificatePanel,
  };

  const inner = `<section class="page-head wrap portal-hero">
  <div class="portal-head-row">
    <div>
      <span class="eyebrow">${preview ? "Course preview" : "My course"}</span>
      <h1>${esc(title)}</h1>
      <p class="section-lead">${esc(deliveryLabel(delivery))}</p>
      ${group}
    </div>
    <div class="portal-head-actions">
      <a class="button button-small button-outline" href="${esc(homeHref)}">${esc(homeLabel)}</a>
    </div>
  </div>
</section>
<section class="section">
  <div class="wrap portal-wrap">
    ${previewNote}
    ${notice ? `<p class="alert-box alert-info" role="status">${esc(notice)}</p>` : ""}
    <nav class="lms-course-tabs" aria-label="Course sections">${tabLinks}</nav>
    ${panels[currentTab]}
  </div>
</section>`;
  return layout({ title, inner, activeNav: preview ? "courses" : "courses", account });
}

const SHOW_RESULT_LABELS = {
  score: "Score shown after submit",
  score_and_answers: "Score and answers shown after submit",
  none: "Result not shown",
};

function quizKindText(kind) {
  return kind === "exam" ? "Exam" : "Practice quiz";
}

function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Quiz or exam start page: instructions, attempts and the start form. */
export function renderQuizLandingPage({
  slug,
  courseTitle,
  quiz,
  questionCount = 0,
  locked = false,
  preview = false,
  basePath = null,
  notice = "",
  errorText = "",
  state = {},
  account = null,
}) {
  const base = basePath || `/portal/courses/${encodeURIComponent(slug)}`;
  const quizUrl = `${base}/quizzes/${quiz.id}/`;
  const backUrl = `${base}/?tab=quizzes`;
  const kindText = quizKindText(quiz.kind);
  const instructions = quiz.instructions
    ? `<div class="lms-project-instructions">${renderLessonBody(quiz.instructions, quiz.instructions_format)}</div>`
    : "";
  const inProgressId = state.in_progress_id || null;
  const latestId = state.latest_submitted_id || null;
  const best = state.best_percent;
  const attemptsLine =
    quiz.kind === "exam"
      ? `${Number(state.attempts_used || 0)} of ${Number(state.attempts_allowed || quiz.max_attempts || 2)} used. Attempts left: ${Number(state.attempts_left || 0)}.`
      : "Unlimited attempts.";
  const tags = [];
  if (quiz.kind === "exam" && state.passed) tags.push('<span class="lms-pill lms-pill-done">Passed</span>');
  if (best != null && quiz.show_result !== "none") tags.push(`<span class="lms-pill">Best score: ${Number(best)}%</span>`);

  let actionBlock = "";
  if (locked) {
    actionBlock = `<div class="alert-box alert-info" role="status">Finish the lessons in this module first, then come back to this ${quiz.kind === "exam" ? "exam" : "quiz"}.</div>`;
  } else if (preview) {
    actionBlock = '<p class="text-muted">Preview: learners start the attempt from this page.</p>';
  } else if (inProgressId) {
    actionBlock = `<div class="alert-box alert-info" role="status">
        <p>You have an attempt in progress.</p>
        <p><a class="button button-small" href="${quizUrl}attempt/${inProgressId}/">Continue attempt</a></p>
        ${state.in_progress_expired ? '<p>Time ran out. Open the attempt to submit your saved answers.</p>' : ""}
      </div>`;
  } else if (quiz.kind === "exam" && Number(state.attempts_left || 0) <= 0) {
    actionBlock = `<div class="alert-box alert-info" role="status">
        <p>No attempts left. Ask your instructor for an extra attempt.</p>
      </div>`;
  } else if (questionCount < 1) {
    actionBlock = '<p class="text-muted">This quiz has no questions yet.</p>';
  } else {
    const label =
      Number(state.attempts_used || 0) > 0
        ? quiz.kind === "exam"
          ? "Start new attempt"
          : "Retake quiz"
        : quiz.kind === "exam"
          ? "Start exam"
          : "Start quiz";
    actionBlock = `<form method="post" action="${quizUrl}" class="lms-quiz-start-form">
      <input type="hidden" name="action" value="start">
      <button type="submit" class="button">${label}</button>
      <p class="form-help">${quiz.kind === "exam" ? "The timer starts when you begin. Check the time limit below." : "Your score is saved when you submit."}</p>
    </form>`;
  }

  const lastResult =
    latestId && !inProgressId && !preview
      ? `<p><a class="text-link" href="${quizUrl}attempt/${latestId}/">View last result</a></p>`
      : "";
  const inner = `<section class="page-head wrap portal-hero">
  <div class="portal-head-row">
    <div>
      <span class="eyebrow">${preview ? "Preview · " : ""}${esc(courseTitle)} · ${esc(kindText)}</span>
      <h1>${esc(quiz.title)}</h1>
      <p class="section-lead">${esc(kindText)}${quiz.module_title ? ` · ${esc(quiz.module_title)}` : ""}</p>
    </div>
    <div class="portal-head-actions">
      <a class="button button-small button-outline" href="${esc(backUrl)}">Back to course</a>
    </div>
  </div>
</section>
<section class="section">
  <div class="wrap portal-wrap">
    ${notice ? `<p class="alert-box alert-info" role="status">${esc(notice)}</p>` : ""}
    ${errorText ? `<p class="alert-box alert-error" role="alert">${esc(errorText)}</p>` : ""}
    <div class="portal-section-card">
      <h2 class="portal-card-heading">About this ${quiz.kind === "exam" ? "exam" : "quiz"}</h2>
      ${tags.length ? `<p class="lms-quiz-tags">${tags.join(" ")}</p>` : ""}
      ${instructions}
      <dl class="lms-profile-list">
        <div><dt>Questions</dt><dd>${Number(questionCount)}</dd></div>
        <div><dt>Pass mark</dt><dd>${Number(quiz.pass_percent || 60)}%</dd></div>
        <div><dt>Attempts</dt><dd>${esc(attemptsLine)}</dd></div>
        <div><dt>Time limit</dt><dd>${quiz.time_limit_minutes ? `${Number(quiz.time_limit_minutes)} minutes` : "No time limit"}</dd></div>
        <div><dt>Results</dt><dd>${esc(SHOW_RESULT_LABELS[quiz.show_result] || SHOW_RESULT_LABELS.score)}</dd></div>
      </dl>
    </div>
    <div class="portal-section-card">
      ${actionBlock}
      ${lastResult}
      <p class="lms-back"><a class="text-link" href="${esc(backUrl)}">Back to course quizzes</a></p>
    </div>
  </div>
</section>`;
  return layout({ title: quiz.title, inner, activeNav: "courses", account });
}

/** One question per page. No answer key is sent to the browser. */
export function renderQuizQuestionPage({
  slug,
  courseTitle,
  quiz,
  attempt,
  question,
  index = 0,
  total = 1,
  selected = null,
  timeLeftSeconds = null,
  basePath = null,
  errorText = "",
  account = null,
}) {
  const base = basePath || `/portal/courses/${encodeURIComponent(slug)}`;
  const action = `${base}/quizzes/${quiz.id}/attempt/${attempt.id}/`;
  const quizUrl = `${base}/quizzes/${quiz.id}/`;
  const kindText = quizKindText(quiz.kind);
  const isLast = Number(index) >= Number(total) - 1;
  const isMulti = question.kind === "multi";
  const selectedSet = isMulti
    ? new Set(Array.isArray(selected) ? selected.map(Number) : [])
    : null;
  const options = (question.options || [])
    .map(
      (option, optionIndex) => `<label class="lms-quiz-option" for="quiz-choice-${optionIndex}">
        <input type="${isMulti ? "checkbox" : "radio"}" id="quiz-choice-${optionIndex}" name="choice" value="${optionIndex}"${isMulti ? (selectedSet.has(optionIndex) ? " checked" : "") : (Number(selected) === optionIndex ? " checked" : "")}>
        <span>${esc(option)}</span>
      </label>`,
    )
    .join("");
  const timer =
    timeLeftSeconds != null
      ? `<p class="lms-quiz-timer" data-quiz-timer data-seconds="${Number(timeLeftSeconds)}" role="timer">Time left: <span data-quiz-timer-text>${esc(formatClock(timeLeftSeconds))}</span></p>
        <p class="form-help">The timer is checked by the server. When time runs out, your saved answers are submitted.</p>`
      : "";
  const prevButton =
    Number(index) > 0
      ? '<button type="submit" name="go" value="prev" class="button button-small button-outline">Previous</button>'
      : "";
  const nextButton = !isLast
    ? '<button type="submit" name="go" value="next" class="button button-small">Next</button>'
    : "";
  const submitButton = `<button type="submit" name="go" value="submit" class="button button-small${isLast ? "" : " button-outline"}">Submit attempt</button>`;
  const inner = `<section class="page-head wrap portal-hero">
  <div class="portal-head-row">
    <div>
      <span class="eyebrow">${esc(courseTitle)} · ${esc(kindText)}</span>
      <h1>${esc(quiz.title)}</h1>
      <p class="section-lead">Question ${Number(index) + 1} of ${Number(total)}</p>
    </div>
    <div class="portal-head-actions">
      <a class="button button-small button-outline" href="${esc(quizUrl)}">Back to ${quiz.kind === "exam" ? "exam" : "quiz"}</a>
    </div>
  </div>
</section>
<section class="section">
  <div class="wrap portal-wrap">
    ${errorText ? `<p class="alert-box alert-error" role="alert">${esc(errorText)}</p>` : ""}
    ${timer}
    <div class="portal-section-card lms-quiz-card">
      <form method="post" action="${esc(action)}" class="lms-quiz-form">
        <input type="hidden" name="question_id" value="${Number(question.id)}">
        <input type="hidden" name="index" value="${Number(index)}">
        <fieldset class="lms-quiz-fieldset">
          <legend class="lms-quiz-prompt">${esc(question.prompt)}</legend>
          <div class="lms-quiz-options">${options}</div>
        </fieldset>
        <p class="form-help">${isMulti ? "Choose all answers that apply. You can skip a question and come back with Previous." : "Choose one answer. You can skip a question and come back with Previous."}</p>
        <div class="lms-quiz-nav">
          ${prevButton}
          ${nextButton}
          ${submitButton}
        </div>
      </form>
    </div>
  </div>
</section>`;
  return layout({ title: `${quiz.title} · Question ${Number(index) + 1}`, inner, activeNav: "courses", account });
}

/** Result page after submit. Answers only show when show_result allows them. */
export function renderQuizResultPage({
  slug,
  courseTitle,
  quiz,
  attempt,
  result,
  canRetry = false,
  nextTarget = null,
  basePath = null,
  account = null,
}) {
  const base = basePath || `/portal/courses/${encodeURIComponent(slug)}`;
  const quizUrl = `${base}/quizzes/${quiz.id}/`;
  const backUrl = `${base}/?tab=quizzes`;
  const kindText = quizKindText(quiz.kind);
  const scoreBlock = result.showScore
    ? `<div class="lms-quiz-score">
        <p class="lms-quiz-score-value">${Number(result.scorePercent)}%</p>
        <p class="text-muted">${Number(result.scorePoints)} of ${Number(result.totalPoints)} points</p>
        ${quiz.kind === "exam" ? `<p><span class="lms-pill ${result.passed ? "lms-pill-done" : ""}">${result.passed ? "Passed" : "Not passed"}</span> Pass mark: ${Number(result.passPercent)}%</p>` : '<p class="text-muted">Practice quiz. This does not block your certificate.</p>'}
      </div>`
    : '<p class="text-muted" role="status">Your attempt was submitted.</p>';
  const review = result.showAnswers && result.review.length
    ? `<h2 class="portal-card-heading">Your answers</h2>
      <ol class="lms-quiz-review">${result.review
        .map((item, i) => {
          const formatAnswer = (val) => {
            if (Array.isArray(val)) {
              return val.length ? val.map((idx) => item.options[idx]).filter((v) => v !== undefined).join(", ") : "Not answered";
            }
            return val == null ? "Not answered" : item.options[val] ?? "Not answered";
          };
          const yourAnswer = formatAnswer(item.response);
          const correctAnswer = formatAnswer(item.correct);
          return `<li class="lms-quiz-review-item">
            <p><strong>${Number(i) + 1}. ${esc(item.prompt)}</strong></p>
            <p>Your answer: ${esc(yourAnswer)}</p>
            <p>Correct answer: ${esc(correctAnswer)}</p>
            <p><span class="lms-pill ${item.is_correct ? "lms-pill-done" : ""}">${item.is_correct ? "Correct" : "Wrong"}</span> ${Number(item.awarded)} of ${Number(item.points)} point${Number(item.points) === 1 ? "" : "s"}</p>
          </li>`;
        })
        .join("")}</ol>`
    : result.showAnswers
      ? '<p class="text-muted">No questions to review.</p>'
      : "";
  const retry = canRetry
    ? `<p><a class="button button-small" href="${quizUrl}">${quiz.kind === "exam" ? "Start new attempt" : "Retake quiz"}</a></p>`
    : "";
  const nextLabel = nextTarget
    ? nextTarget.kind === "exam"
      ? "Next exam"
      : nextTarget.kind === "quiz"
        ? "Next quiz"
        : "Next lesson"
    : "";
  const nextBlock = nextTarget
    ? `<p class="lms-quiz-next"><a class="button button-small lms-nav-btn lms-nav-next" href="${esc(nextTarget.url)}"><span class="lms-nav-dir">${esc(nextLabel)}</span><span class="lms-nav-title">${esc(nextTarget.title)}</span></a></p>`
    : "";
  const inner = `<section class="page-head wrap portal-hero">
  <div class="portal-head-row">
    <div>
      <span class="eyebrow">${esc(courseTitle)} · ${esc(kindText)}</span>
      <h1>${esc(quiz.title)}</h1>
      <p class="section-lead">Attempt result</p>
    </div>
    <div class="portal-head-actions">
      <a class="button button-small button-outline" href="${esc(backUrl)}">Back to course</a>
    </div>
  </div>
</section>
<section class="section">
  <div class="wrap portal-wrap">
    <div class="portal-section-card">
      <h2 class="portal-card-heading">Result</h2>
      ${scoreBlock}
      ${nextBlock}
      ${retry}
    </div>
    ${review ? `<div class="portal-section-card">${review}</div>` : ""}
    <p class="lms-back"><a class="text-link" href="${esc(backUrl)}">Back to course quizzes</a></p>
  </div>
</section>`;
  return layout({ title: `${quiz.title} · Result`, inner, activeNav: "courses", account });
}

/** Course outline for the lesson player sidebar: modules, lessons and states. */
export function renderCourseOutline({ base = "", modules = [], states = new Map(), currentId = null, progress = null, courseTitle = "", courseUrl = "", quizzes = [] }) {
  const quizRow = (quiz) => {
    const kindText = quiz.kind === "exam" ? "Exam" : "Quiz";
    const title = `<span class="lms-outline-title">${esc(quiz.title)}</span><span class="lms-outline-meta">${esc(kindText)}</span>`;
    if (quiz.locked) {
      return `<li class="lms-outline-item is-locked" data-quiz-id="${Number(quiz.id)}"><span class="lms-outline-row">${title}<span class="lms-outline-state">Locked</span></span></li>`;
    }
    const label = quiz.passed
      ? "Passed"
      : quiz.in_progress_id
        ? "In progress"
        : Number(quiz.attempts_used || 0) > 0
          ? "Not passed"
          : "Not started";
    const classes = ["lms-outline-item", "is-quiz"];
    if (quiz.passed) classes.push("is-done");
    return `<li class="${classes.join(" ")}" data-quiz-id="${Number(quiz.id)}"><a href="${base}/quizzes/${Number(quiz.id)}/">${title}<span class="lms-outline-state">${label}</span></a></li>`;
  };
  const modulesHtml = modules.length
    ? modules
        .map((module) => {
          const lessonRows = module.lessons
            .map((lesson) => {
              const state = states.get(lesson.id) || { locked: false, complete: false };
              const meta = `${kindLabel(lesson.kind)}${lesson.duration_minutes ? `, ${Number(lesson.duration_minutes)} min` : ""}`;
              const title = `<span class="lms-outline-title">${esc(lesson.title)}</span><span class="lms-outline-meta">${esc(meta)}</span>`;
              if (state.locked) {
                return `<li class="lms-outline-item is-locked" data-lesson-id="${lesson.id}"><span class="lms-outline-row">${title}<span class="lms-outline-state">Locked</span></span></li>`;
              }
              const isCurrent = Number(lesson.id) === Number(currentId);
              const classes = ["lms-outline-item"];
              if (isCurrent) classes.push("is-current");
              if (state.complete) classes.push("is-done");
              const stateLabel = state.complete ? "Done" : isCurrent ? "Current" : "";
              const pill = stateLabel ? `<span class="lms-outline-state">${stateLabel}</span>` : "";
              return `<li class="${classes.join(" ")}" data-lesson-id="${lesson.id}"><a href="${base}/lessons/${lesson.id}/"${isCurrent ? ' aria-current="page"' : ""}>${title}${pill}</a></li>`;
            })
            .join("");
          const quizRows = quizzes
            .filter((quiz) => quiz.module_id != null && Number(quiz.module_id) === Number(module.id))
            .map(quizRow)
            .join("");
          const rows = lessonRows || quizRows ? `${lessonRows}${quizRows}` : '<li class="lms-outline-empty">No lessons in this module yet.</li>';
          const count = `${module.lessons.length} lesson${module.lessons.length === 1 ? "" : "s"}`;
          const hasCurrent = module.lessons.some((lesson) => Number(lesson.id) === Number(currentId));
          const allDone =
            module.lessons.length > 0 &&
            module.lessons.every((lesson) => (states.get(lesson.id) || {}).complete);
          const openAttr = hasCurrent || !allDone || !currentId ? " open" : "";
          const moduleStatus = allDone ? "Done" : hasCurrent ? "Current" : "";
          const moduleClasses = ["lms-outline-details"];
          if (hasCurrent) moduleClasses.push("is-current");
          if (allDone) moduleClasses.push("is-done");
          return `<li class="lms-outline-module"><details class="${moduleClasses.join(" ")}"${openAttr} data-outline-module>
            <summary class="lms-outline-module-head">
              <span class="lms-outline-module-title">${esc(module.title)}</span>
              <span class="lms-outline-count">${count}${moduleStatus ? ` · ${moduleStatus}` : ""}</span>
            </summary>
            <ol class="lms-outline-list" aria-label="${esc(module.title)}">${rows}</ol>
          </details></li>`;
        })
        .join("")
    : '<li class="lms-outline-empty">No lessons are published for this course yet.</li>';
  return `<div class="lms-outline-head">
  ${courseTitle ? `<a class="lms-outline-course" href="${courseUrl}">${esc(courseTitle)}</a>` : ""}
  ${progress ? progressBlock(progress) : ""}
  <div class="lms-outline-search" data-outline-search hidden>
    <label class="sr-only" for="lms-outline-search-input">Search lessons</label>
    <input type="search" id="lms-outline-search-input" placeholder="Search lessons" autocomplete="off" data-outline-search-input>
    <p class="lms-outline-search-status" role="status" aria-live="polite" data-outline-search-status></p>
  </div>
</div>
<nav class="lms-outline-nav" aria-label="Lessons">
  <ol class="lms-outline-modules">${modulesHtml}</ol>
</nav>`;
}

/** One lesson page with course outline, body, resource, mark done form and Previous/Next. */
export function renderLessonPage({
  slug,
  courseTitle,
  moduleTitle,
  lesson,
  progress,
  isDone,
  locked = false,
  unlockNote = "",
  prev = null,
  nextTarget = null,
  modules = [],
  states = new Map(),
  quizzes = [],
  position = null,
  note = "",
  basePath = null,
  preview = false,
  notice = "",
  account = null,
}) {
  const base = basePath || `/portal/courses/${encodeURIComponent(slug)}`;
  const courseUrl = `${base}/`;
  const lessonUrl = `${base}/lessons/${lesson.id}/`;
  const activityUrl = !preview && !locked ? `${lessonUrl}activity` : "";
  const outline = renderCourseOutline({
    base,
    modules,
    states,
    currentId: lesson.id,
    progress,
    courseTitle,
    courseUrl,
    quizzes,
  });
  const rootHref = preview ? `/staff/?tab=courses&course=${encodeURIComponent(slug)}` : "/portal/courses/";
  const rootLabel = preview ? "Builder" : "My courses";
  const breadcrumb = `<nav class="lms-breadcrumb" aria-label="Breadcrumb">
    <a href="${rootHref}">${esc(rootLabel)}</a><span aria-hidden="true">/</span><a href="${courseUrl}">${esc(courseTitle)}</a>${moduleTitle ? `<span aria-hidden="true">/</span><span>${esc(moduleTitle)}</span>` : ""}
  </nav>`;
  const positionLine =
    position && Number(position.total) > 0
      ? `<p class="lms-lesson-position">Lesson ${Number(position.number)} of ${Number(position.total)}</p>`
      : "";
  const session =
    lesson.kind === "live"
      ? sessionBlock(
          {
            id: lesson.session_id,
            status: lesson.session_status,
            cancelled_at: lesson.session_cancelled_at,
            scheduled_at: lesson.session_scheduled_at,
            scheduled_end_at: lesson.session_scheduled_end_at,
          },
          {
            roomUrl: `/portal/courses/${encodeURIComponent(slug)}/live/${Number(lesson.session_id)}/`,
            calendarUrl: `/api/webinar/calendar.ics?id=${Number(lesson.session_id)}&class=1&slug=${encodeURIComponent(slug)}`,
            preview,
          },
        )
      : "";
  const renderedBody = renderLessonBody(lesson.body, lesson.body_format);
  const lessonContent = lessonHeadingIndex(renderedBody);
  const bodyHtml = lessonContent.bodyHtml;
  const tocHtml = lessonContent.headings.length >= 2
    ? `<details class="lms-lesson-toc" data-lms-lesson-toc>
      <summary>On this page</summary>
      <nav aria-label="Lesson sections">
        ${lessonContent.headings.map((heading) =>
          `<a class="${heading.tag === "h3" ? "lms-toc-h3" : "lms-toc-h2"}" href="#${esc(heading.id)}">${esc(heading.title)}</a>`
        ).join("")}
      </nav>
    </details>`
    : "";
  const resource = resourceBlock(lesson);
  const meta = `${kindLabel(lesson.kind)}${lesson.duration_minutes ? `, ${Number(lesson.duration_minutes)} min` : ""}`;

  let mainBlock = "";
  if (locked) {
    mainBlock = `<div class="portal-section-card lms-lesson-card lms-lesson-card-locked">
      <h2 class="portal-card-heading">This lesson is locked</h2>
      <p>${esc(unlockNote || "Finish the earlier lessons first, then come back to this one.")}</p>
      <p><a class="button button-small" href="${courseUrl}">Back to course</a></p>
    </div>`;
  } else {
    // Live lessons count as done after the class ends, so they have no tick box.
    let completion = "";
    let formClass = "lms-lesson-actions";
    if (preview) {
      completion = '<p class="lms-save-note">Preview: learners can mark this lesson done here.</p>';
    } else if (lesson.kind === "live") {
      completion = '<p class="lms-save-note">Live classes count as done after the class ends.</p>';
    } else {
      completion = `<form method="post" action="${lessonUrl}progress" class="lms-progress-form" data-lms-progress-form data-next-url="${nextTarget ? esc(nextTarget.url) : courseUrl}">
      <input type="hidden" name="done" value="${isDone ? "0" : "1"}">
      <button type="submit" class="button${isDone ? " button-outline" : ""}" data-lms-progress-btn>${isDone ? "Mark not done" : "Mark done"}</button>
      </form>
      <p class="lms-save-note" data-lms-save-note role="status" aria-live="polite"></p>`;
      formClass = "lms-lesson-completion lms-lesson-completion-with-status";
    }
    const prevLink = prev
      ? `<a class="button button-small button-outline lms-nav-btn" href="${base}/lessons/${prev.id}/" aria-label="Previous: ${esc(prev.title)}"><span class="lms-nav-icon" aria-hidden="true">&#8592;</span><span class="lms-nav-dir">Previous</span><span class="lms-nav-title">${esc(prev.title)}</span></a>`
      : '<span class="lms-nav-spacer" aria-hidden="true"></span>';
    const nextLink = nextTarget
      ? `<a class="button button-small lms-nav-btn lms-nav-next" data-lms-next-link href="${esc(nextTarget.url)}" aria-label="Next: ${esc(nextTarget.title)}"><span class="lms-nav-icon" aria-hidden="true">&#8594;</span><span class="lms-nav-dir">Next</span><span class="lms-nav-title">${esc(nextTarget.title)}</span></a>`
      : `<a class="button button-small button-outline lms-nav-btn lms-nav-next" data-lms-next-link href="${courseUrl}" aria-label="Back to course"><span class="lms-nav-icon" aria-hidden="true">&#8594;</span><span class="lms-nav-dir">Back</span><span class="lms-nav-title">Course</span></a>`;
    mainBlock = `<div class="portal-section-card lms-lesson-card" data-lms-lesson="${lesson.id}">
      <div class="lms-reading-progress" data-lms-reading-progress>
        <span data-lms-reading-label>0% read</span>
        <progress max="100" value="0" aria-label="Lesson reading progress" data-lms-reading-bar>0%</progress>
      </div>
      ${tocHtml}
      ${bodyHtml ? `<div class="lms-body" data-lms-body>${bodyHtml}</div>` : '<p class="text-muted">This lesson has no reading text. Use the resource below.</p>'}
      ${resource}
      ${session}
      <div class="lms-lesson-action-dock" data-lms-action-dock>
        <nav class="lms-lesson-nav" aria-label="Lesson navigation">
          ${prevLink}
          <div class="${formClass}">${completion}</div>
          ${nextLink}
        </nav>
      </div>
    </div>`;
  }

  let notesBlock = "";
  if (!locked && !preview) {
    notesBlock = `<div class="portal-section-card lms-notes-card lms-notes-fallback" data-lms-notes data-lms-notes-fallback>
      <h2 class="portal-card-heading">My notes</h2>
      <p class="text-muted">Only you can see this note.</p>
      <form method="post" action="${lessonUrl}note" class="lms-notes-form">
        <div class="form-group">
          <label for="lms-note-fallback">Note for this lesson</label>
          <textarea id="lms-note-fallback" name="note" rows="4" maxlength="2000">${esc(note)}</textarea>
          <small class="form-help">Up to 2000 characters. Clear the box and save to remove the note.</small>
        </div>
        <button type="submit" class="button button-small button-outline">Save note</button>
      </form>
    </div>
    <button type="button" class="lms-notes-trigger button button-small button-outline" data-notes-menu aria-controls="lms-notes-drawer" aria-expanded="false" hidden>
      Notes
    </button>
    <div class="lms-notes-drawer-backdrop" data-notes-close hidden></div>
    <aside class="lms-notes-drawer" id="lms-notes-drawer" role="dialog" aria-modal="true" aria-labelledby="lms-notes-drawer-title" hidden>
      <div class="lms-notes-drawer-head">
        <div>
          <p class="lms-notes-drawer-kicker">Private study note</p>
          <h2 id="lms-notes-drawer-title">My notes</h2>
        </div>
        <button type="button" class="lms-notes-close" data-notes-close aria-label="Close notes">&#215;</button>
      </div>
      <p class="text-muted">Only you can see this note.</p>
      <form method="post" action="${lessonUrl}note" class="lms-notes-form" data-lms-notes-form>
        <div class="form-group">
          <label for="lms-note">Note for this lesson</label>
          <textarea id="lms-note" name="note" rows="12" maxlength="2000" data-lms-notes-input>${esc(note)}</textarea>
          <small class="form-help"><span data-lms-notes-count>${note.length}/2000</span>. Clear the box and save to remove the note.</small>
        </div>
        <div class="lms-notes-drawer-actions">
          <button type="submit" class="button button-small">Save note</button>
          <p class="lms-save-note" data-lms-notes-status role="status" aria-live="polite"></p>
        </div>
      </form>
    </aside>`;
  } else if (preview) {
    notesBlock = `<div class="portal-section-card lms-notes-card">
      <h2 class="portal-card-heading">My notes</h2>
      <p class="text-muted">Preview: each learner can write a private note here.</p>
    </div>`;
  }

  const inner = `<section class="page-head wrap portal-hero lms-lesson-hero">
  ${breadcrumb}
  <div class="portal-head-row">
    <div>
      <span class="eyebrow">${preview ? "Preview · " : ""}${esc(courseTitle)}${moduleTitle ? ` · ${esc(moduleTitle)}` : ""}</span>
      <h1>${esc(lesson.title)}</h1>
      <div class="lms-lesson-header-meta">
        <span>${esc(meta)}</span>
        ${positionLine}
      </div>
    </div>
  </div>
</section>
<section class="section">
  <div class="wrap portal-wrap">
    ${notice ? `<p class="alert-box alert-info" role="status">${esc(notice)}</p>` : ""}
    ${mainBlock}
    ${notesBlock}
  </div>
</section>`;

  return layout({
    title: `${lesson.title} | ${courseTitle}`,
    inner,
    withPlayerScript: true,
    activeNav: preview ? "courses" : "courses",
    account,
    shell: "player",
    outline,
    activityUrl,
  });
}
