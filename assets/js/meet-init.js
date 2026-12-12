// Host room: opens the 8x8 room with the host seat.
// The JWT arrives as ?token= from the dashboard, is remembered for this tab so a
// reload does not lose the room, and is removed from the address bar. The page
// also carries End webinar so a finished class never stays live by accident.
// Free JaaS controls: Mute All, Hand Raise queue, Peak concurrent, Screen Share, Lock Room.
(() => {
  const frame = document.querySelector("#meet-frame");
  const container = document.querySelector("#jaas-container");
  if (!frame || !container) return;

  const loading = document.querySelector("#meet-loading");
  const msg = document.querySelector("#meet-msg");
  const ended = document.querySelector("#meet-ended");
  const endBtn = document.querySelector("#meet-end");
  const roomTitleEl = document.querySelector("#meet-room-title");

  // Control elements
  const muteAllBtn = document.querySelector("#meet-mute-all");
  const screenShareBtn = document.querySelector("#meet-screen-share");
  const lockRoomBtn = document.querySelector("#meet-lock-room");
  const lobbyBtn = document.querySelector("#meet-lobby");
  const participantsPanel = document.querySelector("#meet-participants");
  const participantsList = document.querySelector("#meet-participants-list");
  const participantsCount = document.querySelector("#meet-participants-count");
  const handRaiseList = document.querySelector("#meet-hand-raise-list");
  const handRaiseCount = document.querySelector("#meet-hand-raise-count");

  const STORAGE_KEY = "ocatechHostToken";
  const params = new URLSearchParams(location.search);
  const fromUrl = String(params.get("token") || "").trim();
  const urlTitle = String(params.get("title") || "").trim();

  let token = fromUrl;
  if (fromUrl) {
    try { sessionStorage.setItem(STORAGE_KEY, fromUrl); } catch {}
    try { history.replaceState(null, "", location.pathname); } catch {}
  } else {
    try { token = String(sessionStorage.getItem(STORAGE_KEY) || ""); } catch {}
  }

  let api = null;
  let participants = new Map(); // id -> {id, name, isMuted, isVideoMuted, handRaised}
  let peakConcurrent = 0;
  let currentConcurrent = 0;
  let roomLocked = false;
  let lobbyOn = false;
  let heartbeatTimer = null;

  function note(text, link) {
    if (msg) {
      msg.textContent = text;
      if (link) {
        msg.append(" ");
        const anchor = document.createElement("a");
        anchor.className = "text-link";
        anchor.href = link.href;
        anchor.textContent = link.label;
        msg.append(anchor);
      }
      msg.className = "alert-box alert-error";
      msg.classList.remove("hidden");
    }
    if (loading) loading.hidden = true;
    if (endBtn) endBtn.disabled = true;
    frame.hidden = true;
  }

  function setRoomTitle(title) {
    if (roomTitleEl) roomTitleEl.textContent = title;
  }

  function listen(target, event, handler) {
    if (!target) return;
    if (typeof target.addEventListener === "function") target.addEventListener(event, handler);
    else if (typeof target.on === "function") target.on(event, handler);
  }

  function updateParticipantsPanel() {
    if (!participantsPanel || !participantsList) return;
    const items = Array.from(participants.values());
    participantsList.innerHTML = items.map((p) => `
      <div class="participant-item" data-id="${escapeHtml(p.id)}">
        <span class="participant-name">${escapeHtml(p.name)}</span>
        <div class="participant-controls">
          <button type="button" class="btn-mute" data-action="mute" data-id="${escapeHtml(p.id)}" title="${p.isMuted ? 'Unmute' : 'Mute'}">${p.isMuted ? '🔇' : '🔊'}</button>
          <button type="button" class="btn-kick" data-action="kick" data-id="${escapeHtml(p.id)}" title="Remove">⛔</button>
        </div>
      </div>
    `).join("");

    if (participantsCount) participantsCount.textContent = String(items.length);

    // Attach handlers
    participantsList.querySelectorAll("button[data-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        const action = btn.dataset.action;
        const person = participants.get(id);
        if (action === "mute") {
          api?.executeCommand(person && person.isMuted ? "unmute" : "mute", id);
        } else if (action === "kick") {
          if (window.confirm("Remove this participant?")) {
            api?.executeCommand("kickParticipant", id);
          }
        }
      });
    });
  }

  function updateHandRaisePanel() {
    if (!handRaiseList) return;
    const raised = Array.from(participants.values()).filter((p) => p.handRaised);
    handRaiseList.innerHTML = raised.map((p) => `
      <div class="hand-raise-item" data-id="${escapeHtml(p.id)}">
        <span class="participant-name">${escapeHtml(p.name)}</span>
        <button type="button" class="btn-lower-hand" data-id="${escapeHtml(p.id)}" title="Lower hand">✋ Lower</button>
      </div>
    `).join("");

    if (handRaiseCount) handRaiseCount.textContent = String(raised.length);

    handRaiseList.querySelectorAll(".btn-lower-hand").forEach((btn) => {
      btn.addEventListener("click", () => {
        api?.executeCommand("lowerHand", btn.dataset.id);
      });
    });
  }

  function updatePeakConcurrent() {
    const peakEl = document.querySelector("#meet-peak-concurrent");
    if (peakEl) peakEl.textContent = String(peakConcurrent);
  }

  async function endWebinar() {
    if (!window.confirm(frame.dataset.confirmEnd || "End the webinar for everyone?")) return;
    if (endBtn) {
      endBtn.disabled = true;
      endBtn.textContent = frame.dataset.ending || "Ending…";
    }
    try {
      const res = await fetch("/api/instructor/class/end", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        credentials: "same-origin",
        body: "{}",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        if (msg) {
          msg.textContent = data.message || "Could not end the webinar.";
          msg.className = "alert-box alert-error";
          msg.classList.remove("hidden");
        }
        return;
      }
      try { api?.dispose?.(); } catch {}
      api = null;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      document.body.classList.remove("room-mode");
      frame.hidden = true;
      if (ended) ended.classList.remove("hidden");
      if (loading) loading.hidden = true;
    } catch {
      if (msg) {
        msg.textContent = "Could not connect. Please try again.";
        msg.className = "alert-box alert-error";
        msg.classList.remove("hidden");
      }
    } finally {
      if (endBtn) {
        endBtn.disabled = false;
        endBtn.textContent = frame.dataset.endLabel || "End webinar";
      }
    }
  }

  function toggleMuteAll() {
    if (!api) return;
    const anyUnmuted = Array.from(participants.values()).some((p) => !p.isMuted);
    api.executeCommand(anyUnmuted ? "muteAll" : "unmuteAll");
    if (muteAllBtn) muteAllBtn.textContent = anyUnmuted ? "Unmute all" : "Mute all";
  }

  function toggleScreenShare() {
    if (!api) return;
    api.executeCommand("toggleShareScreen");
    if (screenShareBtn) screenShareBtn.textContent = "Stop sharing";
  }

  async function toggleLockRoom() {
    if (!api) return;
    if (!roomLocked) {
      const pwd = prompt("Set a password to lock the room (leave blank to unlock):");
      if (pwd === null) return; // User cancelled
      api.executeCommand("setPassword", pwd || "");
      roomLocked = !!pwd;
      if (lockRoomBtn) lockRoomBtn.textContent = roomLocked ? "Unlock room" : "Lock room";
    } else {
      api.executeCommand("setPassword", "");
      roomLocked = false;
      if (lockRoomBtn) lockRoomBtn.textContent = "Lock room";
    }
  }

  function toggleLobby() {
    if (!api) return;
    const next = !lobbyOn;
    try {
      api.executeCommand("toggleLobby", next);
    } catch {
      note("This room version cannot open a lobby. Ask people to wait a moment before joining.");
      return;
    }
    lobbyOn = next;
    if (lobbyBtn) {
      lobbyBtn.textContent = lobbyOn
        ? (frame.dataset.lobbyOff || "Turn lobby off")
        : (frame.dataset.lobbyOn || "Turn lobby on");
    }
  }

  if (!token) {
    note(
      "Open the room from your host dashboard.",
      { href: "/instructor/dashboard/", label: "Go to the dashboard" },
    );
    return;
  }

  setRoomTitle(urlTitle || frame.dataset.fallbackTitle || "OCATECH live webinar");

  async function start() {
    try {
      const res = await fetch("/api/instructor/class/status", {
        headers: { Accept: "application/json" },
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        // The moderator token is the credential; carry on.
      } else if (!data.ok || data.isHost !== true) {
        note("Only the host account can open this room.", { href: "/instructor/dashboard/", label: "Back to the dashboard" });
        return;
      } else {
        setRoomTitle(urlTitle || data.title || frame.dataset.fallbackTitle || "OCATECH live webinar");
        if (data.status !== "live") {
          note("This webinar is not live.", { href: "/instructor/dashboard/", label: "Start it from the dashboard" });
          return;
        }
      }
    } catch {
      // A status failure must not block the room; carry on with the token.
    }

    document.body.classList.add("room-mode");

    try {
      if (!window.JitsiMeetExternalAPI) {
        await new Promise((resolve, reject) => {
          let tries = 0;
          const tick = () => {
            if (window.JitsiMeetExternalAPI) return resolve();
            tries += 1;
            if (tries > 200) return reject(new Error("Meeting library did not load"));
            setTimeout(tick, 100);
          };
          tick();
        });
      }

      const domain = document.querySelector('meta[name="jaas-domain"]')?.getAttribute("content") || "";
      const appId = document.querySelector('meta[name="jaas-appid"]')?.getAttribute("content") || "";
      const room = document.querySelector('meta[name="jaas-room"]')?.getAttribute("content") || "mymeeting";

      api = new window.JitsiMeetExternalAPI(domain, {
        roomName: `${appId}/${room}`,
        parentNode: container,
        width: "100%",
        height: "100%",
        jwt: token,
      });

      if (endBtn) endBtn.disabled = false;
      if (muteAllBtn) muteAllBtn.disabled = false;
      if (screenShareBtn) screenShareBtn.disabled = false;
      if (lockRoomBtn) lockRoomBtn.disabled = false;
      if (lobbyBtn) lobbyBtn.disabled = false;

      // Keep the session marked alive while the host room is open. The cron
      // auto-ends a live session after five quiet minutes, so this heartbeat is
      // what stops an open class from being ended by mistake.
      heartbeatTimer = setInterval(() => {
        fetch("/api/instructor/class/status", {
          headers: { Accept: "application/json" },
          credentials: "same-origin",
        }).catch(() => {});
      }, 60000);

      listen(api, "videoConferenceJoined", () => {
        if (loading) loading.hidden = true;
        if (participantsPanel) participantsPanel.hidden = false;
      });

      listen(api, "readyToClose", () => {
        if (loading) loading.hidden = true;
      });

      // Participant events
      listen(api, "participantJoined", (p) => {
        const id = p.id || p.participantId;
        if (!id) return;
        const name = p.displayName || p.name || `Guest ${String(id).slice(0, 6)}`;
        participants.set(id, { id, name, isMuted: false, isVideoMuted: false, handRaised: false });
        currentConcurrent = participants.size;
        if (currentConcurrent > peakConcurrent) {
          peakConcurrent = currentConcurrent;
          updatePeakConcurrent();
        }
        updateParticipantsPanel();
      });

      listen(api, "participantLeft", (p) => {
        const id = p.id || p.participantId;
        if (!id) return;
        participants.delete(id);
        currentConcurrent = participants.size;
        updateParticipantsPanel();
      });

      listen(api, "audioMuteStatusChanged", (p) => {
        const id = p.id || p.participantId;
        const isMuted = p.muted === true;
        if (participants.has(id)) {
          participants.get(id).isMuted = isMuted;
          updateParticipantsPanel();
        }
      });

      listen(api, "videoMuteStatusChanged", (p) => {
        const id = p.id || p.participantId;
        const isVideoMuted = p.muted === true;
        if (participants.has(id)) {
          participants.get(id).isVideoMuted = isVideoMuted;
          updateParticipantsPanel();
        }
      });

      // Hand raise: JaaS reports `raiseHandUpdated`; older builds also emit
      // `raiseHand` / `lowerHand`. Listen to all three and reconcile state.
      const setHand = (id, raised) => {
        if (!id || !participants.has(id)) return;
        participants.get(id).handRaised = raised;
        updateHandRaisePanel();
      };
      listen(api, "raiseHandUpdated", (p) => setHand(p.id || p.participantId, p.handRaised !== false));
      listen(api, "raiseHand", (p) => setHand(p.id || p.participantId, true));
      listen(api, "lowerHand", (p) => setHand(p.id || p.participantId, false));

      listen(api, "passwordRequired", () => {
        roomLocked = true;
        if (lockRoomBtn) lockRoomBtn.textContent = "Unlock room";
      });

      // Initial participant list
      try {
        const list = await api.getParticipants();
        list.forEach((p) => {
          const id = p.id;
          if (!id) return;
          const name = p.displayName || p.name || `Guest ${String(id).slice(0, 6)}`;
          participants.set(id, { id, name, isMuted: false, isVideoMuted: false, handRaised: false });
        });
        currentConcurrent = participants.size;
        peakConcurrent = currentConcurrent;
        updateParticipantsPanel();
        updatePeakConcurrent();
      } catch {}

    } catch (error) {
      console.error("Jitsi Meet External API failed:", error);
      document.body.classList.remove("room-mode");
      note("Could not connect to the room.", { href: "/instructor/dashboard/", label: "Back to the dashboard" });
    }
  }

  endBtn?.addEventListener("click", endWebinar);
  muteAllBtn?.addEventListener("click", toggleMuteAll);
  screenShareBtn?.addEventListener("click", toggleScreenShare);
  lockRoomBtn?.addEventListener("click", toggleLockRoom);
  lobbyBtn?.addEventListener("click", toggleLobby);

  start();
})();

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[character]));
}