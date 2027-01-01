// Course live class room page (Phase 3.5).
// Learner mode: waits for the class to start, joins with the signed-in account
// and embeds the Jitsi room. Host mode (owner or instructor): asks the staff API
// to start and moderate the class, then embeds the same room.
// Works with the strict page CSP set by the Worker. No inline script or style.

(() => {
  const root = document.querySelector("[data-lms-live]");
  if (!root) return;

  const mode = root.getAttribute("data-mode") || "learner";
  const isHost = mode === "host";
  const course = root.getAttribute("data-course") || "";
  const sessionId = Number(root.getAttribute("data-session") || 0);
  const panelEl = root.querySelector("[data-live-panel]");
  const headingEl = root.querySelector("[data-live-heading]");
  const statusEl = root.querySelector("[data-live-status]");
  const noteEl = root.querySelector("[data-live-note]");
  const msgEl = root.querySelector("[data-live-msg]");
  const joinBtn = root.querySelector("[data-live-join]");
  const checkBtn = root.querySelector("[data-live-check]");
  const leaveBtn = root.querySelector("[data-live-leave]");
  const endBtn = root.querySelector("[data-live-end]");
  const pillEl = root.querySelector("[data-live-pill]");
  const timerEl = root.querySelector("[data-live-timer]");
  const scheduleEl = root.querySelector("[data-live-schedule]");
  const frame = root.querySelector("[data-live-frame]");
  const container = root.querySelector("[data-live-container]");

  let state = root.getAttribute("data-state") || "scheduled";
  let opening = false;
  let inRoom = false;
  let everOpened = false;
  let failed = false;
  let api = null;
  let pollTimer = null;
  let timerStart = null;
  let timerInterval = null;

  function setMsg(text, kind = "error") {
    if (!msgEl) return;
    msgEl.textContent = text || "";
    msgEl.className = text ? `lms-room-msg lms-save-note ${kind === "error" ? "text-orange" : ""}`.trim() : "lms-room-msg lms-save-note";
  }

  function setPill(text, live = false) {
    if (!pillEl) return;
    pillEl.textContent = text || "";
    pillEl.className = `room-pill${live ? " is-live" : ""}`;
    pillEl.hidden = !text;
  }

  function setPanel({ heading, status, note }) {
    if (headingEl) headingEl.textContent = heading || "";
    if (statusEl) statusEl.textContent = status || "";
    if (noteEl) noteEl.textContent = note || "";
  }

  function showPanel() {
    if (panelEl) panelEl.hidden = false;
    if (frame) frame.hidden = true;
  }

  function showFrame() {
    if (panelEl) panelEl.hidden = true;
    if (frame) frame.hidden = false;
  }

  function setState(next) {
    state = next;
    root.setAttribute("data-state", next);
  }

  function parseUtc(value) {
    if (!value) return null;
    const text = String(value);
    const iso = text.includes("T") ? text : `${text.replace(" ", "T")}Z`;
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function formatElapsed(startDate) {
    if (!startDate) return "00:00";
    const secs = Math.max(0, Math.floor((Date.now() - startDate.getTime()) / 1000));
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const rem = secs % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(rem)}` : `${pad(mins)}:${pad(rem)}`;
  }

  function tickTimer() {
    if (timerEl && timerStart) timerEl.textContent = formatElapsed(timerStart);
  }

  function startTimer(value) {
    if (!timerEl || timerInterval) return;
    timerStart = parseUtc(value) || new Date();
    timerEl.hidden = false;
    tickTimer();
    timerInterval = setInterval(tickTimer, 1000);
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (timerEl) timerEl.hidden = true;
  }

  function joinLabel() {
    if (everOpened) return isHost ? "Rejoin room" : "Rejoin class";
    if (failed) return "Try again";
    return isHost ? "Open host room" : "Join class";
  }

  function updateControls() {
    const active = state === "live" || state === "scheduled";
    if (joinBtn) {
      joinBtn.hidden = !(state === "live" && !inRoom && !opening);
      joinBtn.textContent = joinLabel();
      joinBtn.disabled = opening;
    }
    if (checkBtn) checkBtn.hidden = !(state === "scheduled" && !isHost && !inRoom && !opening);
    if (leaveBtn) leaveBtn.hidden = !(inRoom && !opening);
    if (endBtn) endBtn.hidden = !(isHost && state === "live");
    if (scheduleEl) scheduleEl.hidden = !(isHost && (state === "ended" || state === "cancelled"));
    if (!active && timerInterval && (state === "ended" || state === "cancelled")) stopTimer();
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function startPolling() {
    if (mode !== "learner" || pollTimer) return;
    pollTimer = setInterval(checkState, 20000);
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

  function applyStateUi(next, when = "") {
    setState(next);
    if (next === "ended" || next === "cancelled") {
      if (inRoom || api) closeRoom();
      opening = false;
      inRoom = false;
      stopPolling();
      stopTimer();
      setPill(next === "cancelled" ? "Cancelled" : "Ended", false);
      setPanel({
        heading: next === "cancelled" ? "Class cancelled" : "Class ended",
        status: next === "cancelled" ? "This class was cancelled." : "This class has ended.",
        note: isHost
          ? "Learners can no longer join this class. Schedule another class when you are ready."
          : (next === "cancelled"
              ? "Check the course page for the next class."
              : "Go back to the course page to see your lessons and other classes."),
      });
      showPanel();
      updateControls();
      return;
    }
    if (next === "scheduled") {
      setPill("Scheduled", false);
      setPanel({
        heading: "Class scheduled",
        status: when ? `Scheduled for ${when}.` : "The date is not set yet.",
        note: isHost
          ? "Press Open host room to start the class. Only one live class can run at a time."
          : "The room opens when the class starts. Keep this page open; it checks again every 20 seconds.",
      });
      showPanel();
      setMsg("");
      updateControls();
      if (!isHost) startPolling();
      return;
    }
    setPill("Live", true);
    updateControls();
  }

  async function embed(data) {
    if (!container) {
      opening = false;
      updateControls();
      return;
    }
    const appId = document.querySelector('meta[name="jaas-appid"]')?.getAttribute("content") || "";
    const domain = data.domain || document.querySelector('meta[name="jaas-domain"]')?.getAttribute("content") || "";
    const room = data.room || document.querySelector('meta[name="jaas-room"]')?.getAttribute("content") || "";
    try {
      const API = await waitForApi();
      api = new API(domain, {
        roomName: `${appId}/${room}`,
        parentNode: container,
        width: "100%",
        height: "100%",
        jwt: data.token,
        configOverwrite: {
          prejoinConfig: { enabled: false },
          prejoinPageEnabled: false,
          startWithAudioMuted: !isHost,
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
      failed = false;
      everOpened = true;
      setMsg("");
      showFrame();
      updateControls();
      api.addEventListener("readyToClose", () => {
        if (state === "live") leaveRoom();
      });
    } catch {
      opening = false;
      inRoom = false;
      failed = true;
      setPill("Not open", false);
      setPanel({
        heading: "Room not open",
        status: "The live room could not open. Check your connection and try again.",
        note: isHost
          ? "Only one live class can run at a time. Press Rejoin room when you are ready."
          : "Press Join class when you are ready.",
      });
      showPanel();
      setMsg("The live room could not open. Check your connection and try again.");
      updateControls();
    }
  }

  async function openRoom() {
    if (opening || inRoom) return;
    opening = true;
    failed = false;
    setMsg("");
    stopPolling();
    setPill(isHost ? "Starting…" : "Opening…", false);
    setPanel({
      heading: isHost ? "Starting the class" : "Joining the class",
      status: isHost ? "Starting the class and opening the host room…" : "Opening the room…",
      note: isHost
        ? "Only the owner or an instructor can open the host room. Only one live class can run at a time."
        : "Join with your OCATECH account. The room opens in this page.",
    });
    showPanel();
    updateControls();

    const url = isHost ? "/api/staff/lms?action=host-class" : "/api/portal/lms/join";
    const payload = isHost ? { session_id: sessionId } : { course, session: sessionId };

    try {
      const res = await fetch(url, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        opening = false;
        if (data.status && ["scheduled", "ended", "cancelled"].includes(data.status)) {
          applyStateUi(data.status, data.when || "");
        } else {
          failed = true;
          setPill("Not open", false);
          setPanel({
            heading: "Room not open",
            status: "The room could not open right now.",
            note: isHost
              ? "Only one live class can run at a time. End any other live class, then try again."
              : "Try again in a moment.",
          });
          showPanel();
          updateControls();
        }
        setMsg(data.message || "Could not open the room. Please try again.");
        return;
      }
      if (data.status && data.status !== "live") {
        opening = false;
        applyStateUi(data.status, data.when || "");
        return;
      }
      setState("live");
      setPill("Live", true);
      startTimer(data.startedAt);
      updateControls();
      await embed(data);
    } catch {
      opening = false;
      failed = true;
      setPill("Not open", false);
      setPanel({
        heading: "Room not open",
        status: "The room could not open right now.",
        note: "Check your connection and try again.",
      });
      showPanel();
      setMsg("Could not reach the room. Check your connection and try again.");
      updateControls();
    }
  }

  function leaveRoom() {
    closeRoom();
    inRoom = false;
    opening = false;
    if (state === "live") {
      setPill("Live", true);
      setPanel({
        heading: "You left the room",
        status: isHost ? "This class is still live for learners." : "This class is still live.",
        note: isHost
          ? "Press Rejoin room to come back. End the class here when you finish."
          : "Press Rejoin class to come back.",
      });
      showPanel();
      setMsg("");
    }
    updateControls();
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
        setState("live");
        await openRoom();
        return;
      }
      if (data.status !== state) applyStateUi(data.status, data.when || "");
    } catch {
      // A failed check changes nothing; the next one tries again.
    }
  }

  if (joinBtn) joinBtn.addEventListener("click", openRoom);
  if (checkBtn) checkBtn.addEventListener("click", checkState);
  if (leaveBtn) leaveBtn.addEventListener("click", leaveRoom);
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
        inRoom = false;
        opening = false;
        applyStateUi("ended");
        setMsg("The live class has ended.", "info");
      } catch (error) {
        setMsg(error.message || "Could not end the class.");
      } finally {
        endBtn.disabled = false;
      }
    });
  }

  if (state === "ended" || state === "cancelled") {
    applyStateUi(state);
  } else if (isHost) {
    openRoom();
  } else if (state === "live") {
    openRoom();
  } else if (state === "scheduled") {
    updateControls();
    startPolling();
  }
})();
