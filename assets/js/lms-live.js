// Course live class room page (Phase 3.5).
// Learner mode: waits for the class to start, joins with the signed-in account
// and embeds the Jitsi room. Host mode (owner or instructor): asks the staff API
// to start and moderate the class, then embeds the same room with host tools
// (people list, raised hands, mute all, screen share, lock, lobby, links).
// Works with the strict page CSP set by the Worker. No inline script or style.

(() => {
  const root = document.querySelector("[data-lms-live]");
  if (!root) return;

  const mode = root.getAttribute("data-mode") || "learner";
  const isHost = mode === "host";
  const learnerToolbarButtons = [
    "microphone",
    "camera",
    "chat",
    "raisehand",
    "participants-pane",
    "settings",
    "fullscreen",
    "hangup",
  ];
  const course = root.getAttribute("data-course") || "";
  const sessionId = Number(root.getAttribute("data-session") || 0);
  const classTitle = root.getAttribute("data-title") || "Live class";
  const courseTitle = root.getAttribute("data-course-title") || "";
  const whenText = root.getAttribute("data-when") || "";
  const startAt = root.getAttribute("data-start") || "";
  const panelEl = root.querySelector("[data-live-panel]");
  const headingEl = root.querySelector("[data-live-heading]");
  const statusEl = root.querySelector("[data-live-status]");
  const countdownEl = root.querySelector("[data-live-countdown]");
  const noteEl = root.querySelector("[data-live-note]");
  const msgEl = root.querySelector("[data-live-msg]");
  const joinBtn = root.querySelector("[data-live-join]");
  const checkBtn = root.querySelector("[data-live-check]");
  const leaveBtn = root.querySelector("[data-live-leave]");
  const endBtn = root.querySelector("[data-live-end]");
  const retryBtn = root.querySelector("[data-live-retry]");
  const pillEl = root.querySelector("[data-live-pill]");
  const timerEl = root.querySelector("[data-live-timer]");
  const scheduleEl = root.querySelector("[data-live-schedule]");
  const frame = root.querySelector("[data-live-frame]");
  const container = root.querySelector("[data-live-container]");
  const hostToolsEl = root.querySelector("[data-live-host-tools]");
  const peopleBtn = root.querySelector("[data-live-people]");
  const peopleCountEl = root.querySelector("[data-live-people-count]");
  const sideCountEl = root.querySelector("[data-live-side-count]");
  const sidebarEl = root.querySelector("[data-live-sidebar]");
  const sidebarCloseBtn = root.querySelector("[data-live-sidebar-close]");
  const peopleListEl = root.querySelector("[data-live-people-list]");
  const handsListEl = root.querySelector("[data-live-hands-list]");
  const handsCountEl = root.querySelector("[data-live-hands-count]");
  const peakEl = root.querySelector("[data-live-peak]");
  const lowerAllBtn = root.querySelector("[data-live-lower-all]");
  const copyLinkBtn = root.querySelector("[data-live-copy-link]");
  const copyInviteBtn = root.querySelector("[data-live-copy-invite]");
  const muteAllBtn = root.querySelector("[data-live-mute-all]");
  const screenShareBtn = root.querySelector("[data-live-share-screen]");
  const lockRoomBtn = root.querySelector("[data-live-lock]");
  const lobbyBtn = root.querySelector("[data-live-lobby]");
  const lockBar = root.querySelector("[data-live-lockbar]");
  const lockForm = root.querySelector("[data-live-lockform]");
  const lockInput = root.querySelector("#lms-room-lock-password");
  const lockCancelBtn = root.querySelector("[data-live-lock-cancel]");

  let state = root.getAttribute("data-state") || "scheduled";
  let opening = false;
  let inRoom = false;
  let inConference = false;
  let everOpened = false;
  let failed = false;
  let api = null;
  let pollTimer = null;
  let timerStart = null;
  let timerInterval = null;
  let countdownTimer = null;
  let countdownStart = null;
  let countdownHitZero = false;
  const participants = new Map();
  let peakConcurrent = 0;
  let roomLocked = false;
  let lobbyOn = false;

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[char]));
  }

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

  function formatCountdown(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    if (days > 0) return `Starts in ${count(days, "day")}, ${count(hours, "hour")}`;
    if (hours > 0) return `Starts in ${count(hours, "hour")}, ${count(mins, "minute")}`;
    if (mins > 0) return `Starts in ${count(mins, "minute")}`;
    if (secs > 0) return `Starts in ${count(secs, "second")}`;
    return "Starting now…";
  }

  function tickCountdown() {
    if (!countdownEl || !countdownStart) return;
    const diff = countdownStart.getTime() - Date.now();
    if (diff <= 0) {
      countdownEl.textContent = "The start time has passed. Waiting for the instructor to open the room.";
      if (!countdownHitZero) {
        countdownHitZero = true;
        if (!isHost && state === "scheduled") checkState();
      }
      return;
    }
    countdownEl.textContent = formatCountdown(diff);
  }

  function startCountdown() {
    if (!countdownEl || isHost || state !== "scheduled") return;
    countdownStart = parseUtc(startAt);
    if (!countdownStart) {
      countdownEl.hidden = true;
      return;
    }
    countdownHitZero = false;
    countdownEl.hidden = false;
    tickCountdown();
    if (!countdownTimer) countdownTimer = setInterval(tickCountdown, 1000);
  }

  function stopCountdown() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
    if (countdownEl) {
      countdownEl.hidden = true;
      countdownEl.textContent = "";
    }
  }

  function joinLabel() {
    if (everOpened) return isHost ? "Rejoin room" : "Rejoin class";
    return isHost ? "Open host room" : "Join class";
  }

  function updateControls() {
    if (joinBtn) {
      joinBtn.hidden = !(state === "live" && !inRoom && !opening && !failed);
      joinBtn.textContent = joinLabel();
      joinBtn.disabled = opening;
    }
    if (retryBtn) retryBtn.hidden = !(failed && !opening && !inRoom);
    if (checkBtn) checkBtn.hidden = !(state === "scheduled" && !isHost && !inRoom && !opening);
    if (leaveBtn) leaveBtn.hidden = !(inRoom && !opening);
    if (endBtn) endBtn.hidden = !(isHost && state === "live");
    if (hostToolsEl) hostToolsEl.hidden = !(isHost && state === "live");
    if (scheduleEl) scheduleEl.hidden = !(isHost && (state === "ended" || state === "cancelled"));
    if ((state === "ended" || state === "cancelled") && timerInterval) stopTimer();
  }

  /* ---------------------------------------------------------------- */
  /* Host tools: people, hands, links, lock, lobby                     */
  /* ---------------------------------------------------------------- */

  function listen(target, event, handler) {
    if (!target) return;
    if (typeof target.addEventListener === "function") target.addEventListener(event, handler);
    else if (typeof target.on === "function") target.on(event, handler);
  }

  function setConferenceControlsEnabled(enabled) {
    [muteAllBtn, screenShareBtn, lockRoomBtn, lobbyBtn].forEach((btn) => {
      if (btn) btn.disabled = !enabled;
    });
    if (!enabled && lockBar) lockBar.hidden = true;
  }

  function setSidebarOpen(open) {
    if (!sidebarEl) return;
    sidebarEl.hidden = !open;
    if (peopleBtn) {
      peopleBtn.setAttribute("aria-expanded", open ? "true" : "false");
      peopleBtn.classList.toggle("is-active", open);
    }
  }

  function updateParticipantsPanel() {
    const items = Array.from(participants.values());
    if (peopleCountEl) peopleCountEl.textContent = String(items.length);
    if (sideCountEl) sideCountEl.textContent = String(items.length);
    if (peakEl) peakEl.textContent = String(peakConcurrent);
    if (!peopleListEl) return;
    if (items.length === 0) {
      peopleListEl.innerHTML = '<p class="text-muted small-text">No attendees in the room yet.</p>';
      return;
    }
    peopleListEl.innerHTML = items.map((p) => `
      <div class="participant-item" data-id="${esc(p.id)}">
        <span class="participant-name">${esc(p.name)}</span>
        <div class="participant-controls">
          ${p.isMuted
            ? '<span class="small-text text-muted" title="Microphone muted">Muted</span>'
            : `<button type="button" class="btn-mute" data-action="mute" data-id="${esc(p.id)}" title="Mute participant">Mute</button>`}
          <button type="button" class="btn-kick" data-action="kick" data-id="${esc(p.id)}" title="Remove participant">Remove</button>
        </div>
      </div>
    `).join("");
    peopleListEl.querySelectorAll("button[data-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        if (btn.dataset.action === "mute") {
          api?.executeCommand("muteParticipant", id, "audio");
        } else if (window.confirm("Remove this participant from the class?")) {
          api?.executeCommand("kickParticipant", id);
        }
      });
    });
  }

  function updateHandRaisePanel() {
    const raised = Array.from(participants.values()).filter((p) => p.handRaised);
    if (handsCountEl) handsCountEl.textContent = String(raised.length);
    if (lowerAllBtn) lowerAllBtn.hidden = raised.length === 0;
    if (!handsListEl) return;
    if (raised.length === 0) {
      handsListEl.innerHTML = '<p class="text-muted small-text">No raised hands.</p>';
      return;
    }
    handsListEl.innerHTML = raised.map((p) => `
      <div class="hand-raise-item" data-id="${esc(p.id)}">
        <span class="participant-name">${esc(p.name)}</span>
        <button type="button" class="btn-lower-hand" data-id="${esc(p.id)}" title="Lower hand">Lower</button>
      </div>
    `).join("");
    handsListEl.querySelectorAll(".btn-lower-hand").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        api?.executeCommand("lowerHand", id);
        if (participants.has(id)) {
          participants.get(id).handRaised = false;
          updateHandRaisePanel();
        }
      });
    });
  }

  function syncScreenShareButton(sharing) {
    if (!screenShareBtn) return;
    screenShareBtn.textContent = sharing ? "Stop sharing" : "Share screen";
    screenShareBtn.classList.toggle("is-active", sharing === true);
  }

  function syncLockButton(locked) {
    roomLocked = locked === true;
    if (!lockRoomBtn) return;
    lockRoomBtn.textContent = roomLocked ? "Room locked" : "Lock room";
    lockRoomBtn.classList.toggle("is-active", roomLocked);
  }

  function learnerLink() {
    if (!course) return "";
    return `${location.origin}/portal/courses/${encodeURIComponent(course)}/live/${sessionId}/`;
  }

  function invitationText() {
    const url = learnerLink();
    const lines = [`Join "${classTitle}" on OCATECH.`];
    if (courseTitle) lines.push(`Course: ${courseTitle}`);
    if (whenText) lines.push(`When: ${whenText}`);
    if (url) lines.push(`Open: ${url}`);
    lines.push("Sign in with your OCATECH account to join.");
    return lines.join("\n");
  }

  async function copyText(text, btn, doneLabel, promptLabel) {
    if (!text) {
      setMsg("No learner link is available for this class.");
      return;
    }
    const original = btn.dataset.label || btn.textContent;
    btn.dataset.label = original;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      window.prompt(promptLabel, text);
      return;
    }
    btn.textContent = doneLabel;
    btn.classList.add("is-active");
    setTimeout(() => {
      btn.textContent = btn.dataset.label || original;
      btn.classList.remove("is-active");
    }, 2500);
  }

  function toggleMuteAll() {
    if (!api || !inConference) return;
    api.executeCommand("muteEveryone", "audio");
    if (muteAllBtn) {
      muteAllBtn.textContent = "Muted all";
      setTimeout(() => {
        if (muteAllBtn) muteAllBtn.textContent = "Mute all";
      }, 2000);
    }
  }

  function toggleScreenShare() {
    if (!api || !inConference) return;
    api.executeCommand("toggleShareScreen");
  }

  function toggleLobby() {
    if (!api || !inConference) return;
    const next = !lobbyOn;
    try {
      api.executeCommand("toggleLobby", next);
    } catch {
      return;
    }
    lobbyOn = next;
    if (lobbyBtn) {
      lobbyBtn.textContent = lobbyOn ? "Lobby on" : "Turn lobby on";
      lobbyBtn.classList.toggle("is-active", lobbyOn);
    }
  }

  function toggleLockBar() {
    if (!lockBar) return;
    lockBar.hidden = !lockBar.hidden;
    if (!lockBar.hidden && lockInput) {
      lockInput.value = "";
      lockInput.focus();
    }
  }

  function applyRoomLock(event) {
    event.preventDefault();
    if (!api || !inConference) return;
    const pwd = String(lockInput?.value || "").trim();
    if (!pwd) return;
    api.executeCommand("setPassword", pwd);
    syncLockButton(true);
    if (lockBar) lockBar.hidden = true;
    if (lockInput) lockInput.value = "";
    setMsg("The room is locked. Share the passcode with learners who need it.", "info");
  }

  /* ---------------------------------------------------------------- */
  /* Room lifecycle                                                    */
  /* ---------------------------------------------------------------- */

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
    inConference = false;
    root.querySelectorAll(".lms-room-menu[open]").forEach((menu) => menu.removeAttribute("open"));
    try { api?.dispose?.(); } catch {}
    api = null;
    if (frame) frame.hidden = true;
    if (container) container.textContent = "";
    setConferenceControlsEnabled(false);
    setSidebarOpen(false);
    if (lockBar) lockBar.hidden = true;
    participants.clear();
    updateParticipantsPanel();
    updateHandRaisePanel();
    syncScreenShareButton(false);
  }

  function applyStateUi(next, when = "") {
    setState(next);
    if (next === "ended" || next === "cancelled") {
      if (inRoom || api) closeRoom();
      opening = false;
      inRoom = false;
      failed = false;
      stopPolling();
      stopTimer();
      stopCountdown();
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
        heading: isHost ? "Class scheduled" : "Waiting for the class",
        status: when ? `Scheduled for ${when}.` : "The date is not set yet.",
        note: isHost
          ? "Press Open host room to start the class. Only one live class can run at a time."
          : "The room opens when the instructor starts the class. Keep this page open. We check every 20 seconds and join you when it starts.",
      });
      showPanel();
      setMsg("");
      updateControls();
      if (!isHost) {
        startCountdown();
        startPolling();
      }
      return;
    }
    stopCountdown();
    setPill("Live", true);
    updateControls();
  }

  function roomFailed(hostNote, learnerNote, message) {
    failed = true;
    setPill("Not open", false);
    setPanel({
      heading: "Room not open",
      status: "The room could not open right now.",
      note: isHost ? hostNote : learnerNote,
    });
    showPanel();
    setMsg(message);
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
      const configOverwrite = {
        subject: classTitle,
        prejoinConfig: { enabled: false },
        prejoinPageEnabled: false,
        startWithAudioMuted: true,
        startWithVideoMuted: true,
        disableDeepLinking: true,
        disableThirdPartyRequests: true,
      };
      if (!isHost) configOverwrite.toolbarButtons = learnerToolbarButtons;
      api = new API(domain, {
        roomName: `${appId}/${room}`,
        parentNode: container,
        width: "100%",
        height: "100%",
        jwt: data.token,
        configOverwrite,
        interfaceConfigOverwrite: {
          SHOW_JITSI_WATERMARK: false,
          DEFAULT_BACKGROUND: "#071125",
        },
      });
      inRoom = true;
      inConference = false;
      opening = false;
      failed = false;
      everOpened = true;
      setMsg("");
      showFrame();
      setConferenceControlsEnabled(false);
      syncLockButton(false);
      updateControls();

      listen(api, "videoConferenceJoined", async () => {
        inConference = true;
        setConferenceControlsEnabled(true);
        try {
          const list = await api.getParticipants();
          list.forEach((p) => {
            const id = p.id;
            if (!id) return;
            const name = p.displayName || p.name || `Guest ${String(id).slice(0, 6)}`;
            if (!participants.has(id)) participants.set(id, { id, name, isMuted: false, handRaised: false });
          });
          peakConcurrent = Math.max(peakConcurrent, participants.size);
          updateParticipantsPanel();
        } catch {}
      });

      listen(api, "videoConferenceLeft", () => {
        inConference = false;
        setConferenceControlsEnabled(false);
        syncScreenShareButton(false);
      });

      listen(api, "readyToClose", () => {
        if (state === "live") leaveRoom();
      });

      listen(api, "screenSharingStatusChanged", (ev) => {
        syncScreenShareButton(ev && ev.on === true);
      });

      listen(api, "participantJoined", (p) => {
        const id = p.id || p.participantId;
        if (!id) return;
        const name = p.displayName || p.name || `Guest ${String(id).slice(0, 6)}`;
        participants.set(id, { id, name, isMuted: false, handRaised: false });
        if (participants.size > peakConcurrent) peakConcurrent = participants.size;
        updateParticipantsPanel();
      });

      listen(api, "participantLeft", (p) => {
        const id = p.id || p.participantId;
        if (!id) return;
        participants.delete(id);
        updateParticipantsPanel();
        updateHandRaisePanel();
      });

      listen(api, "audioMuteStatusChanged", (p) => {
        const id = p.id || p.participantId;
        if (participants.has(id)) {
          participants.get(id).isMuted = p.muted === true;
          updateParticipantsPanel();
        }
      });

      const setHand = (id, raised) => {
        if (!id || !participants.has(id)) return;
        participants.get(id).handRaised = raised;
        updateHandRaisePanel();
      };
      listen(api, "raiseHandUpdated", (p) => setHand(p.id || p.participantId, p.handRaised !== false));
      listen(api, "raiseHand", (p) => setHand(p.id || p.participantId, true));
      listen(api, "lowerHand", (p) => setHand(p.id || p.participantId, false));

      listen(api, "passwordRequired", () => {
        syncLockButton(true);
      });
    } catch {
      opening = false;
      inRoom = false;
      roomFailed(
        "Only one live class can run at a time. Press Retry when you are ready.",
        "Press Retry when you are ready.",
        "The live room could not open. Check your connection and try again.",
      );
    }
  }

  async function openRoom() {
    if (opening || inRoom) return;
    opening = true;
    failed = false;
    setMsg("");
    stopCountdown();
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
          roomFailed(
            "Only one live class can run at a time. End any other live class, then press Retry.",
            "Press Retry in a moment.",
            data.message || "Could not open the room. Please try again.",
          );
          return;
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
      roomFailed(
        "Check your connection and press Retry.",
        "Check your connection and press Retry.",
        "Could not reach the room. Check your connection and try again.",
      );
    }
  }

  function leaveRoom() {
    closeRoom();
    inRoom = false;
    opening = false;
    failed = false;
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
  if (retryBtn) retryBtn.addEventListener("click", openRoom);
  if (checkBtn) checkBtn.addEventListener("click", checkState);
  if (leaveBtn) leaveBtn.addEventListener("click", leaveRoom);
  if (peopleBtn) peopleBtn.addEventListener("click", () => setSidebarOpen(sidebarEl?.hidden === true));
  if (sidebarCloseBtn) sidebarCloseBtn.addEventListener("click", () => setSidebarOpen(false));
  if (copyLinkBtn) {
    copyLinkBtn.addEventListener("click", () => copyText(learnerLink(), copyLinkBtn, "Link copied", "Copy learner link:"));
  }
  if (copyInviteBtn) {
    copyInviteBtn.addEventListener("click", () => copyText(invitationText(), copyInviteBtn, "Invitation copied", "Copy invitation text:"));
  }
  if (muteAllBtn) muteAllBtn.addEventListener("click", toggleMuteAll);
  if (screenShareBtn) screenShareBtn.addEventListener("click", toggleScreenShare);
  if (lockRoomBtn) lockRoomBtn.addEventListener("click", toggleLockBar);
  if (lobbyBtn) lobbyBtn.addEventListener("click", toggleLobby);
  if (lockForm) lockForm.addEventListener("submit", applyRoomLock);
  if (lockCancelBtn) lockCancelBtn.addEventListener("click", () => { if (lockBar) lockBar.hidden = true; });
  if (lowerAllBtn) {
    lowerAllBtn.addEventListener("click", () => {
      Array.from(participants.values()).forEach((p) => {
        if (p.handRaised) {
          api?.executeCommand("lowerHand", p.id);
          p.handRaised = false;
        }
      });
      updateHandRaisePanel();
    });
  }
  const menus = root.querySelectorAll(".lms-room-menu");
  document.addEventListener("click", (event) => {
    menus.forEach((menu) => {
      if (menu.open && !menu.contains(event.target)) menu.removeAttribute("open");
    });
  });
  root.querySelectorAll(".lms-room-menu-list button").forEach((btn) => {
    btn.addEventListener("click", () => btn.closest(".lms-room-menu")?.removeAttribute("open"));
  });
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
    startPolling();
    openRoom();
  } else if (state === "scheduled") {
    updateControls();
    startCountdown();
    startPolling();
  }
})();
