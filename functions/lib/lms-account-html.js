// Modern learner account pages (Phase 3.6b): Home, My courses, Quizzes,
// Certificates and Profile. Server-rendered with the shared LMS sidebar shell.

import { esc, layout } from "./lms-player.js";
import { deliveryLabel } from "./lms.js";

const NOTICES = {
  details: "Profile details saved.",
  password: "Password updated. Other devices have been signed out.",
  email_sent: "We sent a 6-digit code to your new email address.",
  email: "Email address updated. Other devices have been signed out.",
};

const ERRORS = {
  name: "Enter your full name (2 to 80 characters).",
  phone: "Enter a valid Nigerian phone number, for example 08012345678.",
  phone_taken: "That phone number is already used on another account.",
  current_password: "Enter your current password.",
  current_password_wrong: "Your current password is incorrect.",
  password_mismatch: "The two new passwords do not match.",
  password_weak: "Use at least 8 characters with uppercase, lowercase, a number, and a symbol.",
  password_same: "Choose a password different from your current one.",
  email_invalid: "Enter a valid email address.",
  email_same: "That is already your email address.",
  email_taken: "That email address is already used on another account.",
  email_unavailable: "We could not send the email code right now. Check that email is set up, or try again later.",
  email_cooldown: "Please wait a minute before asking for another code.",
  email_no_pending: "Start an email change first.",
  email_code: "That code is wrong or has expired. Check the code and try again.",
  email_save: "Could not save the new email. Please try again.",
  project_missing: "Enter a project title and a link or upload a file.",
  project_saved: "Project submitted. Your instructor will review it.",
  project_closed: "This course is not active. Speak with the front desk.",
};

export function noticeText(key) {
  return NOTICES[key] || "";
}

export function errorText(key) {
  return ERRORS[key] || "";
}

function progressBar(progress) {
  const { done = 0, total = 0, percent = 0 } = progress || {};
  const text = total ? `${done} of ${total} lessons done` : "No lessons published yet.";
  return `<div class="lms-progress-wrap" data-lms-progress data-done="${done}" data-total="${total}">
  <p class="lms-progress-text" data-lms-progress-text>${esc(text)}</p>
  <progress class="lms-progress" max="${total || 1}" value="${done}" aria-label="Course progress (${percent}%)">${done} of ${total}</progress>
</div>`;
}

function courseCard(course) {
  const progress = course.progress || { done: 0, total: 0, percent: 0 };
  const fee = course.fee || null;
  const actions = course.course_url
    ? `<a class="button button-small" href="${esc(course.continue_url || course.course_url)}">Continue</a>
       <a class="button button-small button-outline" href="${esc(course.course_url)}">Open course</a>`
    : '<span class="lms-pill">Not open yet</span>';
  const payBalance = fee && Number(fee.balance || 0) > 0 && course.slug
    ? `<form method="post" action="/portal/courses/${encodeURIComponent(course.slug)}/pay" class="lms-inline-form">
        <button type="submit" class="button button-small">Pay balance</button>
      </form>`
    : "";
  return `<article class="lms-course-item lms-account-course-card">
    <div class="lms-account-course-head">
      <div>
        <h3><a href="${esc(course.course_url || "#")}">${esc(course.title)}</a></h3>
        <p class="lms-lesson-meta">${esc(course.delivery_label || deliveryLabel(course.delivery))}${course.group_name ? ` · ${esc(course.group_name)}` : ""}</p>
        ${fee ? `<p class="lms-lesson-meta">Fee: ${esc(fee.label)}</p>` : ""}
      </div>
      ${course.status === "completed" ? '<span class="lms-pill lms-pill-done">Completed</span>' : ""}
    </div>
    ${progressBar(progress)}
    <div class="lms-inline-actions">${actions}${payBalance}</div>
  </article>`;
}

function pageHead(heading, lead = "") {
  return `<section class="page-head wrap portal-hero">
  <div class="portal-head-row">
    <div>
      <h1>${esc(heading)}</h1>
      ${lead ? `<p class="section-lead">${esc(lead)}</p>` : ""}
    </div>
  </div>
</section>`;
}

const EMPTY_ICON = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h14v18H6a2 2 0 0 1-2-2z"/><path d="M8 7h8M8 11h6"/></svg>';

