// Private webinar join page.
// Reads the personal token from ?t=, removes it from the address bar, asks the
// server whether the session is live, and only then opens the Jitsi room.
(() => {
  const root = document.querySelector("[data-webinar-join]");
  if (!root) return;

  const copy = root.dataset;
  const params = new URLSearchParams(location.search);
  const token = String(params.get("t") || "").trim();

  if (token) {
    try {
      history.replaceState(null, "", location.pathname);
    } catch {}
  }

  const titleEl = document.querySelector("#join-title");
  const textEl = document.querySelector("#join-text");
  const loadingEl = document.querySelector("#join-loading");
  const frameWrap = document.querySelector("#join-frame");
  const noticeEl = document.querySelector("#join-notice");
  const nameEl = document.querySelector("#join-name");
  const container = document.querySelector("#jaas-container");
  const retryEl = document.querySelector("#join-retry");

  let opening = false;

  function show(title, text, state) {
    if (loadingEl) loadingEl.hidden = true;
    if (titleEl) titleEl.textContent = title;
    if (textEl) textEl.textContent = text;
    root.dataset.state = state || "info";
  }

  function showRetry(state) {
    if (!retryEl) return;
    retryEl.hidden = state === "live";
  }

  if (!token) {
    show(copy.invalidTitle || "This link is not valid", copy.invalidText || "", "error");
    showRetry("error");
    return;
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

  async function open() {
    if (opening) return;
    opening = true;
    if (retryEl) retryEl.disabled = true;
    if (loadingEl) loadingEl.hidden = false;
    if (titleEl) titleEl.textContent = copy.loading || "Opening your seat…";
    if (textEl) textEl.textContent = "";
    if (frameWrap) frameWrap.hidden = true;
    try {
      const res = await fetch("/api/webinar/join", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok) {
        show(copy.unavailableTitle || "The room is unavailable", data.message || copy.unavailableText || "", "error");
        showRetry("error");
        return;
      }

      if (data.status === "live" && data.token) {
        if (nameEl) nameEl.textContent = data.name || "";
        show(copy.liveTitle || "You are in", copy.liveText || "", "live");
        showRetry("live");
        if (noticeEl) noticeEl.hidden = false;
        if (frameWrap) frameWrap.hidden = false;
        if (!container) return;

        const appId = document.querySelector('meta[name="jaas-appid"]')?.getAttribute("content") || "";
        const API = await waitForApi();

        new API(data.domain, {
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
          },
        });
        return;
      }

      if (data.status === "ended") {
        show(copy.endedTitle || "This webinar has ended", copy.endedText || "", "ended");
        showRetry("ended");
        return;
      }

      show(copy.scheduledTitle || "The webinar has not started yet", copy.scheduledText || "", "scheduled");
      showRetry("scheduled");
    } catch {
      show(copy.unavailableTitle || "The room is unavailable", copy.unavailableText || "", "error");
      showRetry("error");
    } finally {
      opening = false;
      if (retryEl) retryEl.disabled = false;
    }
  }

  retryEl?.addEventListener("click", open);

  open();
})();
