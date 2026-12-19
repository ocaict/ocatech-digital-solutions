// Private webinar join page.
// Reads the personal token from ?t= (or remembers it for this tab), removes it
// from the address bar, asks the server whether the session is live, and opens
// the 8x8 room. While the room is closed it polls the public status and opens on
// its own when the host starts.
(() => {
  const root = document.querySelector("[data-webinar-join]");
  if (!root) return;

  const copy = root.dataset;
  const STORAGE_KEY = "ocatechWebinarToken";
  const params = new URLSearchParams(location.search);
  const fromUrl = String(params.get("t") || "").trim();

  let token = fromUrl;
  if (fromUrl) {
    // Survive a reload (phone app switch, low memory) without asking for the email again.
    try { sessionStorage.setItem(STORAGE_KEY, fromUrl); } catch {}
    try { history.replaceState(null, "", location.pathname); } catch {}
  } else {
    try { token = String(sessionStorage.getItem(STORAGE_KEY) || ""); } catch {}
  }

  const titleEl = document.querySelector("#join-title");
  const textEl = document.querySelector("#join-text");
  const loadingEl = document.querySelector("#join-loading");
  const frameWrap = document.querySelector("#join-frame");
  const noticeEl = document.querySelector("#join-notice");
  const nameEl = document.querySelector("#join-name");
  const sessionEl = document.querySelector("#join-session");
  const sessionTitleEl = document.querySelector("#join-session-title");
  const container = document.querySelector("#jaas-container");
  const retryEl = document.querySelector("#join-retry");
  const payEl = document.querySelector("#join-pay");
  const registerEl = document.querySelector("#join-register");
  const resendPanel = document.querySelector("#join-resend");
  const resendForm = document.querySelector("#join-resend-form");
  const otpForm = document.querySelector("#join-otp-form");
  const otpCodeInput = document.querySelector("#join-otp-code");
  const otpSubmitEl = document.querySelector("#join-otp-submit");
  const resendMsg = document.querySelector("#join-resend-msg");
  const roomTitleEl = document.querySelector("#join-room-title");
  const leaveEl = document.querySelector("#join-leave");
  const resendSubmitEl = document.querySelector("#join-resend-submit");
  const resendSubmitLabel = resendSubmitEl ? resendSubmitEl.textContent : "Get verification code";
  const otpSubmitLabel = otpSubmitEl ? otpSubmitEl.textContent : "Verify & enter room";
  let pendingEmail = "";

  function listen(target, event, handler) {
    if (!target) return;
    if (typeof target.addEventListener === "function") target.addEventListener(event, handler);
    else if (typeof target.on === "function") target.on(event, handler);
  }

  let opening = false;
  let inRoom = false;
  let pollTimer = null;
  let api = null;

  function show(title, text, state) {
    if (loadingEl) loadingEl.hidden = true;
    if (titleEl) titleEl.textContent = title;
    if (textEl) textEl.textContent = text;
    if (payEl) payEl.hidden = true;
    if (registerEl) registerEl.hidden = true;
    root.dataset.state = state || "info";
  }

  function showRetry(state) {
    if (!retryEl) return;
    retryEl.hidden = state === "live";
  }

  function showSession(title) {
    if (!sessionEl) return;
    const value = String(title || "").trim();
    if (sessionTitleEl) sessionTitleEl.textContent = value;
    sessionEl.hidden = !value;
  }

  function showResend(show) {
    if (resendPanel) resendPanel.hidden = !show;
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function startPolling(ms) {
    stopPolling();
    pollTimer = setInterval(checkStatus, ms);
  }

  function enterRoomMode() {
    document.body.classList.add("room-mode");
  }

  function exitRoomMode() {
    document.body.classList.remove("room-mode");
  }

  function closeRoom() {
    stopPolling();
    inRoom = false;
    try { api?.dispose?.(); } catch {}
    api = null;
    exitRoomMode();
    if (frameWrap) frameWrap.hidden = true;
    if (noticeEl) noticeEl.hidden = true;
  }

  function endViewing(reason) {
    closeRoom();
    showSession("");
    if (reason === "ended") {
      show(copy.endedTitle || "This webinar has ended", copy.endedText || "", "ended");
      showRetry("ended");
      return;
    }
    show(copy.leftTitle || "You left the room", copy.leftText || "", "info");
    showRetry("info");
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

  async function checkStatus() {
    try {
      const res = await fetch("/api/webinar/status", { credentials: "same-origin", headers: { Accept: "application/json" } });
      const data = await res.json().catch(() => ({}));
      if (!data.ok) return;
      if (data.status === "live" && !inRoom && !opening) {
        stopPolling();
        open();
      } else if (data.status === "ended" && inRoom) {
        endViewing("ended");
      }
    } catch {
      // A failed poll changes nothing; the next one tries again.
    }
  }

  async function open() {
    if (opening || inRoom) return;
    opening = true;
    if (retryEl) retryEl.disabled = true;
    if (loadingEl) loadingEl.hidden = false;
    if (titleEl) titleEl.textContent = copy.loading || "Opening your seat…";
    if (textEl) textEl.textContent = "";
    showResend(false);
    try {
      const res = await fetch("/api/webinar/join", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 400) {
        show(copy.invalidTitle || "Verify your email to enter", copy.invalidText || "", "error");
        if (retryEl) retryEl.hidden = true;
        showResend(true);
        return;
      }

      if (res.status === 403 && data.status === "not_booked") {
        show(copy.notBookedTitle || "Register for this webinar first", data.message || copy.notBookedText || "", "notbooked");
        if (retryEl) retryEl.hidden = true;
        if (registerEl) registerEl.hidden = false;
        return;
      }

      if (res.status === 403 && data.status === "payment_required") {
        const price = String(data.priceDisplay || "");
        const message = String(copy.paymentText || "Go to the webinar page to pay.").replace("{price}", () => price);
        show(copy.paymentTitle || "Payment needed", message, "payment");
        if (retryEl) retryEl.hidden = true;
        if (payEl) payEl.hidden = false;
        return;
      }

      if (!res.ok || !data.ok) {
        show(copy.unavailableTitle || "The room is unavailable", data.message || copy.unavailableText || "", "error");
        showRetry("error");
        return;
      }

      showSession(data.title);

      if (data.status === "live" && data.token) {
        if (nameEl) nameEl.textContent = data.name || "";
        show(copy.liveTitle || "You are in", copy.liveText || "", "live");
        showRetry("live");
        if (noticeEl) noticeEl.hidden = false;
        if (frameWrap) frameWrap.hidden = false;
        if (roomTitleEl) roomTitleEl.textContent = data.title || copy.sessionFallback || "OCATECH live webinar";
        enterRoomMode();
        if (!container) return;

        const appId = document.querySelector('meta[name="jaas-appid"]')?.getAttribute("content") || "";
        const API = await waitForApi();

        api = new API(data.domain, {
          roomName: `${appId}/${data.room}`,
          parentNode: container,
          width: "100%",
          height: "100%",
          jwt: data.token,
          configOverwrite: {
            prejoinPageEnabled: false,
            startWithAudioMuted: true,
            startWithVideoMuted: true,
            disableDeepLinking: true,
          },
          interfaceConfigOverwrite: {
            SHOW_JITSI_WATERMARK: false,
            DEFAULT_BACKGROUND: "#071125",
            TOGGLE_SCREEN_SHARING: false,
          },
        });

        inRoom = true;
        listen(api, "readyToClose", () => endViewing("left"));
        // The host may end the class while people are already inside.
        startPolling(10000);
        return;
      }

      if (data.status === "ended") {
        show(copy.endedTitle || "This webinar has ended", copy.endedText || "", "ended");
        showRetry("ended");
        return;
      }

      // No session exists yet: do not poll forever. Wait for the next scheduled class.
      if (!data.hasScheduledSession) {
        show(copy.noSessionTitle || "No webinar is scheduled right now", copy.noSessionText || "", "info");
        if (retryEl) retryEl.hidden = true;
        return;
      }

      // Scheduled but not live yet: wait here and open when the host starts.
      show(copy.scheduledTitle || "The webinar has not started yet", copy.scheduledText || "", "scheduled");
      showRetry("scheduled");
      startPolling(20000);
    } catch {
      show(copy.unavailableTitle || "The room is unavailable", copy.unavailableText || "", "error");
      showRetry("error");
    } finally {
      opening = false;
      if (retryEl) retryEl.disabled = false;
    }
  }

  retryEl?.addEventListener("click", open);

  leaveEl?.addEventListener("click", () => {
    closeRoom();
    window.location.href = "/webinar/";
  });

  const fullscreenEl = document.querySelector("#join-fullscreen");
  let isFullscreen = false;

  function toggleFullscreen() {
    isFullscreen = !isFullscreen;
    if (isFullscreen) {
      if (container) {
        container.requestFullscreen?.();
      }
      if (fullscreenEl) fullscreenEl.textContent = "Exit fullscreen";
    } else {
      if (document.fullscreenElement) {
        document.exitFullscreen?.();
      }
      if (fullscreenEl) fullscreenEl.textContent = "Fullscreen";
    }
  }

  if (fullscreenEl) fullscreenEl.addEventListener("click", toggleFullscreen);

  if (resendForm) {
    resendForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const email = String(resendForm.elements.email?.value || "").trim();
      const website = String(resendForm.elements.website?.value || "");
      if (resendMsg) resendMsg.classList.add("hidden");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        if (resendMsg) {
          resendMsg.textContent = "Please enter a valid email address.";
          resendMsg.className = "alert-box alert-error";
          resendMsg.classList.remove("hidden");
        }
        resendForm.elements.email?.focus();
        return;
      }

      if (resendSubmitEl) {
        resendSubmitEl.disabled = true;
        resendSubmitEl.textContent = "Sending…";
      }
      try {
        const res = await fetch("/api/webinar/register", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ email, website }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          pendingEmail = email;
          resendForm.hidden = true;
          if (otpForm) otpForm.hidden = false;
          show(
            copy.resendTitle || "Enter your 6-digit code",
            String(copy.resendDone || "").replace("{email}", () => email),
            "info",
          );
          otpCodeInput?.focus();
          return;
        }
        if (resendMsg) {
          resendMsg.textContent = data.message || "Could not send code. Please try again.";
          resendMsg.className = "alert-box alert-error";
          resendMsg.classList.remove("hidden");
        }
      } catch {
        if (resendMsg) {
          resendMsg.textContent = "Could not connect. Please try again.";
          resendMsg.className = "alert-box alert-error";
          resendMsg.classList.remove("hidden");
        }
      } finally {
        if (resendSubmitEl) {
          resendSubmitEl.disabled = false;
          resendSubmitEl.textContent = resendSubmitLabel;
        }
      }
    });
  }

  if (otpForm) {
    otpForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const code = String(otpCodeInput?.value || "").replace(/\D/g, "");
      if (resendMsg) resendMsg.classList.add("hidden");
      if (code.length !== 6) {
        if (resendMsg) {
          resendMsg.textContent = "Enter the 6-digit code from your email.";
          resendMsg.className = "alert-box alert-error";
          resendMsg.classList.remove("hidden");
        }
        otpCodeInput?.focus();
        return;
      }
      if (otpSubmitEl) {
        otpSubmitEl.disabled = true;
        otpSubmitEl.textContent = "Verifying…";
      }
      try {
        const res = await fetch("/api/webinar/verify-code", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ email: pendingEmail, code }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          token = "";
          try { sessionStorage.removeItem(STORAGE_KEY); } catch {}
          open();
          return;
        }
        if (resendMsg) {
          resendMsg.textContent = data.message || "Could not verify that code.";
          resendMsg.className = "alert-box alert-error";
          resendMsg.classList.remove("hidden");
        }
      } catch {
        if (resendMsg) {
          resendMsg.textContent = "Could not connect. Please try again.";
          resendMsg.className = "alert-box alert-error";
          resendMsg.classList.remove("hidden");
        }
      } finally {
        if (otpSubmitEl) {
          otpSubmitEl.disabled = false;
          otpSubmitEl.textContent = otpSubmitLabel;
        }
      }
    });
  }

  open();
})();