function alertBlock({ notice = "", error = "" } = {}) {
  const okText = noticeText(notice);
  const errText = errorText(error);
  if (okText) return `<p class="alert-box alert-success" role="status">${esc(okText)}</p>`;
  if (errText) return `<p class="alert-box alert-error" role="alert">${esc(errText)}</p>`;
  return "";
}

export function renderAccountHome({ account, home, certificateSummary = { issued: 0, ready: 0 }, notice = "", error = "" }) {
  const courses = home.courses || [];
  const current = courses.find((course) => course.published) || null;
  const next = home.nextLiveClass || null;
  const firstName = String(account.name || "there").trim().split(/\s+/)[0];

  const emptyCard = `<div class="portal-section-card lms-empty-card">
    <span class="lms-empty-icon" aria-hidden="true">${EMPTY_ICON}</span>
    <h2 class="portal-card-heading">Start learning</h2>
    <p class="text-muted">You are not enrolled in a course yet. Browse the catalogue, or apply and confirm your start date.</p>
    <div class="lms-inline-actions">
      <a class="button button-small" href="/courses/">Browse courses</a>
      <a class="button button-small button-outline" href="/apply/">Apply for a course</a>
    </div>
  </div>`;

  const statsRow = courses.length
    ? `<div class="lms-stats" aria-label="Your learning summary">
        <div class="lms-stat"><span>Courses</span><strong>${courses.length}</strong></div>
        <div class="lms-stat"><span>Next live class</span><strong>${next ? esc(next.when || (next.state === "live" ? "Live now" : "Scheduled")) : "None yet"}</strong></div>
        <div class="lms-stat"><span>Certificates</span><strong>${Number(certificateSummary.issued || 0)}</strong></div>
      </div>`
    : "";

  const currentCard = current
    ? `<div class="portal-section-card lms-continue-card">
        <h2 class="portal-card-heading">Continue learning: ${esc(current.title)}</h2>
        ${progressBar(current.progress)}
        <div class="lms-inline-actions">
          <a class="button button-small" href="${esc(current.continue_url || current.course_url)}">Continue learning</a>
          <a class="button button-small button-outline" href="${esc(current.course_url)}">Open course</a>
        </div>
      </div>`
    : "";
  const liveCard = next
    ? `<div class="portal-section-card lms-card">
        <h2 class="portal-card-heading">${esc(next.title)}</h2>
        <p class="text-muted">${esc(next.course)}${next.when ? ` · ${esc(next.when)}` : ""} · ${next.state === "live" ? "Live now" : "Scheduled"}</p>
        <div class="lms-inline-actions">
          ${next.joinUrl ? `<a class="button button-small" href="${esc(next.room_url || next.joinUrl)}">Join class</a>` : ""}
          <a class="button button-small button-outline" href="${esc(next.course_url || "/portal/live/")}">Open course</a>
          ${next.calendarUrl ? `<a class="text-link" href="${esc(next.calendarUrl)}" download="ocatech-class-${Number(next.session_id)}.ics">Add to calendar</a>` : ""}
        </div>
      </div>`
    : `<div class="portal-section-card lms-card">
        <h2 class="portal-card-heading">Live classes</h2>
        <p class="text-muted">No live class is scheduled for your courses yet.</p>
        <div class="lms-inline-actions"><a class="button button-small button-outline" href="/portal/live/">Open live classes</a></div>
      </div>`;
  const certCard = `<div class="portal-section-card lms-card">
    <h2 class="portal-card-heading">${certificateSummary.issued ? `${certificateSummary.issued} certificate${certificateSummary.issued === 1 ? "" : "s"} issued` : certificateSummary.ready ? "You are ready for a certificate" : "Certificates"}</h2>
    <p class="text-muted">${certificateSummary.ready && !certificateSummary.issued ? "Staff will issue it from your record." : "See your issued certificates and what is left on each course."}</p>
    <div class="lms-inline-actions"><a class="button button-small button-outline" href="/portal/certificates/">Open certificates</a></div>
  </div>`;

  const enrolledContent = `${statsRow}
    ${currentCard}
    <div class="lms-account-grid">
      ${liveCard}
      ${certCard}
    </div>
    <div class="portal-section-card">
      <div class="portal-card-header-flex">
        <div>
          <h2 class="portal-card-heading">My courses</h2>
          <p class="text-muted">Every course on your account.</p>
        </div>
        <a class="button button-small button-outline" href="/portal/courses/">See all</a>
      </div>
      <div class="lms-course-list">${courses.map(courseCard).join("")}</div>
    </div>`;

  const inner = `${pageHead(`Welcome back, ${firstName}`, "Your courses, live classes and certificates in one place.")}
<section class="section">
  <div class="wrap portal-wrap">
    ${alertBlock({ notice, error })}
    ${courses.length ? enrolledContent : emptyCard}
  </div>
</section>`;
  return layout({ title: "Home", inner, activeNav: "home", account });
}

