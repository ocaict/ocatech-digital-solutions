(() => {
  const loginSection = document.querySelector("#admin-login-section");
  const dashboardSection = document.querySelector("#admin-dashboard-section");

  const loginForm = document.querySelector("#admin-login-form");
  const adminEmailInput = document.querySelector("#admin-email");
  const passInput = document.querySelector("#admin-password");
  const loginError = document.querySelector("#admin-login-error");
  const loginBtn = document.querySelector("#admin-login-submit");
  const logoutBtn = document.querySelector("#admin-logout-btn");
  const actorBadge = document.querySelector("#admin-actor-badge");
  const adminNdpaBox = document.querySelector("#admin-ndpa-box");
  const staffCard = document.querySelector("#admin-staff-card");
  const staffMsg = document.querySelector("#staff-msg");
  const staffInviteLinkBox = document.querySelector("#staff-invite-link-box");
  const staffCreateForm = document.querySelector("#staff-create-form");
  const staffTableBody = document.querySelector("#staff-table-body");
  const auditTableBody = document.querySelector("#audit-table-body");
  const refreshAuditBtn = document.querySelector("#refresh-audit-btn");

  // Free Groq model picker (owner only)
  const aiTabButton = document.querySelector("#admin-tab-ai");
  const aiTabPanel = document.querySelector("#admin-panel-ai");
  const aiModelForm = document.querySelector("#ai-model-form");
  const aiModelSelect = document.querySelector("#ai-model-select");
  const aiModelMsg = document.querySelector("#ai-model-msg");
  const aiModelSubmit = document.querySelector("#ai-model-submit");

  // Search & List
  const searchInput = document.querySelector("#admin-search-input");
  const studentsTbody = document.querySelector("#students-table-body");
  const refreshStudentsBtn = document.querySelector("#refresh-students-btn");
  const exportCsvBtn = document.querySelector("#export-csv-btn");
  const studentCountBadge = document.querySelector("#student-count-badge");

  // Summary Metrics Elements
  const metricBilled = document.querySelector("#admin-metric-billed");
  const metricCollected = document.querySelector("#admin-metric-collected");
  const metricOutstanding = document.querySelector("#admin-metric-outstanding");
  const metricCounts = document.querySelector("#admin-metric-counts");

  // Walk-in Form
  const walkinForm = document.querySelector("#walkin-form");
  const walkinMsg = document.querySelector("#walkin-msg");
  const walkinSubmitBtn = document.querySelector("#walkin-submit-btn");

  // Add Material Form
  const matForm = document.querySelector("#mat-form");
  const matMsg = document.querySelector("#mat-msg");
  const matSubmitBtn = document.querySelector("#mat-submit-btn");
  const matTabUrl = document.querySelector("#mat-tab-url");
  const matTabFile = document.querySelector("#mat-tab-file");
  const matUrlMode = document.querySelector("#mat-url-mode");
  const matFileMode = document.querySelector("#mat-file-mode");
  const matFileDrop = document.querySelector("#mat-file-drop");
  const matFileInput = document.querySelector("#mat-file");
  const matFileName = document.querySelector("#mat-file-name");
  const matUploadProgress = document.querySelector("#mat-upload-progress");
  const matProgressBar = document.querySelector("#mat-progress-bar");
  const matUploadStatus = document.querySelector("#mat-upload-status");

  // Receipt & Statement Elements
  const receiptAlert = document.querySelector("#admin-receipt-alert");
  const receiptText = document.querySelector("#admin-receipt-text");
  const quickPrintBtn = document.querySelector("#quick-print-receipt");
  const quickWaBtn = document.querySelector("#quick-wa-receipt");
  const dismissReceiptBtn = document.querySelector("#dismiss-receipt-btn");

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

  // Attendance Elements
  const attDateInput = document.querySelector("#att-date-input");
  const attBatchFilter = document.querySelector("#att-batch-filter");
  const loadAttendanceBtn = document.querySelector("#load-attendance-btn");
  const attTableBody = document.querySelector("#attendance-table-body");
  const attSummaryPill = document.querySelector("#att-summary-pill");

  // Project Submissions Elements
  const refreshProjectsBtn = document.querySelector("#refresh-projects-btn");
  const projectsTableBody = document.querySelector("#projects-table-body");

  // Broadcast Elements
  const broadcastBatch = document.querySelector("#broadcast-batch");
  const broadcastPrefix = document.querySelector("#broadcast-prefix");
  const broadcastBody = document.querySelector("#broadcast-body");
  const copyBroadcastPhonesBtn = document.querySelector("#copy-broadcast-phones-btn");
  const copyBroadcastTextBtn = document.querySelector("#copy-broadcast-text-btn");
  const broadcastResultBadge = document.querySelector("#broadcast-result-badge");

  // Edit Student Modal Elements
  const editModal = document.querySelector("#edit-student-modal");
  const editForm = document.querySelector("#edit-student-form");
  const editMsg = document.querySelector("#edit-student-msg");
  const editId = document.querySelector("#edit-student-id");
  const editName = document.querySelector("#edit-student-name");
  const editPhone = document.querySelector("#edit-student-phone");
  const editEmail = document.querySelector("#edit-student-email");
  const closeEditModalBtn = document.querySelector("#close-edit-modal-btn");
  const cancelEditBtn = document.querySelector("#cancel-edit-btn");
  const exportStudentJsonBtn = document.querySelector("#export-student-json-btn");
  const eraseStudentBtn = document.querySelector("#erase-student-btn");

  // Manage Courses Modal Elements
  const coursesModal = document.querySelector("#courses-modal");
  const coursesModalTitle = document.querySelector("#courses-modal-title");
  const coursesModalSub = document.querySelector("#courses-modal-sub");
  const coursesModalMsg = document.querySelector("#courses-modal-msg");
  const coursesModalList = document.querySelector("#courses-modal-list");
  const closeCoursesModalBtn = document.querySelector("#close-courses-modal-btn");
  const courseForm = document.querySelector("#course-form");
  const courseFormId = document.querySelector("#course-form-enrolment-id");
  const courseFormSlug = document.querySelector("#course-form-slug");
  const courseFormFee = document.querySelector("#course-form-fee");
  const courseFormBatch = document.querySelector("#course-form-batch");
  const courseFormStatusGroup = document.querySelector("#course-form-status-group");
  const courseFormStatus = document.querySelector("#course-form-status");
  const courseFormSubmit = document.querySelector("#course-form-submit");
  const courseFormCancel = document.querySelector("#course-form-cancel");

  // Refund / Waiver Modal Elements
  const adjustmentModal = document.querySelector("#adjustment-modal");
  const adjustmentTitle = document.querySelector("#adjustment-title");
  const adjustmentCourse = document.querySelector("#adjustment-course");
  const adjustmentMsg = document.querySelector("#adjustment-msg");
  const adjustmentForm = document.querySelector("#adjustment-form");
  const adjustmentKind = document.querySelector("#adjustment-kind");
  const adjustmentEnrolmentId = document.querySelector("#adjustment-enrolment-id");
  const adjustmentAmount = document.querySelector("#adjustment-amount");
  const adjustmentHint = document.querySelector("#adjustment-hint");
  const adjustmentReason = document.querySelector("#adjustment-reason");
  const adjustmentSubmit = document.querySelector("#adjustment-submit");
  const adjustmentCancel = document.querySelector("#adjustment-cancel");
  const closeAdjustmentBtn = document.querySelector("#close-adjustment-btn");

  // Desk payment modal elements
  const deskPayModal = document.querySelector("#deskpay-modal");
  const deskPayStudent = document.querySelector("#deskpay-student");
  const deskPayMsg = document.querySelector("#deskpay-msg");
  const deskPayForm = document.querySelector("#deskpay-form");
  const deskPayStudentIdInput = document.querySelector("#deskpay-student-id");
  const deskPayCourse = document.querySelector("#deskpay-course");
  const deskPayBalanceHint = document.querySelector("#deskpay-balance-hint");
  const deskPayAmount = document.querySelector("#deskpay-amount");
  const deskPayChannel = document.querySelector("#deskpay-channel");
  const deskPaySubmit = document.querySelector("#deskpay-submit");
  const deskPayCancel = document.querySelector("#deskpay-cancel");
  const closeDeskPayBtn = document.querySelector("#close-deskpay-btn");

  // Admin tabs and enquiry inbox elements
  const adminTabButtons = [...document.querySelectorAll("[data-admin-tab]")];
  const adminTabPanels = [...document.querySelectorAll("[data-admin-panel]")];
  const staffTabButton = document.querySelector("#admin-tab-staff");
  const staffTabPanel = document.querySelector("#admin-panel-staff");
  const leadsTbody = document.querySelector("#leads-table-body");
  const refreshLeadsBtn = document.querySelector("#refresh-leads-btn");
  const leadsMsg = document.querySelector("#leads-msg");
  const leadSearchInput = document.querySelector("#lead-search-input");
  const leadTypeFilter = document.querySelector("#lead-type-filter");
  const leadStatusTabs = document.querySelector("#lead-status-tabs");
  const adminLeadsCount = document.querySelector("#admin-leads-count");

  let allStudents = [];
  const studentsMap = new Map();
  let currentStaff = { role: "owner", actor: "Owner" };
  let leadStatus = "all";
  let leadSearchTimer = null;
  let deskPayEnrolments = [];
  let deskPayStudentId = "";

  function isOwner() {
    return currentStaff?.role === "owner" || currentStaff?.role === "admin";
  }

  function activateAdminTab(name, moveFocus = false) {
    const target = adminTabButtons.find((button) => button.getAttribute("data-admin-tab") === name);
    if (!target || target.classList.contains("hidden")) return;
    for (const button of adminTabButtons) {
      const active = button === target;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
      button.tabIndex = active ? 0 : -1;
    }
    for (const panel of adminTabPanels) {
      panel.classList.toggle("hidden", panel.getAttribute("data-admin-panel") !== name);
    }
    if (moveFocus) target.focus();
  }

  for (const button of adminTabButtons) {
    button.addEventListener("click", () => activateAdminTab(button.getAttribute("data-admin-tab")));
    button.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      const visible = adminTabButtons.filter((item) => !item.classList.contains("hidden"));
      const current = visible.indexOf(button);
      if (current < 0) return;
      event.preventDefault();
      let next = current;
      if (event.key === "ArrowRight") next = (current + 1) % visible.length;
      if (event.key === "ArrowLeft") next = (current - 1 + visible.length) % visible.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = visible.length - 1;
      activateAdminTab(visible[next].getAttribute("data-admin-tab"), true);
    });
  }
  activateAdminTab("students");

  function applyStaffPermissions(staff) {
    currentStaff = staff || { role: "owner", actor: "Owner" };
    if (actorBadge) {
      actorBadge.textContent = currentStaff.actor || `${currentStaff.name || "Staff"} (${currentStaff.role})`;
      actorBadge.classList.remove("hidden");
    }
    const owner = isOwner();
    const instructor = currentStaff?.role === "instructor";
    const enquiriesButton = adminTabButtons.find((b) => b.getAttribute("data-admin-tab") === "enquiries");
    const enquiriesPanel = adminTabPanels.find((p) => p.getAttribute("data-admin-panel") === "enquiries");
    const studentsButton = adminTabButtons.find((b) => b.getAttribute("data-admin-tab") === "students");
    const studentsPanel = adminTabPanels.find((p) => p.getAttribute("data-admin-panel") === "students");
    if (staffCard) staffCard.classList.toggle("hidden", !owner);
    if (staffTabButton) staffTabButton.classList.toggle("hidden", !owner);
    if (staffTabPanel && !owner) staffTabPanel.classList.add("hidden");
    if (aiTabButton) aiTabButton.classList.toggle("hidden", !owner);
    if (aiTabPanel && !owner) aiTabPanel.classList.add("hidden");
    if (adminNdpaBox) adminNdpaBox.classList.toggle("hidden", !owner);
    if (enquiriesButton) enquiriesButton.classList.toggle("hidden", instructor);
    if (enquiriesPanel && instructor) enquiriesPanel.classList.add("hidden");
    if (studentsButton) studentsButton.classList.toggle("hidden", instructor);
    if (studentsPanel && instructor) studentsPanel.classList.add("hidden");
    const instructorHidden = [enquiriesButton, studentsButton, staffTabButton, aiTabButton].filter(Boolean);
    if (!owner && (staffTabButton?.classList.contains("active") || aiTabButton?.classList.contains("active"))) {
      activateAdminTab(instructor ? "courses" : "students");
    }
    if (instructor && instructorHidden.some((button) => button.classList.contains("active"))) {
      activateAdminTab("courses");
    }
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get("tab") || (window.location.hash || "").replace(/^#/, "");
    if (requestedTab) {
      const target = adminTabButtons.find((b) => b.getAttribute("data-admin-tab") === requestedTab);
      if (target && !target.classList.contains("hidden")) activateAdminTab(requestedTab);
    } else if (instructor) {
      activateAdminTab("courses");
    }
    if (owner) {
      loadStaffList();
      loadAuditLog();
      loadAiSettings();
    }
  }

  async function checkAuth() {
    try {
      const [meRes, stuRes] = await Promise.all([
        fetch("/api/portal/admin?action=me", { credentials: "same-origin" }),
        fetch("/api/portal/admin?action=students", { credentials: "same-origin" }),
      ]);
      if (meRes.ok && stuRes.ok) {
        const [meData, stuData] = await Promise.all([meRes.json(), stuRes.json()]);
        showDashboard();
        applyStaffPermissions(meData.staff);
        renderStudents(stuData.students || []);
      } else {
        showLogin();
      }
    } catch {
      showLogin();
    }
  }

  function showLogin() {
    if (actorBadge) actorBadge.classList.add("hidden");
    if (logoutBtn) logoutBtn.classList.add("hidden");
    if (staffCard) staffCard.classList.add("hidden");
    if (dashboardSection) dashboardSection.classList.add("hidden");
    if (passInput) passInput.value = "";
    if (loginSection) {
      loginSection.classList.remove("hidden");
      return;
    }
    // One sign-in page for everyone. /staff/ has no sign-in card of its own.
    if (!window.__staffLoginRedirect) {
      window.__staffLoginRedirect = true;
      const next = `${window.location.pathname}${window.location.search}`;
      window.location.replace(`/portal/login/?next=${encodeURIComponent(next)}`);
    }
  }

  function showDashboard() {
    if (logoutBtn) logoutBtn.classList.remove("hidden");
    if (loginSection) loginSection.classList.add("hidden");
    if (dashboardSection) dashboardSection.classList.remove("hidden");
    if (attDateInput && !attDateInput.value) {
      attDateInput.value = new Date().toISOString().slice(0, 10);
    }
    loadAttendance();
    loadProjectSubmissions();
    loadLeads();
  }

  // Admin / Staff Login
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = adminEmailInput ? adminEmailInput.value.trim() : "";
      const password = passInput ? passInput.value.trim() : "";
      if (!password) return;

      if (loginError) loginError.classList.add("hidden");
      if (loginBtn) {
        loginBtn.disabled = true;
        loginBtn.textContent = "Signing in…";
      }

      try {
        const res = await fetch("/api/portal/admin?action=login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ email, password }),
        });

        const data = await res.json().catch(() => ({}));

        // A successful login returns a 302 redirect with Set-Cookie header
        if (!res.ok || (!data.ok && !res.redirected)) {
          throw new Error(data.message || "Invalid sign-in details.");
        }

        showDashboard();
        applyStaffPermissions(data.staff);
        loadStudents();
        loadAuthStatus();
      } catch (err) {
        if (loginError) {
          loginError.textContent = err.message;
          loginError.classList.remove("hidden");
        }
      } finally {
        if (loginBtn) {
          loginBtn.disabled = false;
          loginBtn.textContent = "Sign in";
        }
      }
    });
  }

  // Admin Logout
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async (e) => {
      e.preventDefault();
      try {
        await fetch("/api/portal/admin?action=logout", {
          method: "POST",
          credentials: "same-origin",
        });
      } finally {
        showLogin();
      }
    });
  }

  // Tell the owner who still cannot sign in yet.
  async function loadAuthStatus() {
    const banner = document.querySelector("#auth-status-banner");
    if (!banner) return;

    try {
      const res = await fetch("/api/portal/admin?action=auth-status", { credentials: "same-origin" });
      if (!res.ok) return;
      const data = await res.json();
      if (!data.ok) return;

      if (data.total === 0) {
        banner.className = "alert-box hidden";
        banner.textContent = "";
        return;
      }

      if (data.unverified === 0 && data.no_email === 0) {
        banner.className = "alert-box alert-success";
        banner.textContent = `All ${data.total} active ${data.total === 1 ? "student can" : "students can"} sign in with a password.`;
        return;
      }

      const parts = [];
      if (data.no_email > 0) parts.push(`${data.no_email} ${data.no_email === 1 ? "has" : "have"} no email address`);
      if (data.unverified > 0) parts.push(`${data.unverified} ${data.unverified === 1 ? "has" : "have"} not activated yet`);
      banner.className = "alert-box alert-info";
      banner.textContent = `${parts.join(" and ")}. Use the Activation code button to give ${data.unverified === 1 ? "them" : "each one"} a sign-in code.`;
    } catch {
      // A banner is optional; never interrupt the directory.
    }
  }

  // Load Students
  async function loadStudents(query = "") {
    try {
      const url = query
        ? `/api/portal/admin?action=students&q=${encodeURIComponent(query)}`
        : "/api/portal/admin?action=students";
      const res = await fetch(url, { credentials: "same-origin" });
      if (res.status === 401) {
        showLogin();
        return;
      }
      if (!res.ok) throw new Error("Fetch failed");
      const data = await res.json();
      allStudents = data.students || [];
      renderStudents(allStudents);
    } catch (err) {
      console.error(err);
    }
  }

  function renderStudents(students) {
    if (studentCountBadge) studentCountBadge.textContent = `${students.length} Students`;
    updateFinancialSummary(students);
    studentsMap.clear();
    students.forEach((s) => studentsMap.set(s.student_id, s));
    if (!studentsTbody) return;

    if (students.length === 0) {
      studentsTbody.innerHTML = `<tr><td colspan="7" class="text-center py-4">No enrolled students found.</td></tr>`;
      return;
    }

    studentsTbody.innerHTML = students.map((s) => {
      const bal = Number(s.balance_due || 0);
      const paid = Number(s.amount_paid || 0);
      const total = Number(s.total_fee || 0);
      const isGrad = s.status === "completed";
      const activated = Boolean(s.email_verified_at);

      const balanceHtml = bal > 0
        ? `<strong class="text-orange">₦${bal.toLocaleString("en-NG")}</strong>`
        : `<span class="badge-paid">Paid</span>`;

      const statusBadge = isGrad
        ? `<span class="student-badge badge-graduated">Graduated</span>`
        : activated
          ? `<span class="student-badge badge-active">Active</span>`
          : `<span class="student-badge badge-pending">Not activated</span>`;

      return `
        <tr data-student-id="${escapeHtml(s.student_id)}">
          <td><strong>${escapeHtml(s.student_id)}</strong></td>
          <td>
            <div class="student-cell-name">${escapeHtml(s.name)}</div>
            <div class="student-cell-sub">${escapeHtml(s.email || s.phone)}</div>
          </td>
          <td>
            <div>${escapeHtml(s.course_title)}</div>
            <small class="text-muted">${escapeHtml(s.batch_schedule || "Regular")}</small>
          </td>
          <td>₦${paid.toLocaleString("en-NG")} / ₦${total.toLocaleString("en-NG")}</td>
          <td>${balanceHtml}</td>
          <td>${statusBadge}</td>
          <td>
            <div class="admin-table-actions">
              ${bal > 0 ? `<button class="btn-action btn-pay" data-action="pay" data-id="${escapeHtml(s.student_id)}" data-name="${escapeHtml(s.name)}" data-bal="${bal}">Record Cash/POS</button>` : ""}
              <button class="btn-action btn-statement" data-action="statement" data-id="${escapeHtml(s.student_id)}" data-name="${escapeHtml(s.name)}">Statement</button>
              <button class="btn-action" data-action="courses" data-id="${escapeHtml(s.student_id)}" data-name="${escapeHtml(s.name)}">Courses</button>
              <button class="btn-action btn-edit" data-action="edit" data-id="${escapeHtml(s.student_id)}">Edit</button>
              <button class="btn-action" data-action="reset-pin" data-id="${escapeHtml(s.student_id)}" data-name="${escapeHtml(s.name)}">${activated ? "Reset password" : "Activation code"}</button>
              ${!isGrad ? `<button class="btn-action btn-grad" data-action="grad" data-id="${escapeHtml(s.student_id)}" data-name="${escapeHtml(s.name)}">Graduate</button>` : `<a class="btn-action btn-view-cert" href="/verify/?code=${encodeURIComponent(s.certificate_code || s.student_id)}" target="_blank" rel="noopener noreferrer">Cert</a>`}
              ${isOwner() ? `<button class="btn-action btn-danger" data-action="archive" data-id="${escapeHtml(s.student_id)}" data-name="${escapeHtml(s.name)}">Archive</button>` : ""}
            </div>
          </td>
        </tr>
      `;
    }).join("");
  }

  // ── Enquiry inbox ──────────────────────────────────────────────────────────
  function setLeadsMessage(text, kind = "success") {
    if (!leadsMsg) return;
    if (!text) {
      leadsMsg.className = "alert-box hidden";
      leadsMsg.textContent = "";
      return;
    }
    leadsMsg.className = `alert-box alert-${kind}`;
    leadsMsg.textContent = text;
  }

  function leadStatusLabel(status) {
    const labels = {
      new: "New",
      payment_pending: "Payment pending",
      contacted: "Contacted",
      enrolled: "Enrolled",
      paid: "Enrolled",
    };
    return labels[status] || status || "New";
  }

  function leadStatusBadge(status) {
    const classes = {
      new: "badge-due",
      payment_pending: "badge-due",
      contacted: "badge-count",
      enrolled: "badge-paid",
      paid: "badge-paid",
    };
    return `<span class="${classes[status] || "badge-count"}">${escapeHtml(leadStatusLabel(status))}</span>`;
  }

  function readableSlug(value) {
    return String(value || "")
      .replace(/-/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  function leadRequestLabel(lead) {
    const type = String(lead.type || "learn");
    if (type === "learn") {
      if (lead.is_bundle) return `Bundle: ${lead.course_title || readableSlug(lead.course) || "Not supplied"}`;
      return lead.course_title || readableSlug(lead.course) || "Course not supplied";
    }
    if (type === "service") return `Quote: ${readableSlug(lead.service) || "Service not supplied"}`;
    if (type === "team") return "Corporate training";
    return readableSlug(lead.course || lead.service) || "General enquiry";
  }

  function leadTypeLabel(type) {
    if (type === "service") return "Service quote";
    if (type === "team") return "Corporate training";
    return "Course application";
  }

  function renderLeads(leads, counts = {}) {
    for (const el of document.querySelectorAll("[data-lead-count]")) {
      const key = el.getAttribute("data-lead-count");
      el.textContent = String(Number(counts[key] || 0));
    }
    if (adminLeadsCount) adminLeadsCount.textContent = String(Number(counts.new || 0));
    if (!leadsTbody) return;

    if (!leads.length) {
      leadsTbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted">No enquiries match this filter.</td></tr>`;
      return;
    }

    leadsTbody.innerHTML = leads.map((lead) => {
      const status = String(lead.status || "new").toLowerCase();
      const type = String(lead.type || "learn");
      const created = lead.created_at ? String(lead.created_at).slice(0, 16).replace("T", " ") : "—";
      const phone = String(lead.phone || "");
      const email = String(lead.email || "");
      const metaParts = [];
      if (lead.mode) metaParts.push(lead.mode);
      if (lead.start_pref) metaParts.push(lead.start_pref);
      if (lead.source_page) metaParts.push(`Page: ${lead.source_page}`);

      const actions = [];
      if (["new", "payment_pending"].includes(status)) {
        actions.push(`<button type="button" class="btn-action btn-pay" data-lead-action="contacted" data-lead-id="${Number(lead.id)}">Mark contacted</button>`);
        actions.push(`<button type="button" class="btn-action btn-grad" data-lead-action="enrolled" data-lead-id="${Number(lead.id)}">Mark enrolled</button>`);
      } else if (status === "contacted") {
        actions.push(`<button type="button" class="btn-action btn-grad" data-lead-action="enrolled" data-lead-id="${Number(lead.id)}">Mark enrolled</button>`);
      }
      if (["contacted", "enrolled"].includes(status)) {
        actions.push(`<button type="button" class="btn-action" data-lead-action="new" data-lead-id="${Number(lead.id)}">Reopen</button>`);
      }

      return `
        <tr>
          <td>${escapeHtml(created)}</td>
          <td>
            <div class="lead-person">
              <span class="student-cell-name">${escapeHtml(lead.name || "—")}</span>
              ${phone ? `<a class="lead-contact-link" href="tel:${escapeHtml(phone.replace(/[^\d+]/g, ""))}">${escapeHtml(phone)}</a>` : ""}
              ${email ? `<a class="lead-contact-link" href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>` : ""}
            </div>
          </td>
          <td>
            <div class="lead-request">
              <span>${escapeHtml(leadTypeLabel(type))}</span>
              <span>${escapeHtml(leadRequestLabel(lead))}</span>
              ${metaParts.length ? `<span class="lead-meta">${escapeHtml(metaParts.join(" · "))}</span>` : ""}
            </div>
          </td>
          <td>${lead.message ? `<div class="lead-message">${escapeHtml(lead.message)}</div>` : "<span class=\"text-muted\">No message</span>"}</td>
          <td>${leadStatusBadge(status)}</td>
          <td><div class="admin-table-actions">${actions.join("") || "<span class=\"text-muted\">No action needed</span>"}</div></td>
        </tr>
      `;
    }).join("");
  }

  async function loadLeads() {
    if (!leadsTbody) return;
    const params = new URLSearchParams();
    if (leadStatus && leadStatus !== "all") params.set("status", leadStatus);
    if (leadTypeFilter?.value) params.set("type", leadTypeFilter.value);
    if (leadSearchInput?.value.trim()) params.set("q", leadSearchInput.value.trim());
    const extra = params.toString() ? `&${params.toString()}` : "";

    try {
      const res = await fetch(`/api/portal/admin?action=leads${extra}`, { credentials: "same-origin" });
      if (res.status === 401) {
        showLogin();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.message || "Could not load enquiries.");
      renderLeads(data.leads || [], data.counts || {});
    } catch (err) {
      setLeadsMessage(err.message || "Could not load enquiries.", "error");
      leadsTbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-orange">${escapeHtml(err.message || "Could not load enquiries.")}</td></tr>`;
    }
  }

  if (leadStatusTabs) {
    leadStatusTabs.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-lead-status]");
      if (!button) return;
      leadStatus = button.getAttribute("data-lead-status") || "all";
      for (const item of leadStatusTabs.querySelectorAll("button[data-lead-status]")) {
        const active = item === button;
        item.classList.toggle("active", active);
        item.setAttribute("aria-pressed", active ? "true" : "false");
      }
      setLeadsMessage("");
      loadLeads();
    });
  }

  if (refreshLeadsBtn) {
    refreshLeadsBtn.addEventListener("click", () => {
      setLeadsMessage("");
      loadLeads();
    });
  }

  if (leadTypeFilter) {
    leadTypeFilter.addEventListener("change", () => {
      setLeadsMessage("");
      loadLeads();
    });
  }

  if (leadSearchInput) {
    leadSearchInput.addEventListener("input", () => {
      clearTimeout(leadSearchTimer);
      leadSearchTimer = setTimeout(() => {
        setLeadsMessage("");
        loadLeads();
      }, 300);
    });
  }

  if (leadsTbody) {
    leadsTbody.addEventListener("click", async (event) => {
      const button = event.target.closest("button[data-lead-action]");
      if (!button) return;
      const id = Number(button.getAttribute("data-lead-id"));
      const nextStatus = button.getAttribute("data-lead-action");
      if (!Number.isInteger(id) || !nextStatus) return;

      button.disabled = true;
      setLeadsMessage("");
      try {
        const res = await fetch("/api/portal/admin?action=update-lead", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ id, status: nextStatus }),
        });
        if (res.status === 401) {
          showLogin();
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || "Could not update the enquiry.");
        setLeadsMessage(data.message || "Enquiry updated.", "success");
        await loadLeads();
      } catch (err) {
        setLeadsMessage(err.message || "Could not update the enquiry.", "error");
        button.disabled = false;
      }
    });
  }

  // Search filter
  if (searchInput) {
    let debounceTimer = null;
    searchInput.addEventListener("input", () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        loadStudents(searchInput.value.trim());
      }, 300);
    });
  }

  function updateFinancialSummary(students) {
    let billed = 0;
    let collected = 0;
    let outstanding = 0;
    let active = 0;
    let grad = 0;

    for (const s of students) {
      billed += Number(s.total_fee || 0);
      collected += Number(s.amount_paid || 0);
      outstanding += Math.max(0, Number(s.balance_due || 0));
      if (s.status === "completed") grad++;
      else active++;
    }

    if (metricBilled) metricBilled.textContent = `₦${billed.toLocaleString("en-NG")}`;
    if (metricCollected) metricCollected.textContent = `₦${collected.toLocaleString("en-NG")}`;
    if (metricOutstanding) metricOutstanding.textContent = `₦${outstanding.toLocaleString("en-NG")}`;
    if (metricCounts) metricCounts.textContent = `${active} Active / ${grad} Graduated`;
  }

  if (refreshStudentsBtn) {
    refreshStudentsBtn.addEventListener("click", () => loadStudents(searchInput ? searchInput.value.trim() : ""));
  }

  if (exportCsvBtn) {
    exportCsvBtn.addEventListener("click", () => {
      if (!allStudents || allStudents.length === 0) {
        alert("No student records available to export.");
        return;
      }
      const headers = [
        "Student ID", "Full Name", "Phone", "Email", "Course Title",
        "Total Fee (NGN)", "Amount Paid (NGN)", "Balance Due (NGN)",
        "Batch Schedule", "Status", "Enrolled Date"
      ];
      const rows = allStudents.map((s) => [
        `"${(s.student_id || "").replace(/"/g, '""')}"`,
        `"${(s.name || "").replace(/"/g, '""')}"`,
        `"${(s.phone || "").replace(/"/g, '""')}"`,
        `"${(s.email || "").replace(/"/g, '""')}"`,
        `"${(s.course_title || "").replace(/"/g, '""')}"`,
        Number(s.total_fee || 0),
        Number(s.amount_paid || 0),
        Number(s.balance_due || 0),
        `"${(s.batch_schedule || "").replace(/"/g, '""')}"`,
        `"${(s.status || "active").replace(/"/g, '""')}"`,
        `"${(s.enrolled_at || "").replace(/"/g, '""')}"`,
      ]);

      const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      const dateStr = new Date().toISOString().slice(0, 10);
      link.setAttribute("download", `ocatech-students-${dateStr}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    });
  }

  // ---- Manage Courses Modal ----
  let coursesStudentId = null;
  let coursesStudentName = "";

  function naira(value) {
    return `₦${Number(value || 0).toLocaleString("en-NG")}`;
  }

  function setCoursesMessage(text, kind = "success") {
    if (!coursesModalMsg) return;
    if (!text) {
      coursesModalMsg.className = "alert-box hidden";
      coursesModalMsg.textContent = "";
      return;
    }
    coursesModalMsg.className = `alert-box alert-${kind}`;
    coursesModalMsg.textContent = text;
  }

  function setCourseFeeFromSelect() {
    if (!courseFormSlug || !courseFormFee) return;
    const option = courseFormSlug.options[courseFormSlug.selectedIndex];
    const fee = Number(option?.getAttribute("data-fee") || 0);
    if (fee > 0) courseFormFee.value = fee;
  }

  function resetCourseForm() {
    if (!courseForm) return;
    courseForm.reset();
    if (courseFormId) courseFormId.value = "";
    if (courseFormSlug) courseFormSlug.disabled = false;
    if (courseFormStatusGroup) courseFormStatusGroup.classList.add("hidden");
    if (courseFormSubmit) courseFormSubmit.textContent = "Add course";
    if (courseFormCancel) courseFormCancel.classList.add("hidden");
    setCourseFeeFromSelect();
  }

  function courseStatusBadge(status) {
    if (status === "completed") return `<span class="student-badge badge-graduated">Completed</span>`;
    if (status === "active") return `<span class="student-badge badge-active">Active</span>`;
    return `<span class="student-badge badge-pending">${escapeHtml(status || "withdrawn")}</span>`;
  }

  async function loadCourses() {
    if (!coursesModalList || !coursesStudentId) return;
    coursesModalList.innerHTML = `<p class="text-muted">Loading courses…</p>`;

    try {
      const res = await fetch(
        `/api/portal/admin?action=student-enrolments&student_id=${encodeURIComponent(coursesStudentId)}`,
        { credentials: "same-origin" },
      );
      if (res.status === 401) {
        showLogin();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.message || "Could not load courses.");

      const list = data.enrolments || [];
      if (list.length === 0) {
        coursesModalList.innerHTML = `<p class="text-muted">No course yet. Add the first course below.</p>`;
        return;
      }

      coursesModalList.innerHTML = `
        <div class="table-responsive">
          <table class="admin-table courses-table">
            <thead>
              <tr>
                <th scope="col">Course</th>
                <th scope="col">Fee</th>
                <th scope="col">Paid</th>
                <th scope="col">Balance</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${list.map((e) => `
                <tr>
                  <td>
                    <div class="student-cell-name">${escapeHtml(e.course_title)}</div>
                    <div class="student-cell-sub">${escapeHtml(e.batch_schedule || "Batch not set")}</div>
                  </td>
                  <td>${naira(e.total_fee)}</td>
                  <td>
                    ${naira(e.amount_paid)}
                    ${Number(e.refunded) > 0 ? `<div class="student-cell-sub">${naira(e.refunded)} refunded</div>` : ""}
                    ${Number(e.waived) > 0 ? `<div class="student-cell-sub">${naira(e.waived)} waived</div>` : ""}
                  </td>
                  <td>${Number(e.balance_due) > 0 ? `<strong class="text-orange">${naira(e.balance_due)}</strong>` : `<span class="badge-paid">Paid</span>`}</td>
                  <td>${courseStatusBadge(e.status)}</td>
                  <td>
                    <div class="admin-table-actions">
                      <button class="btn-action btn-edit" data-enrol-action="edit" data-enrolment-id="${escapeHtml(e.enrolment_id)}">Edit</button>
                      ${isOwner() && Number(e.refundable) > 0 ? `<button class="btn-action btn-pay" data-enrol-action="refund" data-enrolment-id="${escapeHtml(e.enrolment_id)}" data-course="${escapeHtml(e.course_title)}" data-max="${Number(e.refundable)}">Refund</button>` : ""}
                      ${isOwner() && Number(e.balance_due) > 0 ? `<button class="btn-action btn-view-cert" data-enrol-action="waiver" data-enrolment-id="${escapeHtml(e.enrolment_id)}" data-course="${escapeHtml(e.course_title)}" data-max="${Number(e.balance_due)}">Waive</button>` : ""}
                      ${e.status === "active" ? `<button class="btn-action btn-grad" data-enrol-action="graduate" data-enrolment-id="${escapeHtml(e.enrolment_id)}" data-course="${escapeHtml(e.course_title)}">Graduate</button>` : ""}
                      ${e.status === "completed" ? `<a class="btn-action btn-view-cert" href="/verify/?code=${encodeURIComponent(e.certificate_code || e.enrolment_id)}" target="_blank" rel="noopener noreferrer">Certificate</a>` : ""}
                      ${e.status === "active" ? `<button class="btn-action btn-danger" data-enrol-action="withdraw" data-enrolment-id="${escapeHtml(e.enrolment_id)}" data-course="${escapeHtml(e.course_title)}">Withdraw</button>` : ""}
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;

      coursesModalList.dataset.enrolments = JSON.stringify(list);
    } catch (err) {
      coursesModalList.innerHTML = `<p class="text-muted">${escapeHtml(err.message)}</p>`;
    }
  }

  function currentEnrolments() {
    try {
      return JSON.parse(coursesModalList?.dataset.enrolments || "[]");
    } catch {
      return [];
    }
  }

  async function openCoursesModal(studentId, name) {
    coursesStudentId = studentId;
    coursesStudentName = name || "";
    if (coursesModalTitle) coursesModalTitle.textContent = `Courses for ${coursesStudentName}`;
    if (coursesModalSub) coursesModalSub.textContent = `${studentId} · each course has its own fee, batch and balance.`;
    setCoursesMessage("");
    resetCourseForm();
    if (coursesModal) coursesModal.classList.remove("hidden");
    await loadCourses();
  }

  function closeCoursesModal() {
    if (coursesModal) coursesModal.classList.add("hidden");
    coursesStudentId = null;
    setCoursesMessage("");
  }

  function editEnrolmentCourse(enrolmentId) {
    const enrolment = currentEnrolments().find((row) => row.enrolment_id === enrolmentId);
    if (!enrolment || !courseForm) return;

    if (courseFormId) courseFormId.value = enrolment.enrolment_id;
    if (courseFormSlug) {
      courseFormSlug.value = enrolment.course_slug;
      courseFormSlug.disabled = true;
    }
    if (courseFormFee) courseFormFee.value = Number(enrolment.total_fee || 0);
    if (courseFormBatch) {
      const batch = enrolment.batch_schedule || "";
      if (batch && ![...courseFormBatch.options].some((option) => option.value === batch)) {
        const option = document.createElement("option");
        option.value = batch;
        option.textContent = batch;
        courseFormBatch.appendChild(option);
      }
      courseFormBatch.value = batch;
    }
    if (courseFormStatus) courseFormStatus.value = enrolment.status || "active";
    if (courseFormStatusGroup) courseFormStatusGroup.classList.remove("hidden");
    if (courseFormSubmit) courseFormSubmit.textContent = "Save changes";
    if (courseFormCancel) courseFormCancel.classList.remove("hidden");
    setCoursesMessage("");
    courseFormFee?.focus();
  }

  async function withdrawCourse(enrolmentId, courseTitle) {
    if (!window.confirm(`Withdraw from ${courseTitle}?\n\nThe course stays on record and payments are kept. You can restore it with Edit.`)) return;

    try {
      const res = await fetch("/api/portal/admin?action=withdraw-enrolment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ enrolment_id: enrolmentId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.message || "Could not withdraw the course.");

      setCoursesMessage(data.message, "success");
      resetCourseForm();
      await loadCourses();
      loadStudents(searchInput ? searchInput.value.trim() : "");
    } catch (err) {
      setCoursesMessage(err.message, "error");
    }
  }

  async function graduateCourse(enrolmentId, courseTitle) {
    if (!window.confirm(`Mark ${courseTitle} as completed and issue its certificate?`)) return;

    try {
      const res = await fetch("/api/portal/admin?action=graduate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ student_id: coursesStudentId, enrolment_id: enrolmentId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.message || "Could not graduate the course.");

      setCoursesMessage(data.message, "success");
      await loadCourses();
      loadStudents(searchInput ? searchInput.value.trim() : "");
    } catch (err) {
      setCoursesMessage(err.message, "error");
    }
  }

  // ---- Desk Payment Modal ----
  function setDeskPayMessage(text, kind = "error") {
    if (!deskPayMsg) return;
    if (!text) {
      deskPayMsg.className = "alert-box hidden";
      deskPayMsg.textContent = "";
      return;
    }
    deskPayMsg.className = `alert-box alert-${kind}`;
    deskPayMsg.textContent = text;
  }

  function deskPaySelectedBalance() {
    const option = deskPayCourse?.options[deskPayCourse.selectedIndex];
    return Number(option?.getAttribute("data-balance") || 0);
  }

  function syncDeskPayCourse() {
    if (!deskPayAmount) return;
    const balance = deskPaySelectedBalance();
    if (deskPayBalanceHint) {
      deskPayBalanceHint.textContent = balance > 0
        ? `Outstanding balance for this course: ${naira(balance)}.`
        : "This course is paid in full.";
    }
    deskPayAmount.max = balance > 0 ? String(balance) : "";
    deskPayAmount.value = balance > 0 ? String(balance) : "";
    if (deskPaySubmit) deskPaySubmit.disabled = balance <= 0;
  }

  async function openDeskPay(studentId, studentName) {
    if (!deskPayModal) return;
    deskPayStudentId = studentId;
    deskPayEnrolments = [];
    setDeskPayMessage("");
    if (deskPayStudent) deskPayStudent.textContent = `${studentName || "Student"} (${studentId})`;
    if (deskPayStudentIdInput) deskPayStudentIdInput.value = studentId;
    if (deskPayCourse) deskPayCourse.innerHTML = `<option value="">Loading courses…</option>`;
    if (deskPayBalanceHint) deskPayBalanceHint.textContent = "";
    if (deskPayAmount) deskPayAmount.value = "";
    if (deskPaySubmit) {
      deskPaySubmit.disabled = true;
      deskPaySubmit.textContent = "Record payment";
    }
    if (deskPayChannel) deskPayChannel.value = "cash_at_center";
    deskPayModal.classList.remove("hidden");

    try {
      const res = await fetch(
        `/api/portal/admin?action=student-enrolments&student_id=${encodeURIComponent(studentId)}`,
        { credentials: "same-origin" },
      );
      if (res.status === 401) {
        closeDeskPay();
        showLogin();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.message || "Could not load courses.");

      deskPayEnrolments = (data.enrolments || []).filter((row) => row.status !== "withdrawn");
      if (!deskPayEnrolments.length) {
        if (deskPayCourse) deskPayCourse.innerHTML = `<option value="">No courses on this account</option>`;
        throw new Error("This student has no course. Add a course first.");
      }

      if (deskPayCourse) {
        deskPayCourse.innerHTML = deskPayEnrolments.map((row) => {
          const balance = Number(row.balance_due || 0);
          const status = row.status === "completed" ? " (completed)" : "";
          return `<option value="${escapeHtml(row.enrolment_id)}" data-balance="${balance}">${escapeHtml(row.course_title)}${status} — Balance ${naira(balance)}</option>`;
        }).join("");
        const firstOpen = deskPayEnrolments.findIndex((row) => Number(row.balance_due || 0) > 0);
        if (firstOpen > 0) deskPayCourse.selectedIndex = firstOpen;
      }
      syncDeskPayCourse();
      deskPayCourse?.focus();
    } catch (err) {
      setDeskPayMessage(err.message || "Could not load courses.");
    }
  }

  function closeDeskPay() {
    if (deskPayModal) deskPayModal.classList.add("hidden");
    setDeskPayMessage("");
    deskPayEnrolments = [];
    deskPayStudentId = "";
  }

  if (deskPayCourse) {
    deskPayCourse.addEventListener("change", syncDeskPayCourse);
  }

  if (deskPayForm) {
    deskPayForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const enrolmentId = deskPayCourse?.value || "";
      const amount = Number(deskPayAmount?.value || 0);
      const balance = deskPaySelectedBalance();
      const channel = deskPayChannel?.value || "cash_at_center";

      if (!deskPayStudentId || !enrolmentId) {
        setDeskPayMessage("Choose a course first.");
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        setDeskPayMessage("Enter an amount greater than zero.");
        return;
      }
      if (amount > balance) {
        setDeskPayMessage(`Amount is more than the balance of ${naira(balance)}.`);
        return;
      }

      if (deskPaySubmit) {
        deskPaySubmit.disabled = true;
        deskPaySubmit.textContent = "Saving…";
      }
      setDeskPayMessage("");

      try {
        const res = await fetch("/api/portal/admin?action=record-payment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ student_id: deskPayStudentId, enrolment_id: enrolmentId, amount, channel }),
        });
        if (res.status === 401) {
          closeDeskPay();
          showLogin();
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || "Failed to record payment.");

        closeDeskPay();
        if (data.receipt) {
          showReceiptAlert(data.receipt);
        } else {
          window.alert(data.message || "Payment recorded successfully!");
        }
        loadStudents(searchInput ? searchInput.value.trim() : "");
      } catch (err) {
        setDeskPayMessage(err.message || "Failed to record payment.");
        if (deskPaySubmit) {
          deskPaySubmit.disabled = false;
          deskPaySubmit.textContent = "Record payment";
        }
      }
    });
  }

  if (deskPayCancel) deskPayCancel.addEventListener("click", closeDeskPay);
  if (closeDeskPayBtn) closeDeskPayBtn.addEventListener("click", closeDeskPay);
  if (deskPayModal) {
    deskPayModal.addEventListener("click", (event) => {
      if (event.target === deskPayModal) closeDeskPay();
    });
  }
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && deskPayModal && !deskPayModal.classList.contains("hidden")) {
      closeDeskPay();
    }
  });

  function openAdjustment(kind, enrolmentId, courseTitle, maxAmount) {
    if (!adjustmentModal) return;
    const isRefund = kind === "refund";
    const label = isRefund ? "refund" : "waiver";
    const amount = Number(maxAmount || 0);

    if (adjustmentTitle) adjustmentTitle.textContent = isRefund ? "Record refund" : "Record waiver";
    if (adjustmentCourse) adjustmentCourse.textContent = `${courseTitle} · ${coursesStudentName} (${coursesStudentId})`;
    if (adjustmentKind) adjustmentKind.value = kind;
    if (adjustmentEnrolmentId) adjustmentEnrolmentId.value = enrolmentId;
    if (adjustmentAmount) {
      adjustmentAmount.value = amount > 0 ? amount : "";
      adjustmentAmount.max = String(amount > 0 ? amount : "");
      adjustmentAmount.placeholder = amount > 0 ? String(amount) : "";
    }
    if (adjustmentHint) {
      adjustmentHint.textContent = isRefund
        ? `Most you can refund: ${naira(amount)}.`
        : `Outstanding balance: ${naira(amount)}.`;
    }
    if (adjustmentReason) adjustmentReason.value = "";
    if (adjustmentSubmit) {
      adjustmentSubmit.textContent = isRefund ? "Record refund" : "Record waiver";
      adjustmentSubmit.disabled = false;
    }
    setAdjustmentMessage("");
    adjustmentModal.classList.remove("hidden");
    adjustmentAmount?.focus();
  }

  function closeAdjustment() {
    if (adjustmentModal) adjustmentModal.classList.add("hidden");
    setAdjustmentMessage("");
  }

  function setAdjustmentMessage(text, kind = "error") {
    if (!adjustmentMsg) return;
    if (!text) {
      adjustmentMsg.className = "alert-box hidden";
      adjustmentMsg.textContent = "";
      return;
    }
    adjustmentMsg.className = `alert-box alert-${kind}`;
    adjustmentMsg.textContent = text;
  }

  if (adjustmentForm) {
    adjustmentForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const kind = adjustmentKind ? adjustmentKind.value : "";
      const enrolmentId = adjustmentEnrolmentId ? adjustmentEnrolmentId.value : "";
      const amount = Number(adjustmentAmount ? adjustmentAmount.value : 0);
      const reason = adjustmentReason ? adjustmentReason.value.trim() : "";
      const label = kind === "refund" ? "refund" : "waiver";

      if (!enrolmentId) {
        setAdjustmentMessage("Choose a course first.");
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        setAdjustmentMessage("Enter an amount greater than zero.");
        return;
      }
      if (!reason || reason.length < 3) {
        setAdjustmentMessage(`Enter a reason for the ${label}.`);
        return;
      }

      if (adjustmentSubmit) {
        adjustmentSubmit.disabled = true;
        adjustmentSubmit.textContent = "Saving…";
      }
      setAdjustmentMessage("");

      try {
        const res = await fetch(`/api/portal/admin?action=${encodeURIComponent(kind)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            student_id: coursesStudentId,
            enrolment_id: enrolmentId,
            amount,
            reason,
          }),
        });
        if (res.status === 401) {
          showLogin();
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || `Could not record the ${label}.`);

        closeAdjustment();
        setCoursesMessage(data.message, "success");
        await loadCourses();
        loadStudents(searchInput ? searchInput.value.trim() : "");
      } catch (err) {
        setAdjustmentMessage(err.message);
        if (adjustmentSubmit) {
          adjustmentSubmit.disabled = false;
          adjustmentSubmit.textContent = label === "refund" ? "Record refund" : "Record waiver";
        }
      }
    });
  }

  if (adjustmentCancel) {
    adjustmentCancel.addEventListener("click", closeAdjustment);
  }

  if (closeAdjustmentBtn) {
    closeAdjustmentBtn.addEventListener("click", closeAdjustment);
  }

  if (adjustmentModal) {
    adjustmentModal.addEventListener("click", (event) => {
      if (event.target === adjustmentModal) closeAdjustment();
    });
  }

  if (coursesModalList) {
    coursesModalList.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-enrol-action]");
      if (!button) return;
      const enrolmentId = button.getAttribute("data-enrolment-id");
      const action = button.getAttribute("data-enrol-action");
      if (action === "edit") {
        editEnrolmentCourse(enrolmentId);
      } else if (action === "graduate") {
        graduateCourse(enrolmentId, button.getAttribute("data-course"));
      } else if (action === "refund" || action === "waiver") {
        openAdjustment(
          action,
          enrolmentId,
          button.getAttribute("data-course"),
          button.getAttribute("data-max"),
        );
      } else {
        withdrawCourse(enrolmentId, button.getAttribute("data-course"));
      }
    });
  }

  if (courseFormSlug) {
    courseFormSlug.addEventListener("change", setCourseFeeFromSelect);
  }

  if (courseForm) {
    courseForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const enrolmentId = courseFormId ? courseFormId.value : "";
      const editing = Boolean(enrolmentId);
      const totalFee = Number(courseFormFee ? courseFormFee.value : 0);

      if (!Number.isFinite(totalFee) || totalFee <= 0) {
        setCoursesMessage("Enter a valid course fee.", "error");
        return;
      }

      if (courseFormSubmit) {
        courseFormSubmit.disabled = true;
        courseFormSubmit.textContent = editing ? "Saving…" : "Adding…";
      }
      setCoursesMessage("");

      try {
        const body = editing
          ? {
              enrolment_id: enrolmentId,
              total_fee: totalFee,
              batch_schedule: courseFormBatch ? courseFormBatch.value : "",
              status: courseFormStatus ? courseFormStatus.value : "active",
            }
          : {
              student_id: coursesStudentId,
              course_slug: courseFormSlug ? courseFormSlug.value : "",
              total_fee: totalFee,
              batch_schedule: courseFormBatch ? courseFormBatch.value : "",
            };

        const res = await fetch(`/api/portal/admin?action=${editing ? "update-enrolment" : "add-enrolment"}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || "Could not save the course.");

        setCoursesMessage(
          data.alreadyEnrolled ? data.message : editing ? "Course updated." : "Course added.",
          "success",
        );
        resetCourseForm();
        await loadCourses();
        loadStudents(searchInput ? searchInput.value.trim() : "");
      } catch (err) {
        setCoursesMessage(err.message, "error");
      } finally {
        if (courseFormSubmit) {
          courseFormSubmit.disabled = false;
          courseFormSubmit.textContent = courseFormId && courseFormId.value ? "Save changes" : "Add course";
        }
      }
    });
  }

  if (courseFormCancel) {
    courseFormCancel.addEventListener("click", () => resetCourseForm());
  }

  if (closeCoursesModalBtn) {
    closeCoursesModalBtn.addEventListener("click", closeCoursesModal);
  }

  if (coursesModal) {
    coursesModal.addEventListener("click", (event) => {
      if (event.target === coursesModal) closeCoursesModal();
    });
  }

  // Handle Action Buttons in Table
  if (studentsTbody) {
    studentsTbody.addEventListener("click", async (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;

      const action = btn.getAttribute("data-action");
      const studentId = btn.getAttribute("data-id");
      const studentName = btn.getAttribute("data-name");

      // Record offline payment
      if (action === "pay") {
        openDeskPay(studentId, studentName);
      }

      // View Statement
      if (action === "statement") {
        openStudentStatement(studentId);
      }

      // Manage the courses this student holds
      if (action === "courses") {
        openCoursesModal(studentId, studentName);
      }

      // Reset password: issues a one-time code the student redeems themselves.
      if (action === "reset-pin") {
        if (!window.confirm(`Issue a new sign-in code for ${studentName} (${studentId})? Their current password and every open session will stop working.`)) return;

        try {
          const res = await fetch("/api/portal/admin?action=reset-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ student_id: studentId }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) throw new Error(data.message || "Failed to reset the password.");

          alert(data.message);
        } catch (err) {
          alert(err.message);
        }
      }

      // Graduate
      if (action === "grad") {
        if (!window.confirm(`Mark ${studentName} (${studentId}) as graduated and generate a verifiable certificate? If they hold more than one course, open Courses and graduate the course you mean.`)) return;

        try {
          const res = await fetch("/api/portal/admin?action=graduate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ student_id: studentId }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) throw new Error(data.message || "Failed to graduate student.");

          alert(data.message);
          loadStudents(searchInput ? searchInput.value.trim() : "");
        } catch (err) {
          alert(err.message);
        }
      }

      // Edit Student
      if (action === "edit") {
        const s = studentsMap.get(studentId);
        if (!s || !editModal) return;

        if (editId) editId.value = s.student_id;
        if (editName) editName.value = s.name || "";
        if (editPhone) editPhone.value = s.phone || "";
        if (editEmail) editEmail.value = s.email || "";

        if (editMsg) {
          editMsg.classList.add("hidden");
          editMsg.textContent = "";
        }
        editModal.classList.remove("hidden");
      }

      // Delete Student
      if (action === "archive" || action === "delete") {
        if (!window.confirm(`Archive student ${studentName} (${studentId})?\n\nThis will remove portal access and hide the student from the active list. Payment and certificate records will be kept. Use "Erase personal data" only for a confirmed privacy request.`)) return;

        try {
          const res = await fetch("/api/portal/admin?action=archive-student", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ student_id: studentId }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) throw new Error(data.message || "Failed to archive student.");

          alert(data.message || "Student archived successfully.");
          loadStudents(searchInput ? searchInput.value.trim() : "");
        } catch (err) {
          alert(err.message);
        }
      }
    });
  }

  // Edit Student Form Handler
  if (editForm) {
    editForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const student_id = editId?.value.trim();
      const name = editName?.value.trim();
      const phone = editPhone?.value.trim();
      const email = editEmail?.value.trim() || null;

      if (!student_id || !name || !phone) {
        setMsg(editMsg, "Please fill in all required fields.", "error");
        return;
      }

      try {
        const res = await fetch("/api/portal/admin?action=update-student", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ student_id, name, phone, email }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || "Failed to update student.");

        setMsg(editMsg, data.message || "Student updated successfully!", "success");
        setTimeout(() => {
          if (editModal) editModal.classList.add("hidden");
          loadStudents(searchInput ? searchInput.value.trim() : "");
        }, 900);
      } catch (err) {
        setMsg(editMsg, err.message, "error");
      }
    });
  }

  if (closeEditModalBtn) {
    closeEditModalBtn.addEventListener("click", () => {
      if (editModal) editModal.classList.add("hidden");
    });
  }

  if (cancelEditBtn) {
    cancelEditBtn.addEventListener("click", () => {
      if (editModal) editModal.classList.add("hidden");
    });
  }

  // NDPA Data Export (JSON) & Hard Erasure from Edit Student Modal
  if (exportStudentJsonBtn) {
    exportStudentJsonBtn.addEventListener("click", async () => {
      const studentId = editId?.value.trim();
      if (!studentId) return;
      exportStudentJsonBtn.disabled = true;
      try {
        const res = await fetch(`/api/portal/admin?action=export-student&student_id=${encodeURIComponent(studentId)}`, {
          credentials: "same-origin",
        });
        if (res.status === 401) { window.location.reload(); return; }
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload.ok) throw new Error(payload.message || "Could not export student data.");

        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `ocatech-data-export-${studentId}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setMsg(editMsg, `Exported ${studentId} JSON record.`, "success");
      } catch (err) {
        setMsg(editMsg, err.message, "error");
      } finally {
        exportStudentJsonBtn.disabled = false;
      }
    });
  }

  if (eraseStudentBtn) {
    eraseStudentBtn.addEventListener("click", async () => {
      const studentId = editId?.value.trim();
      const studentName = editName?.value.trim() || studentId;
      if (!studentId) return;
      if (!window.confirm(
        `Erase all personal data for ${studentName} (${studentId})?\n\n` +
        "This permanently removes their name, phone, email, sessions, attendance, leads, certificates, and uploaded assignment files. " +
        "Only anonymized financial ledger rows are kept for legal recordkeeping. This cannot be undone.",
      )) return;

      eraseStudentBtn.disabled = true;
      try {
        const res = await fetch("/api/portal/admin?action=erase-student", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ student_id: studentId }),
        });
        if (res.status === 401) { window.location.reload(); return; }
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || "Could not erase personal data.");

        alert(data.message);
        if (editModal) editModal.classList.add("hidden");
        loadStudents(searchInput ? searchInput.value.trim() : "");
      } catch (err) {
        setMsg(editMsg, err.message, "error");
      } finally {
        eraseStudentBtn.disabled = false;
      }
    });
  }

  // Walk-in Form Submission
  if (walkinForm) {
    walkinForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.querySelector("#walkin-name")?.value.trim();
      const phone = document.querySelector("#walkin-phone")?.value.trim();
      const email = document.querySelector("#walkin-email")?.value.trim() || null;
      const course_slug = document.querySelector("#walkin-course")?.value;
      const batch_schedule = document.querySelector("#walkin-batch")?.value;
      const amount_paid = Number(document.querySelector("#walkin-paid")?.value) || 0;
      const channel = document.querySelector("#walkin-channel")?.value || "cash_at_center";

      if (walkinMsg) {
        walkinMsg.textContent = "";
        walkinMsg.className = "alert-box hidden";
      }

      if (!name || !phone || !course_slug) {
        setMsg(walkinMsg, "Name, phone, and course are required.", "error");
        return;
      }

      if (walkinSubmitBtn) {
        walkinSubmitBtn.disabled = true;
        walkinSubmitBtn.textContent = "Registering Student...";
      }

      try {
        const res = await fetch("/api/portal/admin?action=new-student", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ name, phone, email, course_slug, batch_schedule, amount_paid, channel }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || "Failed to register student.");

        setMsg(
          walkinMsg,
          `Registered! Student ID: ${data.student?.student_id}. Activation code: ${data.student?.activation_code}. Give this code to the student so they can set their password.`,
          "success",
        );
        walkinForm.reset();
        loadStudents();
      } catch (err) {
        setMsg(walkinMsg, err.message, "error");
      } finally {
        if (walkinSubmitBtn) {
          walkinSubmitBtn.disabled = false;
          walkinSubmitBtn.textContent = "Register Walk-In Student";
        }
      }
    });
  }

  // Add Material Form Submission
  // ---- Upload tab toggles ----
  if (matTabUrl && matTabFile) {
    function activateMatTab(tab) {
      if (tab === "url") {
        matTabUrl.classList.add("active"); matTabUrl.setAttribute("aria-selected", "true");
        matTabFile.classList.remove("active"); matTabFile.setAttribute("aria-selected", "false");
        matUrlMode && matUrlMode.classList.remove("hidden");
        matFileMode && matFileMode.classList.add("hidden");
      } else {
        matTabFile.classList.add("active"); matTabFile.setAttribute("aria-selected", "true");
        matTabUrl.classList.remove("active"); matTabUrl.setAttribute("aria-selected", "false");
        matFileMode && matFileMode.classList.remove("hidden");
        matUrlMode && matUrlMode.classList.add("hidden");
      }
    }
    matTabUrl.addEventListener("click", () => activateMatTab("url"));
    matTabFile.addEventListener("click", () => activateMatTab("file"));
  }

  // ---- Drag-and-drop + click for admin file picker ----
  if (matFileDrop && matFileInput) {
    matFileDrop.addEventListener("click", () => matFileInput.click());
    matFileDrop.addEventListener("dragover", (e) => { e.preventDefault(); matFileDrop.classList.add("drag-over"); });
    matFileDrop.addEventListener("dragleave", () => matFileDrop.classList.remove("drag-over"));
    matFileDrop.addEventListener("drop", (e) => {
      e.preventDefault();
      matFileDrop.classList.remove("drag-over");
      if (e.dataTransfer.files.length) { matFileInput.files = e.dataTransfer.files; updateMatFileName(); }
    });
    matFileInput.addEventListener("change", updateMatFileName);
    function updateMatFileName() {
      if (matFileInput.files.length && matFileName) {
        const count = matFileInput.files.length;
        matFileName.textContent = count === 1
          ? matFileInput.files[0].name
          : `${count} files selected`;
        matFileName.classList.remove("hidden");
      }
    }
  }

  if (matForm) {
    matForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const course_slug = document.querySelector("#mat-course")?.value;
      const week_num = Number(document.querySelector("#mat-week")?.value) || 1;
      const title = document.querySelector("#mat-title")?.value.trim();
      const description = document.querySelector("#mat-desc")?.value.trim();
      const file_type = document.querySelector("#mat-type")?.value || "pdf";

      if (matMsg) { matMsg.textContent = ""; matMsg.className = "alert-box hidden"; }

      const isFileMode = matTabFile && matTabFile.classList.contains("active");
      let download_url = "";

      // --- File upload path (supports multiple files) ---
      if (isFileMode) {
        if (!matFileInput || !matFileInput.files.length) {
          setMsg(matMsg, "Please choose at least one file to upload.", "error"); return;
        }
        if (!course_slug || !title) {
          setMsg(matMsg, "Course and title are required.", "error"); return;
        }

        const files = Array.from(matFileInput.files);
        const total = files.length;

        if (matSubmitBtn) { matSubmitBtn.disabled = true; matSubmitBtn.textContent = `Uploading 0 of ${total}…`; }
        if (matUploadProgress) matUploadProgress.classList.remove("hidden");
        if (matProgressBar) matProgressBar.style.width = "0%";
        if (matUploadStatus) { matUploadStatus.classList.remove("hidden"); }

        // Helper: clean filename into a readable title
        function fileToTitle(filename) {
          const base = filename.replace(/\.[^.]+$/, ""); // strip extension
          return base
            .replace(/[-_]+/g, " ")
            .replace(/([a-z])([A-Z])/g, "$1 $2")
            .replace(/\b\w/g, (c) => c.toUpperCase())
            .trim();
        }

        let successCount = 0;
        const errors = [];

        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          const fileTitle = total === 1 ? title : `${title} — ${fileToTitle(file.name)}`;
          const pct = Math.round(((i) / total) * 90);

          if (matSubmitBtn) matSubmitBtn.textContent = `Uploading ${i + 1} of ${total}…`;
          if (matProgressBar) matProgressBar.style.width = `${pct}%`;
          if (matUploadStatus) matUploadStatus.textContent = `Uploading: ${file.name}`;

          try {
            // 1. Upload file to R2
            const fd = new FormData();
            fd.append("file", file);
            fd.append("purpose", "materials");
            const upRes = await fetch("/api/portal/upload", { method: "POST", credentials: "same-origin", body: fd });
            if (upRes.status === 401) { window.location.href = "/staff/"; return; }
            const upData = await upRes.json().catch(() => ({}));
            if (!upRes.ok || !upData.ok) throw new Error(upData.message || "Upload failed.");

            // 2. Save material record in D1
            const ext = file.name.split(".").pop().toLowerCase();
            const detectedType = ["zip", "rar", "7z"].includes(ext) ? "zip"
              : ["jpg", "jpeg", "png"].includes(ext) ? "link"
              : ext === "pdf" ? "pdf" : file_type;

            const matRes = await fetch("/api/portal/admin?action=add-material", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "same-origin",
              body: JSON.stringify({ course_slug, week_num, title: fileTitle, description, download_url: upData.url, file_type: detectedType }),
            });
            const matData = await matRes.json().catch(() => ({}));
            if (!matRes.ok || !matData.ok) throw new Error(matData.message || "Failed to save material.");
            successCount++;
          } catch (err) {
            errors.push(`${file.name}: ${err.message}`);
          }
        }

        if (matProgressBar) matProgressBar.style.width = "100%";

        if (errors.length === 0) {
          setMsg(matMsg, `${successCount} material${successCount > 1 ? "s" : ""} published to student portal!`, "success");
        } else if (successCount > 0) {
          setMsg(matMsg, `${successCount} uploaded, ${errors.length} failed: ${errors.join("; ")}`, "error");
        } else {
          setMsg(matMsg, `All uploads failed: ${errors.join("; ")}`, "error");
        }

        matForm.reset();
        if (matFileName) { matFileName.textContent = ""; matFileName.classList.add("hidden"); }
        if (matUploadProgress) matUploadProgress.classList.add("hidden");
        if (matUploadStatus) matUploadStatus.classList.add("hidden");
        if (matProgressBar) matProgressBar.style.width = "0%";
        if (matSubmitBtn) { matSubmitBtn.disabled = false; matSubmitBtn.textContent = "Publish Resource"; }
        return;
      } else {
        // --- URL path ---
        download_url = document.querySelector("#mat-url")?.value.trim();
        if (!course_slug || !title || !download_url) {
          setMsg(matMsg, "Course, title, and download URL are required.", "error"); return;
        }
        if (matSubmitBtn) { matSubmitBtn.disabled = true; matSubmitBtn.textContent = "Uploading Resource..."; }
      }

      try {
        const res = await fetch("/api/portal/admin?action=add-material", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ course_slug, week_num, title, description, download_url, file_type }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || "Failed to add material.");

        setMsg(matMsg, "Course material published to student portal!", "success");
        matForm.reset();
        if (matFileName) { matFileName.textContent = ""; matFileName.classList.add("hidden"); }
        if (matUploadProgress) matUploadProgress.classList.add("hidden");
        if (matUploadStatus) matUploadStatus.classList.add("hidden");
        if (matProgressBar) matProgressBar.style.width = "0%";
      } catch (err) {
        setMsg(matMsg, err.message, "error");
      } finally {
        if (matSubmitBtn) { matSubmitBtn.disabled = false; matSubmitBtn.textContent = "Publish Resource"; }
      }
    });
  }

  // ---- Receipt Alert Banner ----
  function showReceiptAlert(receipt) {
    if (!receiptAlert) return;
    if (receiptText) {
      receiptText.textContent = `Payment of ₦${Number(receipt.amount_paid).toLocaleString("en-NG")} recorded for ${receipt.name} (${receipt.student_id}). Balance: ₦${Number(receipt.balance_due).toLocaleString("en-NG")}.`;
    }
    if (quickPrintBtn) {
      quickPrintBtn.onclick = () => openStudentStatement(receipt.student_id);
    }
    if (quickWaBtn) {
      const paidAt = receipt.paid_at ? new Date(receipt.paid_at).toLocaleDateString("en-NG") : "Today";
      const msg = [
        "Official Payment Receipt — OCATECH Digital Solutions.",
        "",
        `Student: ${receipt.name}`,
        `Student ID: ${receipt.student_id}`,
        `Course: ${receipt.course}`,
        `Amount Paid: ₦${Number(receipt.amount_paid).toLocaleString("en-NG")}`,
        `Balance Due: ₦${Number(receipt.balance_due).toLocaleString("en-NG")}`,
        `Ref: ${receipt.reference}`,
        `Date: ${paidAt}`,
        "",
        "Portal Login: https://ict.ocatech.workers.dev/portal/login/",
        "Activation: open /portal/activate/, enter this email and the activation code from the desk.",
      ].join("\n");
      quickWaBtn.href = `https://wa.me/2348165321429?text=${encodeURIComponent(msg)}`;
    }
    receiptAlert.classList.remove("hidden");
  }

  if (dismissReceiptBtn) {
    dismissReceiptBtn.addEventListener("click", () => {
      if (receiptAlert) receiptAlert.classList.add("hidden");
    });
  }

  // ---- Statement Modal (Admin) ----
  async function openStudentStatement(studentId) {
    try {
      const res = await fetch(
        `/api/portal/admin?action=student-receipt&student_id=${encodeURIComponent(studentId)}`,
        { credentials: "same-origin" }
      );
      const data = await res.json().catch(() => ({}));
      if (!data.ok) throw new Error(data.message || "Could not load statement.");
      populateAdminStatement(data.student, data.payments || [], data.adjustments || []);
      if (statementModal) statementModal.classList.remove("hidden");
    } catch (err) {
      alert("Could not load statement: " + err.message);
    }
  }

  function populateAdminStatement(s, payments, adjustments = []) {
    if (!s) return;
    const total = Number(s.total_fee || 0);
    const paid = Number(s.amount_paid || 0);
    const bal = Math.max(0, Number(s.balance_due || 0));

    if (stmtName) stmtName.textContent = s.name;
    if (stmtId) stmtId.textContent = s.student_id;
    if (stmtCourse) stmtCourse.textContent = s.course_title || s.course;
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
      const paymentsList = Array.isArray(payments) ? payments : [];
      const adjustmentList = Array.isArray(adjustments) ? adjustments : [];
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

  // ── Daily Lab Attendance Register ───────────────────────────────────────────
  async function loadAttendance() {
    if (!attTableBody) return;
    const date = attDateInput?.value || new Date().toISOString().slice(0, 10);
    const batch = attBatchFilter?.value || "";

    try {
      const url = `/api/portal/admin?action=attendance&date=${encodeURIComponent(date)}&batch=${encodeURIComponent(batch)}`;
      const res = await fetch(url, { credentials: "same-origin" });
      if (res.status === 401) {
        showLogin();
        return;
      }
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok) throw new Error(data.message || "Failed to load attendance.");

      const records = data.records || [];
      if (records.length === 0) {
        attTableBody.innerHTML = `<tr><td colspan="5" class="text-center py-4">No active courses found for this batch.</td></tr>`;
        if (attSummaryPill) attSummaryPill.textContent = "0 Courses";
        return;
      }

      let presentCount = 0;
      let absentCount = 0;

      attTableBody.innerHTML = records.map((r) => {
        const isPres = r.attendance_status === "present";
        const isAbs = r.attendance_status === "absent";
        if (isPres) presentCount++;
        if (isAbs) absentCount++;

        const statusPill = isPres
          ? `<span class="att-status-pill status-cleared">Present</span>`
          : isAbs
          ? `<span class="att-status-pill status-absent">Absent</span>`
          : `<span class="att-status-pill status-unrecorded">Unrecorded</span>`;

        return `
          <tr data-student-id="${escapeHtml(r.student_id)}" data-enrolment-id="${escapeHtml(r.enrolment_id)}">
            <td><strong>${escapeHtml(r.student_id)}</strong></td>
            <td>
              <div class="student-cell-name">${escapeHtml(r.name)}</div>
              <div class="student-cell-sub">${escapeHtml(r.phone)}</div>
            </td>
            <td>
              <div>${escapeHtml(r.course_title)}</div>
              <small class="text-muted">${escapeHtml(r.batch_schedule || "Regular")}</small>
            </td>
            <td>${statusPill}</td>
            <td>
              <div class="admin-table-actions">
                <button class="btn-action btn-att-pres ${isPres ? "btn-att-active" : ""}" data-action="mark-att" data-id="${escapeHtml(r.student_id)}" data-enrolment-id="${escapeHtml(r.enrolment_id)}" data-status="present">Present</button>
                <button class="btn-action btn-att-abs ${isAbs ? "btn-att-active" : ""}" data-action="mark-att" data-id="${escapeHtml(r.student_id)}" data-enrolment-id="${escapeHtml(r.enrolment_id)}" data-status="absent">Absent</button>
              </div>
            </td>
          </tr>
        `;
      }).join("");

      if (attSummaryPill) {
        attSummaryPill.textContent = `${presentCount} Present · ${absentCount} Absent (${records.length} Total)`;
      }
    } catch (err) {
      attTableBody.innerHTML = `<tr><td colspan="5" class="text-center py-4 text-orange">Could not load attendance: ${escapeHtml(err.message)}</td></tr>`;
    }
  }

  if (loadAttendanceBtn) {
    loadAttendanceBtn.addEventListener("click", loadAttendance);
  }
  if (attDateInput) {
    attDateInput.addEventListener("change", loadAttendance);
  }
  if (attBatchFilter) {
    attBatchFilter.addEventListener("change", loadAttendance);
  }

  if (attTableBody) {
    attTableBody.addEventListener("click", async (e) => {
      const btn = e.target.closest("button[data-action='mark-att']");
      if (!btn) return;

      const studentId = btn.getAttribute("data-id");
      const enrolmentId = btn.getAttribute("data-enrolment-id");
      const status = btn.getAttribute("data-status");
      const date = attDateInput?.value || new Date().toISOString().slice(0, 10);

      btn.disabled = true;
      try {
        const res = await fetch("/api/portal/admin?action=toggle-attendance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ student_id: studentId, enrolment_id: enrolmentId, date, status }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || "Failed to update attendance.");
        loadAttendance();
      } catch (err) {
        alert(err.message);
        btn.disabled = false;
      }
    });
  }

  // ── Capstone Project Defenses ────────────────────────────────────────────────
  async function loadProjectSubmissions() {
    if (!projectsTableBody) return;
    try {
      const res = await fetch("/api/portal/admin?action=project-submissions", { credentials: "same-origin" });
      if (res.status === 401) {
        showLogin();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.message || "Failed to load projects.");

      const list = data.submissions || [];
      if (list.length === 0) {
        projectsTableBody.innerHTML = `<tr><td colspan="5" class="text-center py-4">No student capstone projects submitted yet.</td></tr>`;
        return;
      }

      projectsTableBody.innerHTML = list.map((p) => {
        const isApproved = p.status === "approved";
        const isRev = p.status === "revision_requested";
        const statusBadge = isApproved
          ? `<span class="sub-status-pill sub-status-approved">Approved</span>`
          : isRev
          ? `<span class="sub-status-pill sub-status-revision">Revision</span>`
          : `<span class="sub-status-pill sub-status-pending">Pending Review</span>`;

        return `
          <tr data-student-id="${escapeHtml(p.student_id)}" data-enrolment-id="${escapeHtml(p.enrolment_id || "")}">
            <td>
              <div class="student-cell-name">${escapeHtml(p.name)}</div>
              <div class="student-cell-sub">${escapeHtml(p.student_id)} · ${escapeHtml(p.phone)}</div>
            </td>
            <td>
              <div>${escapeHtml(p.course_title)}</div>
              <small class="text-muted">${escapeHtml(p.batch_schedule || "Regular")}</small>
            </td>
            <td>
              <div><strong>${escapeHtml(p.project_title)}</strong></div>
              <a href="${escapeHtml(p.project_url)}" target="_blank" rel="noopener noreferrer" class="link-external">
                Open Deliverable ↗
              </a>
              ${p.notes ? `<div class="sub-notes-preview text-muted">${escapeHtml(p.notes)}</div>` : ""}
            </td>
            <td>${statusBadge}</td>
            <td>
              <div class="admin-table-actions">
                ${!isApproved ? `<button class="btn-action btn-pay" data-action="approve-project" data-id="${escapeHtml(p.student_id)}" data-enrolment-id="${escapeHtml(p.enrolment_id || "")}" data-name="${escapeHtml(p.name)}" data-course="${escapeHtml(p.course_title)}">Approve Defense</button>` : `<span class="badge-paid">Cleared</span>`}
                <button class="btn-action" data-action="feedback-project" data-id="${escapeHtml(p.student_id)}" data-enrolment-id="${escapeHtml(p.enrolment_id || "")}" data-name="${escapeHtml(p.name)}" data-course="${escapeHtml(p.course_title)}">Give Feedback</button>
              </div>
            </td>
          </tr>
        `;
      }).join("");
    } catch (err) {
      projectsTableBody.innerHTML = `<tr><td colspan="5" class="text-center py-4 text-orange">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  if (refreshProjectsBtn) {
    refreshProjectsBtn.addEventListener("click", loadProjectSubmissions);
  }

  if (projectsTableBody) {
    projectsTableBody.addEventListener("click", async (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const action = btn.getAttribute("data-action");
      const studentId = btn.getAttribute("data-id");
      const enrolmentId = btn.getAttribute("data-enrolment-id");
      const studentName = btn.getAttribute("data-name");
      const courseTitle = btn.getAttribute("data-course") || "this course";

      if (action === "approve-project") {
        if (!window.confirm(`Approve the ${courseTitle} capstone defense for ${studentName} (${studentId})?`)) return;
        try {
          const res = await fetch("/api/portal/admin?action=review-project", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ student_id: studentId, enrolment_id: enrolmentId, status: "approved", trainer_feedback: "Congratulations! Your capstone project has been approved by the lead trainer." }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) throw new Error(data.message || "Approval failed.");
          alert(data.message);
          loadProjectSubmissions();
        } catch (err) {
          alert(err.message);
        }
      }

      if (action === "feedback-project") {
        const feedback = window.prompt(`Enter feedback / revision notes for ${studentName} (${courseTitle}):`);
        if (feedback === null) return;
        try {
          const res = await fetch("/api/portal/admin?action=review-project", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ student_id: studentId, enrolment_id: enrolmentId, status: "revision_requested", trainer_feedback: feedback }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) throw new Error(data.message || "Review failed.");
          alert(data.message);
          loadProjectSubmissions();
        } catch (err) {
          alert(err.message);
        }
      }
    });
  }

  // ── Class Announcement & Bulk WhatsApp Broadcast ────────────────────────────
  function getBroadcastStudents() {
    const target = broadcastBatch?.value || "all";
    if (target === "all") return allStudents;
    return allStudents.filter((s) => s.batch_schedule === target);
  }

  if (copyBroadcastPhonesBtn) {
    copyBroadcastPhonesBtn.addEventListener("click", async () => {
      const students = getBroadcastStudents();
      if (students.length === 0) {
        alert("No students found in the selected cohort.");
        return;
      }
      const phones = students.map((s) => s.phone).filter(Boolean);
      const csvPhones = phones.join(", ");
      try {
        await navigator.clipboard.writeText(csvPhones);
        showBroadcastNotice(`Copied ${phones.length} Phone Numbers!`);
      } catch {
        window.prompt(`Copy student phone numbers:`, csvPhones);
      }
    });
  }

  if (copyBroadcastTextBtn) {
    copyBroadcastTextBtn.addEventListener("click", async () => {
      const heading = broadcastPrefix?.value.trim() || "Notice from OCATECH Digital Solutions";
      const body = broadcastBody?.value.trim() || "";
      if (!body) {
        alert("Please type your announcement message.");
        return;
      }
      const formatted = [
        `*${heading}*`,
        "",
        body,
        "",
        "📍 62 New Market Road, Onitsha · Tel: 0816 532 1429",
        "🌐 Student Portal: https://ict.ocatech.workers.dev/portal/login/",
      ].join("\n");

      try {
        await navigator.clipboard.writeText(formatted);
        showBroadcastNotice("Copied Announcement Text!");
      } catch {
        window.prompt(`Copy announcement text:`, formatted);
      }
    });
  }

  function showBroadcastNotice(text) {
    if (!broadcastResultBadge) return;
    broadcastResultBadge.textContent = text;
    broadcastResultBadge.classList.remove("hidden");
    setTimeout(() => {
      broadcastResultBadge.classList.add("hidden");
    }, 3000);
  }

  function setMsg(el, msg, type) {
    if (!el) return;
    el.textContent = msg;
    el.className = `alert-box alert-${type}`;
    el.classList.remove("hidden");
  }

  // ── Free Groq Model Picker (Owner Only) ────────────────────────────────────
  async function loadAiSettings() {
    if (!aiModelForm || !aiModelSelect || !isOwner()) return;
    try {
      const res = await fetch("/api/portal/admin?action=ai-settings", { credentials: "same-origin" });
      if (!res.ok) return;
      const data = await res.json();
      const models = Array.isArray(data.models) ? data.models : [];
      if (!models.length) {
        aiModelSelect.innerHTML = '<option value="">No free models available</option>';
        if (aiModelSubmit) aiModelSubmit.disabled = true;
        return;
      }
      aiModelSelect.innerHTML = "";
      for (const item of models) {
        const option = document.createElement("option");
        option.value = item.id;
        option.textContent = `${item.label} (${item.id})`;
        aiModelSelect.append(option);
      }
      if (models.some((item) => item.id === data.current)) {
        aiModelSelect.value = data.current;
      }
      if (aiModelSubmit) aiModelSubmit.disabled = false;
    } catch {
      // Keep the selector as it is if the list cannot be loaded.
    }
  }

  if (aiModelForm) {
    aiModelForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const model = aiModelSelect ? aiModelSelect.value : "";
      if (!model) return;
      if (aiModelMsg) { aiModelMsg.textContent = ""; aiModelMsg.className = "alert-box hidden"; }
      if (aiModelSubmit) {
        aiModelSubmit.disabled = true;
        aiModelSubmit.textContent = "Saving…";
      }
      try {
        const res = await fetch("/api/portal/admin?action=update-ai-model", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ model }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || "Could not save the model.");
        setMsg(aiModelMsg, data.message, "success");
        loadAuditLog();
      } catch (err) {
        setMsg(aiModelMsg, err.message, "error");
      } finally {
        if (aiModelSubmit) {
          aiModelSubmit.disabled = false;
          aiModelSubmit.textContent = "Save model";
        }
      }
    });
  }

  // ── Staff Accounts & Audit Log (Owner Only) ─────────────────────────────────
  async function loadStaffList() {
    if (!staffTableBody || !isOwner()) return;
    try {
      const res = await fetch("/api/portal/admin?action=staff-list", { credentials: "same-origin" });
      if (!res.ok) return;
      const data = await res.json();
      const list = data.staff || [];
      if (!list.length) {
        staffTableBody.innerHTML = `<tr><td colspan="5" class="text-center py-4 text-muted">No named staff accounts yet. Invite one above to replace the shared password.</td></tr>`;
        return;
      }
      staffTableBody.innerHTML = list.map((m) => {
        const active = Number(m.active) === 1;
        const invited = Number(m.invited) === 1;
        const isSelf = currentStaff?.staff_id && currentStaff.staff_id === m.staff_id;
        const roleCell = isSelf
          ? `<span class="badge-count">${escapeHtml(m.role)}</span>`
          : `<label class="sr-only" for="staff-role-${escapeHtml(m.staff_id)}">Role for ${escapeHtml(m.name)}</label>
             <select id="staff-role-${escapeHtml(m.staff_id)}" class="button-small" data-staff-role="${escapeHtml(m.staff_id)}">
               ${["desk", "instructor", "owner"].map((r) => `<option value="${r}"${m.role === r ? " selected" : ""}>${r}</option>`).join("")}
             </select>`;
        const statusCell = invited
          ? '<span class="badge-due">Invite pending</span>'
          : (active ? '<span class="badge-paid">Active</span>' : '<span class="badge-due">Disabled</span>');
        return `
          <tr>
            <td>
              <div class="student-cell-name">${escapeHtml(m.name)}</div>
              <div class="student-cell-sub">${escapeHtml(m.staff_id)} · ${escapeHtml(m.email)}</div>
            </td>
            <td>${roleCell}</td>
            <td>${statusCell}</td>
            <td>${escapeHtml(m.last_login_at ? m.last_login_at.slice(0, 16).replace("T", " ") : "Never")}</td>
            <td>
              <div class="admin-table-actions">
                ${invited && !isSelf ? `<button class="btn-action btn-edit" data-staff-action="resend-invite" data-id="${escapeHtml(m.staff_id)}">Resend invite</button>` : ""}
                ${!isSelf && !invited ? `<button class="btn-action ${active ? "btn-danger" : "btn-pay"}" data-staff-action="toggle-active" data-id="${escapeHtml(m.staff_id)}" data-active="${active ? "1" : "0"}">${active ? "Disable" : "Enable"}</button>` : (isSelf ? '<span class="text-muted">Current user</span>' : "")}
              </div>
            </td>
          </tr>
        `;
      }).join("");
    } catch {}
  }

  async function loadAuditLog() {
    if (!auditTableBody || !isOwner()) return;
    try {
      const res = await fetch("/api/portal/admin?action=audit-log", { credentials: "same-origin" });
      if (!res.ok) return;
      const data = await res.json();
      const entries = (data.entries || []).slice(0, 25);
      if (!entries.length) {
        auditTableBody.innerHTML = `<tr><td colspan="4" class="text-center py-4 text-muted">No recent audit entries.</td></tr>`;
        return;
      }
      auditTableBody.innerHTML = entries.map((e) => `
        <tr>
          <td>${escapeHtml((e.at || "").slice(0, 16).replace("T", " "))}</td>
          <td>${escapeHtml(e.actor || "system")}</td>
          <td><code>${escapeHtml(e.action || "")}</code></td>
          <td>${escapeHtml(e.target || "—")}</td>
        </tr>
      `).join("");
    } catch {}
  }

  function showInviteLink(data) {
    if (data?.emailed || !data?.inviteUrl || !staffInviteLinkBox) return;
    staffInviteLinkBox.textContent = `Invite link: ${data.inviteUrl}`;
    staffInviteLinkBox.className = "alert-box alert-success";
    staffInviteLinkBox.classList.remove("hidden");
  }

  async function updateStaff(body) {
    try {
      const res = await fetch("/api/portal/admin?action=update-staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.message || "Could not update staff account.");
      setMsg(staffMsg, data.message, "success");
      loadStaffList();
      loadAuditLog();
    } catch (err) {
      setMsg(staffMsg, err.message, "error");
      loadStaffList();
    }
  }

  async function resendStaffInvite(staffId) {
    if (staffInviteLinkBox) { staffInviteLinkBox.textContent = ""; staffInviteLinkBox.className = "alert-box hidden"; }
    try {
      const res = await fetch("/api/staff/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ staff_id: staffId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.message || "Could not resend the invite.");
      setMsg(staffMsg, data.message, "success");
      showInviteLink(data);
      loadStaffList();
      loadAuditLog();
    } catch (err) {
      setMsg(staffMsg, err.message, "error");
    }
  }

  if (staffCreateForm) {
    staffCreateForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.querySelector("#staff-name")?.value.trim();
      const email = document.querySelector("#staff-email")?.value.trim();
      const role = document.querySelector("#staff-role")?.value || "desk";
      if (staffMsg) { staffMsg.textContent = ""; staffMsg.className = "alert-box hidden"; }
      if (staffInviteLinkBox) { staffInviteLinkBox.textContent = ""; staffInviteLinkBox.className = "alert-box hidden"; }

      try {
        const res = await fetch("/api/staff/invite", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ name, email, role }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || "Could not send the invite.");
        setMsg(staffMsg, data.message, "success");
        showInviteLink(data);
        staffCreateForm.reset();
        loadStaffList();
        loadAuditLog();
      } catch (err) {
        setMsg(staffMsg, err.message, "error");
      }
    });
  }

  if (staffTableBody) {
    staffTableBody.addEventListener("change", async (e) => {
      const select = e.target.closest("select[data-staff-role]");
      if (!select) return;
      await updateStaff({ staff_id: select.getAttribute("data-staff-role"), role: select.value });
    });
    staffTableBody.addEventListener("click", async (e) => {
      const btn = e.target.closest("button[data-staff-action]");
      if (!btn) return;
      const staffId = btn.getAttribute("data-id");
      const staffAction = btn.getAttribute("data-staff-action");
      if (staffAction === "resend-invite") {
        await resendStaffInvite(staffId);
        return;
      }
      if (staffAction === "toggle-active") {
        await updateStaff({ staff_id: staffId, active: btn.getAttribute("data-active") !== "1" });
      }
    });
  }

  if (refreshAuditBtn) {
    refreshAuditBtn.addEventListener("click", loadAuditLog);
  }

  function escapeHtml(str) {
    if (!str) return "";
    return String(str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  checkAuth();
})();
