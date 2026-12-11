// JAAS / Jitsi Meet viewer JS for Online Classroom page.
// Fetches class status, shows/hides Join button, mints JWT for viewer access.
(() => {
  const joinBtn = document.querySelector("#join-live-btn");
  const statusBanner = document.querySelector("#class-status-banner");
  const statusText = document.querySelector("#class-status-text");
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

  async function getToken(email, name, purpose) {
    try {
      const res = await fetch("/api/jaas/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name, purpose }),
      });
      const data = await res.json().catch(() => ({}));
      return data.ok && data.token ? data.token : null;
    } catch {
      return null;
    }
  }

  function getStoredEmail() {
    try { return localStorage.getItem("ocatech_classroom_email") || ""; } catch { return ""; }
  }
  function getStoredName() {
    try { return localStorage.getItem("ocatech_classroom_name") || ""; } catch { return ""; }
  }
  function getStoredPurpose() {
    try { return localStorage.getItem("ocatech_classroom_purpose") || "seminar"; } catch { return "seminar"; }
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
    return "scheduled";
  }

  function updateStatusUI(status) {
    if (statusText) {
      const messages = {
        scheduled: "Class is scheduled. Join when it goes live.",
        live: "Class is live — Join now!",
        ended: "Class has ended.",
      };
      statusText.textContent = messages[status] || messages.scheduled;
    }
    if (joinBtn) {
      joinBtn.disabled = status !== "live";
      joinBtn.textContent = status === "live" ? "Join Class" : "Class not started";
    }
    if (statusBanner) {
      statusBanner.classList.remove("status-scheduled", "status-live", "status-ended");
      statusBanner.classList.add("status-" + status);
    }
  }

  async function joinMeeting() {
    const email = getStoredEmail();
    const name = getStoredName();
    const purpose = getStoredPurpose();

    if (!email) {
      alert("Please register for a class first so we can verify your email.");
      return;
    }

    joinBtn.disabled = true;
    joinBtn.textContent = "Fetching token...";

    try {
      const token = await getToken(email, name, purpose);
      if (token) {
        const url = `${meetUrl}?token=${encodeURIComponent(token)}`;
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        joinBtn.textContent = "Join Class";
        alert("Could not get meeting access. Please register and verify your email first.");
      }
    } catch {
      joinBtn.textContent = "Join Class";
      alert("Could not connect. Please try again.");
    } finally {
      joinBtn.disabled = false;
    }
  }

  if (joinBtn) {
    joinBtn.addEventListener("click", joinMeeting);
  }

  // Initial load
  fetchStatus();

  // Check URL params for verified email (redirect from /api/verify-email)
  const params = new URLSearchParams(location.search);
  const isVerified = params.get("verified") === "1";
  const urlEmail = params.get("email") || "";
  const urlName = params.get("name") || "";

  if (isVerified && urlEmail) {
    // Store verified email in localStorage so join button works immediately
    try {
      localStorage.setItem("ocatech_classroom_email", urlEmail);
      localStorage.setItem("ocatech_classroom_name", urlName || "");
      localStorage.setItem("ocatech_classroom_purpose", "seminar");
    } catch {}

    // Hide registration form, show join button enabled
    const registerForm = document.querySelector("#seminar-register-form");
    const registerSection = document.querySelector(".register-section");
    const registerWrap = document.querySelector(".register-wrap");

    if (registerForm) registerForm.style.display = "none";
    if (registerWrap) registerWrap.style.display = "none";
    if (registerSection) registerSection.style.display = "none";

    // Show verified message
    const msg = document.createElement("p");
    msg.className = "text-muted";
    msg.innerHTML = "<strong>✓ Email verified.</strong> You're ready to join the live class when it starts.";
    const registerWrapParent = registerWrap ? registerWrap.parentNode : null;
    if (registerWrapParent) registerWrapParent.insertBefore(msg, registerWrap.nextSibling);

    // Enable join button immediately
    if (joinBtn) {
      joinBtn.disabled = false;
      joinBtn.textContent = "Join Class";
    }
  }
})();