export function renderMyCoursesPage({ account, courses = [] }) {
  const inner = `${pageHead("My courses", `${account.name || "Your"} — open a course to see its lessons, live classes, final project and certificate.`)}
<section class="section">
  <div class="wrap portal-wrap">
    <div class="portal-section-card">
      ${courses.length ? `<div class="lms-course-list">${courses.map(courseCard).join("")}</div>` : '<p class="text-muted">You are not enrolled in a course yet.</p><p><a class="button button-small" href="/courses/">Browse courses</a></p>'}
    </div>
  </div>
</section>`;
  return layout({ title: "My courses", inner, activeNav: "courses", account });
}

export function renderQuizzesPage({ groups = [], account = null } = {}) {
  const blocks = groups
    .filter((group) => group.assessments && group.assessments.length)
    .map((group) => {
      const items = group.assessments
        .map((item) => {
          const kindText = item.kind === "exam" ? "Exam" : "Practice quiz";
          const meta = [
            kindText,
            `${Number(item.question_count || 0)} question${Number(item.question_count || 0) === 1 ? "" : "s"}`,
            item.kind === "exam" ? `Pass mark ${Number(item.pass_percent || 60)}%` : "",
            item.time_limit_minutes ? `${Number(item.time_limit_minutes)} min` : "",
          ]
            .filter(Boolean)
            .join(" · ");
          const quizUrl = `/portal/courses/${encodeURIComponent(group.slug)}/quizzes/${item.id}/`;
          const tags = [];
          if (item.kind === "exam" && item.passed) tags.push('<span class="lms-pill lms-pill-done">Passed</span>');
          if (item.best_percent != null) tags.push(`<span class="lms-pill">Best score: ${Number(item.best_percent)}%</span>`);
          if (item.kind === "exam") tags.push(`<span class="lms-lesson-meta">Attempts left: ${Number(item.attempts_left || 0)} of ${Number(item.attempts_allowed || 0)}</span>`);
          let action = "";
          if (item.locked) {
            action = '<span class="lms-pill">Locked</span><span class="lms-lock-note">Finish the lessons in this module first.</span>';
          } else if (item.in_progress_id) {
            action = `<a class="button button-small" href="${quizUrl}attempt/${item.in_progress_id}/">Continue ${item.kind === "exam" ? "exam" : "quiz"}</a>`;
          } else if (item.kind === "exam" && Number(item.attempts_left || 0) <= 0) {
            action = '<span class="lms-pill">No attempts left</span>';
          } else {
            const label = item.attempts_used > 0 ? (item.kind === "exam" ? "Start new attempt" : "Retake quiz") : (item.kind === "exam" ? "Start exam" : "Start quiz");
            action = `<a class="button button-small" href="${quizUrl}">${label}</a>`;
          }
          if (item.latest_submitted_id) {
            action += ` <a class="text-link" href="${quizUrl}attempt/${item.latest_submitted_id}/">View last result</a>`;
          }
          return `<li class="lms-quiz-item${item.locked ? " is-locked" : ""}">
            <a class="lms-lesson-title" href="${quizUrl}">${esc(item.title)}</a>
            <span class="lms-lesson-meta">${esc(meta)}</span>
            <span class="lms-quiz-tags">${tags.join(" ")}</span>
            <span class="lms-quiz-actions">${action}</span>
          </li>`;
        })
        .join("");
      return `<div class="portal-section-card">
        <div class="portal-card-header-flex">
          <div>
            <h2 class="portal-card-heading">${esc(group.title)}</h2>
            <p class="text-muted">Quizzes and exams for this course.</p>
          </div>
          <a class="button button-small button-outline" href="${esc(group.course_url)}">Open course</a>
        </div>
        <ul class="lms-quiz-list">${items}</ul>
      </div>`;
    })
    .join("");
  const inner = `${pageHead("Quizzes and exams", "Practice quizzes and graded exams for your courses.")}
<section class="section">
  <div class="wrap portal-wrap">
    ${blocks || `<div class="portal-section-card"><p class="text-muted">No quizzes or exams are published yet. When a course has a quiz, it will show here.</p><p><a class="button button-small" href="/portal/courses/">Go to my courses</a></p></div>`}
  </div>
</section>`;
  return layout({ title: "Quizzes and exams", inner, activeNav: "quizzes", account });
}

