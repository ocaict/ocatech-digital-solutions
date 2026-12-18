// Host room: opens the 8x8 room with the host seat.
// The JWT arrives as ?token= from the dashboard, is remembered for this tab so a
// reload does not lose the room, and is removed from the address bar.
// Provides conference-gated host controls, live elapsed timer, join-link copy,
// and a collapsible participants / raised-hands sidebar.
(() => {
  const frame = document.querySelector("#meet-frame");
  const container = document.querySelector("#jaas-container");
  if (!frame || !container) return;

  const loading = document.querySelector("#meet-loading");
  const msg = document.querySelector("#meet-msg");
  const ended = document.querySelector("#meet-ended");
  const endBtn = document.querySelector("#meet-end");
  const roomTitleEl = document.querySelector("#meet-room-title");
  const statePillEl = document.querySelector("#meet-state-pill");
  const liveTimerEl = document.querySelector("#meet-live-timer");
  const handsPillEl = document.querySelector("#meet-hands-pill");

  // Control elements
  const copyLinkBtn = document.querySelector("#meet-copy-link");
  const toggleSidebarBtn = document.querySelector("#meet-toggle-sidebar");
  const closeSidebarBtn = document.querySelector("#meet-close-sidebar");
  const toolbarCountEl = document.querySelector("#meet-toolbar-count");
  const muteAllBtn = document.querySelector("#meet-mute-all");
  const screenShareBtn = document.querySelector("#meet-screen-share");
  const lockRoomBtn = document.querySelector("#meet-lock-room");
  const lobbyBtn = document.querySelector("#meet-lobby");
  const lockBar = document.querySelector("#meet-lock-bar");
  const lockForm = document.querySelector("#meet-lock-form");
  const lockPasswordInput = document.querySelector("#meet-lock-password");
  const lockCancelBtn = document.querySelector("#meet-lock-cancel");

  const participantsPanel = document.querySelector("#meet-participants");
  const participantsList = document.querySelector("#meet-participants-list");
  const participantsCount = document.querySelector("#meet-participants-count");
  const handRaiseList = document.querySelector("#meet-hand-raise-list");
  const handRaiseCount = document.querySelector("#meet-hand-raise-count");
  const lowerAllHandsBtn = document.querySelector("#meet-lower-all-hands");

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
  let activeTitle = urlTitle || frame.dataset.fallbackTitle || "OCATECH live webinar";
  const participants = new Map(); // id -> { id, name, isMuted, handRaised }
  let currentConcurrent = 0;
  let peakConcurrent = 0;
  let inConference = false;
  let sessionEnded = false;
  let isScreenSharing = false;
  let roomLocked = false;
  let lobbyOn = false;
  let heartbeatTimer = null;
  let elapsedTimer = null;
  let startedAtDate = null;

  function parseWhen(value) {
    if (!value) return null;
    const iso = String(value).includes("T") ? value : `${String(value).replace(" ", "T")}Z`;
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

  function startElapsedClock(date) {
    if (!liveTimerEl) return;
    startedAtDate = date || new Date();
    liveTimerEl.textContent = formatElapsed(startedAtDate);
    liveTimerEl.hidden = false;
    if (!elapsedTimer) {
      elapsedTimer = setInterval(() => {
        if (startedAtDate) liveTimerEl.textContent = formatElapsed(startedAtDate);
      }, 1000);
    }
  }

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
    activeTitle = String(title || "").trim() || frame.dataset.fallbackTitle || "OCATECH live webinar";
    if (roomTitleEl) roomTitleEl.textContent = activeTitle;
  }

  function setConferenceControlsEnabled(enabled) {
    [muteAllBtn, screenShareBtn, lockRoomBtn, lobbyBtn].forEach((btn) => {
      if (btn) btn.disabled = !enabled;
    });
    if (!enabled && lockBar) lockBar.hidden = true;
  }

  function setSidebarOpen(open) {
    if (!participantsPanel) return;
    participantsPanel.hidden = !open;
    if (toggleSidebarBtn) {
      toggleSidebarBtn.classList.toggle("is-active", open);
      toggleSidebarBtn.setAttribute("aria-expanded", open ? "true" : "false");
    }
  }

  function listen(target, event, handler) {
    if (!target) return;
    if (typeof target.addEventListener === "function") target.addEventListener(event, handler);
    else if (typeof target.on === "function") target.on(event, handler);
  }

  function updateParticipantsPanel() {
    const items = Array.from(participants.values());
    if (participantsCount) participantsCount.textContent = String(items.length);
    if (toolbarCountEl) toolbarCountEl.textContent = String(items.length);
    if (!participantsList) return;

    if (items.length === 0) {
      participantsList.innerHTML = '<p class="text-muted small-text">No other attendees in the room yet.</p>';
      return;
    }

    participantsList.innerHTML = items.map((p) => `
      <div class="participant-item" data-id="${escapeHtml(p.id)}">
        <span class="participant-name">${escapeHtml(p.name)}</span>
        <div class="participant-controls">
          ${p.isMuted
            ? '<span class="small-text text-muted" title="Microphone muted">Muted</span>'
            : `<button type="button" class="btn-mute" data-action="mute" data-id="${escapeHtml(p.id)}" title="Mute participant">Mute</button>`}
          <button type="button" class="btn-kick" data-action="kick" data-id="${escapeHtml(p.id)}" title="Remove participant">Remove</button>
        </div>
      </div>
    `).join("");

    participantsList.querySelectorAll("button[data-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        const action = btn.dataset.action;
        if (action === "mute") {
          api?.executeCommand("muteParticipant", id, "audio");
        } else if (action === "kick") {
          if (window.confirm("Remove this participant from the webinar?")) {
            api?.executeCommand("kickParticipant", id);
          }
        }
      });
    });
  }

  function updateHandRaisePanel() {
    const raised = Array.from(participants.values()).filter((p) => p.handRaised);
    if (handRaiseCount) handRaiseCount.textContent = String(raised.length);
    if (handsPillEl) {
      if (raised.length > 0) {
        handsPillEl.textContent = `Hands: ${raised.length}`;
        handsPillEl.hidden = false;
      } else {
        handsPillEl.hidden = true;
      }
    }
    if (lowerAllHandsBtn) lowerAllHandsBtn.hidden = raised.length === 0;
    if (!handRaiseList) return;

    if (raised.length === 0) {
      handRaiseList.innerHTML = '<p class="text-muted small-text">No raised hands.</p>';
      return;
    }

    handRaiseList.innerHTML = raised.map((p) => `
      <div class="hand-raise-item" data-id="${escapeHtml(p.id)}">
        <span class="participant-name">${escapeHtml(p.name)}</span>
        <button type="button" class="btn-lower-hand" data-id="${escapeHtml(p.id)}" title="Lower hand">Lower</button>
      </div>
    `).join("");

    handRaiseList.querySelectorAll(".btn-lower-hand").forEach((btn) => {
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

  function updatePeakConcurrent() {
    const peakEl = document.querySelector("#meet-peak-concurrent");
    if (peakEl) peakEl.textContent = String(peakConcurrent);
  }

  async function copyJoinLink() {
    const url = `${location.origin}/webinar/`;
    const defaultLabel = frame.dataset.copyLink || "Copy join link";
    const copiedLabel = frame.dataset.copiedLink || "Join link copied!";
    try {
      await navigator.clipboard.writeText(url);
      if (copyLinkBtn) {
        copyLinkBtn.textContent = copiedLabel;
        copyLinkBtn.classList.add("is-active");
        setTimeout(() => {
          copyLinkBtn.textContent = defaultLabel;
          copyLinkBtn.classList.remove("is-active");
        }, 2500);
      }
    } catch {
      window.prompt("Copy webinar join link:", url);
    }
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
      sessionEnded = true;
      inConference = false;
      try { api?.dispose?.(); } catch {}
      api = null;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (elapsedTimer) clearInterval(elapsedTimer);
      document.body.classList.remove("room-mode");
      setSidebarOpen(false);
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
        endBtn.disabled = sessionEnded;
        endBtn.textContent = frame.dataset.endLabel || "End webinar";
      }
    }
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

  function syncScreenShareButton(sharing) {
    isScreenSharing = sharing === true;
    if (!screenShareBtn) return;
    screenShareBtn.textContent = isScreenSharing ? "Stop sharing" : "Share screen";
    screenShareBtn.classList.toggle("is-active", isScreenSharing);
  }

  function syncLockButton(locked) {
    roomLocked = locked === true;
    if (!lockRoomBtn) return;
    lockRoomBtn.textContent = roomLocked ? "Unlock room" : "Lock room";
    lockRoomBtn.classList.toggle("is-active", roomLocked);
  }

  function toggleLockRoom() {
    if (!api || !inConference) return;
    if (roomLocked) {
      api.executeCommand("setPassword", "");
      syncLockButton(false);
      if (lockBar) lockBar.hidden = true;
      return;
    }
    if (lockBar) {
      lockBar.hidden = !lockBar.hidden;
      if (!lockBar.hidden && lockPasswordInput) {
        lockPasswordInput.value = "";
        lockPasswordInput.focus();
      }
    }
  }

  function applyRoomLock(event) {
    event.preventDefault();
    if (!api || !inConference) return;
    const pwd = String(lockPasswordInput?.value || "").trim();
    if (!pwd) return;
    api.executeCommand("setPassword", pwd);
    syncLockButton(true);
    if (lockBar) lockBar.hidden = true;
    if (lockPasswordInput) lockPasswordInput.value = "";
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
      lobbyBtn.textContent = lobbyOn
        ? (frame.dataset.lobbyOff || "Lobby ON")
        : (frame.dataset.lobbyOn || "Turn lobby on");
      lobbyBtn.classList.toggle("is-active", lobbyOn);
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
        if (data.startedAt) startElapsedClock(parseWhen(data.startedAt));
      }
    } catch {
      // Status check failure must not block entering with a valid token.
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
        configOverwrite: {
          subject: activeTitle,
          disableThirdPartyRequests: true,
          resolution: 720,
          constraints: {
            video: { height: { ideal: 720, max: 1080, min: 360 } },
          },
          localRecording: { disable: true },
        },
      });

      if (endBtn) endBtn.disabled = false;
      setConferenceControlsEnabled(false);

      // Keep the session marked alive while the host room is open.
      heartbeatTimer = setInterval(() => {
        fetch("/api/instructor/class/status", {
          headers: { Accept: "application/json" },
          credentials: "same-origin",
        }).catch(() => {});
      }, 60000);

      listen(api, "videoConferenceJoined", async () => {
        inConference = true;
        if (loading) loading.hidden = true;
        if (statePillEl) {
          statePillEl.textContent = "Live";
          statePillEl.classList.add("is-live");
        }
        if (!startedAtDate) startElapsedClock(new Date());
        setConferenceControlsEnabled(true);
        try {
          const list = await api.getParticipants();
          list.forEach((p) => {
            const id = p.id;
            if (!id) return;
            const name = p.displayName || p.name || `Guest ${String(id).slice(0, 6)}`;
            participants.set(id, { id, name, isMuted: false, handRaised: false });
          });
          currentConcurrent = participants.size;
          peakConcurrent = Math.max(peakConcurrent, currentConcurrent);
          updateParticipantsPanel();
          updatePeakConcurrent();
        } catch {}
      });

      listen(api, "videoConferenceLeft", () => {
        inConference = false;
        setConferenceControlsEnabled(false);
        syncScreenShareButton(false);
        if (statePillEl) {
          statePillEl.textContent = "Preview";
          statePillEl.classList.remove("is-live");
        }
      });

      listen(api, "readyToClose", () => {
        if (loading) loading.hidden = true;
      });

      listen(api, "screenSharingStatusChanged", (ev) => {
        syncScreenShareButton(ev && ev.on === true);
      });

      listen(api, "participantJoined", (p) => {
        const id = p.id || p.participantId;
        if (!id) return;
        const name = p.displayName || p.name || `Guest ${String(id).slice(0, 6)}`;
        participants.set(id, { id, name, isMuted: false, handRaised: false });
        if (participants.size > peakConcurrent) {
          peakConcurrent = participants.size;
          updatePeakConcurrent();
        }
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
        const isMuted = p.muted === true;
        if (participants.has(id)) {
          participants.get(id).isMuted = isMuted;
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
    } catch (error) {
      console.error("Jitsi Meet External API failed:", error);
      document.body.classList.remove("room-mode");
      note("Could not connect to the room.", { href: "/instructor/dashboard/", label: "Back to the dashboard" });
    }
  }

  window.addEventListener("beforeunload", (event) => {
    if (inConference && !sessionEnded) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  copyLinkBtn?.addEventListener("click", copyJoinLink);
  toggleSidebarBtn?.addEventListener("click", () => {
    setSidebarOpen(participantsPanel ? participantsPanel.hidden : false);
  });
  closeSidebarBtn?.addEventListener("click", () => setSidebarOpen(false));
  lowerAllHandsBtn?.addEventListener("click", () => {
    Array.from(participants.values()).forEach((p) => {
      if (p.handRaised) {
        api?.executeCommand("lowerHand", p.id);
        p.handRaised = false;
      }
    });
    updateHandRaisePanel();
  });
  lockForm?.addEventListener("submit", applyRoomLock);
  lockCancelBtn?.addEventListener("click", () => { if (lockBar) lockBar.hidden = true; });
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
