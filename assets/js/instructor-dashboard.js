// Webinar host dashboard.
// Loads the current session, lets the host start/end/schedule/remind,
// copies the public invitation link, filters registrations, and exports CSVs.
(() => {
  const root = document.querySelector("[data-webinar-dashboard]");
  if (!root) return;

  const startBtn = document.querySelector("#start-class-btn");
  const endBtn = document.querySelector("#end-class-btn");
  const openBtn = document.querySelector("#open-room-btn");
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
  const signedInEl = document.querySelector("#signed-in-as");
  const hostEmailEl = document.querySelector("#host-email");
  const registeredCount = document.querySelector("#registered-count");
  const confirmedCountEl = document.querySelector("#confirmed-count");
  const attendanceCount = document.querySelector("#attendance-count");
  const quotaCountEl = document.querySelector("#quota-count");
  const quotaNoteEl = document.querySelector("#reminder-quota-note");
  const sessionTitleInput = document.querySelector("#session-title");
  const scheduleAtInput = document.querySelector("#schedule-at");
  const scheduleDurationInput = document.querySelector("#schedule-duration");
  const scheduleMaxRegistrantsInput = document.querySelector("#schedule-max-registrants");
  const saveScheduleBtn = document.querySelector("#save-schedule-btn");
  const clearScheduleBtn = document.querySelector("#clear-schedule-btn");
  const remindNowBtn = document.querySelector("#remind-now-btn");
  const scheduledAtEl = document.querySelector("#scheduled-at");
  const registrationsList = document.querySelector("#registrations-list");
  const registrationsFilterInput = document.querySelector("#registrations-filter");
  const attendanceList = document.querySelector("#attendance-list");

  let state = {
    status: "scheduled",
    isHost: false,
    joinUrl: "",
    title: "",
    scheduledAt: null,
    scheduledEndAt: null,
    maxRegistrants: 0,
    confirmedCount: 0,
    relayRemaining: null,
    relayDailyCap: 90,
  };
  let allRegistrations = [];

  const labels = {
    scheduled: root.dataset.labelScheduled || "Not started",
    live: root.dataset.labelLive || "Live now",
    ended: root.dataset.labelEnded || "Ended",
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

  function renderStatus(data) {
    state = {
      status: data.status || "scheduled",
      isHost: data.isHost === true,
      joinUrl: data.joinUrl || "",
      title: data.title || "",
      scheduledAt: data.scheduledAt || null,
      scheduledEndAt: data.scheduledEndAt || null,
      maxRegistrants: Number(data.maxRegistrants || 0),
      confirmedCount: Number(data.confirmedCount ?? 0),
      relayRemaining: data.relayRemaining ?? null,
      relayDailyCap: Number(data.relayDailyCap || 90),
    };

    if (sessionTitleInput && document.activeElement !== sessionTitleInput) {
      sessionTitleInput.value = state.title;
    }
    if (sessionTitleInput) {
      sessionTitleInput.disabled = !state.isHost || state.status === "live";
    }
    if (scheduleAtInput && document.activeElement !== scheduleAtInput) {
      scheduleAtInput.value = toLocalInputValue(state.scheduledAt);
    }
    if (scheduleDurationInput && document.activeElement !== scheduleDurationInput) {
      scheduleDurationInput.value = String(minutesBetween(state.scheduledAt, state.scheduledEndAt));
    }
    if (scheduleMaxRegistrantsInput && document.activeElement !== scheduleMaxRegistrantsInput) {
      scheduleMaxRegistrantsInput.value = String(state.maxRegistrants || 0);
    }
    if (scheduleAtInput) scheduleAtInput.disabled = !state.isHost || state.status === "live";
    if (scheduleDurationInput) scheduleDurationInput.disabled = !state.isHost || state.status === "live";
    if (scheduleMaxRegistrantsInput) scheduleMaxRegistrantsInput.disabled = !state.isHost || state.status === "live";

    if (statusBadge) {
      statusBadge.textContent = labels[state.status] || labels.scheduled;
      statusBadge.className = `status-pill status-${state.status}`;
    }
    if (statusText) {
      statusText.textContent = state.status === "live"
        ? "The room is open. Verified attendees can enter directly."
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
    if (registeredCount) registeredCount.textContent = String(data.registrationCount ?? 0);
    if (attendanceCount) attendanceCount.textContent = String(data.attendanceCount ?? 0);
    updateQuotaDisplay();

    const canHost = state.isHost;
    if (startBtn) startBtn.disabled = !canHost || state.status === "live";
    if (endBtn) endBtn.disabled = !canHost || state.status !== "live";
    if (openBtn) openBtn.disabled = !canHost || state.status !== "live";
    if (copyBtn) copyBtn.disabled = !state.joinUrl;
    if (waShareBtn) waShareBtn.disabled = !state.joinUrl || !canHost;
    if (copyEmailsBtn) copyEmailsBtn.disabled = !canHost;
    if (saveScheduleBtn) saveScheduleBtn.disabled = !canHost || state.status === "live";
    if (clearScheduleBtn) clearScheduleBtn.disabled = !canHost || state.status === "live" || !state.scheduledAt;
    if (remindNowBtn) remindNowBtn.disabled = !canHost || !(state.status === "live" || (state.status === "scheduled" && Boolean(state.scheduledAt)));

    document.querySelectorAll(".instructor-panel-group").forEach((group) => {
      group.hidden = !canHost;
    });
    const listsSection = document.querySelector(".webinar-lists")?.closest("section");
    if (listsSection) listsSection.hidden = !canHost;
  }

  function registrationStatusBadge(row) {
    if (row.unsubscribed_at) {
      return '<span class="reg-badge reg-badge-unsubscribed">Unsubscribed</span>';
    }
    if (row.confirmed_at) {
      return '<span class="reg-badge reg-badge-confirmed">Confirmed</span>';
    }
    return '<span class="reg-badge">Unverified</span>';
  }

  function renderRegistrations(rows) {
    if (!registrationsList) return;
    allRegistrations = Array.isArray(rows) ? rows : [];
    const filterTerm = String(registrationsFilterInput?.value || "").trim().toLowerCase();

    if (allRegistrations.length === 0) {
      registrationsList.innerHTML = `<p class="text-muted">${escapeHtml(root.dataset.registrationsNone)}</p>`;
      return;
    }

    const visible = filterTerm
      ? allRegistrations.filter((r) =>
          String(r.email || "").toLowerCase().includes(filterTerm)
          || String(r.name || "").toLowerCase().includes(filterTerm))
      : allRegistrations;

    if (visible.length === 0) {
      registrationsList.innerHTML = `<p class="text-muted">${escapeHtml(root.dataset.registrationsEmpty || "No registered emails match your search.")}</p>`;
      return;
    }

    const revokeLabel = root.dataset.revokeButton || "Revoke link";
    const revokeConfirm = root.dataset.revokeConfirm || "Revoke this person’s access? Their cookie and links will stop working until they verify again.";
    registrationsList.innerHTML = visible.map((row) => `
      <div class="attendance-item">
        <div class="attendance-info">
          <div class="attendance-name">${escapeHtml(row.name || row.email)}${registrationStatusBadge(row)}</div>
          <div class="attendance-email">${escapeHtml(row.email)}</div>
        </div>
        <div class="attendance-times">
          <div class="attendance-joined">${escapeHtml(root.dataset.registeredLabel)}: ${escapeHtml(formatWhen(row.created_at))}</div>
          ${row.last_joined_at ? `<div class="attendance-left">${escapeHtml(root.dataset.joinedLabel)}: ${escapeHtml(formatWhen(row.last_joined_at))}</div>` : ""}
        </div>
        <div class="attendance-actions">
          <button type="button" class="button button-small button-quiet revoke-btn" data-email="${escapeHtml(row.email)}" data-confirm="${escapeHtml(revokeConfirm)}">${escapeHtml(revokeLabel)}</button>
        </div>
      </div>
    `).join("");

    registrationsList.querySelectorAll(".revoke-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!window.confirm(btn.dataset.confirm || revokeConfirm)) return;
        const email = btn.dataset.email;
        btn.disabled = true;
        btn.textContent = "Revoking…";
        try {
          const { res, data } = await request("/api/webinar/revoke", {
            method: "POST",
            body: JSON.stringify({ email }),
          });
          if (res.ok && data.ok) {
            show("Access revoked.", "success");
            await Promise.all([loadStatus(), loadLists()]);
          } else {
            show(data.message || "Could not revoke link.", "error");
            btn.disabled = false;
            btn.textContent = revokeLabel;
          }
        } catch {
          show("Could not connect. Please try again.", "error");
          btn.disabled = false;
          btn.textContent = revokeLabel;
        }
      });
    });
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
          <div class="attendance-name">${escapeHtml(row.name || row.email)}</div>
          <div class="attendance-email">${escapeHtml(row.email)}</div>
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
        pastSessionsEl.innerHTML = sessions.map((session) => `
          <div class="past-session-item">
            <div>
              <strong>${escapeHtml(session.title || "Untitled")}</strong><br>
              <small class="text-muted">${escapeHtml(formatWhen(session.started_at || session.ended_at))}</small>
            </div>
            <div class="past-session-meta">
              <span>${escapeHtml(root.dataset.joinedLabel || "Joined")}: ${Number(session.attendanceCount || 0)}</span>
              <a class="button button-small button-quiet" href="/api/instructor/class/export?type=attendance&amp;session=${encodeURIComponent(String(session.id))}" download>${escapeHtml(exportLabel)}</a>
            </div>
          </div>
        `).join("");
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
      renderRegistrations(regs);
      renderAttendance(data.attendance || []);
      if (registeredCount) registeredCount.textContent = String(regs.length);
      if (confirmedCountEl) {
        const confirmed = regs.filter((r) => r.confirmed_at && !r.unsubscribed_at).length;
        state.confirmedCount = confirmed;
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
    return JSON.stringify(title ? { title } : {});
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
    return JSON.stringify({
      scheduledAt,
      title,
      durationMinutes: Number.isFinite(duration) ? duration : 90,
      maxRegistrants: Number.isFinite(maxCap) ? maxCap : 0,
    });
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
        show(root.dataset.scheduleSaved || "Schedule saved.", "success");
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

  async function clearSchedule() {
    if (clearScheduleBtn) {
      clearScheduleBtn.disabled = true;
      clearScheduleBtn.textContent = "Clearing…";
    }
    try {
      const { res, data } = await request("/api/instructor/class/schedule", {
        method: "POST",
        body: JSON.stringify({ scheduledAt: "" }),
      });
      if (res.ok && data.ok) {
        if (scheduleAtInput) scheduleAtInput.value = "";
        show(root.dataset.scheduleCleared || "Schedule cleared.", "success");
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
    if (remindNowBtn) {
      remindNowBtn.disabled = true;
      remindNowBtn.textContent = "Sending…";
    }
    try {
      const { res, data } = await request("/api/instructor/class/remind", { method: "POST", body: "{}" });
      if (res.ok && data.ok) {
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

  async function copyEmails() {
    if (!state.isHost) return;
    try {
      const emails = allRegistrations.map((r) => r.email).filter(Boolean).join("\n");
      if (!emails) {
        show("No registered emails to copy.", "error");
        return;
      }
      await navigator.clipboard.writeText(emails);
      show(root.dataset.msgCopyEmailsDone || "Registered emails copied.", "success");
    } catch {
      show("Could not copy emails.", "error");
    }
  }

  async function shareWa() {
    const url = inviteInput?.value || state.joinUrl;
    if (!url) return;
    const text = `Join our OCATECH live webinar: ${state.title || "OCATECH live webinar"}\n${url}`;
    const shareUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    try {
      await navigator.clipboard.writeText(text);
      show("WhatsApp invite message copied.", "success");
    } catch {}
    window.open(shareUrl, "_blank", "noopener,noreferrer");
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

  registrationsFilterInput?.addEventListener("input", () => renderRegistrations(allRegistrations));
  startBtn?.addEventListener("click", startClass);
  openBtn?.addEventListener("click", openRoom);
  endBtn?.addEventListener("click", endClass);
  copyBtn?.addEventListener("click", copyInvite);
  refreshBtn?.addEventListener("click", refresh);
  waShareBtn?.addEventListener("click", shareWa);
  copyEmailsBtn?.addEventListener("click", copyEmails);
  saveScheduleBtn?.addEventListener("click", saveSchedule);
  clearScheduleBtn?.addEventListener("click", clearSchedule);
  remindNowBtn?.addEventListener("click", remindNow);

  loadStatus().then(() => {
    loadLists();
    renderPastSessions();
  });
})();
