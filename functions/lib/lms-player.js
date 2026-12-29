// Server-rendered HTML for the learner course player (Phase 3.3).
// Every value from the database or URL is escaped. No inline script or style,
// so the page works under the strict portal Content-Security-Policy.

import { CSS, HEADER, FOOTER, MAIN, LMS_JS, LIVE_JS, ACCOUNT_JS } from "../generated/lms-shell.mjs";
import { deliveryLabel, kindLabel, sessionView } from "./lms.js";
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

const ACCOUNT_NAV = [
  { key: "home", label: "Home", href: "/portal/" },
  { key: "courses", label: "My courses", href: "/portal/courses/" },
  { key: "live", label: "Live classes", href: "/portal/live/" },
  { key: "quizzes", label: "Quizzes and exams", href: "/portal/quizzes/" },
  { key: "certificates", label: "Certificates", href: "/portal/certificates/" },
  { key: "profile", label: "Profile", href: "/portal/profile/" },
];

function accountSidebar(activeNav) {
  const links = ACCOUNT_NAV.map((item) => {
    const current = item.key === activeNav ? ' aria-current="page" class="is-active"' : "";
    return `<a${current} href="${item.href}">${esc(item.label)}</a>`;
  }).join("");
  return `<aside class="lms-sidebar" id="lms-sidebar" aria-label="Account menu">
  <p class="lms-sidebar-title">My learning</p>
  <nav class="lms-sidebar-nav" aria-label="Account pages">${links}</nav>
  <div class="lms-sidebar-foot">
    <a class="lms-sidebar-site" href="/">Main website</a>
    <form method="post" action="/portal/logout">
      <button type="submit" class="lms-sidebar-signout">Sign out</button>
    </form>
  </div>
</aside>
<div class="lms-sidebar-backdrop" data-account-close hidden></div>`;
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
}) {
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
${extraHead}
</head>
<body class="lms-account-body" data-lms-account>
<a class="skip-link" href="#main">Skip to main content</a>
<header class="lms-topbar">
  <a class="lms-topbar-brand" href="/portal/" aria-label="OCATECH learning home">
    <img src="/assets/img/logo-192.webp" alt="" width="34" height="35">
    <span><strong>OCA<span>TECH</span></strong><small>Learning</small></span>
  </a>
  <button type="button" class="lms-menu-btn" aria-expanded="false" aria-controls="lms-sidebar" data-account-menu>Menu</button>
  <a class="lms-topbar-site" href="/">Main website</a>
</header>
<div class="lms-account-shell">
${accountSidebar(activeNav)}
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
 * Lesson body: plain paragraphs and simple hyphen lists only. Raw HTML and
 * script tags show as text.
 */
export function renderLessonBody(body) {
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

function resourceBlock(lesson) {
  if (lesson.kind === "link" || lesson.kind === "video") {
    const href = safeHttpUrl(lesson.resource_url);
    if (!href) return "";
    const label = lesson.kind === "video" ? "Open video" : "Open resource";
    return `<p class="lms-resource"><a class="button button-small button-outline" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}<span class="sr-only"> (opens in a new tab)</span></a></p>`;
  }
  if (lesson.kind === "file") {
    const href = fileHref(lesson.resource_url);
    if (!href) return "";
    const external = /^https?:\/\//i.test(href);
    return `<p class="lms-resource"><a class="button button-small button-outline" href="${esc(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ""}>Open file${external ? '<span class="sr-only"> (opens in a new tab)</span>' : ""}</a></p>`;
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
export function renderMessagePage({ heading, text, courseTitle = "", courseSlug = "" }) {
  const courseLink =
    courseTitle && courseSlug
      ? `<p><a class="button button-small button-outline" href="/courses/${esc(courseSlug)}/">See the course page</a></p>`
      : "";
  const inner = `<section class="page-head wrap portal-hero">
  <div class="portal-head-row">
    <div>
      <span class="eyebrow">My courses</span>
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
  return layout({ title: heading, inner });
}

/** Course overview page: progress, modules, lessons, live classes, project, certificate. */
export function renderCoursePage({ slug, title, summary = "", delivery, enrolment, modules, progress, states, liveClasses = [], fee = null, certificateState = null, basePath = null, preview = false, notice = "", tab = "overview", continueUrl = null }) {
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
                      <span class="lms-lock-note">Finish the earlier lessons first.</span>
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
      ? `<div class="lms-project-instructions">${renderLessonBody(projectSettings.instructions)}</div>`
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
    ["project", "Final project"],
    ["certificate", "Certificate"],
  ];
  const currentTab = tabs.some(([key]) => key === tab) ? tab : "overview";
  const tabLinks = tabs
    .map(([key, label]) => `<a href="${base}/?tab=${key}"${key === currentTab ? ' class="is-active" aria-current="page"' : ""}>${esc(label)}</a>`)
    .join("");

  const overviewPanel = `<div class="portal-section-card">
    <h2 class="portal-card-heading">Your progress</h2>
    ${summary ? `<p class="lms-course-summary">${esc(summary)}</p>` : ""}
    ${progressBlock(progress)}
    ${continueUrl && !preview ? `<p><a class="button button-small" href="${esc(continueUrl)}">Continue learning</a></p>` : ""}
    ${fee && certificateState?.rule?.require_fees ? `<p class="text-muted">Fee status: ${esc(fee.label)}</p>` : ""}
    <p class="text-muted">${esc(deliveryLabel(delivery))}</p>
    ${group}
  </div>`;
  const lessonsPanel = modules.length
    ? moduleCards
    : `<div class="portal-section-card"><h2 class="portal-card-heading">Lessons</h2><p class="text-muted">No lessons are published for this course yet.</p></div>`;
  const livePanel = `<div class="portal-section-card">
    <h2 class="portal-card-heading">Live classes</h2>
    ${liveBlock}
    ${allLiveLink}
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
  return layout({ title, inner, activeNav: preview ? "courses" : "courses" });
}

/** One lesson page with body, resource, mark done form and Previous/Next. */
export function renderLessonPage({
  slug,
  courseTitle,
  moduleTitle,
  lesson,
  progress,
  isDone,
  locked = false,
  prev = null,
  next = null,
  basePath = null,
  preview = false,
}) {
  const base = basePath || `/portal/courses/${encodeURIComponent(slug)}`;
  const courseUrl = `${base}/`;
  const lessonUrl = `${base}/lessons/${lesson.id}/`;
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
  const bodyHtml = renderLessonBody(lesson.body);
  const resource = resourceBlock(lesson);
  const meta = `${kindLabel(lesson.kind)}${lesson.duration_minutes ? `, ${Number(lesson.duration_minutes)} min` : ""}`;

  let mainBlock = "";
  if (locked) {
    mainBlock = `<div class="portal-section-card">
      <h2 class="portal-card-heading">This lesson is locked</h2>
      <p>Finish the earlier lessons first, then come back to this one.</p>
      <p><a class="button button-small" href="${courseUrl}">Back to course</a></p>
    </div>`;
  } else {
    // Live lessons count as done after the class ends, so they have no tick box.
    let form = "";
    if (preview) {
      form = '<p class="lms-save-note">Preview: learners can mark this lesson done here.</p>';
    } else if (lesson.kind === "live") {
      form = '<p class="lms-save-note">Live classes count as done after the class ends.</p>';
    } else {
      form = `<form method="post" action="${lessonUrl}progress" class="lms-progress-form" data-lms-progress-form data-next-url="${next ? `${base}/lessons/${next.id}/` : courseUrl}">
      <input type="hidden" name="done" value="${isDone ? "0" : "1"}">
      <button type="submit" class="button button-small${isDone ? " button-outline" : ""}" data-lms-progress-btn>${isDone ? "Mark not done" : "Mark done"}</button>
    </form>`;
    }
    const prevLink = prev
      ? `<a class="button button-small button-outline" href="${base}/lessons/${prev.id}/">Previous</a>`
      : '<span class="lms-nav-spacer"></span>';
    const nextLink = next
      ? `<a class="button button-small" href="${base}/lessons/${next.id}/">Next</a>`
      : `<a class="button button-small button-outline" href="${courseUrl}">Back to course</a>`;
    mainBlock = `<div class="portal-section-card lms-lesson-card" data-lms-lesson="${lesson.id}">
      ${bodyHtml ? `<div class="lms-body">${bodyHtml}</div>` : '<p class="text-muted">This lesson has no reading text. Use the resource below.</p>'}
      ${resource}
      ${session}
      <div class="lms-lesson-actions">
        ${form}
        <p class="lms-save-note" data-lms-save-note role="status" aria-live="polite"></p>
      </div>
      <nav class="lms-lesson-nav" aria-label="Lesson navigation">
        ${prevLink}
        ${nextLink}
      </nav>
      <p class="lms-back"><a class="text-link" href="${courseUrl}">Back to ${esc(courseTitle)}</a></p>
    </div>`;
  }

  const inner = `<section class="page-head wrap portal-hero">
  <div class="portal-head-row">
    <div>
      <span class="eyebrow">${preview ? "Preview · " : ""}${esc(courseTitle)}${moduleTitle ? ` · ${esc(moduleTitle)}` : ""}</span>
      <h1>${esc(lesson.title)}</h1>
      <p class="section-lead">${esc(meta)}</p>
    </div>
    <div class="portal-head-actions">
      <a class="button button-small button-outline" href="${courseUrl}">Back to course</a>
    </div>
  </div>
</section>
<section class="section">
  <div class="wrap portal-wrap">
    <div class="portal-section-card">
      <h2 class="portal-card-heading">Your progress</h2>
      ${progressBlock(progress)}
    </div>
    ${mainBlock}
  </div>
</section>`;

  return layout({
    title: `${lesson.title} | ${courseTitle}`,
    inner,
    withPlayerScript: !locked && !preview,
    activeNav: preview ? "courses" : "courses",
  });
}
