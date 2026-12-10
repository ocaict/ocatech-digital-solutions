// Instructor Dashboard JS for OCATECH Online Classroom.
// Handles start/end class, status refresh, and attendance polling.
// Requires staff authentication via existing portal session cookie.
(() => {
  const startBtn = document.querySelector("#start-class-btn");
  const endBtn = document.querySelector("#end-class-btn");
  const refreshBtn = document.querySelector("#refresh-status-btn");
  const msgBox = document.querySelector("#instructor-msg");
  const statusBadge = document.querySelector(".status-badge");
  const attendanceList = document.querySelector("#instructor-attendance-list");

  if (!startBtn && !endBtn && !refreshBtn) return;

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
    const email = prompt("Enter your staff email to start the class:");
    if (!email) return;

    startBtn.disabled = true;
    startBtn.textContent = "Starting...";

    try {
      const res = await fetch("/api/instructor/class/start", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name: "" }),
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
    const email = prompt("Enter your staff email to end the class:");
    if (!email) return;

    endBtn.disabled = true;
    endBtn.textContent = "Ending...";

    try {
      const res = await fetch("/api/instructor/class/end", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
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
  if (refreshBtn) {
    refreshBtn.addEventListener("click", refreshStatus);
  }

  // Initial load
  fetchStatus();
  loadAttendance();
})();
