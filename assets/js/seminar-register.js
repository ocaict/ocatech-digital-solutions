// Seminar / tutorial registration form for the Online Classroom page.
// Submits name + email to /api/{purpose}/register, then (when JAAS is enabled)
// mints a JAAS JWT and updates the live classroom iframe + join buttons.

(() => {
  const form = document.querySelector("#seminar-register-form");
  const msg = document.querySelector("#register-msg");
  const submitBtn = document.querySelector("#reg-submit-btn");
  const iframe = document.querySelector(".jitsi-iframe");
  const startBtn = document.querySelector("#start-meeting-btn");
  const joinBtn = document.querySelector("#join-live-btn");
  const jaasEnabled = document.querySelector('meta[name="jaas-enabled"]')?.getAttribute("content") === "true";
  const jaasDomain = document.querySelector('meta[name="jaas-domain"]')?.getAttribute("content") || "";
  const jaasRoom = document.querySelector('meta[name="jaas-room"]')?.getAttribute("content") || "ocatech-digital";

  if (!form || !msg || !submitBtn) return;

  function show(msgText, type) {
    msg.textContent = msgText;
    msg.className = "alert-box " + (type === "error" ? "alert-error" : "alert-success");
    msg.classList.remove("hidden");
  }

  function buildJaasUrl(token) {
    return `https://${jaasDomain}/#/conference/${jaasRoom}?jwt=${encodeURIComponent(token)}`;
  }

  function updateLiveClassroom(token) {
    const url = token ? buildJaasUrl(token) : `https://${jaasDomain}/#/conference/${jaasRoom}`;
    if (iframe) iframe.src = url;
    if (startBtn) startBtn.href = url;
    if (joinBtn) joinBtn.href = url;
  }

  // If JAAS is enabled but no token yet, load the room without JWT (may show lobby).
  if (jaasEnabled && jaasDomain) {
    updateLiveClassroom(null);
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    msg.classList.add("hidden");
    submitBtn.disabled = true;
    submitBtn.textContent = "Sending...";

    const name = form.elements.name.value.trim();
    const email = form.elements.email.value.trim();
    const purpose = form.elements.purpose.value;

    try {
      const res = await fetch(`/api/${purpose}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        show(data.message || "Registration received.", "success");
        form.reset();

        // When JAAS is enabled, mint a token for the verified user.
        if (jaasEnabled && jaasDomain) {
          try {
            const tokenRes = await fetch("/api/jaas/token", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email, name, purpose }),
            });
            const tokenData = await tokenRes.json().catch(() => ({}));
            if (tokenRes.ok && tokenData.ok && tokenData.token) {
              updateLiveClassroom(tokenData.token);
              show((data.message || "Registration received.") + " Your classroom link is ready.", "success");
            } else {
              show((data.message || "Registration received.") + " Classroom token not available; use the join button.", "info");
            }
          } catch {
            show((data.message || "Registration received.") + " Classroom token could not be minted.", "info");
          }
        }
      } else {
        show(data.message || "Registration failed. Please try again.", "error");
      }
    } catch {
      show("Could not connect. Please try again.", "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Register \u2192";
    }
  });
})();
