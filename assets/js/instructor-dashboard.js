// Instructor Dashboard JS for OCATECH Online Classroom.
// Handles start/end class, status refresh, and attendance polling.
// Requires staff authentication via existing portal session cookie.
(() => {
  const startBtn = document.querySelector("#start-class-btn");
  const endBtn = document.querySelector("#end-class-btn");
  const joinAsParticipantBtn = document.querySelector("#join-as-participant-btn");
  const refreshBtn = document.querySelector("#refresh-status-btn");
  const msgBox = document.querySelector("#instructor-msg");
  const statusBadge = document.querySelector(".status-badge");
  const attendanceList = document.querySelector("#instructor-attendance-list");

  if (!startBtn && !endBtn && !refreshBtn) return;

  // Redirect to staff login if not authenticated
  async function checkAuth() {
    try {
      const res = await fetch("/api/instructor/class/status", {
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) {
        window.location.href = "/portal/admin/";
        return false;
      }
      return true;
    } catch {
      window.location.href = "/portal/admin/";
      return false;
    }
  }

  // Check authentication before initializing dashboard
  checkAuth().then((authenticated) => {
    if (!authenticated) return;
  });

  function show(msgText, type) {
    if (!msgBox) return;
    msgBox.textContent = msgText;
    msgBox.className = "alert-box " + (type === "error" ? "alert-error" : "alert-success");
    msgBox.classList.remove("hidden");
    setTimeout(() => { msgBox.classList.add("hidden"); }, 5000);
  }

  async function fetchStatus() {
    try {
      const res = await fetch("/api/instructor/class/status", {
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json().catch(() => ({}));
      if (data.ok && data.status) {
        updateStatusUI(data.status);
        return data.status;
      }
    } catch {}
    return null;
  }

  async function loadAttendance() {
    try {
      const res = await fetch("/api/instructor/class/attendance", {
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json().catch(() => ({}));
      if (data.ok && data.attendance) {
        renderAttendance(data.attendance);
      }
    } catch {}
  }

  function renderAttendance(rows) {
    if (!attendanceList) return;
    if (!rows || rows.length === 0) {
      attendanceList.innerHTML = '<p class="text-muted">No attendees yet.</p>';
      return;
    }
    attendanceList.innerHTML = rows.map(row => {
      const joined = row.joined_at ? new Date(row.joined_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-';
      const left = row.left_at ? new Date(row.left_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—';
      return `
        <div class="attendance-item">
          <div class="attendance-info">
            <div class="attendance-name">${escapeHtml(row.name || row.email)}</div>
            <div class="attendance-email">${escapeHtml(row.email)}</div>
          </div>
          <div class="attendance-times">
            <div class="attendance-joined">Joined: ${joined}</div>
            ${row.left_at ? `<div class="attendance-left">Left: ${left}</div>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function updateStatusUI(status) {
    if (!statusBadge) return;
    statusBadge.className = "status-badge status-" + status;
    statusBadge.textContent = status.charAt(0).toUpperCase() + status.slice(1);

    if (startBtn) {
      startBtn.disabled = status !== "scheduled";
    }
    if (endBtn) {
      endBtn.disabled = status !== "live";
    }
  }

  async function startClass() {
    startBtn.disabled = true;
    startBtn.textContent = "Starting...";

    try {
      const res = await fetch("/api/instructor/class/start", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        show("Class started successfully. You can now join the meeting.", "success");
        await fetchStatus();
        // Redirect instructor to the meeting page with their token
        if (data.token) {
          window.location.href = `/instructor/meet/?token=${encodeURIComponent(data.token)}`;
        }
      } else {
        show(data.message || "Failed to start class.", "error");
        startBtn.disabled = false;
        startBtn.textContent = "Start Class";
      }
    } catch {
      show("Could not connect. Please try again.", "error");
      startBtn.disabled = false;
      startBtn.textContent = "Start Class";
    }
  }

  async function endClass() {
    endBtn.disabled = true;
    endBtn.textContent = "Ending...";

    try {
      const res = await fetch("/api/instructor/class/end", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        show("Class ended successfully.", "success");
        await fetchStatus();
      } else {
        show(data.message || "Failed to end class.", "error");
        endBtn.disabled = false;
        endBtn.textContent = "End Class";
      }
    } catch {
      show("Could not connect. Please try again.", "error");
      endBtn.disabled = false;
      endBtn.textContent = "End Class";
    }
  }

  async function joinAsParticipant() {
    joinAsParticipantBtn.disabled = true;
    joinAsParticipantBtn.textContent = "Joining...";

    try {
      const res = await fetch("/api/jaas/token", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "", name: "", purpose: "seminar", role: "participant" }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok && data.token) {
        const url = `/meet/?token=${encodeURIComponent(data.token)}`;
        window.open(url, "_blank", "noopener,noreferrer");
        show("Joining class as participant...", "success");
      } else {
        show(data.message || "Could not join as participant.", "error");
        joinAsParticipantBtn.disabled = false;
        joinAsParticipantBtn.textContent = "Join as Participant";
      }
    } catch {
      show("Could not connect. Please try again.", "error");
      joinAsParticipantBtn.disabled = false;
      joinAsParticipantBtn.textContent = "Join as Participant";
    }
  }

  async function refreshStatus() {
    refreshBtn.disabled = true;
    refreshBtn.textContent = "Refreshing...";
    await fetchStatus();
    refreshBtn.disabled = false;
    refreshBtn.textContent = "Refresh";
  }

  async function loadAttendance() {
    try {
      const res = await fetch("/api/instructor/class/status", {
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
      });
      // Attendance is fetched separately via a dedicated endpoint in future.
      // For now, just show a placeholder.
    } catch {}
  }

  if (startBtn) {
    startBtn.addEventListener("click", startClass);
  }
  if (endBtn) {
    endBtn.addEventListener("click", endClass);
  }
  if (joinAsParticipantBtn) {
    joinAsParticipantBtn.addEventListener("click", joinAsParticipant);
  }
  if (refreshBtn) {
    refreshBtn.addEventListener("click", refreshStatus);
  }

  // Initial load
  fetchStatus().then(() => {
    loadAttendance();
  });
})();
