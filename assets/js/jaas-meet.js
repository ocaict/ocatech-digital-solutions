// JAAS / Jitsi Meet External API initialization for Online Classroom.
// Reads configuration from <meta> tags injected by the build.
(() => {
  const container = document.querySelector('#jaas-container');
  const startBtn = document.querySelector('#start-meeting-btn');
  const joinBtn = document.querySelector('#join-live-btn');
  const loading = document.querySelector('#jaas-loading');
  const jaasEnabled = document.querySelector('meta[name="jaas-enabled"]')?.getAttribute("content") === "true";

  if (!jaasEnabled) return;

  const domainEl = document.querySelector('meta[name="jaas-domain"]');
  const appIdEl = document.querySelector('meta[name="jaas-appid"]');
  const roomEl = document.querySelector('meta[name="jaas-room"]');

  const domain = domainEl?.getAttribute("content") || "";
  const appId = appIdEl?.getAttribute("content") || "";
  const room = roomEl?.getAttribute("content") || "mymeeting";
  const roomName = `${appId}/${room}`;
  const meetUrl = "/meet/";

  let api = null;

  async function getToken() {
    try {
      const res = await fetch("/api/jaas/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "", name: "", purpose: "seminar" }),
      });
      const data = await res.json().catch(() => ({}));
      return data.ok && data.token ? data.token : null;
    } catch {
      return null;
    }
  }

  function startMeeting() {
    if (api) return;
    if (loading) loading.style.display = "";
    startBtn.disabled = true;
    startBtn.textContent = "Starting meeting...";

    getToken().then((token) => {
      try {
        if (typeof JitsiMeetExternalAPI === "undefined") {
          throw new Error("Jitsi Meet External API not loaded");
        }
        api = new JitsiMeetExternalAPI(domain, {
          roomName: roomName,
          parentNode: container,
          width: "100%",
          height: "100%",
          ...(token ? { jwt: token } : {}),
        });
        startBtn.textContent = "Meeting in progress";
      } catch (err) {
        console.error("Jitsi Meet External API failed:", err);
        startBtn.disabled = false;
        startBtn.textContent = "Start meeting";
      } finally {
        if (loading) loading.style.display = "none";
      }
    });
  }

  function joinMeeting() {
    joinBtn.disabled = true;
    joinBtn.textContent = "Opening...";

    getToken().then((token) => {
      const url = token
        ? `${meetUrl}?token=${encodeURIComponent(token)}`
        : meetUrl;
      window.open(url, "_blank", "noopener,noreferrer");
      joinBtn.disabled = false;
      joinBtn.textContent = "Join class";
    }).catch(() => {
      joinBtn.disabled = false;
      joinBtn.textContent = "Join class";
    });
  }

  if (startBtn) {
    startBtn.addEventListener("click", startMeeting);
  }

  if (joinBtn) {
    joinBtn.addEventListener("click", joinMeeting);
  }
})();
