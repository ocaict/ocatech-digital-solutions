(() => {
  const loadingState = document.querySelector("#portal-loading");
  const dashboardContent = document.querySelector("#portal-dashboard-content");

  // Elements to populate
  const nameEl = document.querySelector("#student-name");
  const idEl = document.querySelector("#student-id-badge");
  const courseEl = document.querySelector("#student-course");
  const batchEl = document.querySelector("#student-batch");
  const statusEl = document.querySelector("#student-status-badge");

  const totalFeeEl = document.querySelector("#metric-total-fee");
  const amountPaidEl = document.querySelector("#metric-amount-paid");
  const balanceDueEl = document.querySelector("#metric-balance-due");
  const balanceNotice = document.querySelector("#balance-notice");
  const payBalanceBtn = document.querySelector("#pay-balance-btn");
  const paidFullBadge = document.querySelector("#paid-full-badge");

  const materialsList = document.querySelector("#materials-list");
  const materialsEmpty = document.querySelector("#materials-empty");

  const certStatusWrap = document.querySelector("#cert-status-wrap");

  const logoutBtn = document.querySelector("#portal-logout-btn");

  const changePinForm = document.querySelector("#change-pin-form");
  const pinCurrentInput = document.querySelector("#pin-current");
  const pinNewInput = document.querySelector("#pin-new");
  const pinConfirmInput = document.querySelector("#pin-confirm");
  const pinMsgBox = document.querySelector("#pin-msg-box");
  const pinSubmitBtn = document.querySelector("#pin-submit-btn");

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

  let currentStudent = null;

  async function init() {
    try {
      const res = await fetch("/api/portal/me", { credentials: "same-origin" });
      if (!res.ok) {
        window.location.href = "/portal/login/";
        return;
      }
      const data = await res.json();
      if (!data.ok || !data.student) {
        window.location.href = "/portal/login/";
        return;
      }

      currentStudent = data.student;
      renderStudentData(data.student, data.certificate);
      loadMaterials();

      if (loadingState) loadingState.classList.add("hidden");
      if (dashboardContent) dashboardContent.classList.remove("hidden");
    } catch {
      window.location.href = "/portal/login/";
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

    if (totalFeeEl) totalFeeEl.textContent = `₦${total.toLocaleString("en-NG")}`;
    if (amountPaidEl) amountPaidEl.textContent = `₦${paid.toLocaleString("en-NG")}`;
    if (balanceDueEl) balanceDueEl.textContent = `₦${balance.toLocaleString("en-NG")}`;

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
      if (s.status === "completed" || cert) {
        certStatusWrap.innerHTML = `
          <div class="cert-card cert-card-issued">
            <div class="cert-icon" aria-hidden="true">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
            </div>
            <div>
              <h3>Official Certificate of Completion Issued</h3>
              <p>Your certificate has been formally awarded and is registered in the public verification ledger.</p>
              <div class="cert-actions">
                <a class="button button-small" href="/verify/?code=${encodeURIComponent(s.student_id)}">
                  View Public Verification (${s.student_id})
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
  }

  async function loadMaterials() {
    try {
      const res = await fetch("/api/portal/materials", { credentials: "same-origin" });
      if (!res.ok) throw new Error("Materials failed");
      const data = await res.json();

      if (data.ok && Array.isArray(data.materials) && data.materials.length > 0) {
        if (materialsEmpty) materialsEmpty.classList.add("hidden");
        if (materialsList) {
          materialsList.innerHTML = data.materials.map((m) => {
            const weekBadge = m.week_num ? `<span class="material-week">Week ${m.week_num}</span>` : "";
            const typeBadge = m.file_type ? `<span class="material-type">${m.file_type.toUpperCase()}</span>` : "";
            return `
              <li class="material-card">
                <div class="material-head">
                  <div class="material-badges">${weekBadge} ${typeBadge}</div>
                  <h4 class="material-title">${escapeHtml(m.title)}</h4>
                </div>
                ${m.description ? `<p class="material-desc">${escapeHtml(m.description)}</p>` : ""}
                <a class="button button-small button-quiet material-download" href="${escapeHtml(m.download_url)}" target="_blank" rel="noopener noreferrer">
                  Download Resource <span class="sr-only">(opens in new tab)</span>
                </a>
              </li>
            `;
          }).join("");
          materialsList.classList.remove("hidden");
        }
      } else {
        if (materialsEmpty) materialsEmpty.classList.remove("hidden");
        if (materialsList) materialsList.classList.add("hidden");
      }
    } catch {
      if (materialsEmpty) materialsEmpty.classList.remove("hidden");
    }
  }

  // Handle Pay Balance via Paystack
  if (payBalanceBtn) {
    payBalanceBtn.addEventListener("click", async () => {
      const origText = payBalanceBtn.textContent;
      payBalanceBtn.disabled = true;
      payBalanceBtn.textContent = "Connecting to Paystack Secure Checkout...";

      try {
        const res = await fetch("/api/portal/pay-balance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok || !data.ok || !data.authorizationUrl) {
          throw new Error(data.message || "Failed to initialize balance checkout.");
        }

        // Redirect to Paystack
        window.location.href = data.authorizationUrl;
      } catch (err) {
        alert(err.message || "Could not start payment. Please check your internet connection.");
        payBalanceBtn.disabled = false;
        payBalanceBtn.textContent = origText;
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

  // Handle Change PIN
  if (changePinForm) {
    changePinForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const currentPin = pinCurrentInput ? pinCurrentInput.value.trim() : "";
      const newPin = pinNewInput ? pinNewInput.value.trim() : "";
      const confirmPin = pinConfirmInput ? pinConfirmInput.value.trim() : "";

      if (pinMsgBox) {
        pinMsgBox.textContent = "";
        pinMsgBox.className = "alert-box hidden";
      }

      if (!currentPin || currentPin.length < 4) {
        setPinMsg("Enter your current 4-digit PIN.", "error");
        return;
      }

      if (!newPin || newPin.length !== 4 || !/^\d{4}$/.test(newPin)) {
        setPinMsg("New PIN must be exactly 4 numeric digits.", "error");
        return;
      }

      if (newPin !== confirmPin) {
        setPinMsg("New PIN and confirmation do not match.", "error");
        return;
      }

      if (pinSubmitBtn) {
        pinSubmitBtn.disabled = true;
        pinSubmitBtn.textContent = "Updating PIN...";
      }

      try {
        const res = await fetch("/api/portal/change-pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ currentPin, newPin }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          throw new Error(data.message || "Could not change PIN.");
        }

        setPinMsg("Security PIN updated successfully!", "success");
        changePinForm.reset();
      } catch (err) {
        setPinMsg(err.message, "error");
      } finally {
        if (pinSubmitBtn) {
          pinSubmitBtn.disabled = false;
          pinSubmitBtn.textContent = "Update Security PIN";
        }
      }
    });
  }

  function setPinMsg(msg, type) {
    if (!pinMsgBox) return;
    pinMsgBox.textContent = msg;
    pinMsgBox.className = `alert-box alert-${type}`;
    pinMsgBox.classList.remove("hidden");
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
      const list = Array.isArray(s.payments) ? s.payments : [];
      if (list.length === 0) {
        stmtPaymentsBody.innerHTML = `<tr><td colspan="5" class="text-center py-2">No payment transactions recorded yet.</td></tr>`;
      } else {
        stmtPaymentsBody.innerHTML = list.map((p) => {
          const dt = p.paid_at
            ? new Date(p.paid_at).toLocaleDateString("en-NG", { year: "numeric", month: "short", day: "numeric" })
            : "Confirmed";
          const channelName = p.channel === "card" || p.channel === "paystack"
            ? "Online Paystack"
            : p.channel === "pos_at_center"
            ? "POS Terminal at Center"
            : p.channel === "bank_transfer"
            ? "Bank Transfer"
            : "Cash at Center Desk";
          return `
            <tr>
              <td>${escapeHtml(dt)}</td>
              <td><code>${escapeHtml(p.reference || "OCA-REF")}</code></td>
              <td>${escapeHtml(channelName)}</td>
              <td><strong>₦${Number(p.amount_paid || 0).toLocaleString("en-NG")}</strong></td>
              <td>₦${Number(p.balance_due || 0).toLocaleString("en-NG")}</td>
            </tr>
          `;
        }).join("");
      }
    }
  }

  function escapeHtml(str) {
    if (!str) return "";
    return str.replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  init();
})();
