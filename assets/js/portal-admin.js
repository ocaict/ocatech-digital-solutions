(() => {
  const loginSection = document.querySelector("#admin-login-section");
  const dashboardSection = document.querySelector("#admin-dashboard-section");

  const loginForm = document.querySelector("#admin-login-form");
  const passInput = document.querySelector("#admin-password");
  const loginError = document.querySelector("#admin-login-error");
  const loginBtn = document.querySelector("#admin-login-submit");
  const logoutBtn = document.querySelector("#admin-logout-btn");

  // Search & List
  const searchInput = document.querySelector("#admin-search-input");
  const studentsTbody = document.querySelector("#students-table-body");
  const refreshStudentsBtn = document.querySelector("#refresh-students-btn");
  const studentCountBadge = document.querySelector("#student-count-badge");

  // Walk-in Form
  const walkinForm = document.querySelector("#walkin-form");
  const walkinMsg = document.querySelector("#walkin-msg");
  const walkinSubmitBtn = document.querySelector("#walkin-submit-btn");

  // Add Material Form
  const matForm = document.querySelector("#mat-form");
  const matMsg = document.querySelector("#mat-msg");
  const matSubmitBtn = document.querySelector("#mat-submit-btn");

  let allStudents = [];

  async function checkAuth() {
    try {
      const res = await fetch("/api/portal/admin?action=students", { credentials: "same-origin" });
      if (res.ok) {
        const data = await res.json();
        showDashboard();
        renderStudents(data.students || []);
      } else {
        showLogin();
      }
    } catch {
      showLogin();
    }
  }

  function showLogin() {
    if (loginSection) loginSection.classList.remove("hidden");
    if (dashboardSection) dashboardSection.classList.add("hidden");
  }

  function showDashboard() {
    if (loginSection) loginSection.classList.add("hidden");
    if (dashboardSection) dashboardSection.classList.remove("hidden");
  }

  // Admin Login
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const password = passInput ? passInput.value.trim() : "";
      if (!password) return;

      if (loginError) loginError.classList.add("hidden");
      if (loginBtn) {
        loginBtn.disabled = true;
        loginBtn.textContent = "Verifying...";
      }

      try {
        const res = await fetch("/api/portal/admin?action=login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ password }),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok || !data.ok) {
          throw new Error(data.message || "Invalid admin password.");
        }

        showDashboard();
        loadStudents();
      } catch (err) {
        if (loginError) {
          loginError.textContent = err.message;
          loginError.classList.remove("hidden");
        }
      } finally {
        if (loginBtn) {
          loginBtn.disabled = false;
          loginBtn.textContent = "Sign In as Admin";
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

  // Load Students
  async function loadStudents(query = "") {
    try {
      const url = query
        ? `/api/portal/admin?action=students&q=${encodeURIComponent(query)}`
        : "/api/portal/admin?action=students";
      const res = await fetch(url, { credentials: "same-origin" });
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
    if (!studentsTbody) return;

    if (students.length === 0) {
      studentsTbody.innerHTML = `<tr><td colspan="8" class="text-center py-4">No enrolled students found.</td></tr>`;
      return;
    }

    studentsTbody.innerHTML = students.map((s) => {
      const bal = Number(s.balance_due || 0);
      const paid = Number(s.amount_paid || 0);
      const total = Number(s.total_fee || 0);
      const isGrad = s.status === "completed";

      const balanceHtml = bal > 0
        ? `<strong class="text-orange">₦${bal.toLocaleString("en-NG")}</strong>`
        : `<span class="badge-paid">Paid</span>`;

      return `
        <tr data-student-id="${escapeHtml(s.student_id)}">
          <td><strong>${escapeHtml(s.student_id)}</strong></td>
          <td>
            <div class="student-cell-name">${escapeHtml(s.name)}</div>
            <div class="student-cell-sub">${escapeHtml(s.phone)}</div>
          </td>
          <td>
            <div>${escapeHtml(s.course_title)}</div>
            <small class="text-muted">${escapeHtml(s.batch_schedule || "Regular")}</small>
          </td>
          <td>₦${paid.toLocaleString("en-NG")} / ₦${total.toLocaleString("en-NG")}</td>
          <td>${balanceHtml}</td>
          <td>
            <span class="student-badge ${isGrad ? "badge-graduated" : "badge-active"}">
              ${isGrad ? "Graduated" : "Active"}
            </span>
          </td>
          <td>
            <div class="admin-table-actions">
              ${bal > 0 ? `<button class="btn-action btn-pay" data-action="pay" data-id="${escapeHtml(s.student_id)}" data-name="${escapeHtml(s.name)}" data-bal="${bal}">Record Cash/POS</button>` : ""}
              <button class="btn-action btn-reset" data-action="reset-pin" data-id="${escapeHtml(s.student_id)}" data-name="${escapeHtml(s.name)}">Reset PIN</button>
              ${!isGrad ? `<button class="btn-action btn-grad" data-action="grad" data-id="${escapeHtml(s.student_id)}" data-name="${escapeHtml(s.name)}">Graduate</button>` : `<a class="btn-action btn-view-cert" href="/verify/?code=${encodeURIComponent(s.student_id)}" target="_blank" rel="noopener noreferrer">Cert</a>`}
            </div>
          </td>
        </tr>
      `;
    }).join("");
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

  if (refreshStudentsBtn) {
    refreshStudentsBtn.addEventListener("click", () => loadStudents(searchInput ? searchInput.value.trim() : ""));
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
        const bal = btn.getAttribute("data-bal");
        const amountStr = window.prompt(`Record Desk Payment for ${studentName} (${studentId}):\nCurrent Balance: ₦${Number(bal).toLocaleString()}\nEnter amount paid (in Naira):`, bal);
        if (!amountStr) return;

        const amount = Number(amountStr.replace(/[^0-9.]/g, ""));
        if (!amount || amount <= 0) {
          alert("Please enter a valid payment amount.");
          return;
        }

        const channel = window.prompt("Payment Channel:\n1. cash_at_center\n2. pos_at_center\n3. bank_transfer", "cash_at_center") || "cash_at_center";

        try {
          const res = await fetch("/api/portal/admin?action=record-payment", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ student_id: studentId, amount, channel }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) throw new Error(data.message || "Failed to record payment.");

          alert(data.message || "Payment recorded successfully!");
          loadStudents(searchInput ? searchInput.value.trim() : "");
        } catch (err) {
          alert(err.message);
        }
      }

      // Reset PIN
      if (action === "reset-pin") {
        if (!window.confirm(`Reset PIN for ${studentName} (${studentId}) to the default (last 4 digits of phone)?`)) return;

        try {
          const res = await fetch("/api/portal/admin?action=reset-pin", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ student_id: studentId }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) throw new Error(data.message || "Failed to reset PIN.");

          alert(data.message);
        } catch (err) {
          alert(err.message);
        }
      }

      // Graduate
      if (action === "grad") {
        if (!window.confirm(`Mark ${studentName} (${studentId}) as graduated and generate verifiable Certificate?`)) return;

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

        setMsg(walkinMsg, `Registered! Student ID: ${data.student?.student_id} | Default PIN: ${data.student?.default_pin}`, "success");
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
  if (matForm) {
    matForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const course_slug = document.querySelector("#mat-course")?.value;
      const week_num = Number(document.querySelector("#mat-week")?.value) || 1;
      const title = document.querySelector("#mat-title")?.value.trim();
      const description = document.querySelector("#mat-desc")?.value.trim();
      const download_url = document.querySelector("#mat-url")?.value.trim();
      const file_type = document.querySelector("#mat-type")?.value || "pdf";

      if (matMsg) {
        matMsg.textContent = "";
        matMsg.className = "alert-box hidden";
      }

      if (!course_slug || !title || !download_url) {
        setMsg(matMsg, "Course, title, and download URL are required.", "error");
        return;
      }

      if (matSubmitBtn) {
        matSubmitBtn.disabled = true;
        matSubmitBtn.textContent = "Uploading Resource...";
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
      } catch (err) {
        setMsg(matMsg, err.message, "error");
      } finally {
        if (matSubmitBtn) {
          matSubmitBtn.disabled = false;
          matSubmitBtn.textContent = "Publish Resource";
        }
      }
    });
  }

  function setMsg(el, msg, type) {
    if (!el) return;
    el.textContent = msg;
    el.className = `alert-box alert-${type}`;
    el.classList.remove("hidden");
  }

  function escapeHtml(str) {
    if (!str) return "";
    return String(str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  checkAuth();
})();
