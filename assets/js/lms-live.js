// Course live class room page (Phase 3.5).
// Learner mode: waits for the class to start, joins with the signed-in account
// and embeds the Jitsi room. Host mode (owner or instructor): asks the staff API
// to start and moderate the class, then embeds the same room.
// Works with the strict page CSP set by the Worker. No inline script or style.

(() => {
  const root = document.querySelector("[data-lms-live]");
  if (!root) return;

  const mode = root.getAttribute("data-mode") || "learner";
  const course = root.getAttribute("data-course") || "";
  const sessionId = Number(root.getAttribute("data-session") || 0);
  const statusEl = root.querySelector("[data-live-status]");
  const noteEl = root.querySelector("[data-live-note]");
  const msgEl = root.querySelector("[data-live-msg]");
  const actionsEl = root.querySelector("[data-live-actions]");
  const joinBtn = root.querySelector("[data-live-join]");
  const checkBtn = root.querySelector("[data-live-check]");
  const endBtn = root.querySelector("[data-live-end]");
  const frame = document.querySelector("[data-live-frame]");
  const container = document.querySelector("[data-live-container]");
  const leaveBtn = document.querySelector("[data-live-leave]");

  let state = root.getAttribute("data-state") || "scheduled";
  let opening = false;
  let inRoom = false;
  let api = null;
  let pollTimer = null;

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[char]));
  }

  function setMsg(text, kind = "error") {
    if (!msgEl) return;
    msgEl.textContent = text || "";
    msgEl.className = text ? `lms-save-note ${kind === "error" ? "text-orange" : ""}`.trim() : "lms-save-note";
  }

  function stateText(next, when) {
    if (mode === "host" && next !== "ended" && next !== "cancelled") return "Host room ready.";
    if (next === "live") return "This class is live now.";
    if (next === "scheduled") return when ? `Scheduled for ${when}.` : "The date is not set yet.";
    if (next === "cancelled") return "This class was cancelled.";
    return "This class has ended.";
  }

  function stateNote(next) {
    if (mode === "host") return "Only one live class can run at a time. End the class here when you finish.";
    if (next === "scheduled") return "The room opens when the class starts. Keep this page open; it checks again every 20 seconds.";
    if (next === "live") return "Join with your OCATECH account. The room opens in this page.";
    if (next === "cancelled") return "Check the course page for the next class.";
    return "Go back to the course page to see your lessons and other classes.";
  }

  function updateUi(next, when = "") {
    state = next;
    root.setAttribute("data-state", next);
    if (statusEl) statusEl.textContent = stateText(next, when);
    if (noteEl) noteEl.textContent = stateNote(next);
    if (joinBtn) {
      joinBtn.hidden = false;
      joinBtn.textContent = mode === "host" ? "Open host room" : "Join class";
      joinBtn.disabled = false;
    }
    if (checkBtn) checkBtn.hidden = !(next === "scheduled" && mode === "learner");
    if (endBtn) endBtn.hidden = !(mode === "host" && next === "live");
    if (actionsEl) actionsEl.hidden = false;
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function waitForApi() {
    return new Promise((resolve, reject) => {
      let tries = 0;
      const tick = () => {
        if (window.JitsiMeetExternalAPI) {
          resolve(window.JitsiMeetExternalAPI);
          return;
        }
        tries += 1;
        if (tries > 200) {
          reject(new Error("Meeting library did not load"));
          return;
        }
        setTimeout(tick, 100);
      };
      tick();
    });
  }

  function closeRoom() {
    inRoom = false;
    opening = false;
    try { api?.dispose?.(); } catch {}
    api = null;
    if (frame) frame.hidden = true;
    if (container) container.textContent = "";
  }

  async function embed(data) {
    if (!container) return;
    const appId = document.querySelector('meta[name="jaas-appid"]')?.getAttribute("content") || "";
    const domain = data.domain || document.querySelector('meta[name="jaas-domain"]')?.getAttribute("content") || "";
    const room = data.room || document.querySelector('meta[name="jaas-room"]')?.getAttribute("content") || "";
    try {
      const API = await waitForApi();
      if (frame) frame.hidden = false;
      api = new API(domain, {
        roomName: `${appId}/${room}`,
        parentNode: container,
        width: "100%",
        height: "100%",
        jwt: data.token,
        configOverwrite: {
          prejoinPageEnabled: false,
          startWithAudioMuted: mode !== "host",
          startWithVideoMuted: true,
          disableDeepLinking: true,
        },
        interfaceConfigOverwrite: {
          SHOW_JITSI_WATERMARK: false,
          DEFAULT_BACKGROUND: "#071125",
        },
      });
      inRoom = true;
      opening = false;
      if (joinBtn) joinBtn.disabled = false;
      api.addEventListener("readyToClose", () => {
        closeRoom();
        updateUi(state);
        setMsg("You left the room. Press Join class to come back.", "info");
      });
    } catch {
      opening = false;
      if (joinBtn) joinBtn.disabled = false;
      setMsg("The live room could not open. Check your connection and try again.");
    }
  }

  async function openRoom() {
    if (opening || inRoom) return;
    opening = true;
    setMsg("");
    if (joinBtn) joinBtn.disabled = true;
    if (statusEl) statusEl.textContent = mode === "host" ? "Starting the class and opening the host room…" : "Opening the room…";

    const isHost = mode === "host";
    const url = isHost ? "/api/staff/lms?action=host-class" : "/api/portal/lms/join";
    const payload = isHost
      ? { session_id: sessionId }
      : { course, session: sessionId };

    try {
      const res = await fetch(url, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        if (data.status && ["scheduled", "ended", "cancelled"].includes(data.status)) {
          stopPolling();
          updateUi(data.status, data.when || "");
          if (joinBtn) joinBtn.disabled = false;
        } else if (joinBtn) {
          joinBtn.disabled = false;
        }
        setMsg(data.message || "Could not open the room. Please try again.");
        opening = false;
        return;
      }
      if (data.status && data.status !== "live") {
        stopPolling();
        updateUi(data.status, data.when || "");
        if (joinBtn) joinBtn.disabled = false;
        opening = false;
        return;
      }
      stopPolling();
      updateUi("live");
      if (joinBtn) joinBtn.hidden = true;
      if (endBtn) endBtn.hidden = mode !== "host";
      await embed(data);
    } catch {
      opening = false;
      if (joinBtn) joinBtn.disabled = false;
      setMsg("Could not reach the room. Check your connection and try again.");
    }
  }

  async function checkState() {
    if (mode !== "learner") return;
    try {
      const res = await fetch(
        `/api/portal/lms/live?course=${encodeURIComponent(course)}&session=${encodeURIComponent(sessionId)}`,
        { credentials: "same-origin", headers: { Accept: "application/json" } },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) return;
      if (data.status === "live" && state !== "live") {
        stopPolling();
        updateUi("live", data.when || "");
        await openRoom();
        return;
      }
      if (data.status !== state) {
        updateUi(data.status, data.when || "");
        if (data.status !== "scheduled") stopPolling();
      }
    } catch {
      // A failed check changes nothing; the next one tries again.
    }
  }

  if (joinBtn) joinBtn.addEventListener("click", openRoom);
  if (checkBtn) checkBtn.addEventListener("click", checkState);
  if (leaveBtn) {
    leaveBtn.addEventListener("click", () => {
      closeRoom();
      updateUi(state);
      setMsg("", "info");
    });
  }
  if (endBtn) {
    endBtn.addEventListener("click", async () => {
      if (!window.confirm("End this live class for everyone?")) return;
      endBtn.disabled = true;
      try {
        const res = await fetch("/api/staff/lms?action=end-class", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ session_id: sessionId }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || "Could not end the class.");
        closeRoom();
        updateUi("ended");
        setMsg("The live class has ended.", "info");
      } catch (error) {
        setMsg(error.message || "Could not end the class.");
      } finally {
        endBtn.disabled = false;
      }
    });
  }

  if (mode === "host") {
    openRoom();
  } else if (state === "live") {
    openRoom();
  } else if (state === "scheduled") {
    pollTimer = setInterval(checkState, 20000);
  }
})();
