(() => {
  const loadingState = document.querySelector("#portal-loading");
  const dashboardContent = document.querySelector("#portal-dashboard-content");
  const memberHome = document.querySelector("#member-home");
  const memberWebinarsList = document.querySelector("#member-webinars-list");
  const accountWebinarsList = document.querySelector("#account-webinars-list");
  const lmsCards = [
    {
      card: document.querySelector("#member-lms-card"),
      list: document.querySelector("#member-lms-courses"),
      next: document.querySelector("#member-lms-next"),
    },
    {
      card: document.querySelector("#dashboard-lms-card"),
      list: document.querySelector("#dashboard-lms-courses"),
      next: document.querySelector("#dashboard-lms-next"),
    },
  ];

  // Elements to populate
  const nameEl = document.querySelector("#student-name");
  const idEl = document.querySelector("#student-id-badge");
  const courseEl = document.querySelector("#student-course");
  const batchEl = document.querySelector("#student-batch");
  const statusEl = document.querySelector("#student-status-badge");

  const totalFeeEl = document.querySelector("#metric-total-fee");
  const amountPaidEl = document.querySelector("#metric-amount-paid");
  const balanceDueEl = document.querySelector("#metric-balance-due");
  const metricAttendance = document.querySelector("#metric-attendance");
  const metricAttendanceSub = document.querySelector("#metric-attendance-sub");
  const metricAttendanceCard = document.querySelector("#metric-attendance-card");

  // Attendance modal visualization elements
  const attendanceProgressBar = document.querySelector("#attendance-progress-bar");
  const attendanceStreakBadge = document.querySelector("#attendance-streak-badge");
  const attendanceSparklineCanvas = document.querySelector("#attendance-sparkline-canvas");

  // Metric card wrappers (created by renderStudentData)
  const metricTotalWrapper = document.querySelector("#metric-total-wrapper");
  const metricPaidWrapper = document.querySelector("#metric-paid-wrapper");
  const metricBalanceWrapper = document.querySelector("#metric-balance-wrapper");
  const attendanceModal = document.querySelector("#attendance-modal");
  const closeAttModalBtn = document.querySelector("#close-att-modal-btn");
  const attCourseSelect = document.querySelector("#att-course-select");
  const attTotalClasses = document.querySelector("#att-total-classes");
  const attAttendedClasses = document.querySelector("#att-attended-classes");
  const attRatePct = document.querySelector("#att-rate-pct");
  const attLogBody = document.querySelector("#att-log-body");
  const balanceNotice = document.querySelector("#balance-notice");
  const payBalanceBtn = document.querySelector("#pay-balance-btn");
  const paidFullBadge = document.querySelector("#paid-full-badge");
  const enrolmentsList = document.querySelector("#enrolments-list");

  const materialsList = document.querySelector("#materials-list");
  const materialsEmpty = document.querySelector("#materials-empty");
  const liveClassCard = document.querySelector("#live-class-card");
  const liveClassList = document.querySelector("#live-class-list");

  const softwareList = document.querySelector("#software-list");
  const softwareCountBadge = document.querySelector("#software-count-badge");

  const certStatusWrap = document.querySelector("#cert-status-wrap");

  const logoutBtn = document.querySelector("#portal-logout-btn");

  const changePasswordForm = document.querySelector("#change-password-form");
  const passwordCurrentInput = document.querySelector("#password-current");
  const passwordNewInput = document.querySelector("#password-new");
  const passwordConfirmInput = document.querySelector("#password-confirm");
  const passwordMsgBox = document.querySelector("#password-msg-box");
  const passwordSubmitBtn = document.querySelector("#password-submit-btn");

  const viewStatementBtn = document.querySelector("#view-statement-btn");
  const statementModal = document.querySelector("#statement-modal");
  const printSheetBtn = document.querySelector("#print-sheet-btn");
  const closeSheetBtn = document.querySelector("#close-sheet-btn");

  const stmtName = document.querySelector("#stmt-name");
  const stmtId = document.querySelector("#stmt-id");
  const stmtCourse = document.querySelector("#stmt-course");
  const stmtBatch = document.querySelector("#stmt-batch");
  const stmtPhone = document.querySelector("#stmt-phone");
  const stmtDate = document.querySelector("#stmt-date");
  const stmtTotal = document.querySelector("#stmt-total");
  const stmtPaid = document.querySelector("#stmt-paid");
  const stmtBalance = document.querySelector("#stmt-balance");
  const stmtStatusPill = document.querySelector("#stmt-status-pill");
  const stmtPaymentsBody = document.querySelector("#stmt-payments-body");

  // Virtual ID Card Elements
  const viewIdCardBtn = document.querySelector("#view-id-card-btn");
  const idCardModal = document.querySelector("#id-card-modal");
  const printIdCardBtn = document.querySelector("#print-id-card-btn");
  const closeIdCardBtn = document.querySelector("#close-id-card-btn");
  const idCardName = document.querySelector("#id-card-name");
  const idCardNumber = document.querySelector("#id-card-number");
  const idCardCourse = document.querySelector("#id-card-course");
  const idCardBatch = document.querySelector("#id-card-batch");
  const idAvatarCircle = document.querySelector("#id-avatar-circle");
  const idQrContainer = document.querySelector("#id-qr-container");
  const idCardVerifyLink = document.querySelector("#id-card-verify-link");

  // Syllabus & Roadmap Elements
  const syllabusDuration = document.querySelector("#syllabus-duration");
  const syllabusLevel = document.querySelector("#syllabus-level");
  const syllabusToolsWrap = document.querySelector("#syllabus-tools-wrap");
  const syllabusOutcomesList = document.querySelector("#syllabus-outcomes-list");
  const syllabusProgressPill = document.querySelector("#syllabus-progress-pill");
  const syllabusSaveNote = document.querySelector("#syllabus-save-note");
  const capstoneProjectText = document.querySelector("#capstone-project-text");

  // Course picker shared by the software and topics cards
  const learningPickerWrap = document.querySelector("#learning-picker-wrap");
  const learningCourseSelect = document.querySelector("#learning-course-select");
  const learningPathHint = document.querySelector("#learning-path-hint");
  const learningPathStatus = document.querySelector("#learning-path-status");

  // Project Submission Elements
  const subStatusBadge = document.querySelector("#sub-status-badge");
  const subFeedbackBox = document.querySelector("#sub-feedback-box");
  const projectSubmitForm = document.querySelector("#project-submit-form");
  const subProjectTitle = document.querySelector("#sub-project-title");
  const subProjectUrl = document.querySelector("#sub-project-url");
  const subProjectNotes = document.querySelector("#sub-project-notes");
  const submitProjectBtn = document.querySelector("#submit-project-btn");
  const projectSubmitMsg = document.querySelector("#project-submit-msg");
  const subCourseGroup = document.querySelector("#sub-course-group");
  const subCourseSelect = document.querySelector("#sub-course-select");
  const subTabUrl = document.querySelector("#sub-tab-url");
  const subTabFile = document.querySelector("#sub-tab-file");
  const subUrlMode = document.querySelector("#sub-url-mode");
  const subFileMode = document.querySelector("#sub-file-mode");
  const subFileDrop = document.querySelector("#sub-file-drop");
  const subFileInput = document.querySelector("#sub-file");
  const subFileName = document.querySelector("#sub-file-name");
  const subUploadProgress = document.querySelector("#sub-upload-progress");
  const subProgressBar = document.querySelector("#sub-progress-bar");
  const subUploadStatus = document.querySelector("#sub-upload-status");

  let currentStudent = null;
  let currentEnrolments = [];
  let syllabusSelection = { enrolmentId: "", map: {}, total: 0 };

  function renderAccountWebinars(webinars, listEl) {
    if (!listEl) return;
    const items = Array.isArray(webinars) ? webinars : [];
    if (items.length === 0) {
      listEl.innerHTML = '<li class="materials-empty-box">No upcoming webinars yet. <a class="text-link" href="/webinar/">See the next live webinar</a>.</li>';
      return;
    }
    listEl.innerHTML = items.map((w) => {
      const live = w.status === "live";
      let when = "";
      if (w.scheduled_at) {
        const d = new Date(w.scheduled_at);
        if (!Number.isNaN(d.getTime())) {
          when = d.toLocaleString("en-NG", {
            weekday: "short", day: "numeric", month: "short",
            hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos",
          }) + " (WAT)";
        }
      }
      const title = escapeHtml(w.title || "OCATECH live webinar");
      const seatState = w.is_paid
        ? (w.paid
          ? '<p class="text-muted">Paid seat confirmed.</p>'
          : `<p class="text-muted">Payment pending${w.price_display ? `: ${escapeHtml(w.price_display)}` : ""}. <a class="text-link" href="/webinar/">Complete payment</a></p>`)
        : '<p class="text-muted">Free webinar.</p>';
      const calendar = !live && w.scheduled_at && w.session_id
        ? `<a class="text-link" href="/api/webinar/calendar.ics?id=${encodeURIComponent(w.session_id)}" download="ocatech-webinar-${encodeURIComponent(w.session_id)}.ics">Add to calendar</a>`
        : "";
      return `<li class="material-card">
        <div class="material-info">
          <strong>${title}</strong>${live ? " — Live now" : ""}
          <p class="text-muted">${live ? "In progress" : escapeHtml(when)}</p>
          ${seatState}
          ${live
            ? '<a class="button button-small" href="/webinar/join/">Join webinar</a>'
            : `<a class="text-link" href="/webinar/">Webinar details</a>${calendar ? ` ${calendar}` : ""}`}
        </div>
      </li>`;
    }).join("");
  }

  function renderMemberHome(data) {
    const account = data.account || {};
    if (nameEl) nameEl.textContent = account.name || "My account";
    if (courseEl) courseEl.textContent = "Webinar attendee account";
    if (idEl) idEl.classList.add("hidden");
    if (statusEl) statusEl.classList.add("hidden");
    const idCardBtn = document.querySelector("#view-id-card-btn");
    if (idCardBtn) idCardBtn.classList.add("hidden");
    renderAccountWebinars(data.webinars, memberWebinarsList);
  }

  function renderLmsNext(container, item) {
    container.textContent = "";
    if (!item) {
      container.hidden = true;
      return;
    }
    const label = item.state === "live" ? "Live now: " : "Next live class: ";
    const when = item.when ? ` — ${item.when}` : "";
    container.append(`${label}${item.title} (${item.course})${when} `);
    const view = document.createElement("a");
    view.className = "text-link";
    view.href = item.lesson_url;
    view.textContent = "View class";
    container.append(view);
    if (item.state === "live" && item.joinUrl) {
      container.append(" ");
      const join = document.createElement("a");
      join.className = "button button-small";
      join.href = item.joinUrl;
      join.textContent = "Join class";
      container.append(join);
    }
    if (item.calendarUrl) {
      container.append(" ");
      const cal = document.createElement("a");
      cal.className = "text-link";
      cal.href = item.calendarUrl;
      cal.setAttribute("download", "ocatech-class.ics");
      cal.textContent = "Add to calendar";
      container.append(cal);
    }
    container.hidden = false;
  }

  function addLiveClassesLink(card) {
    if (!card || card.querySelector(".lms-all-live-link")) return;
    const wrap = document.createElement("p");
    wrap.className = "lms-live-more";
    const link = document.createElement("a");
    link.className = "text-link lms-all-live-link";
    link.href = "/portal/live/";
    link.textContent = "All live classes";
    wrap.append(link);
    card.append(wrap);
  }

  function renderLmsCourse(course) {
    const li = document.createElement("li");
    li.className = "lms-course-item";

    const heading = document.createElement("h3");
    heading.className = "lms-course-title";
    if (course.course_url) {
      const link = document.createElement("a");
      link.href = course.course_url;
      link.textContent = course.title;
      heading.append(link);
    } else {
      heading.textContent = course.title;
    }
    li.append(heading);

    const meta = document.createElement("p");
    meta.className = "lms-lesson-meta";
    const bits = [course.delivery_label];
    if (course.group_name) bits.push(`Group: ${course.group_name}`);
    if (course.fee && course.fee.label) bits.push(course.fee.label);
    meta.textContent = bits.filter(Boolean).join(" · ");
    li.append(meta);

    if (course.published) {
      const progressText = document.createElement("p");
      progressText.className = "lms-progress-text";
      progressText.textContent = course.progress.total
        ? `${course.progress.done} of ${course.progress.total} lessons done`
        : "No lessons published yet.";
      li.append(progressText);

      const bar = document.createElement("progress");
      bar.className = "lms-progress";
      bar.max = course.progress.total || 1;
      bar.value = course.progress.done;
      bar.setAttribute("aria-label", `Course progress (${course.progress.percent || 0}%)`);
      li.append(bar);

      if (course.continue_url) {
        const go = document.createElement("a");
        go.className = "button button-small";
        go.href = course.continue_url;
        go.textContent = course.progress.done > 0 ? "Continue" : "Start course";
        li.append(go);
      }
    } else {
      const note = document.createElement("p");
      note.className = "text-muted";
      note.textContent = "Not open for learning yet.";
      li.append(note);
    }
    return li;
  }

  async function loadLmsHome() {
    let data;
    try {
      const res = await fetch("/api/portal/lms/home", { credentials: "same-origin" });
      if (!res.ok) return;
      data = await res.json();
    } catch {
      return;
    }
    if (!data || !data.ok) return;

    for (const { card, list, next } of lmsCards) {
      if (!card || !list) continue;
      list.textContent = "";
      if (next) renderLmsNext(next, data.nextLiveClass);
      addLiveClassesLink(card);

      if (!data.courses || !data.courses.length) {
        const empty = document.createElement("li");
        empty.className = "lms-course-empty";
        empty.textContent = "No courses yet. Browse courses and apply to start one.";
        list.append(empty);
      } else {
        for (const course of data.courses) list.append(renderLmsCourse(course));
      }
      card.classList.remove("hidden");
    }
  }

  async function init() {
    let data;
    try {
      let res = await fetch("/api/portal/me", { credentials: "same-origin" });
      data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok || (!data.student && !data.account)) {
        // Transient session issue - retry once after a brief delay
        await new Promise((r) => setTimeout(r, 200));
        res = await fetch("/api/portal/me", { credentials: "same-origin" });
        data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok || (!data.student && !data.account)) {
          window.location.href = "/portal/login/";
          return;
        }
      }
    } catch (err) {
      console.error("Portal auth check failed:", err);
      window.location.href = "/portal/login/";
      return;
    }

    try {
      // Signed-in account with no student row: webinars and account settings only.
      if (!data.student) {
        renderMemberHome(data);
        loadLmsHome();
        if (loadingState) loadingState.classList.add("hidden");
        if (memberHome) memberHome.classList.remove("hidden");
        return;
      }

      currentStudent = data.student;
      currentEnrolments = data.student.enrolments || [];
      renderStudentData(data.student, data.certificate);
      renderAccountWebinars(data.webinars, accountWebinarsList);
      renderEnrolments(currentEnrolments);
      populateCoursePickers();
      populateLearningPicker();
      renderLearningPath();
      loadMaterials();
      loadLmsHome();

      if (loadingState) loadingState.classList.add("hidden");
      if (dashboardContent) dashboardContent.classList.remove("hidden");
    } catch (err) {
      console.error("Portal dashboard render failed:", err);
      if (loadingState) {
        loadingState.classList.remove("hidden");
        loadingState.innerHTML = '<p class="form-msg form-msg--error" role="alert">Could not load your dashboard. Please refresh the page.</p>';
      }
    }
  }

  function renderStudentData(s, cert) {
    if (nameEl) nameEl.textContent = s.name;
    if (idEl) idEl.textContent = s.student_id;
    if (courseEl) courseEl.textContent = s.course_title;
    if (batchEl) batchEl.textContent = s.batch_schedule || "Regular Class Batch";

    if (statusEl) {
      if (s.status === "completed") {
        statusEl.textContent = "Graduated";
        statusEl.className = "student-badge badge-graduated";
      } else {
        statusEl.textContent = "Active Enrolment";
        statusEl.className = "student-badge badge-active";
      }
    }

    const total = Number(s.total_fee || 0);
    const paid = Number(s.amount_paid || 0);
    const balance = Math.max(0, Number(s.balance_due || 0));

    // Wrap metric values in .metric-card markup if wrappers exist
    if (metricTotalWrapper) {
      metricTotalWrapper.innerHTML = `
        <div class="metric-card">
          <div class="icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-8V9s-5-3-8-2"/><path d="M2 9l10 7 10-7-10-7z"/></svg></div>
          <div class="details">
            <div class="value">₦${total.toLocaleString("en-NG")}</div>
            <div class="label">Total Fee</div>
          </div>
        </div>
      `;
    } else {
      if (totalFeeEl) totalFeeEl.textContent = `₦${total.toLocaleString("en-NG")}`;
    }
    if (metricPaidWrapper) {
      metricPaidWrapper.innerHTML = `
        <div class="metric-card">
          <div class="icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></div>
          <div class="details">
            <div class="value">₦${paid.toLocaleString("en-NG")}</div>
            <div class="label">Amount Paid</div>
          </div>
        </div>
      `;
    } else {
      if (amountPaidEl) amountPaidEl.textContent = `₦${paid.toLocaleString("en-NG")}`;
    }
    if (metricBalanceWrapper) {
      metricBalanceWrapper.innerHTML = `
        <div class="metric-card">
          <div class="icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg></div>
          <div class="details">
            <div class="value">₦${balance.toLocaleString("en-NG")}</div>
            <div class="label">Balance Due</div>
          </div>
        </div>
      `;
    } else {
      if (balanceDueEl) balanceDueEl.textContent = `₦${balance.toLocaleString("en-NG")}`;
    }

    if (metricAttendance) {
      const attTotal = s.attendance?.total_classes || 0;
      metricAttendance.textContent = attTotal > 0 ? `${s.attendance?.percentage ?? 0}%` : "—";
    }
    if (metricAttendanceSub) {
      const total = s.attendance?.total_classes || 0;
      const attended = s.attendance?.attended_classes || 0;
      metricAttendanceSub.textContent = total > 0 ? `${attended} / ${total} Classes` : "Roll-call begins Day 1";
    }

    if (balance > 0) {
      if (balanceNotice) balanceNotice.classList.remove("hidden");
      if (payBalanceBtn) {
        payBalanceBtn.classList.remove("hidden");
        payBalanceBtn.textContent = `Pay Remaining ₦${balance.toLocaleString("en-NG")} via Paystack`;
      }
      if (paidFullBadge) paidFullBadge.classList.add("hidden");
    } else {
      if (balanceNotice) balanceNotice.classList.add("hidden");
      if (payBalanceBtn) payBalanceBtn.classList.add("hidden");
      if (paidFullBadge) paidFullBadge.classList.remove("hidden");
    }

    // Certificate card
    if (certStatusWrap) {
      if (cert) {
        certStatusWrap.innerHTML = `
          <div class="cert-card cert-card-issued">
            <div class="cert-icon" aria-hidden="true">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
            </div>
            <div>
              <h3>Official Certificate of Completion Issued</h3>
              <p>Your certificate for ${escapeHtml(cert.course || s.course_title)} is registered in the public verification ledger.</p>
              <div class="cert-actions">
                <a class="button button-small" href="/verify/?code=${encodeURIComponent(cert.code)}">
                  View Public Verification (${escapeHtml(cert.code)})
                </a>
              </div>
            </div>
          </div>
        `;
      } else {
        certStatusWrap.innerHTML = `
          <div class="cert-card cert-card-pending">
            <div class="cert-icon" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            </div>
            <div>
              <h3>Certification Status: In Progress</h3>
              <p>Complete your course modules, hands-on lab practicals, and final capstone project defense to be awarded your verifiable certificate.</p>
            </div>
          </div>
        `;
      }
    }

    renderProjectSubmission(s.project_submission);
  }

  // ── One card per course on the student account ───────────────────────────────
  function renderEnrolments(list) {
    if (!enrolmentsList) return;

    if (!Array.isArray(list) || list.length === 0) {
      enrolmentsList.innerHTML = `<p class="text-muted">No course is attached to this account yet. Please speak with the front desk.</p>`;
      return;
    }

    enrolmentsList.innerHTML = list.map((e) => {
      const total = Number(e.total_fee || 0);
      const paid = Number(e.amount_paid || 0);
      const balance = Math.max(0, Number(e.balance_due || 0));
      const status = String(e.status || "active");
      const statusLabel = status === "completed"
        ? "Completed"
        : status === "withdrawn"
          ? "Withdrawn"
          : status === "transferred"
            ? "Transferred"
            : "Active";
      const statusClass = status === "completed"
        ? "badge-graduated"
        : status === "active"
          ? "badge-active"
          : "badge-pending";
      const payButton = balance > 0 && status === "active"
        ? `<button type="button" class="button button-small button-pay" data-pay-enrolment="${escapeHtml(e.enrolment_id)}">Pay ₦${balance.toLocaleString("en-NG")}</button>`
        : `<span class="badge-paid">${balance > 0 ? "Balance outstanding" : "Fully paid"}</span>`;
      const cert = e.certificate;
      const certButton = cert
        ? `<a class="button button-small button-outline" href="/verify/?code=${encodeURIComponent(cert.code)}" target="_blank" rel="noopener noreferrer">View certificate (${escapeHtml(cert.code)})</a>`
        : status === "completed"
          ? `<span class="text-muted">Certificate will appear here once the desk issues it.</span>`
          : "";

      return `
        <article class="enrolment-card">
          <div class="enrolment-card-head">
            <div>
              <h3>${escapeHtml(e.course_title)}</h3>
              <p class="text-muted">${escapeHtml(e.batch_schedule || "Schedule assigned on Day 1")}</p>
            </div>
            <span class="student-badge ${statusClass}">${statusLabel}</span>
          </div>
          <div class="enrolment-meta">
            <span><strong>Total fee:</strong> ₦${total.toLocaleString("en-NG")}</span>
            <span><strong>Paid:</strong> ₦${paid.toLocaleString("en-NG")}</span>
            <span><strong>Balance:</strong> ₦${balance.toLocaleString("en-NG")}</span>
          </div>
          <div class="enrolment-actions">${payButton}${certButton}</div>
        </article>
      `;
    }).join("");
  }

  // ── Course pickers for attendance and capstone ────────────────────────────────
  function createCourseOptionHtml(e) {
    return `<option value="${escapeHtml(e.enrolment_id)}">${escapeHtml(e.course_title)}</option>`;
  }

  function populateCoursePickers() {
    // ---- Attendance course picker ----
    if (attCourseSelect) {
      attCourseSelect.innerHTML = currentEnrolments.map(createCourseOptionHtml).join("");
      const primary = currentEnrolments.find((e) => e.status === "active") || currentEnrolments[0];
      if (primary) attCourseSelect.value = primary.enrolment_id;
    }

    // ---- Project submission course picker ----
    if (subCourseSelect) {
      const active = currentEnrolments.filter((e) => e.status === "active");
      const choices = active.length > 0 ? active : currentEnrolments;
      subCourseSelect.innerHTML = choices.map(createCourseOptionHtml).join("");
      if (subCourseGroup) subCourseGroup.classList.toggle("hidden", choices.length <= 1);
      let wantedCourse = "";
      try {
        wantedCourse = new URLSearchParams(window.location.search).get("course") || "";
      } catch {}
      const chosen = wantedCourse ? choices.find((e) => e.course_slug === wantedCourse) : null;
      const primary = chosen || choices.find((e) => e.status === "active") || choices[0];
      if (primary) subCourseSelect.value = primary.enrolment_id;
    }

    // Learning path picker is handled by populateLearningPicker() for the native <select>.
    const selected = selectedProjectEnrolment();
    if (selected) {
      renderProjectSubmission(selected.project_submission || null);
      updateCapstoneText(selected);
    }
    if (submitProjectBtn) submitProjectBtn.disabled = !selectedProjectEnrolment();
  }

  function selectedProjectEnrolment() {
    if (!subCourseSelect) return null;
    return currentEnrolments.find((e) => e.enrolment_id === subCourseSelect.value) || null;
  }

  function updateCapstoneText(enrolment) {
    if (!capstoneProjectText) return;
    capstoneProjectText.textContent =
      enrolment?.final_project ||
      "Complete and defend your assigned course practical project before your lead instructor.";
  }

  if (subCourseSelect) {
    subCourseSelect.addEventListener("change", () => {
      const selected = selectedProjectEnrolment();
      renderProjectSubmission(selected?.project_submission || null);
      updateCapstoneText(selected);
      if (projectSubmitMsg) {
        projectSubmitMsg.textContent = "";
        projectSubmitMsg.className = "alert-box hidden";
      }
    });
  }

  // ── One learning path at a time, per course ──────────────────────────────────
  function learningStorageKey() {
    return currentStudent ? `ocatech_learning_course_${currentStudent.student_id}` : "";
  }

  function preferredLearningEnrolment() {
    if (!currentEnrolments.length) return null;
    let storedId = "";
    try {
      storedId = learningStorageKey() ? localStorage.getItem(learningStorageKey()) || "" : "";
    } catch {}
    const stored = storedId
      ? currentEnrolments.find((e) => e.enrolment_id === storedId)
      : null;
    return stored || currentEnrolments.find((e) => e.status === "active") || currentEnrolments[0];
  }

  function populateLearningPicker() {
    if (!learningCourseSelect) return;
    const many = currentEnrolments.length > 1;
    learningCourseSelect.innerHTML = currentEnrolments.map((e) => `
      <option value="${escapeHtml(e.enrolment_id)}">${escapeHtml(e.course_title)}</option>
    `).join("");
    if (learningPickerWrap) learningPickerWrap.classList.toggle("hidden", !many);
    if (learningPathHint) {
      learningPathHint.textContent = many
        ? "Pick a course to see its software and topics. Each course keeps its own progress."
        : "";
    }
  }

  function renderLearningPath(enrolmentId = "") {
    const selected = enrolmentId
      ? currentEnrolments.find((e) => e.enrolment_id === enrolmentId)
      : preferredLearningEnrolment();
    if (!selected) {
      renderSyllabus(null);
      renderSoftwareToolkit("");
      updateCapstoneText(null);
      if (learningPathStatus) learningPathStatus.textContent = "";
      return;
    }
    if (learningCourseSelect) learningCourseSelect.value = selected.enrolment_id;
    try {
      if (learningStorageKey()) localStorage.setItem(learningStorageKey(), selected.enrolment_id);
    } catch {}
    if (learningPathStatus) {
      learningPathStatus.textContent = `Software and topics below follow ${selected.course_title}.`;
    }
    renderSyllabus(selected);
    renderSoftwareToolkit(selected.course_slug);
    updateCapstoneText(selected);
  }

  if (learningCourseSelect) {
    learningCourseSelect.addEventListener("change", () => {
      renderLearningPath(learningCourseSelect.value);
    });
  }

  // ── Official Course Software & Developer Toolkit ──────────────────────────────
  function renderSoftwareToolkit(courseSlug = "") {
    if (!softwareList) return;

    const slug = String(courseSlug).toLowerCase();
    let trackKey = "foundation";

    if (slug.includes("web") || slug.includes("react") || slug.includes("frontend") || slug.includes("backend") || slug.includes("wordpress") || slug.includes("full-stack")) {
      trackKey = "web";
    } else if (slug.includes("python") || slug.includes("data") || slug.includes("ai")) {
      trackKey = "data-ai";
    } else if (slug.includes("design") || slug.includes("graphic") || slug.includes("video")) {
      trackKey = "design-media";
    } else if (slug.includes("security") || slug.includes("hardware") || slug.includes("network") || slug.includes("ccna") || slug.includes("cyber")) {
      trackKey = "security-networking";
    }

    const softwareCatalog = {
      web: [
        {
          name: "Visual Studio Code",
          category: "Code Editor",
          badge: "Official Microsoft",
          desc: "The industry-standard code editor for HTML, CSS, JavaScript, React, and Node.js. Fast, customizable, and essential for all web developer practicals.",
          url: "https://code.visualstudio.com/Download",
          tip: "Download the Windows / Mac User Installer",
        },
        {
          name: "Node.js (LTS Version)",
          category: "JavaScript Runtime & NPM",
          badge: "Official Node.js",
          desc: "Runs JavaScript outside the browser and provides the npm package manager. Required for React, Vite, Express, and full-stack project builds.",
          url: "https://nodejs.org/en/download",
          tip: "Choose the 'LTS' (Long Term Support) version",
        },
        {
          name: "Git & Git Bash",
          category: "Version Control",
          badge: "Open Source",
          desc: "Track codebase history, collaborate with teammates, and push your capstone projects to GitHub repositories.",
          url: "https://git-scm.com/downloads",
          tip: "Default installation settings recommended",
        },
        {
          name: "GitHub Desktop",
          category: "Visual Git Client",
          badge: "Official GitHub",
          desc: "Simple visual interface for managing Git repositories without having to memorize complex terminal commands.",
          url: "https://desktop.github.com/",
          tip: "Sign in with your free GitHub account",
        },
        {
          name: "Google Chrome",
          category: "Web Browser & DevTools",
          badge: "Google",
          desc: "Includes built-in Developer Tools (F12) for inspecting HTML DOM elements, debugging CSS flexbox/grid, and network requests.",
          url: "https://www.google.com/chrome/",
          tip: "Essential browser for testing web layouts",
        },
        {
          name: "Postman",
          category: "API Testing Suite",
          badge: "Free Developer Edition",
          desc: "Test backend REST API endpoints, inspect JSON responses, and simulate form data submissions before building frontends.",
          url: "https://www.postman.com/downloads/",
          tip: "Recommended for Backend & Full-Stack tracks",
        },
      ],
      "data-ai": [
        {
          name: "Python 3.12+",
          category: "Programming Language",
          badge: "Official Python.org",
          desc: "Core programming language for data analysis, automation scripts, and machine learning models.",
          url: "https://www.python.org/downloads/",
          tip: "⚠️ Important: Check 'Add python.exe to PATH' during install",
        },
        {
          name: "Visual Studio Code",
          category: "Code Editor & Jupyter",
          badge: "Official Microsoft",
          desc: "Write Python scripts and run interactive Jupyter notebooks directly inside your editor with the Microsoft Python extension.",
          url: "https://code.visualstudio.com/Download",
          tip: "Install the 'Python' extension (Ctrl+Shift+X)",
        },
        {
          name: "Power BI Desktop",
          category: "Business Intelligence",
          badge: "Official Microsoft",
          desc: "Design interactive executive dashboards, import Excel/SQL datasets, and create visual business reports.",
          url: "https://www.microsoft.com/en-us/download/details.aspx?id=58494",
          tip: "Free Windows PC desktop edition",
        },
        {
          name: "Anaconda Individual Edition",
          category: "Data Science Platform",
          badge: "Open Source",
          desc: "Includes Jupyter Notebook, NumPy, Pandas, Matplotlib, and Scikit-Learn pre-packaged in one installer.",
          url: "https://www.anaconda.com/download",
          tip: "Complete all-in-one data science suite",
        },
        {
          name: "Git for Windows",
          category: "Version Control",
          badge: "Open Source",
          desc: "Manage data project versions and publish analyses and portfolio notebooks to GitHub.",
          url: "https://git-scm.com/downloads",
          tip: "Recommended for all data practitioners",
        },
      ],
      "design-media": [
        {
          name: "Figma Desktop App",
          category: "UI/UX & Graphic Design",
          badge: "Official Figma",
          desc: "Design wireframes, mobile app interfaces, flyers, social media banners, and interactive prototypes collaboratively.",
          url: "https://www.figma.com/downloads/",
          tip: "Includes local font helper support",
        },
        {
          name: "CapCut Desktop",
          category: "Video Editing",
          badge: "ByteDance Official",
          desc: "Fast, modern video editing software for TikTok, YouTube, Instagram reels, auto-captions, and marketing commercials.",
          url: "https://www.capcut.com/tools/desktop-video-editor",
          tip: "Free video editing with hardware acceleration",
        },
        {
          name: "DaVinci Resolve",
          category: "Cinema Video & Color Grading",
          badge: "Blackmagic Design",
          desc: "Hollywood-standard professional video editing, visual effects, and color grading for advanced multimedia students.",
          url: "https://www.blackmagicdesign.com/products/davinciresolve",
          tip: "Download the free standard edition",
        },
        {
          name: "Google Fonts",
          category: "Typography Catalog",
          badge: "Google Open Source",
          desc: "Download and install hundreds of free, high-quality typography font families for your design compositions.",
          url: "https://fonts.google.com/",
          tip: "Browse, download font ZIPs, and install to Windows",
        },
        {
          name: "Unsplash & Pexels",
          category: "High-Res Stock Imagery",
          badge: "Free Asset Libraries",
          desc: "Royalty-free high-resolution photography and textures to use in client commercial design projects.",
          url: "https://unsplash.com/",
          tip: "100% free commercial stock photos",
        },
      ],
      "security-networking": [
        {
          name: "Cisco Packet Tracer",
          category: "Network Simulation Lab",
          badge: "Cisco Official",
          desc: "Simulate routers, switches, IP addresses, Wi-Fi access points, and cabling in a virtual environment without buying hardware.",
          url: "https://www.netacad.com/courses/packet-tracer",
          tip: "Enroll in Cisco's free intro course to get download link",
        },
        {
          name: "Wireshark",
          category: "Packet Analyzer",
          badge: "Official Wireshark",
          desc: "The world's foremost network protocol analyzer. Inspect live network packets, troubleshoot connections, and analyze security.",
          url: "https://www.wireshark.org/download.html",
          tip: "Windows x64 installer recommended",
        },
        {
          name: "Oracle VirtualBox",
          category: "Virtualization Lab",
          badge: "Oracle Open Source",
          desc: "Run Kali Linux, Ubuntu Server, or Windows Server inside virtual machines on your PC safely for security testing.",
          url: "https://www.virtualbox.org/wiki/Downloads",
          tip: "Essential for isolated cybersecurity lab testing",
        },
        {
          name: "Rufus",
          category: "Bootable Drive Utility",
          badge: "Open Source Utility",
          desc: "Format and create bootable USB flash drives for installing Windows, Linux, and PC diagnostics recovery tools.",
          url: "https://rufus.ie/",
          tip: "Lightweight portable single-file tool",
        },
      ],
      foundation: [
        {
          name: "WPS Office Suite",
          category: "Office Productivity",
          badge: "Kingsoft Official",
          desc: "Complete, lightweight office suite fully compatible with Microsoft Word (.docx), Excel (.xlsx), and PowerPoint (.pptx).",
          url: "https://www.wps.com/",
          tip: "Great free alternative for practicing at home",
        },
        {
          name: "MonkeyType",
          category: "Keyboard Speed & Accuracy",
          badge: "Web Training App",
          desc: "Clean, customizable typing test app used in the lab to train students from 15 WPM to 50+ WPM professional typing speed.",
          url: "https://monkeytype.com/",
          tip: "Practice 10 minutes daily to build speed",
        },
        {
          name: "Google Chrome",
          category: "Web Browser & Search",
          badge: "Google",
          desc: "Fast, secure web browser for online research, email management, and web navigation practice.",
          url: "https://www.google.com/chrome/",
          tip: "Standard internet browser for daily practice",
        },
        {
          name: "Canva Free",
          category: "Visual Graphics & Docs",
          badge: "Canva",
          desc: "Create professional business documents, CVs, invoices, presentations, and social media flyers with zero prior design skills.",
          url: "https://www.canva.com/",
          tip: "Sign up with your personal Google account",
        },
      ],
    };

    const tools = softwareCatalog[trackKey] || softwareCatalog.foundation;
    if (softwareCountBadge) softwareCountBadge.textContent = `${tools.length} Recommended Tools`;

    const downloadIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
    const appIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`;

    softwareList.innerHTML = tools.map((t) => `
      <div class="software-card">
        <div>
          <div class="software-head">
            <div class="software-title-row">
              <div class="software-icon-box">${appIcon}</div>
              <div>
                <h3 class="software-name">${escapeHtml(t.name)}</h3>
                <span class="software-category">${escapeHtml(t.category)}</span>
              </div>
            </div>
            <span class="software-badge">${escapeHtml(t.badge)}</span>
          </div>
          <p class="software-desc">${escapeHtml(t.desc)}</p>
        </div>
        <div>
          <div class="software-action-row">
            <span class="software-guide-tip">${escapeHtml(t.tip)}</span>
            <a class="button button-small button-outline" href="${escapeHtml(t.url)}" target="_blank" rel="noopener noreferrer">
              Download ${downloadIcon}
            </a>
          </div>
        </div>
      </div>
    `).join("");
  }

  function materialTypeLabel(type) {
    const labels = {
      pdf: "PDF",
      zip: "ZIP",
      software: "Software",
      link: "Link",
      live: "Live class",
      video: "Video",
    };
    return labels[type] || type.toUpperCase();
  }

  function materialActionLabel(type) {
    if (type === "live") return "Join live class";
    if (type === "video") return "Watch video";
    if (type === "link") return "Open link";
    if (type === "software") return "Open software link";
    return "Download resource";
  }

  function materialCardHtml(m) {
    const type = String(m.file_type || "pdf").toLowerCase();
    const weekBadge = m.week_num ? `<span class="material-week">Week ${escapeHtml(String(m.week_num))}</span>` : "";
    const typeBadge = `<span class="material-type">${escapeHtml(materialTypeLabel(type))}</span>`;
    const buttonClass = type === "live" ? "button" : "button button-quiet";
    return `
      <li class="material-card">
        <div class="material-head">
          <div class="material-badges">${weekBadge} ${typeBadge}</div>
          <h4 class="material-title">${escapeHtml(m.title)}</h4>
        </div>
        ${m.description ? `<p class="material-desc">${escapeHtml(m.description)}</p>` : ""}
        <a class="${buttonClass} button-small material-download" href="${escapeHtml(m.download_url)}" target="_blank" rel="noopener noreferrer">
          ${escapeHtml(materialActionLabel(type))} <span class="sr-only">(opens in new tab)</span>
        </a>
      </li>
    `;
  }

  async function loadMaterials() {
    try {
      const res = await fetch("/api/portal/materials", { credentials: "same-origin" });
      if (res.status === 401) {
        window.location.href = "/portal/login/";
        return;
      }
      if (!res.ok) throw new Error("Materials failed");
      const data = await res.json();
      const allMaterials = data.ok && Array.isArray(data.materials) ? data.materials : [];
      const liveMaterials = allMaterials.filter((m) => String(m.file_type || "").toLowerCase() === "live" && m.download_url);
      const otherMaterials = allMaterials.filter((m) => !(String(m.file_type || "").toLowerCase() === "live" && m.download_url));

      if (liveClassCard && liveClassList) {
        if (liveMaterials.length > 0) {
          liveClassList.innerHTML = liveMaterials.map(materialCardHtml).join("");
          liveClassCard.classList.remove("hidden");
        } else {
          liveClassList.innerHTML = "";
          liveClassCard.classList.add("hidden");
        }
      }

      if (otherMaterials.length > 0) {
        if (materialsEmpty) materialsEmpty.classList.add("hidden");
        if (materialsList) {
          materialsList.innerHTML = otherMaterials.map(materialCardHtml).join("");
          materialsList.classList.remove("hidden");
        }
      } else {
        if (materialsEmpty) materialsEmpty.classList.remove("hidden");
        if (materialsList) materialsList.classList.add("hidden");
      }
    } catch {
      if (materialsEmpty) materialsEmpty.classList.remove("hidden");
      if (liveClassCard) liveClassCard.classList.add("hidden");
    }
  }

  // Handle Pay Balance via Paystack. One course per request, so a student with
  // several courses pays the balance on the course they chose.
  async function startBalancePayment(button, enrolmentId) {
    if (!button) return;

    const origText = button.textContent;
    button.disabled = true;
    button.textContent = "Connecting to Paystack…";

    try {
      const res = await fetch("/api/portal/pay-balance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(enrolmentId ? { enrolment_id: enrolmentId } : {}),
      });

      if (res.status === 401) {
        window.location.href = "/portal/login/";
        return;
      }

      const data = await res.json().catch(() => ({}));
      const authUrl = data.authorization_url || data.authorizationUrl;

      if (!res.ok || !data.ok || !authUrl) {
        throw new Error(data.message || "Failed to initialize balance checkout.");
      }

      // Redirect to Paystack
      window.location.href = authUrl;
    } catch (err) {
      alert(err.message || "Could not start payment. Please check your internet connection.");
      button.disabled = false;
      button.textContent = origText;
    }
  }

  if (payBalanceBtn) {
    payBalanceBtn.addEventListener("click", () => startBalancePayment(payBalanceBtn));
  }

  if (enrolmentsList) {
    enrolmentsList.addEventListener("click", (event) => {
      const button = event.target.closest("[data-pay-enrolment]");
      if (!button) return;
      startBalancePayment(button, button.getAttribute("data-pay-enrolment"));
    });
  }

  // Member password change (account with no student row).
  const memberPasswordForm = document.querySelector("#member-password-form");
  if (memberPasswordForm) {
    const currentInput = document.querySelector("#member-password-current");
    const newInput = document.querySelector("#member-password-new");
    const confirmInput = document.querySelector("#member-password-confirm");
    const msgBox = document.querySelector("#member-password-msg");
    const submitBtn = document.querySelector("#member-password-submit");
    const setMsg = (message, kind) => {
      if (!msgBox) return;
      msgBox.textContent = message;
      msgBox.className = `alert-box ${kind === "success" ? "alert-success" : "alert-error"}`;
    };
    memberPasswordForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const currentPassword = currentInput ? currentInput.value : "";
      const newPassword = newInput ? newInput.value : "";
      const confirmPassword = confirmInput ? confirmInput.value : "";
      if (msgBox) { msgBox.textContent = ""; msgBox.className = "alert-box hidden"; }
      if (!currentPassword) { setMsg("Enter your current password.", "error"); return; }
      const passwordErr = window.validateStrongPassword
        ? window.validateStrongPassword(newPassword)
        : (newPassword.length < 8 ? "Use at least 8 characters with uppercase, lowercase, a number, and a symbol (for example !@#$)." : "");
      if (passwordErr) { setMsg(passwordErr, "error"); return; }
      if (newPassword !== confirmPassword) { setMsg("The two new passwords do not match.", "error"); return; }
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Updating…"; }
      try {
        const res = await fetch("/api/portal/change-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok || !d.ok) throw new Error(d.message || "Could not update the password.");
        setMsg(d.message || "Password updated.", "success");
        memberPasswordForm.reset();
      } catch (err) {
        setMsg(err.message || "Could not update the password.", "error");
      } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Update password"; }
      }
    });
  }

  // Handle Logout
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async (e) => {
      e.preventDefault();
      try {
        await fetch("/api/portal/logout", {
          method: "POST",
          credentials: "same-origin",
        });
      } finally {
        window.location.href = "/portal/login/";
      }
    });
  }

  // Handle password change
  if (changePasswordForm) {
    changePasswordForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const currentPassword = passwordCurrentInput ? passwordCurrentInput.value : "";
      const newPassword = passwordNewInput ? passwordNewInput.value : "";
      const confirmPassword = passwordConfirmInput ? passwordConfirmInput.value : "";

      if (passwordMsgBox) {
        passwordMsgBox.textContent = "";
        passwordMsgBox.className = "alert-box hidden";
      }

      if (!currentPassword) {
        setPasswordMsg("Enter your current password.", "error");
        if (passwordCurrentInput) passwordCurrentInput.focus();
        return;
      }

      const passwordErr = window.validateStrongPassword
        ? window.validateStrongPassword(newPassword)
        : (newPassword.length < 8 ? "Use at least 8 characters with uppercase, lowercase, a number, and a symbol (for example !@#$)." : "");
      if (passwordErr) {
        setPasswordMsg(passwordErr, "error");
        if (passwordNewInput) passwordNewInput.focus();
        return;
      }

      if (newPassword !== confirmPassword) {
        setPasswordMsg("The two passwords do not match.", "error");
        if (passwordConfirmInput) passwordConfirmInput.focus();
        return;
      }

      if (passwordSubmitBtn) {
        passwordSubmitBtn.disabled = true;
        passwordSubmitBtn.textContent = "Updating password…";
      }

      try {
        const res = await fetch("/api/portal/change-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ currentPassword, newPassword }),
        });

        if (res.status === 401) {
          window.location.href = "/portal/login/";
          return;
        }

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          throw new Error(data.message || "Could not update the password.");
        }

        setPasswordMsg("Password updated. Other devices have been signed out.", "success");
        changePasswordForm.reset();
      } catch (err) {
        setPasswordMsg(err.message, "error");
      } finally {
        if (passwordSubmitBtn) {
          passwordSubmitBtn.disabled = false;
          passwordSubmitBtn.textContent = "Update password";
        }
      }
    });
  }

  function setPasswordMsg(msg, type) {
    if (!passwordMsgBox) return;
    passwordMsgBox.textContent = msg;
    passwordMsgBox.className = `alert-box alert-${type}`;
    passwordMsgBox.classList.remove("hidden");
  }

  // Handle Project Defense Submission
  function renderProjectSubmission(sub) {
    if (!sub) {
      if (subStatusBadge) {
        subStatusBadge.textContent = "Not Submitted";
        subStatusBadge.className = "sub-status-pill sub-status-unsubmitted";
      }
      if (subFeedbackBox) {
        subFeedbackBox.textContent = "";
        subFeedbackBox.classList.add("hidden");
      }
      if (subProjectTitle) subProjectTitle.value = "";
      if (subProjectUrl) subProjectUrl.value = "";
      if (subProjectNotes) subProjectNotes.value = "";
      if (submitProjectBtn) submitProjectBtn.textContent = "Submit project";
      return;
    }

    if (subProjectTitle) subProjectTitle.value = sub.project_title || "";
    if (subProjectUrl) subProjectUrl.value = sub.project_url || "";
    if (subProjectNotes) subProjectNotes.value = sub.notes || "";

    if (subStatusBadge) {
      if (sub.status === "approved") {
        subStatusBadge.textContent = "Approved";
        subStatusBadge.className = "sub-status-pill sub-status-approved";
      } else if (sub.status === "revision_requested") {
        subStatusBadge.textContent = "Changes requested";
        subStatusBadge.className = "sub-status-pill sub-status-revision";
      } else {
        subStatusBadge.textContent = "Submitted (waiting review)";
        subStatusBadge.className = "sub-status-pill sub-status-pending";
      }
    }

    if (subFeedbackBox) {
      if (sub.trainer_feedback) {
        subFeedbackBox.innerHTML = `<strong>Instructor feedback:</strong> ${escapeHtml(sub.trainer_feedback)}`;
        subFeedbackBox.classList.remove("hidden");
      } else {
        subFeedbackBox.classList.add("hidden");
      }
    }

    if (submitProjectBtn) {
      submitProjectBtn.textContent = sub.status === "approved" ? "Update project link" : "Resubmit project";
    }
  }

  // ---- Upload tab toggles for capstone submission ----
  if (subTabUrl && subTabFile) {
    function activateSubTab(tab) {
      if (tab === "url") {
        subTabUrl.classList.add("active"); subTabUrl.setAttribute("aria-selected", "true");
        subTabFile.classList.remove("active"); subTabFile.setAttribute("aria-selected", "false");
        subUrlMode && subUrlMode.classList.remove("hidden");
        subFileMode && subFileMode.classList.add("hidden");
      } else {
        subTabFile.classList.add("active"); subTabFile.setAttribute("aria-selected", "true");
        subTabUrl.classList.remove("active"); subTabUrl.setAttribute("aria-selected", "false");
        subFileMode && subFileMode.classList.remove("hidden");
        subUrlMode && subUrlMode.classList.add("hidden");
      }
    }
    subTabUrl.addEventListener("click", () => activateSubTab("url"));
    subTabFile.addEventListener("click", () => activateSubTab("file"));
  }

  // ---- Drag-and-drop + click for student file picker ----
  if (subFileDrop && subFileInput) {
    subFileDrop.addEventListener("click", () => subFileInput.click());
    subFileDrop.addEventListener("dragover", (e) => { e.preventDefault(); subFileDrop.classList.add("drag-over"); });
    subFileDrop.addEventListener("dragleave", () => subFileDrop.classList.remove("drag-over"));
    subFileDrop.addEventListener("drop", (e) => {
      e.preventDefault();
      subFileDrop.classList.remove("drag-over");
      if (e.dataTransfer.files.length) { subFileInput.files = e.dataTransfer.files; updateSubFileName(); }
    });
    subFileInput.addEventListener("change", updateSubFileName);
    function updateSubFileName() {
      if (subFileInput.files.length && subFileName) {
        subFileName.textContent = subFileInput.files[0].name;
        subFileName.classList.remove("hidden");
      }
      // Enable submit button if file is selected and form is ready
      if (submitProjectBtn) {
        const hasValidEnrolment = selectedProjectEnrolment() !== null;
        submitProjectBtn.disabled = !hasValidEnrolment;
      }
    }
  }

  if (projectSubmitForm) {
    projectSubmitForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const selectedEnrolment = selectedProjectEnrolment();
      if (!selectedEnrolment) {
        setProjectMsg("No active course is available for a capstone submission.", "error");
        return;
      }

      const project_title = subProjectTitle ? subProjectTitle.value.trim() : "";
      const notes = subProjectNotes ? subProjectNotes.value.trim() : "";

      if (projectSubmitMsg) {
        projectSubmitMsg.textContent = "";
        projectSubmitMsg.className = "alert-box hidden";
      }

      if (!project_title) {
        setProjectMsg("Please enter your project title.", "error"); return;
      }

      const isFileMode = subTabFile && subTabFile.classList.contains("active");
      let project_url = "";

      // --- File upload path ---
      if (isFileMode) {
        if (!subFileInput || !subFileInput.files.length) {
          setProjectMsg("Please choose a file to upload.", "error"); return;
        }

        if (submitProjectBtn) { submitProjectBtn.disabled = true; submitProjectBtn.textContent = "Uploading file…"; }
        if (subUploadProgress) subUploadProgress.classList.remove("hidden");
        if (subProgressBar) subProgressBar.style.width = "30%";
        if (subUploadStatus) { subUploadStatus.textContent = "Uploading to storage…"; subUploadStatus.classList.remove("hidden"); }

        try {
          const fd = new FormData();
          fd.append("file", subFileInput.files[0]);
          fd.append("purpose", "submissions");
          const upRes = await fetch("/api/portal/upload", { method: "POST", credentials: "same-origin", body: fd });
          if (upRes.status === 401) { window.location.href = "/portal/login/"; return; }
          if (subProgressBar) subProgressBar.style.width = "80%";
          const upData = await upRes.json().catch(() => ({}));
          if (!upRes.ok || !upData.ok) throw new Error(upData.message || "File upload failed.");
          project_url = upData.url;
          if (subProgressBar) subProgressBar.style.width = "100%";
          if (subUploadStatus) subUploadStatus.textContent = "File uploaded. Submitting project…";
        } catch (err) {
          setProjectMsg(err.message, "error");
          if (submitProjectBtn) { submitProjectBtn.disabled = false; submitProjectBtn.textContent = "Submit project"; }
          if (subUploadProgress) subUploadProgress.classList.add("hidden");
          if (subUploadStatus) subUploadStatus.classList.add("hidden");
          return;
        }
      } else {
        // --- URL path ---
        project_url = subProjectUrl ? subProjectUrl.value.trim() : "";
        if (!project_url) {
          setProjectMsg("Enter your project link.", "error"); return;
        }
        if (submitProjectBtn) { submitProjectBtn.disabled = true; submitProjectBtn.textContent = "Submitting…"; }
      }

      try {
        const res = await fetch("/api/portal/submit-project", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ enrolment_id: selectedEnrolment.enrolment_id, project_title, project_url, notes }),
        });

        if (res.status === 401) {
          window.location.href = "/portal/login/";
          return;
        }

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || "Failed to submit project.");

        setProjectMsg(data.message, "success");
        if (data.submission) {
          selectedEnrolment.project_submission = data.submission;
          renderProjectSubmission(data.submission);
        }
        if (subFileName) { subFileName.textContent = ""; subFileName.classList.add("hidden"); }
        if (subUploadProgress) subUploadProgress.classList.add("hidden");
        if (subUploadStatus) subUploadStatus.classList.add("hidden");
        if (subProgressBar) subProgressBar.style.width = "0%";
      } catch (err) {
        setProjectMsg(err.message, "error");
      } finally {
        if (submitProjectBtn) {
          submitProjectBtn.disabled = false;
          submitProjectBtn.textContent = "Resubmit project";
        }
      }
    });
  }

  function setProjectMsg(msg, type) {
    if (!projectSubmitMsg) return;
    projectSubmitMsg.textContent = msg;
    projectSubmitMsg.className = `alert-box alert-${type}`;
    projectSubmitMsg.classList.remove("hidden");
  }

  // Handle Statement Sheet Modal
  if (viewStatementBtn && statementModal) {
    viewStatementBtn.addEventListener("click", () => {
      populateStatement();
      statementModal.classList.remove("hidden");
    });
  }

  if (printSheetBtn) {
    printSheetBtn.addEventListener("click", () => window.print());
  }

  if (closeSheetBtn && statementModal) {
    closeSheetBtn.addEventListener("click", () => statementModal.classList.add("hidden"));
  }

  if (statementModal) {
    statementModal.addEventListener("click", (e) => {
      if (e.target === statementModal) statementModal.classList.add("hidden");
    });
  }

  // Attendance History Modal
  if (metricAttendanceCard && attendanceModal) {
    metricAttendanceCard.addEventListener("click", () => {
      openAttendanceModal();
      attendanceModal.classList.remove("hidden");
    });
    metricAttendanceCard.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        metricAttendanceCard.click();
      }
    });
  }

  if (closeAttModalBtn && attendanceModal) {
    closeAttModalBtn.addEventListener("click", () => attendanceModal.classList.add("hidden"));
  }

  if (attendanceModal) {
    attendanceModal.addEventListener("click", (e) => {
      if (e.target === attendanceModal) attendanceModal.classList.add("hidden");
    });
  }

  if (attCourseSelect) {
    attCourseSelect.addEventListener("change", () => {
      populateAttendanceFor(attCourseSelect.value);
    });
  }

  function openAttendanceModal() {
    if (attCourseSelect) {
      attCourseSelect.innerHTML = currentEnrolments.map((e) => `
        <option value="${escapeHtml(e.enrolment_id)}">${escapeHtml(e.course_title)}</option>
      `).join("");
      const primary = currentEnrolments.find((e) => e.status === "active") || currentEnrolments[0];
      if (primary) attCourseSelect.value = primary.enrolment_id;
    }
    populateAttendanceFor(attCourseSelect ? attCourseSelect.value : "");
  }

  function populateAttendanceFor(enrolmentId) {
    const enrolment = currentEnrolments.find((e) => e.enrolment_id === enrolmentId);
    populateAttendanceStats(enrolment?.attendance || null);
  }

  function populateAttendanceStats(att) {
    if (!att) att = { total_classes: 0, attended_classes: 0, percentage: 0, logs: [], streak: 0 };
    const total = att.total_classes || 0;
    const attended = att.attended_classes || 0;
    const pct = total > 0 ? Math.round((attended / total) * 100) : 0;

    if (attTotalClasses) attTotalClasses.textContent = total;
    if (attAttendedClasses) attAttendedClasses.textContent = attended;
    if (attRatePct) {
      attRatePct.textContent = `${pct}%`;
      attRatePct.className = pct >= 75 ? "att-rate-pct att-good" : pct >= 50 ? "att-rate-pct att-moderate" : "att-rate-pct att-needs-improvement";
    }

    // Attendance progress bar
    if (attendanceProgressBar) {
      attendanceProgressBar.style.width = `${pct}%`;
      attendanceProgressBar.setAttribute("aria-valuenow", pct);
      attendanceProgressBar.setAttribute("aria-valuemin", 0);
      attendanceProgressBar.setAttribute("aria-valuemax", 100);
    }

    // Streak badge
    if (attendanceStreakBadge && att.streak > 0) {
      attendanceStreakBadge.textContent = `${att.streak} day${att.streak !== 1 ? "s" : ""} streak`;
      attendanceStreakBadge.className = `att-streak-badge${att.streak >= 10 ? "-excellent" : ""}`;
      attendanceStreakBadge.classList.remove("hidden");
    } else if (attendanceStreakBadge) {
      attendanceStreakBadge.classList.add("hidden");
    }

    if (attLogBody) {
      const logs = Array.isArray(att.logs) ? att.logs : [];
      if (logs.length === 0) {
        attLogBody.innerHTML = `<tr><td colspan="2" class="text-center py-2">No roll-call sessions recorded yet.</td></tr>`;
      } else {
        attLogBody.innerHTML = logs.map((l) => {
          const isPres = l.status === "present";
          const pill = isPres
            ? `<span class="badge-att-present">Present</span>`
            : `<span class="badge-att-absent">Absent</span>`;
          return `
            <tr>
              <td><strong>${escapeHtml(l.date)}</strong></td>
              <td>${pill}</td>
            </tr>
          `;
        }).join("");
      }
    }

    // Render simple sparkline chart if we have enough data points
    if (attendanceSparklineCanvas && logs.length > 2) {
      renderSparkline(attendanceSparklineCanvas, logs.map((l) => l.status === "present"));
    }
  }

  function populateStatement() {
    if (!currentStudent) return;
    const s = currentStudent;
    const total = Number(s.total_fee || 0);
    const paid = Number(s.amount_paid || 0);
    const bal = Math.max(0, Number(s.balance_due || 0));

    if (stmtName) stmtName.textContent = s.name;
    if (stmtId) stmtId.textContent = s.student_id;
    if (stmtCourse) stmtCourse.textContent = s.course_title;
    if (stmtBatch) stmtBatch.textContent = s.batch_schedule || "Regular Class Batch";
    if (stmtPhone) stmtPhone.textContent = s.phone;
    if (stmtDate) {
      stmtDate.textContent = s.enrolled_at
        ? new Date(s.enrolled_at).toLocaleDateString("en-NG", { year: "numeric", month: "short", day: "numeric" })
        : "Confirmed";
    }

    if (stmtTotal) stmtTotal.textContent = `₦${total.toLocaleString("en-NG")}`;
    if (stmtPaid) stmtPaid.textContent = `₦${paid.toLocaleString("en-NG")}`;
    if (stmtBalance) stmtBalance.textContent = `₦${bal.toLocaleString("en-NG")}`;

    if (stmtStatusPill) {
      if (bal === 0) {
        stmtStatusPill.textContent = "TUITION FULLY CLEARED";
        stmtStatusPill.className = "stmt-status status-cleared";
      } else {
        stmtStatusPill.textContent = "PARTIAL PAYMENT (BALANCE DUE)";
        stmtStatusPill.className = "stmt-status status-due";
      }
    }

    if (stmtPaymentsBody) {
      const paymentsList = Array.isArray(s.payments) ? s.payments : [];
      const adjustmentList = Array.isArray(s.adjustments) ? s.adjustments : [];
      const rows = [
        ...paymentsList.map((p) => ({
          at: p.paid_at,
          reference: p.reference || "OCA-REF",
          receipt: p.reference || "",
          label: p.channel === "card" || p.channel === "paystack"
            ? "Online Paystack"
            : p.channel === "pos_at_center"
            ? "POS Terminal at Center"
            : p.channel === "bank_transfer"
            ? "Bank Transfer"
            : "Cash at Center Desk",
          amount: Number(p.amount_paid || 0),
          balance: Number(p.balance_due || 0),
        })),
        ...adjustmentList.map((a) => ({
          at: a.created_at,
          reference: a.reference || "OCA-ADJ",
          receipt: "",
          label: `${a.kind === "refund" ? "Refund paid out" : "Fee waiver"}${a.course_title ? ` · ${a.course_title}` : ""}`,
          amount: a.kind === "refund" ? -Math.round(Number(a.amount_kobo || 0) / 100) : Math.round(Number(a.amount_kobo || 0) / 100),
          balance: null,
        })),
      ].sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0));

      if (rows.length === 0) {
        stmtPaymentsBody.innerHTML = `<tr><td colspan="5" class="text-center py-2">No payment transactions recorded yet.</td></tr>`;
      } else {
        stmtPaymentsBody.innerHTML = rows.map((p) => {
          const dt = p.at
            ? new Date(p.at).toLocaleDateString("en-NG", { year: "numeric", month: "short", day: "numeric" })
            : "Confirmed";
          const amountText = p.amount < 0
            ? `−₦${Math.abs(p.amount).toLocaleString("en-NG")}`
            : `₦${p.amount.toLocaleString("en-NG")}`;
          return `
            <tr>
              <td>${escapeHtml(dt)}</td>
              <td>
                <code>${escapeHtml(p.reference)}</code>
                ${p.receipt ? `<br><a class="text-link" href="/payment-success/?ref=${encodeURIComponent(p.receipt)}" target="_blank" rel="noopener noreferrer">Receipt <span class="sr-only">(opens in a new tab)</span></a>` : ""}
              </td>
              <td>${escapeHtml(p.label)}</td>
              <td><strong>${amountText}</strong></td>
              <td>${p.balance === null ? "—" : `₦${p.balance.toLocaleString("en-NG")}`}</td>
            </tr>
          `;
        }).join("");
      }
    }
  }

  // ---- Course Syllabus & Learning Roadmap ----
  function updateSyllabusProgressBadge() {
    if (!syllabusProgressPill) return;
    const total = syllabusSelection.total;
    const checkedCount = Object.values(syllabusSelection.map).filter(Boolean).length;
    const pct = total > 0 ? Math.round((checkedCount / total) * 100) : 0;
    syllabusProgressPill.textContent = `${checkedCount} / ${total} Completed (${pct}%)`;
    syllabusProgressPill.className = pct === 100 && total > 0
      ? "syllabus-progress-badge syllabus-progress-complete"
      : "syllabus-progress-badge";
  }

  function renderSyllabus(enrolment) {
    if (!enrolment) {
      if (syllabusDuration) syllabusDuration.textContent = "—";
      if (syllabusLevel) syllabusLevel.textContent = "—";
      if (syllabusToolsWrap) syllabusToolsWrap.innerHTML = "";
      if (syllabusOutcomesList) {
        syllabusOutcomesList.innerHTML = `<li class="syllabus-empty-item">Choose a course to see its topics.</li>`;
      }
      syllabusSelection = { enrolmentId: "", map: {}, total: 0 };
      updateSyllabusProgressBadge();
      return;
    }

    if (syllabusDuration) syllabusDuration.textContent = enrolment.duration || "6 weeks";
    if (syllabusLevel) syllabusLevel.textContent = enrolment.level || "Beginner";

    if (syllabusToolsWrap) {
      const tools = Array.isArray(enrolment.tools) ? enrolment.tools : [];
      syllabusToolsWrap.innerHTML = tools.length > 0
        ? tools.map((t) => `<span class="tool-pill">${escapeHtml(t)}</span>`).join("")
        : `<span class="text-muted">Standard lab tools</span>`;
    }

    if (!syllabusOutcomesList) return;
    const outcomes = Array.isArray(enrolment.outcomes) ? enrolment.outcomes : [];
    const modules = (Array.isArray(enrolment.modules) ? enrolment.modules : [])
      .filter((item) => item && Array.isArray(item.topics) && item.topics.length > 0);
    const topicCount = modules.length > 0
      ? modules.reduce((total, item) => total + item.topics.length, 0)
      : outcomes.length;
    if (topicCount === 0) {
      syllabusOutcomesList.innerHTML = `<li class="syllabus-empty-item">Weekly hands-on lab practicals are assigned by your trainer during class.</li>`;
      syllabusSelection = { enrolmentId: "", map: {}, total: 0 };
      updateSyllabusProgressBadge();
      return;
    }

    // Ticks come from the student account, so they follow the student to any device.
    const rawProgress = enrolment.topic_progress;
    const completedMap = {};
    if (rawProgress && typeof rawProgress === "object" && !Array.isArray(rawProgress)) {
      for (const [idx, done] of Object.entries(rawProgress)) {
        const numericIndex = Number(idx);
        if (done && Number.isInteger(numericIndex) && numericIndex >= 0 && numericIndex < topicCount) {
          completedMap[numericIndex] = true;
        }
      }
    }

    const checklistItem = (text, idx) => {
      const isChecked = !!completedMap[idx];
      return `
        <li class="syllabus-checklist-item">
          <label class="syllabus-item-label">
            <input type="checkbox" class="syllabus-checkbox" data-index="${idx}" ${isChecked ? "checked" : ""}>
            <span class="syllabus-item-text">${escapeHtml(text)}</span>
          </label>
        </li>
      `;
    };

    syllabusSelection = { enrolmentId: enrolment.enrolment_id || "", map: completedMap, total: topicCount };
    if (modules.length > 0) {
      let flatIndex = 0;
      syllabusOutcomesList.innerHTML = modules.map((item) => {
        const weekBadge = item.week
          ? `<span class="syllabus-module-week">Week ${escapeHtml(String(item.week))}</span>`
          : "";
        const topicsHtml = item.topics.map((topic) => {
          const idx = flatIndex;
          flatIndex += 1;
          return checklistItem(topic, idx);
        }).join("");
        return `
          <li class="syllabus-module-group">
            <div class="syllabus-module-head">
              ${weekBadge}
              <h4 class="syllabus-module-title">${escapeHtml(item.title || "")}</h4>
            </div>
            ${item.lab ? `<p class="syllabus-module-lab"><strong>Lab:</strong> ${escapeHtml(item.lab)}</p>` : ""}
            <ul class="syllabus-checklist syllabus-checklist-nested">${topicsHtml}</ul>
          </li>
        `;
      }).join("");
    } else {
      syllabusOutcomesList.innerHTML = outcomes.map((item, idx) => checklistItem(item, idx)).join("");
    }

    updateSyllabusProgressBadge();
  }

  if (syllabusOutcomesList) {
    syllabusOutcomesList.addEventListener("change", async (e) => {
      if (!e.target.classList.contains("syllabus-checkbox")) return;
      const checkbox = e.target;
      const enrolmentId = syllabusSelection.enrolmentId;
      if (!enrolmentId) return;
      const idx = checkbox.getAttribute("data-index");
      const completed = checkbox.checked;
      syllabusSelection.map[idx] = completed;
      updateSyllabusProgressBadge();
      if (syllabusSaveNote) syllabusSaveNote.textContent = "Saving…";
      try {
        const res = await fetch("/api/portal/topic-progress", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enrolment_id: enrolmentId, topic_index: Number(idx), completed }),
        });
        if (!res.ok) throw new Error("save failed");
        if (syllabusSaveNote) syllabusSaveNote.textContent = "Progress is saved to your student account.";
      } catch {
        // Put the tick back so the screen matches what the account holds.
        checkbox.checked = !completed;
        syllabusSelection.map[idx] = !completed;
        updateSyllabusProgressBadge();
        if (syllabusSaveNote) {
          syllabusSaveNote.textContent = "Could not save that tick. Check your connection and try again.";
        }
      }
    });
  }

  // ---- Virtual Student ID Card Modal ----
  function populateIdCard(s) {
    if (!s) return;
    const enrolments = Array.isArray(s.enrolments) ? s.enrolments : [];
    const active = enrolments.find((e) => e.status === "active") || enrolments[0] || null;
    const cert = active?.certificate || (enrolments.find((e) => e.certificate)?.certificate) || null;
    const verifyCode = cert?.code || "";
    const verifyUrl = verifyCode
      ? `https://ict.ocatech.workers.dev/verify/?code=${encodeURIComponent(verifyCode)}`
      : "https://ict.ocatech.workers.dev/verify/";

    if (idCardName) idCardName.textContent = s.name;
    if (idCardNumber) idCardNumber.textContent = s.student_id;
    if (idCardCourse) idCardCourse.textContent = active?.course_title || s.course_title || "OCATECH student";
    if (idCardBatch) idCardBatch.textContent = active?.batch_schedule || s.batch_schedule || "Regular class schedule";

    if (idAvatarCircle) {
      const parts = (s.name || "").trim().split(/\s+/).filter(Boolean);
      const initials = parts.length >= 2
        ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
        : (s.name ? s.name.slice(0, 2).toUpperCase() : "ST");
      idAvatarCircle.textContent = initials;
    }

    const qrLabel = document.querySelector("#id-qr-label");
    const verifyWrap = document.querySelector("#id-card-verify-wrap");
    const verifyNote = document.querySelector("#id-card-verify-note");
    if (idQrContainer) {
      if (verifyCode) {
        idQrContainer.innerHTML = QRCode.generateSVG(verifyUrl, 100);
        if (qrLabel) qrLabel.textContent = "Scan to verify certificate";
        if (verifyWrap) verifyWrap.classList.remove("hidden");
        if (verifyNote) verifyNote.textContent = `Certificate code: ${verifyCode}`;
      } else {
        idQrContainer.innerHTML = `<div class="id-qr-empty">No certificate yet</div>`;
        if (qrLabel) qrLabel.textContent = "Certificate not issued yet";
        if (verifyWrap) verifyWrap.classList.remove("hidden");
        if (verifyNote) verifyNote.textContent = "A certificate QR code appears here after your course is completed and the certificate is issued.";
      }
    }

    if (idCardVerifyLink) {
      idCardVerifyLink.href = verifyUrl;
      idCardVerifyLink.textContent = verifyCode ? verifyUrl : "https://ict.ocatech.workers.dev/verify/";
    }
  }

  if (viewIdCardBtn && idCardModal) {
    viewIdCardBtn.addEventListener("click", () => {
      populateIdCard(currentStudent);
      idCardModal.classList.remove("hidden");
    });
  }

  if (printIdCardBtn) {
    printIdCardBtn.addEventListener("click", () => window.print());
  }

  if (closeIdCardBtn && idCardModal) {
    closeIdCardBtn.addEventListener("click", () => idCardModal.classList.add("hidden"));
  }

  if (idCardModal) {
    idCardModal.addEventListener("click", (e) => {
      if (e.target === idCardModal) idCardModal.classList.add("hidden");
    });
  }

  // Standalone QR Code Generator (Zero external dependencies)
  const QRCode = (() => {
    const PAD0 = 0xec, PAD1 = 0x11;

    function QRBitBuffer() {
      this.buffer = [];
      this.length = 0;
    }
    QRBitBuffer.prototype = {
      get: function(index) { return ((this.buffer[Math.floor(index / 8)] >>> (7 - index % 8)) & 1) == 1; },
      put: function(num, length) { for (let i = 0; i < length; i++) this.putBit(((num >>> (length - i - 1)) & 1) == 1); },
      putBit: function(bit) {
        const bufIndex = Math.floor(this.length / 8);
        if (this.buffer.length <= bufIndex) this.buffer.push(0);
        if (bit) this.buffer[bufIndex] |= (0x80 >>> (this.length % 8));
        this.length++;
      }
    };

    const QRMath = {
      glog: function(n) { if (n < 1) throw new Error("glog(" + n + ")"); return QRMath.LOG_TABLE[n]; },
      gexp: function(n) {
        while (n < 0) n += 255;
        while (n >= 255) n -= 255;
        return QRMath.EXP_TABLE[n];
      },
      EXP_TABLE: new Array(256),
      LOG_TABLE: new Array(256)
    };
    for (let i = 0; i < 8; i++) QRMath.EXP_TABLE[i] = 1 << i;
    for (let i = 8; i < 256; i++) QRMath.EXP_TABLE[i] = QRMath.EXP_TABLE[i - 4] ^ QRMath.EXP_TABLE[i - 5] ^ QRMath.EXP_TABLE[i - 6] ^ QRMath.EXP_TABLE[i - 8];
    for (let i = 0; i < 255; i++) QRMath.LOG_TABLE[QRMath.EXP_TABLE[i]] = i;

    function QRPolynomial(num, shift) {
      let offset = 0;
      while (offset < num.length && num[offset] == 0) offset++;
      this.num = new Array(num.length - offset + shift);
      for (let i = 0; i < num.length - offset; i++) this.num[i] = num[i + offset];
      for (let i = 0; i < shift; i++) this.num[this.num.length - shift + i] = 0;
    }
    QRPolynomial.prototype = {
      getLength: function() { return this.num.length; },
      get: function(index) { return this.num[index]; },
      multiply: function(e) {
        const num = new Array(this.getLength() + e.getLength() - 1);
        for (let i = 0; i < this.getLength(); i++) {
          for (let j = 0; j < e.getLength(); j++) {
            num[i + j] ^= QRMath.gexp(QRMath.glog(this.get(i)) + QRMath.glog(e.get(j)));
          }
        }
        return new QRPolynomial(num, 0);
      },
      mod: function(e) {
        if (this.getLength() - e.getLength() < 0) return this;
        const ratio = QRMath.glog(this.get(0)) - QRMath.glog(e.get(0));
        const num = new Array(this.getLength());
        for (let i = 0; i < this.getLength(); i++) num[i] = this.get(i);
        for (let i = 0; i < e.getLength(); i++) num[i] ^= QRMath.gexp(QRMath.glog(e.get(i)) + ratio);
        return new QRPolynomial(num, 0).mod(e);
      }
    };

    const QRRSBlock = {
      TOTAL_DATA: [0, 16, 28, 44, 64, 86, 108, 124, 154, 182, 216],
      TOTAL_EC:   [0, 10, 16, 26, 36, 48, 64,  72,  88,  110, 130],
      RS_BLOCKS: [
        [],
        [[1, 26, 16]],
        [[1, 44, 28]],
        [[1, 70, 44]],
        [[2, 50, 32]],
        [[2, 67, 43]],
        [[4, 43, 27]],
        [[4, 49, 31]],
        [[4, 60, 38]],
        [[5, 58, 36]],
        [[5, 69, 43]]
      ]
    };

    function QRCodeModel(typeNumber) {
      this.typeNumber = typeNumber;
      this.modules = null;
      this.moduleCount = 0;
      this.dataList = [];
    }
    QRCodeModel.prototype = {
      addData: function(data) { this.dataList.push(data); },
      isDark: function(row, col) { return this.modules[row][col]; },
      getModuleCount: function() { return this.moduleCount; },
      make: function() {
        this.moduleCount = this.typeNumber * 4 + 17;
        this.modules = new Array(this.moduleCount);
        for (let row = 0; row < this.moduleCount; row++) {
          this.modules[row] = new Array(this.moduleCount);
          for (let col = 0; col < this.moduleCount; col++) this.modules[row][col] = null;
        }
        this.setupPositionProbePattern(0, 0);
        this.setupPositionProbePattern(this.moduleCount - 7, 0);
        this.setupPositionProbePattern(0, this.moduleCount - 7);
        this.setupPositionAdjustPattern();
        this.setupTimingPattern();
        this.setupTypeInfo();
        this.mapData(this.createData(), 0);
      },
      setupPositionProbePattern: function(row, col) {
        for (let r = -1; r <= 7; r++) {
          if (row + r <= -1 || this.moduleCount <= row + r) continue;
          for (let c = -1; c <= 7; c++) {
            if (col + c <= -1 || this.moduleCount <= col + c) continue;
            if ((0 <= r && r <= 6 && (c == 0 || c == 6)) || (0 <= c && c <= 6 && (r == 0 || r == 6)) || (2 <= r && r <= 4 && 2 <= c && c <= 4)) {
              this.modules[row + r][col + c] = true;
            } else {
              this.modules[row + r][col + c] = false;
            }
          }
        }
      },
      setupTimingPattern: function() {
        for (let i = 8; i < this.moduleCount - 8; i++) {
          if (this.modules[i][6] === null) this.modules[i][6] = (i % 2 == 0);
          if (this.modules[6][i] === null) this.modules[6][i] = (i % 2 == 0);
        }
      },
      setupPositionAdjustPattern: function() {
        const pos = [
          [], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]
        ][this.typeNumber] || [];
        for (let i = 0; i < pos.length; i++) {
          for (let j = 0; j < pos.length; j++) {
            const row = pos[i], col = pos[j];
            if (this.modules[row][col] !== null) continue;
            for (let r = -2; r <= 2; r++) {
              for (let c = -2; c <= 2; c++) {
                this.modules[row + r][col + c] = (Math.abs(r) == 2 || Math.abs(c) == 2 || (r == 0 && c == 0));
              }
            }
          }
        }
      },
      setupTypeInfo: function() {
        const bits = 0x5412;
        for (let i = 0; i < 15; i++) {
          const mod = ((bits >> i) & 1) == 1;
          if (i < 6) this.modules[i][8] = mod;
          else if (i < 8) this.modules[i + 1][8] = mod;
          else this.modules[this.moduleCount - 15 + i][8] = mod;

          if (i < 8) this.modules[8][this.moduleCount - i - 1] = mod;
          else if (i < 9) this.modules[8][15 - i - 1 + 1] = mod;
          else this.modules[8][15 - i - 1] = mod;
        }
        this.modules[this.moduleCount - 8][8] = true;
      },
      createData: function() {
        const buffer = new QRBitBuffer();
        buffer.put(4, 4);
        const text = this.dataList.join("");
        const bytes = [];
        for (let i = 0; i < text.length; i++) bytes.push(text.charCodeAt(i) & 0xff);
        buffer.put(bytes.length, this.typeNumber < 10 ? 8 : 16);
        for (let i = 0; i < bytes.length; i++) buffer.put(bytes[i], 8);

        const totalDataCount = QRRSBlock.TOTAL_DATA[this.typeNumber];
        if (buffer.length + 4 <= totalDataCount * 8) buffer.put(0, 4);
        while (buffer.length % 8 != 0) buffer.putBit(false);
        while (true) {
          if (buffer.length >= totalDataCount * 8) break;
          buffer.put(PAD0, 8);
          if (buffer.length >= totalDataCount * 8) break;
          buffer.put(PAD1, 8);
        }
        return this.createBytes(buffer);
      },
      createBytes: function(buffer) {
        const rsBlocks = QRRSBlock.RS_BLOCKS[this.typeNumber];
        let offset = 0;
        const dcdata = [], ecdata = [];
        for (let r = 0; r < rsBlocks.length; r++) {
          const count = rsBlocks[r][0], totalCount = rsBlocks[r][1], dataCount = rsBlocks[r][2];
          const ecCount = totalCount - dataCount;
          for (let c = 0; c < count; c++) {
            const raw = [];
            for (let i = 0; i < dataCount; i++) raw.push(buffer.buffer[i + offset]);
            offset += dataCount;
            const rsPoly = this.getErrorCorrectPolynomial(ecCount);
            const rawPoly = new QRPolynomial(raw, rsPoly.getLength() - 1);
            const modPoly = rawPoly.mod(rsPoly);
            const ec = new Array(rsPoly.getLength() - 1);
            for (let i = 0; i < ec.length; i++) {
              const modIndex = i + modPoly.getLength() - ec.length;
              ec[i] = (modIndex >= 0) ? modPoly.get(modIndex) : 0;
            }
            dcdata.push(raw);
            ecdata.push(ec);
          }
        }
        const totalCodeCount = QRRSBlock.TOTAL_DATA[this.typeNumber] + QRRSBlock.TOTAL_EC[this.typeNumber];
        const data = new Array(totalCodeCount);
        let index = 0;
        let maxDc = 0, maxEc = 0;
        for (let i = 0; i < dcdata.length; i++) {
          if (dcdata[i].length > maxDc) maxDc = dcdata[i].length;
          if (ecdata[i].length > maxEc) maxEc = ecdata[i].length;
        }
        for (let i = 0; i < maxDc; i++) {
          for (let r = 0; r < dcdata.length; r++) {
            if (i < dcdata[r].length) data[index++] = dcdata[r][i];
          }
        }
        for (let i = 0; i < maxEc; i++) {
          for (let r = 0; r < ecdata.length; r++) {
            if (i < ecdata[r].length) data[index++] = ecdata[r][i];
          }
        }
        return data;
      },
      getErrorCorrectPolynomial: function(errorCorrectLength) {
        let a = new QRPolynomial([1], 0);
        for (let i = 0; i < errorCorrectLength; i++) {
          a = a.multiply(new QRPolynomial([1, QRMath.gexp(i)], 0));
        }
        return a;
      },
      mapData: function(data, maskPattern) {
        let inc = -1, row = this.moduleCount - 1, bitIndex = 7, byteIndex = 0;
        for (let col = this.moduleCount - 1; col > 0; col -= 2) {
          if (col == 6) col--;
          while (true) {
            for (let c = 0; c < 2; c++) {
              if (this.modules[row][col - c] === null) {
                let dark = false;
                if (byteIndex < data.length) {
                  dark = ((data[byteIndex] >>> bitIndex) & 1) == 1;
                }
                const mask = ((row + col - c) % 2 == 0);
                if (mask) dark = !dark;
                this.modules[row][col - c] = dark;
                bitIndex--;
                if (bitIndex == -1) { byteIndex++; bitIndex = 7; }
              }
            }
            row += inc;
            if (row < 0 || this.moduleCount <= row) {
              row -= inc; inc = -inc; break;
            }
          }
        }
      }
    };

    return {
      generateSVG: function(text, size = 100) {
        const len = text.length;
        let typeNum = 1;
        const limits = [0, 14, 26, 42, 62, 84, 106, 122, 152, 180, 213];
        for (let i = 1; i <= 10; i++) {
          if (len <= limits[i]) { typeNum = i; break; }
        }
        const qr = new QRCodeModel(typeNum);
        qr.addData(text);
        qr.make();
        const count = qr.getModuleCount();
        const paths = [];
        for (let r = 0; r < count; r++) {
          for (let c = 0; c < count; c++) {
            if (qr.isDark(r, c)) {
              paths.push(`M${c},${r}h1v1h-1z`);
            }
          }
        }
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${count} ${count}" width="${size}" height="${size}" aria-hidden="true" shape-rendering="crispEdges"><rect width="${count}" height="${count}" fill="#ffffff"/><path d="${paths.join("")}" fill="#071125"/></svg>`;
      }
    };
  })();

  // ---- Simple sparkline chart for attendance trend ----
  function renderSparkline(canvas, data) {
    if (!canvas || data.length === 0) return;
    const width = canvas.width || 120;
    const height = canvas.height || 30;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, width, height);
    if (!ctx) return;
    ctx.fillStyle = "#071125";
    ctx.strokeStyle = "#071125";
    ctx.lineWidth = 2;
    ctx.beginPath();
    const pointCount = data.length;
    const stepX = width / (pointCount - 1 || 1);
    let y0 = height / 2;
    ctx.moveTo(0, y0);
    for (let i = 0; i < pointCount; i++) {
      const y = y0 - (data[i] ? (data[i] / 100) * (height * 0.4) : 0);
      if (i === 0) ctx.moveTo(i * stepX, y); else ctx.lineTo(i * stepX, y);
    }
    ctx.lineTo(width, height / 2);
    ctx.lineTo(0, height / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  function escapeHtml(str) {
    if (!str) return "";
    return str.replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  init();

  // Register service worker for PWA / offline support
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/portal-sw.js', { scope: '/' }).catch(() => {
        // SW registration is non-critical; silently ignore failures
      });
    });
  }
})();