export function renderCertificatesPage({ items = [], account = null }) {
  const rows = items.map((item) => {
    let status = "";
    if (item.certificate) {
      status = `<p><strong>Certificate code:</strong> ${esc(item.certificate.code)} · Issued ${esc(item.certificate.issued_on || "")}</p>
        <div class="lms-inline-actions">
          <a class="button button-small" href="/verify/?code=${encodeURIComponent(item.certificate.code)}">View certificate</a>
          <a class="button button-small button-outline" href="/portal/certificates/${encodeURIComponent(item.certificate.code)}/print" target="_blank" rel="noopener noreferrer">Print / Save PDF</a>
        </div>`;
    } else if (item.eligible) {
      status = '<p><strong>Ready.</strong> Staff will issue your certificate from your record.</p>';
    } else if (item.missing?.length) {
      status = `<ul class="lms-check-list">${item.missing.map((text) => `<li class="lms-check-item is-missing"><span class="lms-check-mark">Not yet</span><span class="lms-check-name">${esc(text)}</span></li>`).join("")}</ul>`;
    } else {
      status = '<p class="text-muted">No certificate rule is set for this course yet.</p>';
    }
    return `<article class="portal-section-card">
      <h2 class="portal-card-heading">${esc(item.title)}</h2>
      ${status}
      <p><a class="text-link" href="${esc(item.course_url)}">Open course</a></p>
    </article>`;
  }).join("");
  const inner = `${pageHead("Certificates", "Certificates are issued by staff when you meet the course rule. Every code can be checked on the verify page.")}
<section class="section">
  <div class="wrap portal-wrap">
    ${items.length ? rows : `<div class="portal-section-card"><p class="text-muted">No certificates yet. Finish your course lessons and final project first.</p><p><a class="button button-small" href="/portal/courses/">Go to my courses</a></p></div>`}
  </div>
</section>`;
  return layout({ title: "Certificates", inner, activeNav: "certificates", account });
}

