// Webinar host dashboard.
// Loads the current session, lets the host start/end/schedule/remind,
// copies the public invitation link, filters registrations, and exports CSVs.
(() => {
  const root = document.querySelector("[data-webinar-dashboard]");
  if (!root) return;

  const startBtn = document.querySelector("#start-class-btn");
  const endBtn = document.querySelector("#end-class-btn");
  const openBtn = document.querySelector("#open-room-btn");
  const cancelBtn = document.querySelector("#cancel-session-btn");
  const copyBtn = document.querySelector("#copy-invite-btn");
  const refreshBtn = document.querySelector("#refresh-status-btn");
  const waShareBtn = document.querySelector("#wa-share-btn");
  const copyEmailsBtn = document.querySelector("#copy-emails-btn");
  const msgBox = document.querySelector("#instructor-msg");
  const statusBadge = document.querySelector("#status-badge");
  const statusText = document.querySelector("#status-text");
  const startedEl = document.querySelector("#started-at");
  const endedEl = document.querySelector("#ended-at");
  const inviteInput = document.querySelector("#invite-link");
  const hostNote = document.querySelector("#host-note");
  const roomConfigNote = document.querySelector("#room-config-note");
  const signedInEl = document.querySelector("#signed-in-as");
  const hostEmailEl = document.querySelector("#host-email");
  const registeredCount = document.querySelector("#registered-count");
  const confirmedCountEl = document.querySelector("#confirmed-count");
  const attendanceCount = document.querySelector("#attendance-count");
  const paidCountRow = document.querySelector("#paid-count-row");
  const paidCountEl = document.querySelector("#paid-count");
  const unpaidCountEl = document.querySelector("#unpaid-count");
  const quotaCountEl = document.querySelector("#quota-count");
  const quotaNoteEl = document.querySelector("#reminder-quota-note");
  const sessionTitleInput = document.querySelector("#session-title");
  const sessionField = document.querySelector("#schedule-session-field");
  const sessionSelect = document.querySelector("#schedule-session-select");
  const publicSessionGroup = document.querySelector("#public-session-group");
  const publicSessionSelect = document.querySelector("#public-session-select");
  const savePublicSessionBtn = document.querySelector("#save-public-session-btn");
  const scheduleAtInput = document.querySelector("#schedule-at");
  const scheduleDurationInput = document.querySelector("#schedule-duration");
  const scheduleMaxRegistrantsInput = document.querySelector("#schedule-max-registrants");
  const webinarTypeSelect = document.querySelector("#webinar-type");
  const priceInput = document.querySelector("#webinar-price");
  const manualEnabledInput = document.querySelector("#manual-payment-enabled");
  const manualBankNameInput = document.querySelector("#manual-bank-name");
  const manualAccountNameInput = document.querySelector("#manual-account-name");
  const manualAccountNumberInput = document.querySelector("#manual-account-number");
  const manualInstructionsInput = document.querySelector("#manual-payment-instructions");
  const savePaymentSettingsBtn = document.querySelector("#save-payment-settings-btn");
  const saveScheduleBtn = document.querySelector("#save-schedule-btn");
  const clearScheduleBtn = document.querySelector("#clear-schedule-btn");
  const remindNowBtn = document.querySelector("#remind-now-btn");
  const reminderNoteInput = document.querySelector("#reminder-note");
  const scheduledAtEl = document.querySelector("#scheduled-at");
  const liveElapsedEl = document.querySelector("#live-elapsed");
  const registrationsList = document.querySelector("#registrations-list");
  const registrationsFilterInput = document.querySelector("#registrations-filter");
  const verifyAllPaymentsBtn = document.querySelector("#verify-all-payments-btn");
  const registrationsTabsEl = document.querySelector("#registrations-tabs");
  const paymentTabsEl = document.querySelector("#payment-tabs");
  const addRegistrantForm = document.querySelector("#add-registrant-form");
  const addRegistrantEmailInput = document.querySelector("#add-registrant-email");
  const addRegistrantNameInput = document.querySelector("#add-registrant-name");
  const addRegistrantBtn = document.querySelector("#add-registrant-btn");
  const attendanceList = document.querySelector("#attendance-list");

  let state = {
    status: "scheduled",
    isHost: false,
    roomReady: true,
    joinUrl: "",
    title: "",
    startedAt: null,
    scheduledAt: null,
    scheduledEndAt: null,
    maxRegistrants: 0,
    isPaid: false,
    priceCents: 0,
    sessionId: null,
    publicSessionId: null,
    scheduledSessions: [],
    paystackAvailable: false,
    manualPayment: { enabled: false, bankName: "", accountName: "", accountNumber: "", instructions: "" },
    confirmedCount: 0,
    relayRemaining: null,
    relayDailyCap: 90,
  };
  function togglePriceField() {
    const priceField = document.querySelector("#price-field");
    const webinarType = document.querySelector("#webinar-type")?.value;
    if (priceField) {
      priceField.classList.toggle("hidden", webinarType !== "paid");
    }
  }
  window.togglePriceField = togglePriceField;

  // Initialize price field visibility based on webinar type
  togglePriceField();
  // Attach change event listener via addEventListener (CSP-safe, no inline attributes)
  webinarTypeSelect?.addEventListener("change", togglePriceField);
  let allRegistrations = [];
  let revokedRegistrations = [];
  let selectedSession = null;
  let activeRegTab = "all";
  let activePayTab = "all";
  let liveTimerId = null;

  const labels = {
    scheduled: root.dataset.labelScheduled || "Not started",
    live: root.dataset.labelLive || "Live now",
    ended: root.dataset.labelEnded || "Ended",
    cancelled: root.dataset.labelCancelled || "Cancelled",
  };

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[character]));
  }

  function formatWhen(value) {
    if (!value) return "—";
    const iso = String(value).includes("T") ? value : `${String(value).replace(" ", "T")}Z`;
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString(undefined, {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function parseWhen(value) {
    if (!value) return null;
    const iso = String(value).includes("T") ? value : `${String(value).replace(" ", "T")}Z`;
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function toLocalInputValue(value) {
    const date = parseWhen(value);
    if (!date) return "";
    const pad = (number) => String(number).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function minutesBetween(startValue, endValue) {
    const start = parseWhen(startValue);
    const end = parseWhen(endValue);
    if (!start || !end) return 90;
    return Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
  }

  function endSummary(data) {
    const start = parseWhen(data.startedAt);
    const end = parseWhen(data.endedAt);
    const joined = Number(data.attendanceCount ?? 0);
    const people = `${joined} ${joined === 1 ? "person" : "people"}`;
    if (start && end) {
      const mins = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
      const hours = Math.floor(mins / 60);
      const minutes = mins % 60;
      const duration = hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`;
      return `Ended after ${duration}. ${people} joined. Start again when you are ready.`;
    }
    return `The last session has ended. ${people} joined. Start again when you are ready.`;
  }

  function show(text, type) {
    if (!msgBox) return;
    msgBox.textContent = text;
    msgBox.className = `alert-box ${type === "error" ? "alert-error" : "alert-success"}`;
    msgBox.classList.remove("hidden");
    if (type !== "error") {
      setTimeout(() => msgBox.classList.add("hidden"), 5000);
    }
  }

  async function request(path, options = {}) {
    const headers = { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}) };
    const res = await fetch(path, { credentials: "same-origin", ...options, headers });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  }

  function updateQuotaDisplay() {
    const cap = Number(state.relayDailyCap || 90);
    const rem = state.relayRemaining === null || state.relayRemaining === undefined ? null : Number(state.relayRemaining);
    if (quotaCountEl) {
      quotaCountEl.textContent = rem === null ? "—" : `${rem} / ${cap}`;
    }
    if (confirmedCountEl) {
      confirmedCountEl.textContent = String(state.confirmedCount ?? 0);
    }
    if (quotaNoteEl) {
      if (rem === null) {
        quotaNoteEl.textContent = "";
      } else {
        const tmpl = root.dataset.quotaHint || "Confirmed for reminders: {confirmed} · Emails left today: {remaining} / {cap}";
        quotaNoteEl.textContent = tmpl
          .replace("{confirmed}", String(state.confirmedCount ?? 0))
          .replace("{remaining}", String(rem))
          .replace("{cap}", String(cap));
      }
    }
  }

  function isDerivedName(name, email) {
    const cleanName = String(name || "").trim().toLowerCase();
    if (!cleanName) return true;
    const local = String(email || "").split("@")[0].split("+")[0].replace(/[._-]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
    return cleanName === local || cleanName === String(email || "").trim().toLowerCase();
  }

  function formatElapsed(startValue) {
    const start = parseWhen(startValue);
    if (!start) return "";
    const secs = Math.max(0, Math.floor((Date.now() - start.getTime()) / 1000));
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const rem = secs % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return hrs > 0 ? `Live ${hrs}:${pad(mins)}:${pad(rem)}` : `Live ${pad(mins)}:${pad(rem)}`;
  }

  function updateLiveTimer() {
    if (!liveElapsedEl) return;
    if (state.status !== "live" || !state.startedAt) {
      liveElapsedEl.hidden = true;
      liveElapsedEl.textContent = "";
      if (liveTimerId) {
        clearInterval(liveTimerId);
        liveTimerId = null;
      }
      return;
    }
    liveElapsedEl.textContent = formatElapsed(state.startedAt);
    liveElapsedEl.hidden = false;
    if (!liveTimerId) {
      liveTimerId = setInterval(() => {
        if (state.status !== "live" || !state.startedAt) {
          updateLiveTimer();
          return;
        }
        liveElapsedEl.textContent = formatElapsed(state.startedAt);
      }, 1000);
    }
  }

  function formatRuntime(startValue, endValue) {
    const start = parseWhen(startValue);
    const end = parseWhen(endValue);
    if (!start || !end) return "";
    const mins = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return hrs > 0 ? `${hrs} h ${rem} min` : `${rem} min`;
  }

  function sessionOptionLabel(session) {
    const name = session.title || "OCATECH live webinar";
    const when = formatWhen(session.scheduled_at);
    const count = Number(session.booked_count || 0);
    return `${name} — ${when}${count > 0 ? ` (${count} booked)` : ""}`;
  }

  function renderSessionPicker(scheduled, picked) {
    if (!sessionField || !sessionSelect) return;
    const show = scheduled.length > 0;
    sessionField.hidden = !show;
    if (!show) {
      selectedSession = null;
      sessionSelect.innerHTML = "";
      return;
    }
    const signature = scheduled.map((s) => `${s.id}:${s.title || ""}:${s.scheduled_at || ""}:${s.booked_count || 0}`).join("|");
    if (sessionSelect.dataset.signature !== signature) {
      const newOption = `<option value="new">${escapeHtml(root.dataset.newSessionOption || "New webinar (new bookings)")}</option>`;
      sessionSelect.innerHTML = scheduled.map((s) => `<option value="${Number(s.id)}">${escapeHtml(sessionOptionLabel(s))}</option>`).join("") + newOption;
      sessionSelect.dataset.signature = signature;
    }
    const value = selectedSession === "new" ? "new" : picked ? String(picked.id) : String(scheduled[0].id);
    if (sessionSelect.value !== value) sessionSelect.value = value;
    sessionSelect.disabled = !state.isHost || state.status === "live";
  }

  function renderPublicSessionPicker(scheduled) {
    if (!publicSessionSelect) return;
    if (publicSessionGroup) publicSessionGroup.hidden = scheduled.length === 0;
    const chosen = typeof state.publicSessionId === "number" ? state.publicSessionId : "";
    const signature = `${chosen}|` + scheduled.map((s) => `${s.id}:${s.title || ""}:${s.scheduled_at || ""}:${s.booked_count || 0}`).join("|");
    if (publicSessionSelect.dataset.signature !== signature) {
      const auto = escapeHtml(root.dataset.publicSessionAuto || "Automatic (earliest scheduled webinar)");
      publicSessionSelect.innerHTML = `<option value="">${auto}</option>`
        + scheduled.map((s) => `<option value="${Number(s.id)}">${escapeHtml(sessionOptionLabel(s))}</option>`).join("");
      publicSessionSelect.dataset.signature = signature;
    }
    const value = chosen === "" ? "" : String(chosen);
    if (publicSessionSelect.value !== value) publicSessionSelect.value = value;
    publicSessionSelect.disabled = !state.isHost;
    if (savePublicSessionBtn) savePublicSessionBtn.disabled = !state.isHost;
  }

  function applySessionSelection() {
    const scheduled = state.scheduledSessions || [];
    if (selectedSession === "new") {
      if (sessionTitleInput) sessionTitleInput.value = "";
      if (scheduleAtInput) scheduleAtInput.value = "";
      if (scheduleDurationInput) scheduleDurationInput.value = "90";
      if (scheduleMaxRegistrantsInput) scheduleMaxRegistrantsInput.value = "0";
      if (webinarTypeSelect) webinarTypeSelect.value = "free";
      if (priceInput) priceInput.value = "0";
      togglePriceField();
      scheduleAtInput?.focus();
      return;
    }
    const picked = typeof selectedSession === "number"
      ? scheduled.find((s) => Number(s.id) === selectedSession) || null
      : null;
    if (picked) {
      if (sessionTitleInput) sessionTitleInput.value = picked.title || "";
      if (scheduleAtInput) scheduleAtInput.value = toLocalInputValue(picked.scheduled_at);
      if (scheduleDurationInput) scheduleDurationInput.value = String(minutesBetween(picked.scheduled_at, picked.scheduled_end_at));
      if (scheduleMaxRegistrantsInput) scheduleMaxRegistrantsInput.value = String(Number(picked.max_registrants || 0));
      const paid = picked.is_paid === true || Number(picked.is_paid) === 1;
      if (webinarTypeSelect) webinarTypeSelect.value = paid ? "paid" : "free";
      if (priceInput) priceInput.value = String(Math.max(0, Math.round(Number(picked.price_cents || 0))) / 100);
      togglePriceField();
    }
  }

  function renderStatus(data) {
    state = {
      status: data.status || "scheduled",
      isHost: data.isHost === true,
      roomReady: data.roomReady !== false,
      joinUrl: data.joinUrl || "",
      title: data.title || "",
      startedAt: data.startedAt || null,
      scheduledAt: data.scheduledAt || null,
      scheduledEndAt: data.scheduledEndAt || null,
      maxRegistrants: Number(data.maxRegistrants || 0),
      isPaid: data.isPaid === true,
      priceCents: Math.max(0, Math.round(Number(data.priceCents || 0))),
      sessionId: data.sessionId ? Number(data.sessionId) : null,
      publicSessionId: data.publicSessionId ? Number(data.publicSessionId) : null,
      scheduledSessions: Array.isArray(data.scheduledSessions) ? data.scheduledSessions : [],
      paystackAvailable: data.paystackAvailable === true,
      manualPayment: {
        enabled: data.manualPayment?.enabled === true,
        bankName: data.manualPayment?.bankName || "",
        accountName: data.manualPayment?.accountName || "",
        accountNumber: data.manualPayment?.accountNumber || "",
        instructions: data.manualPayment?.instructions || "",
      },
      confirmedCount: Number(data.confirmedCount ?? 0),
      relayRemaining: data.relayRemaining ?? null,
      relayDailyCap: Number(data.relayDailyCap || 90),
    };
    updateLiveTimer();

    const scheduled = state.scheduledSessions;
    if (selectedSession === "new" && scheduled.length === 0) selectedSession = null;
    if (typeof selectedSession === "number" && !scheduled.some((s) => Number(s.id) === selectedSession)) {
      selectedSession = null;
    }
    const picked = typeof selectedSession === "number"
      ? scheduled.find((s) => Number(s.id) === selectedSession) || null
      : null;
    renderSessionPicker(scheduled, picked);
    renderPublicSessionPicker(scheduled);
    const source = picked
      ? {
          title: picked.title || "",
          scheduledAt: picked.scheduled_at || null,
          scheduledEndAt: picked.scheduled_end_at || null,
          maxRegistrants: Number(picked.max_registrants || 0),
          isPaid: picked.is_paid === true || Number(picked.is_paid) === 1,
          priceCents: Number(picked.price_cents || 0),
        }
      : state;
    const editingNew = selectedSession === "new";

    if (sessionTitleInput && !editingNew && document.activeElement !== sessionTitleInput) {
      sessionTitleInput.value = source.title;
    }
    if (sessionTitleInput) {
      sessionTitleInput.disabled = !state.isHost || state.status === "live";
    }
    if (scheduleAtInput) {
      scheduleAtInput.min = toLocalInputValue(new Date().toISOString());
      if (!editingNew && document.activeElement !== scheduleAtInput) {
        scheduleAtInput.value = toLocalInputValue(source.scheduledAt);
      }
    }
    if (scheduleDurationInput && !editingNew && document.activeElement !== scheduleDurationInput) {
      scheduleDurationInput.value = String(minutesBetween(source.scheduledAt, source.scheduledEndAt));
    }
    if (scheduleMaxRegistrantsInput && !editingNew && document.activeElement !== scheduleMaxRegistrantsInput) {
      scheduleMaxRegistrantsInput.value = String(source.maxRegistrants || 0);
    }
    if (webinarTypeSelect && !editingNew && document.activeElement !== webinarTypeSelect) {
      webinarTypeSelect.value = source.isPaid ? "paid" : "free";
    }
    if (priceInput && !editingNew && document.activeElement !== priceInput) {
      priceInput.value = String(Math.max(0, Math.round(Number(source.priceCents || 0))) / 100);
    }
    if (manualEnabledInput && document.activeElement !== manualEnabledInput) {
      manualEnabledInput.checked = state.manualPayment.enabled;
    }
    if (manualBankNameInput && document.activeElement !== manualBankNameInput) {
      manualBankNameInput.value = state.manualPayment.bankName;
    }
    if (manualAccountNameInput && document.activeElement !== manualAccountNameInput) {
      manualAccountNameInput.value = state.manualPayment.accountName;
    }
    if (manualAccountNumberInput && document.activeElement !== manualAccountNumberInput) {
      manualAccountNumberInput.value = state.manualPayment.accountNumber;
    }
    if (manualInstructionsInput && document.activeElement !== manualInstructionsInput) {
      manualInstructionsInput.value = state.manualPayment.instructions;
    }
    if (manualEnabledInput) manualEnabledInput.disabled = !state.isHost;
    if (manualBankNameInput) manualBankNameInput.disabled = !state.isHost;
    if (manualAccountNameInput) manualAccountNameInput.disabled = !state.isHost;
    if (manualAccountNumberInput) manualAccountNumberInput.disabled = !state.isHost;
    if (manualInstructionsInput) manualInstructionsInput.disabled = !state.isHost;
    if (savePaymentSettingsBtn) savePaymentSettingsBtn.disabled = !state.isHost;
    togglePriceField();
    if (paidCountRow) paidCountRow.hidden = !state.isPaid;
    if (paidCountEl) paidCountEl.textContent = String(Number(data.paidCount ?? 0));
    if (unpaidCountEl) unpaidCountEl.textContent = String(Number(data.unpaidCount ?? 0));
    if (verifyAllPaymentsBtn) {
      verifyAllPaymentsBtn.hidden = !state.isPaid || Number(data.unpaidCount ?? 0) === 0;
    }
    const waitlistCountRow = document.querySelector("#waitlist-count-row");
    const waitlistCountEl = document.querySelector("#waitlist-count");
    if (waitlistCountRow) waitlistCountRow.hidden = Number(data.waitlistedCount ?? 0) === 0;
    if (waitlistCountEl) waitlistCountEl.textContent = String(Number(data.waitlistedCount ?? 0));
    // The cancel button only makes sense for a dated, not-yet-cancelled
    // scheduled session that this host controls.
    if (cancelBtn) {
      const cancellable = state.isHost && state.status === "scheduled" && !data.cancelledAt;
      cancelBtn.hidden = !cancellable;
      cancelBtn.disabled = !cancellable;
    }
    if (scheduleAtInput) scheduleAtInput.disabled = !state.isHost || state.status === "live";
    if (scheduleDurationInput) scheduleDurationInput.disabled = !state.isHost || state.status === "live";
    if (scheduleMaxRegistrantsInput) scheduleMaxRegistrantsInput.disabled = !state.isHost || state.status === "live";
    if (webinarTypeSelect) webinarTypeSelect.disabled = !state.isHost || state.status === "live";
    if (priceInput) priceInput.disabled = !state.isHost || state.status === "live";

    if (statusBadge) {
      statusBadge.textContent = labels[state.status] || labels.scheduled;
      statusBadge.className = `status-pill status-${state.status}`;
    }
    const webinarTypeBadgeEl = document.querySelector("#webinar-type-badge");
    if (webinarTypeBadgeEl) {
      if (state.isPaid) {
        webinarTypeBadgeEl.textContent = root.dataset.sessionTypePaid || "Paid webinar";
        webinarTypeBadgeEl.className = "webinar-type-badge webinar-type-paid";
        webinarTypeBadgeEl.hidden = false;
      } else {
        webinarTypeBadgeEl.textContent = root.dataset.sessionTypeFree || "Free webinar";
        webinarTypeBadgeEl.className = "webinar-type-badge webinar-type-free";
        webinarTypeBadgeEl.hidden = false;
      }
    }
    if (statusText) {
      statusText.textContent = state.status === "live"
        ? "The room is open. Verified attendees can enter directly."
        : state.status === "cancelled"
          ? "This session was cancelled. Attendees see the cancellation on the webinar page. Schedule a new session to run the class later."
          : state.status === "ended"
            ? endSummary(data)
            : "The room is closed. Start the webinar when you are ready.";
    }
    if (startedEl) startedEl.textContent = formatWhen(data.startedAt);
    if (endedEl) endedEl.textContent = formatWhen(data.endedAt);
    if (scheduledAtEl) scheduledAtEl.textContent = formatWhen(state.scheduledAt);
    if (inviteInput && state.joinUrl) inviteInput.value = state.joinUrl;
    if (signedInEl) signedInEl.textContent = data.signedInAs || "—";
    if (hostEmailEl) hostEmailEl.textContent = data.hostEmail || "—";
    if (hostNote) hostNote.hidden = state.isHost;
    if (roomConfigNote) {
      const missing = Array.isArray(data.roomMissing) ? data.roomMissing : [];
      if (state.isHost && !state.roomReady) {
        const title = root.dataset.roomNotReadyTitle || "Live room is not configured yet.";
        const missingMsg = (root.dataset.roomNotReadyMissing || "Missing 8x8 JaaS settings: {missing}.")
          .replace("{missing}", missing.join(", ") || "JAAS keys");
        roomConfigNote.innerHTML = `<strong>${escapeHtml(title)}</strong> ${escapeHtml(missingMsg)}`;
        roomConfigNote.hidden = false;
      } else {
        roomConfigNote.hidden = true;
      }
    }
    if (registeredCount) registeredCount.textContent = String(data.registrationCount ?? 0);
    if (attendanceCount) attendanceCount.textContent = String(data.attendanceCount ?? 0);
    updateQuotaDisplay();

    const canHost = state.isHost;
    if (startBtn) startBtn.disabled = !canHost || !state.roomReady || state.status === "live";
    if (endBtn) endBtn.disabled = !canHost || state.status !== "live";
    if (openBtn) openBtn.disabled = !canHost || !state.roomReady || state.status !== "live";
    if (copyBtn) copyBtn.disabled = !state.joinUrl;
    if (waShareBtn) waShareBtn.disabled = !state.joinUrl || !canHost;
    if (copyEmailsBtn) copyEmailsBtn.disabled = !canHost;
    if (saveScheduleBtn) saveScheduleBtn.disabled = !canHost || state.status === "live";
    const hasScheduleTarget = picked ? Boolean(picked.scheduled_at) : Boolean(state.scheduledAt);
    if (clearScheduleBtn) clearScheduleBtn.disabled = !canHost || state.status === "live" || selectedSession === "new" || !hasScheduleTarget;
    if (remindNowBtn) remindNowBtn.disabled = !canHost || !(state.status === "live" || (state.status === "scheduled" && Boolean(state.scheduledAt)));

    document.querySelectorAll(".instructor-panel-group").forEach((group) => {
      group.hidden = !canHost;
    });
    if (addRegistrantForm) addRegistrantForm.hidden = !canHost;
    const listsSection = document.querySelector(".webinar-lists")?.closest("section");
    if (listsSection) listsSection.hidden = !canHost;
  }

  function registrationCategory(row) {
    if (row.revoked_at) return "revoked";
    if (row.unsubscribed_at) return "unsubscribed";
    if (row.confirmed_at) return "confirmed";
    return "unverified";
  }

  function registrationStatusBadge(row) {
    if (row.revoked_at) {
      return '<span class="reg-badge reg-badge-unsubscribed">Revoked</span>';
    }
    if (row.unsubscribed_at) {
      return '<span class="reg-badge reg-badge-unsubscribed">Unsubscribed</span>';
    }
    if (row.confirmed_at) {
      return '<span class="reg-badge reg-badge-confirmed">Confirmed</span>';
    }
    return '<span class="reg-badge">Unverified</span>';
  }

  function updateRegistrationTabs() {
    if (!registrationsTabsEl) return;
    const counts = {
      all: allRegistrations.length,
      confirmed: allRegistrations.filter((r) => registrationCategory(r) === "confirmed").length,
      unverified: allRegistrations.filter((r) => registrationCategory(r) === "unverified").length,
      unsubscribed: allRegistrations.filter((r) => registrationCategory(r) === "unsubscribed").length,
      revoked: revokedRegistrations.length,
    };
    if (activeRegTab === "revoked" && counts.revoked === 0) {
      activeRegTab = "all";
    }
    registrationsTabsEl.querySelectorAll("[data-reg-tab]").forEach((tab) => {
      const key = tab.dataset.regTab;
      const countEl = tab.querySelector("[data-tab-count]");
      if (countEl && key in counts) countEl.textContent = String(counts[key]);
      if (key === "revoked") tab.hidden = counts.revoked === 0;
      const selected = key === activeRegTab;
      tab.classList.toggle("active", selected);
      tab.setAttribute("aria-selected", selected ? "true" : "false");
    });

    // Payment tabs: only show when the session is paid
    const isPaid = state.isPaid === true;
    if (paymentTabsEl) {
      const payCounts = {
        all: allRegistrations.length,
        paid: allRegistrations.filter((r) => r.is_paid === true || Number(r.is_paid) === 1).length,
        unpaid: allRegistrations.filter((r) => !(r.is_paid === true || Number(r.is_paid) === 1)).length,
      };
      paymentTabsEl.hidden = !isPaid;
      if (isPaid) {
        paymentTabsEl.querySelectorAll("[data-pay-tab]").forEach((tab) => {
          const key = tab.dataset.payTab;
          const countEl = tab.querySelector("[data-pay-count]");
          if (countEl && key in payCounts) countEl.textContent = String(payCounts[key]);
          const selected = key === activePayTab;
          tab.classList.toggle("active", selected);
          tab.setAttribute("aria-selected", selected ? "true" : "false");
        });
      }
    }
  }

  function filteredRegistrations() {
    const isRevokedTab = activeRegTab === "revoked";
    const base = isRevokedTab
      ? revokedRegistrations
      : activeRegTab === "all"
        ? allRegistrations
        : allRegistrations.filter((r) => registrationCategory(r) === activeRegTab);

    // Payment filter (only applies when session is paid)
    if (state.isPaid === true && activePayTab !== "all") {
      const isPaid = activePayTab === "paid";
      return base.filter((r) => (r.is_paid === true || Number(r.is_paid) === 1) === isPaid);
    }

    const filterTerm = String(registrationsFilterInput?.value || "").trim().toLowerCase();
    return filterTerm
      ? base.filter((r) =>
          String(r.email || "").toLowerCase().includes(filterTerm)
          || String(r.name || "").toLowerCase().includes(filterTerm))
      : base;
  }

  function renderRegistrations() {
    if (!registrationsList) return;
    updateRegistrationTabs();
    const isRevokedTab = activeRegTab === "revoked";
    const base = isRevokedTab
      ? revokedRegistrations
      : activeRegTab === "all"
        ? allRegistrations
        : allRegistrations.filter((r) => registrationCategory(r) === activeRegTab);

    if (base.length === 0) {
      const emptyByTab = {
        all: root.dataset.registrationsNone || "No one has registered yet.",
        confirmed: "No confirmed registrations yet.",
        unverified: "No unverified registrations.",
        unsubscribed: "No unsubscribed emails.",
        revoked: "No revoked registrations.",
      };
      registrationsList.innerHTML = `<p class="text-muted">${escapeHtml(emptyByTab[activeRegTab] || root.dataset.registrationsNone)}</p>`;
      return;
    }

    const visible = filteredRegistrations();
    if (visible.length === 0) {
      registrationsList.innerHTML = `<p class="text-muted">${escapeHtml(root.dataset.registrationsEmpty || "No registered emails match your search.")}</p>`;
      return;
    }

    const revokeLabel = root.dataset.revokeButton || "Revoke access";
    const restoreLabel = root.dataset.restoreButton || "Restore access";
    const revokeConfirm = root.dataset.revokeConfirm || "Revoke this person’s access? Their browser session and links will stop working until access is restored.";
    const restoreConfirm = root.dataset.restoreConfirm || "Restore webinar access for this email?";
    const actionLabel = isRevokedTab ? restoreLabel : revokeLabel;
    const actionConfirm = isRevokedTab ? restoreConfirm : revokeConfirm;
    const remindOneLabel = root.dataset.remindOneButton || "Remind";
    const remindOneConfirm = root.dataset.remindOneConfirm || "Send a reminder email to {email}? This uses one of today’s remaining emails.";

    const markPaidLabel = root.dataset.markPaidButton || "Mark as Paid";
    registrationsList.innerHTML = visible.map((row) => {
      const canRemindOne = registrationCategory(row) === "confirmed";
      const markedPaid = row.is_paid === true || Number(row.is_paid) === 1;
      const waitlisted = Boolean(row.waitlisted_at);
      const paymentBadge = waitlisted
        ? `<span class="reg-badge reg-badge-waitlisted">${escapeHtml(root.dataset.waitlistedBadge || "Waitlisted")}</span>`
        : state.isPaid
        ? (markedPaid
          ? `<span class="reg-badge reg-badge-paid">${escapeHtml(root.dataset.paidBadge || "Paid")}</span>`
          : `<span class="reg-badge">${escapeHtml(root.dataset.unpaidBadge || "Unpaid")}</span>`)
        : "";
      return `
      <div class="attendance-item">
        <div class="attendance-info">
          <div class="attendance-name">${escapeHtml(row.email)}${paymentBadge}${registrationStatusBadge(row)}</div>
          ${!isDerivedName(row.name, row.email) ? `<div class="attendance-email">${escapeHtml(row.name)}</div>` : ""}
        </div>
        <div class="attendance-times">
          <div class="attendance-joined">${escapeHtml(root.dataset.registeredLabel)}: ${escapeHtml(formatWhen(row.created_at))}</div>
          ${row.seat_verified_at ? `<div class="attendance-left">${escapeHtml(root.dataset.verifiedLabel || "Email verified")}: ${escapeHtml(formatWhen(row.seat_verified_at))}</div>` : ""}
          ${row.last_joined_at ? `<div class="attendance-left">${escapeHtml(root.dataset.joinedLabel)}: ${escapeHtml(formatWhen(row.last_joined_at))}</div>` : ""}
        </div>
        <div class="attendance-actions">
          ${canRemindOne ? `<button type="button" class="button button-small remind-one-btn" data-email="${escapeHtml(row.email)}">${escapeHtml(remindOneLabel)}</button>` : ""}
          ${state.isPaid && !markedPaid ? `
            <button type="button" class="button button-small button-mark-paid" data-email="${escapeHtml(row.email)}" data-registration="${row.id}">${escapeHtml(markPaidLabel)}</button>
          ` : ""}
          <button type="button" class="button button-small button-quiet revoke-btn" data-email="${escapeHtml(row.email)}" data-restore="${isRevokedTab ? "1" : "0"}" data-confirm="${escapeHtml(actionConfirm)}">${escapeHtml(actionLabel)}</button>
        </div>
      </div>
    `;
    }).join("");

    registrationsList.querySelectorAll(".remind-one-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!state.isHost) return;
        const email = btn.dataset.email || "";
        const note = String(reminderNoteInput?.value || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
        const rem = state.relayRemaining === null || state.relayRemaining === undefined
          ? Number(state.relayDailyCap || 90)
          : Number(state.relayRemaining);
        if (rem <= 0) {
          show("Daily email limit reached. Try again tomorrow or share the invite on WhatsApp.", "error");
          return;
        }
        const baseConfirm = remindOneConfirm.replace("{email}", email);
        const confirmText = note ? `${baseConfirm}\n\nNote: "${note}"` : baseConfirm;
        if (!window.confirm(confirmText)) return;
        btn.disabled = true;
        btn.textContent = "Sending…";
        try {
          const { res, data } = await request("/api/instructor/class/remind", {
            method: "POST",
            body: JSON.stringify(note ? { email, note } : { email }),
          });
          if (res.ok && data.ok) {
            if (reminderNoteInput) reminderNoteInput.value = "";
            show(data.message || `Reminder sent to ${email}.`, "success");
            await loadStatus();
          } else {
            show(data.message || "Could not send the reminder.", "error");
          }
        } catch {
          show("Could not connect. Please try again.", "error");
        }
        if (document.body.contains(btn)) {
          btn.disabled = false;
          btn.textContent = remindOneLabel;
        }
      });
    });

    registrationsList.querySelectorAll(".revoke-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!window.confirm(btn.dataset.confirm || actionConfirm)) return;
        const email = btn.dataset.email;
        const restore = btn.dataset.restore === "1";
        btn.disabled = true;
        btn.textContent = restore ? "Restoring…" : "Revoking…";
        try {
          const { res, data } = await request("/api/webinar/revoke", {
            method: "POST",
            body: JSON.stringify(restore ? { email, restore: true } : { email }),
          });
          if (res.ok && data.ok) {
            show(restore ? "Access restored." : "Access revoked.", "success");
            await Promise.all([loadStatus(), loadLists()]);
          } else {
            show(data.message || (restore ? "Could not restore access." : "Could not revoke access."), "error");
            btn.disabled = false;
            btn.textContent = actionLabel;
          }
        } catch {
          show("Could not connect. Please try again.", "error");
          btn.disabled = false;
          btn.textContent = actionLabel;
        }
      });
    });

    // Wire payment buttons after every render; the list is rebuilt from the API.
    registrationsList.querySelectorAll(".button-mark-paid").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!state.isHost) return;
        const email = btn.dataset.email || "";
        const registrationId = btn.dataset.registration || "";
        const confirmTmpl = root.dataset.markPaidConfirm || "Mark {email} as paid?";
        if (!window.confirm(confirmTmpl.replace("{email}", () => email))) return;
        btn.disabled = true;
        btn.textContent = "Saving…";
        try {
          const { res, data } = await request("/api/instructor/class/mark-paid", {
            method: "POST",
            body: JSON.stringify({ registrationId }),
          });
          if (res.ok && data.ok) {
            const doneTmpl = root.dataset.markedPaid || "{email} marked as paid.";
            show(doneTmpl.replace("{email}", () => data.email || email), "success");
            await Promise.all([loadStatus(), loadLists()]);
            return;
          }
          show(data.message || "Could not mark as paid.", "error");
        } catch {
          show("Could not connect. Please try again.", "error");
        }
        btn.disabled = false;
        btn.textContent = markPaidLabel;
      });
    });

    // Bulk verify all unpaid registrants as paid
    if (verifyAllPaymentsBtn) {
      verifyAllPaymentsBtn.addEventListener("click", async () => {
        if (!state.isHost) return;
        const unpaid = (allRegistrations || []).filter((row) => !(row.is_paid === true || Number(row.is_paid) === 1));
        if (unpaid.length === 0) return;
        const confirmTmpl = root.dataset.verifyAllPaymentsConfirm || "Mark {n} unpaid registrants as paid? This cannot be undone.";
        if (!window.confirm(confirmTmpl.replace("{n}", () => String(unpaid.length)))) return;
        verifyAllPaymentsBtn.disabled = true;
        verifyAllPaymentsBtn.textContent = "Verifying…";
        try {
          const { res, data } = await request("/api/instructor/class/mark-paid-bulk", {
            method: "POST",
            body: JSON.stringify({ registrationIds: unpaid.map((r) => r.id) }),
          });
          if (res.ok && data.ok) {
            show(data.message || `${data.count} registrant${data.count === 1 ? "" : "s"} marked as paid.`, "success");
            await Promise.all([loadStatus(), loadLists()]);
          } else {
            show(data.message || "Could not verify payments.", "error");
          }
        } catch {
          show("Could not connect. Please try again.", "error");
        }
        verifyAllPaymentsBtn.disabled = false;
        verifyAllPaymentsBtn.textContent = root.dataset.verifyAllPaymentsButton || "Verify All Payments";
      });
    }
  }

  function renderAttendance(rows) {
    if (!attendanceList) return;
    if (!rows || rows.length === 0) {
      attendanceList.innerHTML = `<p class="text-muted">${escapeHtml(root.dataset.attendanceNone)}</p>`;
      return;
    }
    attendanceList.innerHTML = rows.map((row) => `
      <div class="attendance-item">
        <div class="attendance-info">
          <div class="attendance-name">${escapeHtml(row.email || row.name)}</div>
          ${!isDerivedName(row.name, row.email) && row.email ? `<div class="attendance-email">${escapeHtml(row.name)}</div>` : ""}
        </div>
        <div class="attendance-times">
          <div class="attendance-joined">${escapeHtml(root.dataset.joinedLabel)}: ${escapeHtml(formatWhen(row.joined_at))}</div>
        </div>
      </div>
    `).join("");
  }

  async function renderPastSessions() {
    const pastSessionsList = document.querySelector("#past-sessions-list");
    const pastSessionsEl = document.querySelector("#past-sessions-content");
    const pastIntroEl = document.querySelector("#past-sessions-intro");
    if (!pastSessionsList || !pastSessionsEl) return;

    try {
      const { res, data } = await request("/api/instructor/class/past-sessions");
      if (res.status === 401) {
        window.location.href = "/portal/admin/";
        return;
      }
      pastSessionsList.hidden = false;
      if (!res.ok || !data.ok) {
        if (pastIntroEl) pastIntroEl.hidden = true;
        pastSessionsEl.innerHTML = `<p class="text-muted">${escapeHtml(data.message || "Could not load past sessions.")}</p>`;
        return;
      }

      const sessions = data.pastSessions || [];
      if (sessions.length > 0) {
        if (pastIntroEl) pastIntroEl.hidden = true;
        const exportLabel = root.dataset.pastExportLabel || "Attendance CSV";
        const reuseLabel = root.dataset.reuseSettingsLabel || "Reuse settings";
        pastSessionsEl.innerHTML = sessions.map((session) => {
          const runtime = formatRuntime(session.started_at, session.ended_at);
          const schedDuration = session.scheduled_at && session.scheduled_end_at
            ? minutesBetween(session.scheduled_at, session.scheduled_end_at)
            : 90;
          const cap = Number(session.max_registrants || 0);
          return `
          <div class="past-session-item">
            <div>
              <strong>${escapeHtml(session.title || "Untitled")}</strong><br>
              <small class="text-muted">${escapeHtml(formatWhen(session.started_at || session.ended_at))}${runtime ? ` · ${escapeHtml(runtime)}` : ""}</small>
            </div>
            <div class="past-session-meta">
              <span>${escapeHtml(root.dataset.joinedLabel || "Joined")}: ${Number(session.attendanceCount || 0)}</span>
              <button type="button" class="button button-small button-quiet reuse-session-btn"
                data-title="${escapeHtml(session.title || "")}"
                data-duration="${String(schedDuration)}"
                data-cap="${String(cap)}">${escapeHtml(reuseLabel)}</button>
              <a class="button button-small button-quiet" href="/api/instructor/class/export?type=attendance&amp;session=${encodeURIComponent(String(session.id))}" download>${escapeHtml(exportLabel)}</a>
            </div>
          </div>`;
        }).join("");

        pastSessionsEl.querySelectorAll(".reuse-session-btn").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (state.status === "live") {
              show("End the live webinar before editing schedule settings.", "error");
              return;
            }
            if (sessionTitleInput) sessionTitleInput.value = btn.dataset.title || "";
            if (scheduleDurationInput) scheduleDurationInput.value = btn.dataset.duration || "90";
            if (scheduleMaxRegistrantsInput) scheduleMaxRegistrantsInput.value = btn.dataset.cap || "0";
            if (scheduleAtInput) {
              scheduleAtInput.focus();
              scheduleAtInput.scrollIntoView({ behavior: "smooth", block: "center" });
            }
            show("Session settings loaded. Pick a date and click Save schedule.", "success");
          });
        });
      } else {
        if (pastIntroEl) pastIntroEl.hidden = false;
        pastSessionsEl.innerHTML = "";
      }
    } catch {
      pastSessionsList.hidden = false;
      if (pastIntroEl) pastIntroEl.hidden = true;
      pastSessionsEl.innerHTML = '<p class="text-muted">Could not load past sessions.</p>';
    }
  }

  let refreshInterval = null;
  function startRefresh() {
    if (refreshInterval) clearInterval(refreshInterval);
    refreshInterval = setInterval(async () => {
      if (state.status !== "live") return;
      await Promise.all([loadStatus(), loadLists()]);
    }, 30000);
  }
  startRefresh();

  async function loadLists() {
    try {
      const { res, data } = await request("/api/instructor/class/attendance");
      if (res.status === 401) {
        window.location.href = "/portal/admin/";
        return;
      }
      if (!res.ok || !data.ok) return;
      const regs = data.registrations || [];
      allRegistrations = regs;
      revokedRegistrations = data.revokedRegistrations || [];
      renderRegistrations();
      renderAttendance(data.attendance || []);
      const totalRegistered = data.totals?.registered ?? regs.length;
      const totalConfirmed = data.totals?.confirmed ?? regs.filter((r) => r.confirmed_at && !r.unsubscribed_at).length;
      if (registeredCount) registeredCount.textContent = String(totalRegistered);
      if (confirmedCountEl) {
        state.confirmedCount = Number(totalConfirmed);
        updateQuotaDisplay();
      }
      if (attendanceCount) attendanceCount.textContent = String((data.attendance || []).length);
    } catch {}
  }

  async function loadStatus() {
    try {
      const { res, data } = await request("/api/instructor/class/status");
      if (res.status === 401) {
        window.location.href = "/portal/admin/";
        return;
      }
      if (!res.ok || !data.ok) {
        show(data.message || "Could not load the webinar status.", "error");
        return;
      }
      renderStatus(data);
    } catch {
      show("Could not connect. Please try again.", "error");
    }
  }



  function startPayload() {
    const title = String(sessionTitleInput?.value || "").trim().slice(0, 120);
    const payload = {};
    if (title) payload.title = title;
    if (typeof selectedSession === "number") payload.sessionId = selectedSession;
    return JSON.stringify(payload);
  }

  async function startClass() {
    if (startBtn) {
      startBtn.disabled = true;
      startBtn.textContent = "Starting…";
    }
    try {
      const { res, data } = await request("/api/instructor/class/start", { method: "POST", body: startPayload() });
      if (res.ok && data.ok && data.token) {
        const title = String(data.title || "").trim();
        window.location.href = `/meet/?token=${encodeURIComponent(data.token)}${title ? `&title=${encodeURIComponent(title)}` : ""}`;
        return;
      }
      show(data.message || "Could not start the webinar.", "error");
    } catch {
      show("Could not connect. Please try again.", "error");
    }
    if (startBtn) {
      startBtn.textContent = root.dataset.start || "Start webinar";
      await loadStatus();
    }
  }

  async function openRoom() {
    if (openBtn) {
      openBtn.disabled = true;
      openBtn.textContent = "Opening…";
    }
    try {
      const { res, data } = await request("/api/instructor/class/start", { method: "POST", body: startPayload() });
      if (res.ok && data.ok && data.token) {
        const title = String(data.title || "").trim();
        window.location.href = `/meet/?token=${encodeURIComponent(data.token)}${title ? `&title=${encodeURIComponent(title)}` : ""}`;
        return;
      }
      show(data.message || "Could not open the room.", "error");
    } catch {
      show("Could not connect. Please try again.", "error");
    }
    if (openBtn) {
      openBtn.textContent = root.dataset.openRoom || "Open host room";
      await loadStatus();
    }
  }

  function schedulePayload(scheduledAt) {
    const title = String(sessionTitleInput?.value || "").trim().slice(0, 120);
    const duration = Number(scheduleDurationInput?.value || 90);
    const maxCap = Math.max(0, Math.floor(Number(scheduleMaxRegistrantsInput?.value || 0)));
    const webinarType = document.querySelector("#webinar-type")?.value || "free";
    const priceInput = document.querySelector("#webinar-price");
    const rawPrice = Number.parseFloat(String(priceInput?.value ?? "").replace(/,/g, ""));
    const priceCents = Number.isFinite(rawPrice) && rawPrice > 0 ? Math.round(rawPrice * 100) : 0;
    const isPaid = webinarType === "paid";
    const payload = {
      scheduledAt,
      title,
      durationMinutes: Number.isFinite(duration) ? duration : 90,
      maxRegistrants: Number.isFinite(maxCap) ? maxCap : 0,
      isPaid,
      priceCents,
    };
    if (selectedSession === "new") payload.createNew = true;
    else if (typeof selectedSession === "number") payload.sessionId = selectedSession;
    return JSON.stringify(payload);
  }

  async function saveSchedule() {
    const value = String(scheduleAtInput?.value || "").trim();
    if (!value) {
      await clearSchedule();
      return;
    }
    const when = new Date(value);
    if (Number.isNaN(when.getTime())) {
      show("Choose a valid date and time.", "error");
      return;
    }
    if (saveScheduleBtn) {
      saveScheduleBtn.disabled = true;
      saveScheduleBtn.textContent = "Saving…";
    }
    try {
      const { res, data } = await request("/api/instructor/class/schedule", {
        method: "POST",
        body: schedulePayload(when.toISOString()),
      });
      if (res.ok && data.ok) {
        if (data.sessionId) selectedSession = Number(data.sessionId);
        show(data.message || root.dataset.scheduleSaved || "Schedule saved.", "success");
        await loadStatus();
      } else {
        show(data.message || root.dataset.scheduleLiveBlocked || "Could not save the schedule.", "error");
      }
    } catch {
      show("Could not connect. Please try again.", "error");
    }
    if (saveScheduleBtn) {
      saveScheduleBtn.textContent = root.dataset.saveSchedule || "Save schedule";
      saveScheduleBtn.disabled = !state.isHost || state.status === "live";
    }
  }

  function paymentSettingsPayload() {
    return {
      enabled: Boolean(manualEnabledInput?.checked),
      bankName: String(manualBankNameInput?.value || "").trim(),
      accountName: String(manualAccountNameInput?.value || "").trim(),
      accountNumber: String(manualAccountNumberInput?.value || "").trim(),
      instructions: String(manualInstructionsInput?.value || "").trim(),
    };
  }

  async function savePaymentSettings() {
    if (!state.isHost) return;
    const payload = paymentSettingsPayload();
    if (payload.enabled && (!payload.bankName || !payload.accountName || !payload.accountNumber)) {
      show(root.dataset.paymentDetailsMissing || "Enter the bank name, account name and account number before showing bank transfer details.", "error");
      return;
    }
    if (savePaymentSettingsBtn) {
      savePaymentSettingsBtn.disabled = true;
      savePaymentSettingsBtn.textContent = "Saving…";
    }
    try {
      const { res, data } = await request("/api/instructor/class/payment-settings", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (res.ok && data.ok) {
        state.manualPayment = {
          enabled: data.manualPayment?.enabled === true,
          bankName: data.manualPayment?.bankName || "",
          accountName: data.manualPayment?.accountName || "",
          accountNumber: data.manualPayment?.accountNumber || "",
          instructions: data.manualPayment?.instructions || "",
        };
        show(data.message || root.dataset.paymentDetailsSaved || "Payment details saved.", "success");
        await loadStatus();
      } else {
        show(data.message || "Could not save payment details.", "error");
      }
    } catch {
      show("Could not connect. Please try again.", "error");
    }
    if (savePaymentSettingsBtn) {
      savePaymentSettingsBtn.textContent = root.dataset.savePaymentDetails || "Save payment details";
      savePaymentSettingsBtn.disabled = !state.isHost;
    }
  }

  async function savePublicSession() {
    if (!state.isHost || !publicSessionSelect) return;
    const chosen = publicSessionSelect.value ? Number(publicSessionSelect.value) : 0;
    if (savePublicSessionBtn) {
      savePublicSessionBtn.disabled = true;
      savePublicSessionBtn.textContent = "Saving…";
    }
    try {
      const { res, data } = await request("/api/instructor/class/public-session", {
        method: "POST",
        body: JSON.stringify({ sessionId: chosen }),
      });
      if (res.ok && data.ok) {
        show(data.message || root.dataset.publicSessionSaved || "Public page updated.", "success");
        await loadStatus();
      } else {
        show(data.message || "Could not save the public webinar choice.", "error");
      }
    } catch {
      show("Could not connect. Please try again.", "error");
    }
    if (savePublicSessionBtn) {
      savePublicSessionBtn.textContent = root.dataset.savePublicSession || "Save public webinar";
      savePublicSessionBtn.disabled = !state.isHost;
    }
  }

  async function clearSchedule() {
    if (clearScheduleBtn) {
      clearScheduleBtn.disabled = true;
      clearScheduleBtn.textContent = "Clearing…";
    }
    try {
      const clearBody = typeof selectedSession === "number"
        ? { scheduledAt: "", sessionId: selectedSession }
        : { scheduledAt: "" };
      const { res, data } = await request("/api/instructor/class/schedule", {
        method: "POST",
        body: JSON.stringify(clearBody),
      });
      if (res.ok && data.ok) {
        if (scheduleAtInput) scheduleAtInput.value = "";
        if (scheduleDurationInput) scheduleDurationInput.value = "90";
        if (scheduleMaxRegistrantsInput) scheduleMaxRegistrantsInput.value = "0";
        show(data.message || root.dataset.scheduleCleared || "Schedule cleared.", "success");
        await loadStatus();
      } else {
        show(data.message || "Could not clear the schedule.", "error");
      }
    } catch {
      show("Could not connect. Please try again.", "error");
    }
    if (clearScheduleBtn) {
      clearScheduleBtn.textContent = root.dataset.clearSchedule || "Clear schedule";
      clearScheduleBtn.disabled = !state.isHost || state.status === "live" || !state.scheduledAt;
    }
  }

  async function remindNow() {
    if (!state.isHost) return;
    if (state.confirmedCount <= 0) {
      show("No confirmed registrations to remind yet.", "error");
      return;
    }
    const cap = Number(state.relayDailyCap || 90);
    const rem = state.relayRemaining === null || state.relayRemaining === undefined ? cap : Number(state.relayRemaining);
    if (rem <= 0) {
      show("Daily email limit reached. Try again tomorrow or share the invite on WhatsApp.", "error");
      return;
    }
    const note = String(reminderNoteInput?.value || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
    const willSend = Math.min(state.confirmedCount, rem);
    const after = Math.max(0, rem - willSend);
    const confirmTmpl = root.dataset.remindNowConfirm || "Send reminder email now to {count} confirmed {people}? (Daily emails left after sending: {after} / {cap}.)";
    const baseConfirm = confirmTmpl
      .replace("{count}", String(willSend))
      .replace("{people}", willSend === 1 ? "person" : "people")
      .replace("{after}", String(after))
      .replace("{cap}", String(cap));
    const confirmText = note ? `${baseConfirm}\n\nNote: "${note}"` : baseConfirm;
    if (!window.confirm(confirmText)) return;

    if (remindNowBtn) {
      remindNowBtn.disabled = true;
      remindNowBtn.textContent = "Sending…";
    }
    try {
      const { res, data } = await request("/api/instructor/class/remind", {
        method: "POST",
        body: JSON.stringify(note ? { note } : {}),
      });
      if (res.ok && data.ok) {
        if (reminderNoteInput) reminderNoteInput.value = "";
        show(data.message || root.dataset.remindNowSent || "Reminder sent.", "success");
      } else {
        const message = data.message || (res.status === 429
          ? (root.dataset.remindNowTooSoon || "A reminder was sent recently. Please wait a few minutes.")
          : "Could not send the reminder.");
        show(message, "error");
      }
    } catch {
      show("Could not connect. Please try again.", "error");
    }
    if (remindNowBtn) {
      remindNowBtn.textContent = root.dataset.remindNow || "Send reminder now";
      await loadStatus();
    }
  }

  async function endClass() {
    if (!window.confirm(root.dataset.confirmEnd || "End the webinar for everyone?")) return;
    if (endBtn) {
      endBtn.disabled = true;
      endBtn.textContent = "Ending…";
    }
    try {
      const { res, data } = await request("/api/instructor/class/end", { method: "POST", body: "{}" });
      if (res.ok && data.ok) {
        show(data.message || "Webinar ended.", "success");
      } else {
        show(data.message || "Could not end the webinar.", "error");
      }
    } catch {
      show("Could not connect. Please try again.", "error");
    }
    if (endBtn) endBtn.textContent = root.dataset.end || "End webinar";
    await Promise.all([loadStatus(), loadLists(), renderPastSessions()]);
  }

  async function copyInvite() {
    const url = inviteInput?.value || state.joinUrl;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      show(root.dataset.msgCopyDone || "Invitation link copied.", "success");
    } catch {
      inviteInput?.select();
      show(root.dataset.msgCopyFailed || "Select the link and copy it manually.", "error");
    }
  }

  async function cancelSession() {
    if (!window.confirm(root.dataset.cancelSessionConfirm || "Cancel this session? Attendees will see that it was cancelled.")) return;
    if (cancelBtn) {
      cancelBtn.disabled = true;
      cancelBtn.textContent = "Cancelling…";
    }
    try {
      const { res, data } = await request("/api/instructor/class/cancel", { method: "POST", body: "{}" });
      if (res.ok && data.ok) {
        show(data.message || root.dataset.cancelSessionDone || "Session cancelled.", "success");
      } else {
        show(data.message || root.dataset.cancelSessionError || "Could not cancel the session.", "error");
      }
    } catch {
      show(root.dataset.cancelSessionError || "Could not cancel the session.", "error");
    }
    if (cancelBtn) cancelBtn.textContent = root.dataset.cancelSession || "Cancel session";
    await Promise.all([loadStatus(), loadLists(), renderPastSessions()]);
  }

  async function copyEmails() {
    if (!state.isHost) return;
    try {
      const list = activeRegTab === "all"
        ? allRegistrations.filter((r) => registrationCategory(r) === "confirmed")
        : filteredRegistrations();
      const emails = list.map((r) => r.email).filter(Boolean).join("\n");
      if (!emails) {
        show(activeRegTab === "all" ? "No confirmed emails to copy." : "No matching emails to copy.", "error");
        return;
      }
      await navigator.clipboard.writeText(emails);
      show(activeRegTab === "all" ? (root.dataset.msgCopyEmailsDone || "Confirmed emails copied.") : "Filtered emails copied.", "success");
    } catch {
      show("Could not copy emails.", "error");
    }
  }

  async function shareWa() {
    const url = inviteInput?.value || state.joinUrl;
    if (!url) return;
    const whenText = state.status === "scheduled" && state.scheduledAt ? `\nWhen: ${formatWhen(state.scheduledAt)}` : "";
    const text = `Join our OCATECH live webinar: ${state.title || "OCATECH live webinar"}${whenText}\n${url}`;
    const shareUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    try {
      await navigator.clipboard.writeText(text);
      show("WhatsApp invite message copied.", "success");
    } catch {}
    window.open(shareUrl, "_blank", "noopener,noreferrer");
  }

  async function addRegistrant(event) {
    event.preventDefault();
    if (!state.isHost) return;
    const email = String(addRegistrantEmailInput?.value || "").trim().toLowerCase();
    const name = String(addRegistrantNameInput?.value || "").trim();
    if (!email) return;
    if (addRegistrantBtn) {
      addRegistrantBtn.disabled = true;
      addRegistrantBtn.textContent = "Saving…";
    }
    try {
      const { res, data } = await request("/api/instructor/class/registrant", {
        method: "POST",
        body: JSON.stringify(name ? { email, name } : { email }),
      });
      if (res.ok && data.ok) {
        if (addRegistrantEmailInput) addRegistrantEmailInput.value = "";
        if (addRegistrantNameInput) addRegistrantNameInput.value = "";
        show(data.message || "Registrant confirmed.", "success");
        await Promise.all([loadStatus(), loadLists()]);
      } else {
        show(data.message || "Could not add registrant.", "error");
      }
    } catch {
      show("Could not connect. Please try again.", "error");
    }
    if (addRegistrantBtn) {
      addRegistrantBtn.disabled = false;
      addRegistrantBtn.textContent = "Add & confirm";
    }
  }

  async function refresh() {
    if (refreshBtn) {
      refreshBtn.disabled = true;
      refreshBtn.textContent = "Refreshing…";
    }
    await Promise.all([loadStatus(), loadLists(), renderPastSessions()]);
    if (refreshBtn) {
      refreshBtn.disabled = false;
      refreshBtn.textContent = root.dataset.refresh || "Refresh";
    }
  }

  registrationsFilterInput?.addEventListener("input", () => renderRegistrations());
  registrationsTabsEl?.querySelectorAll("[data-reg-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      activeRegTab = tab.dataset.regTab || "all";
      renderRegistrations();
    });
  });
  paymentTabsEl?.querySelectorAll("[data-pay-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      activePayTab = tab.dataset.payTab || "all";
      renderRegistrations();
    });
  });
  sessionSelect?.addEventListener("change", () => {
    const value = sessionSelect.value;
    selectedSession = value === "new" ? "new" : value ? Number(value) : null;
    applySessionSelection();
  });
  addRegistrantForm?.addEventListener("submit", addRegistrant);
  startBtn?.addEventListener("click", startClass);
  openBtn?.addEventListener("click", openRoom);
  endBtn?.addEventListener("click", endClass);
  cancelBtn?.addEventListener("click", cancelSession);
  copyBtn?.addEventListener("click", copyInvite);
  refreshBtn?.addEventListener("click", refresh);
  waShareBtn?.addEventListener("click", shareWa);
  copyEmailsBtn?.addEventListener("click", copyEmails);
  saveScheduleBtn?.addEventListener("click", saveSchedule);
  savePaymentSettingsBtn?.addEventListener("click", savePaymentSettings);
  savePublicSessionBtn?.addEventListener("click", savePublicSession);
  clearScheduleBtn?.addEventListener("click", clearSchedule);
  remindNowBtn?.addEventListener("click", remindNow);

  loadStatus().then(() => {
    loadLists();
    renderPastSessions();
  });
})();
