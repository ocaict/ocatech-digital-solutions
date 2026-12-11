// Webinar host dashboard.
// Loads the current session, lets the host start or end it, copies the public
// invitation link, and shows registrations and session attendance.
(() => {
  const root = document.querySelector("[data-webinar-dashboard]");
  if (!root) return;

  const startBtn = document.querySelector("#start-class-btn");
  const endBtn = document.querySelector("#end-class-btn");
  const openBtn = document.querySelector("#open-room-btn");
  const copyBtn = document.querySelector("#copy-invite-btn");
  const refreshBtn = document.querySelector("#refresh-status-btn");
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
  const attendanceCount = document.querySelector("#attendance-count");
  const registrationsList = document.querySelector("#registrations-list");
  const attendanceList = document.querySelector("#attendance-list");

  let state = { status: "scheduled", isHost: false, joinUrl: "" };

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

  function renderStatus(data) {
    state = {
      status: data.status || "scheduled",
      isHost: data.isHost === true,
      joinUrl: data.joinUrl || "",
    };

    if (statusBadge) {
      statusBadge.textContent = labels[state.status] || labels.scheduled;
      statusBadge.className = `status-badge status-${state.status}`;
    }
    if (statusText) {
      statusText.textContent = state.status === "live"
        ? "The room is open. Anyone with a join link can enter."
        : state.status === "ended"
          ? "The last session has ended. Start again when you are ready."
          : "The room is closed. Start the webinar when you are ready.";
    }
    if (startedEl) startedEl.textContent = formatWhen(data.startedAt);
    if (endedEl) endedEl.textContent = formatWhen(data.endedAt);
    if (inviteInput && state.joinUrl) inviteInput.value = state.joinUrl;
    if (signedInEl) signedInEl.textContent = data.signedInAs || "—";
    if (hostEmailEl) hostEmailEl.textContent = data.hostEmail || "—";
    if (hostNote) hostNote.hidden = state.isHost;
    if (registeredCount) registeredCount.textContent = String(data.registrationCount ?? 0);
    if (attendanceCount) attendanceCount.textContent = String(data.attendanceCount ?? 0);

    const canHost = state.isHost;
    if (startBtn) startBtn.disabled = !canHost || state.status === "live";
    if (endBtn) endBtn.disabled = !canHost || state.status !== "live";
    if (openBtn) openBtn.disabled = !canHost || state.status !== "live";
    if (copyBtn) copyBtn.disabled = !state.joinUrl;
  }

  function renderRegistrations(rows) {
    if (!registrationsList) return;
    if (!rows || rows.length === 0) {
      registrationsList.innerHTML = `<p class="text-muted">${escapeHtml(root.dataset.registrationsNone)}</p>`;
      return;
    }
    registrationsList.innerHTML = rows.map((row) => `
      <div class="attendance-item">
        <div class="attendance-info">
          <div class="attendance-name">${escapeHtml(row.name || row.email)}</div>
          <div class="attendance-email">${escapeHtml(row.email)}</div>
        </div>
        <div class="attendance-times">
          <div class="attendance-joined">${escapeHtml(root.dataset.registeredLabel)}: ${escapeHtml(formatWhen(row.created_at))}</div>
          ${row.last_joined_at ? `<div class="attendance-left">${escapeHtml(root.dataset.joinedLabel)}: ${escapeHtml(formatWhen(row.last_joined_at))}</div>` : ""}
        </div>
      </div>
    `).join("");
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

  async function loadLists() {
    try {
      const { res, data } = await request("/api/instructor/class/attendance");
      if (res.status === 401) {
        window.location.href = "/portal/admin/";
        return;
      }
      if (!res.ok || !data.ok) return;
      renderRegistrations(data.registrations || []);
      renderAttendance(data.attendance || []);
      if (registeredCount) registeredCount.textContent = String((data.registrations || []).length);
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

  async function startClass() {
    if (startBtn) {
      startBtn.disabled = true;
      startBtn.textContent = "Starting…";
    }
    try {
      const { res, data } = await request("/api/instructor/class/start", { method: "POST", body: "{}" });
      if (res.ok && data.ok && data.token) {
        window.location.href = `/meet/?token=${encodeURIComponent(data.token)}`;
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
      const { res, data } = await request("/api/instructor/class/start", { method: "POST", body: "{}" });
      if (res.ok && data.ok && data.token) {
        window.location.href = `/meet/?token=${encodeURIComponent(data.token)}`;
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
    await loadStatus();
    await loadLists();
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

  async function refresh() {
    if (refreshBtn) {
      refreshBtn.disabled = true;
      refreshBtn.textContent = "Refreshing…";
    }
    await loadStatus();
    await loadLists();
    if (refreshBtn) {
      refreshBtn.disabled = false;
      refreshBtn.textContent = root.dataset.refresh || "Refresh";
    }
  }

  startBtn?.addEventListener("click", startClass);
  openBtn?.addEventListener("click", openRoom);
  endBtn?.addEventListener("click", endClass);
  copyBtn?.addEventListener("click", copyInvite);
  refreshBtn?.addEventListener("click", refresh);

  loadStatus().then(loadLists);
})();