export function renderProfilePage({ account, student, tab = "details", notice = "", error = "" }) {
  const currentTab = ["details", "password", "access"].includes(tab) ? tab : "details";
  const tabs = [
    ["details", "Profile details"],
    ["password", "Password"],
    ["access", "Sign-in and access"],
  ];
  const tabLinks = tabs
    .map(([key, label]) => `<a href="/portal/profile/?tab=${key}"${key === currentTab ? ' class="is-active" aria-current="page"' : ""}>${esc(label)}</a>`)
    .join("");
  const initials = String(account.name || account.email || "?").trim().slice(0, 1).toUpperCase();

  let panel = "";
  if (currentTab === "details") {
    panel = `<div class="portal-section-card">
      <div class="lms-profile-head">
        <span class="lms-avatar" aria-hidden="true">${esc(initials)}</span>
        <div>
          <h2 class="portal-card-heading">Profile details</h2>
          <p class="text-muted">This name and phone number appear on your student record.</p>
        </div>
      </div>
      <form method="post" action="/portal/profile/" class="admin-form-grid">
        <input type="hidden" name="action" value="details">
        <div class="form-group">
          <label for="profile-name">Full name *</label>
          <input type="text" id="profile-name" name="name" maxlength="80" required autocomplete="name" value="${esc(account.name || "")}">
        </div>
        <div class="form-group">
          <label for="profile-phone">Phone number</label>
          <input type="tel" id="profile-phone" name="phone" maxlength="30" autocomplete="tel" placeholder="08012345678" value="${esc(account.phone || "")}">
          <small class="form-help">Use a Nigerian number, for example 08012345678 or +2348012345678.</small>
        </div>
        <div class="form-group">
          <label for="profile-email-readonly">Email address</label>
          <input type="email" id="profile-email-readonly" value="${esc(account.email || "")}" readonly>
          <small class="form-help">Change your email under <a href="/portal/profile/?tab=access">Sign-in and access</a>.</small>
        </div>
        <div class="form-group">
          <label>Student ID</label>
          <input type="text" value="${esc(student?.student_id || "Not linked to a student record")}" readonly>
        </div>
        <div class="form-group-btn">
          <button type="submit" class="button button-small">Save details</button>
        </div>
      </form>
    </div>`;
  } else if (currentTab === "password") {
    panel = `<div class="portal-section-card">
      <h2 class="portal-card-heading">Change password</h2>
      <p class="text-muted">After a password change, other devices are signed out. This device stays signed in.</p>
      <form method="post" action="/portal/profile/" class="admin-form-grid">
        <input type="hidden" name="action" value="password">
        <div class="form-group form-col-full">
          <label for="profile-current-password">Current password *</label>
          <input type="password" id="profile-current-password" name="current_password" autocomplete="current-password" required>
        </div>
        <div class="form-group">
          <label for="profile-new-password">New password *</label>
          <input type="password" id="profile-new-password" name="new_password" autocomplete="new-password" minlength="8" required>
          <small class="form-help">At least 8 characters with uppercase, lowercase, a number, and a symbol.</small>
        </div>
        <div class="form-group">
          <label for="profile-confirm-password">Confirm new password *</label>
          <input type="password" id="profile-confirm-password" name="confirm_password" autocomplete="new-password" minlength="8" required>
        </div>
        <div class="form-group-btn">
          <button type="submit" class="button button-small">Update password</button>
        </div>
      </form>
    </div>`;
  } else {
    const pending = account.pending_email || "";
    const emailSent = notice === "email_sent";
    const pendingForm = pending
      ? `<div class="portal-section-card">
          <h2 class="portal-card-heading">Confirm your new email</h2>
          <p class="text-muted">We sent a 6-digit code to <strong>${esc(pending)}</strong>. Enter it below to finish the change. Your current email stays active until you confirm.</p>
          <form method="post" action="/portal/profile/" class="admin-form-grid">
            <input type="hidden" name="action" value="email-confirm">
            <div class="form-group">
              <label for="profile-email-code">6-digit code *</label>
              <input type="text" id="profile-email-code" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required>
            </div>
            <div class="form-group-btn">
              <button type="submit" class="button button-small">Confirm new email</button>
            </div>
          </form>
        </div>`
      : emailSent
        ? '<p class="text-muted">Code sent. Your confirmation form will show here.</p>'
        : "";
    panel = `<div class="portal-section-card">
      <h2 class="portal-card-heading">Account access</h2>
      <dl class="lms-profile-list">
        <div><dt>Email address</dt><dd>${esc(account.email || "")} ${account.email_verified_at ? '<span class="lms-pill lms-pill-done">Confirmed</span>' : '<span class="lms-pill">Not confirmed</span>'}</dd></div>
        <div><dt>Account status</dt><dd>${esc(account.status || "active")}</dd></div>
        <div><dt>Student record</dt><dd>${esc(student?.student_id || "Not linked")}</dd></div>
      </dl>
    </div>
    ${pendingForm}
    <div class="portal-section-card">
      <h2 class="portal-card-heading">Change email address</h2>
      <p class="text-muted">Enter your current password and the new email address. We send a 6-digit code to the new address. Your email changes only after you confirm the code, and we send a notice to the old address.</p>
      <form method="post" action="/portal/profile/" class="admin-form-grid">
        <input type="hidden" name="action" value="email-request">
        <div class="form-group">
          <label for="profile-new-email">New email address *</label>
          <input type="email" id="profile-new-email" name="new_email" autocomplete="email" maxlength="254" required value="${esc(pending || "")}">
        </div>
        <div class="form-group">
          <label for="profile-email-password">Current password *</label>
          <input type="password" id="profile-email-password" name="current_password" autocomplete="current-password" required>
        </div>
        <div class="form-group-btn">
          <button type="submit" class="button button-small">Send code to new email</button>
        </div>
      </form>
    </div>
`;
  }

  const inner = `${pageHead("Profile", "Manage your details, password and sign-in email.")}
<section class="section">
  <div class="wrap portal-wrap">
    ${alertBlock({ notice, error })}
    <nav class="lms-course-tabs" aria-label="Profile sections">${tabLinks}</nav>
    ${panel}
  </div>
</section>`;
  return layout({ title: "Profile", inner, activeNav: "profile", account });
}
