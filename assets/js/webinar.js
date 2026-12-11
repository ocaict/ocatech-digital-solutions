// Public webinar page: live status, announcement, and email registration.
// All public content is in the HTML; this only enhances it.
(() => {
  const root = document.querySelector("[data-webinar]");
  if (!root) return;

  const badge = document.querySelector("#webinar-status");
  const statusText = document.querySelector("#webinar-status-text");
  const form = document.querySelector("#webinar-register-form");
  const msg = document.querySelector("#webinar-msg");
  const submit = document.querySelector("#webinar-submit");

  const labels = { scheduled: "Not started", live: "Live now", ended: "Ended" };

  function setStatus(status, configured = true) {
    const key = status === "live" || status === "ended" ? status : "scheduled";
    if (badge) {
      badge.textContent = labels[key];
      badge.className = `status-pill status-${key}`;
    }
    if (statusText) {
      const message = !configured && key === "scheduled"
        ? root.dataset.unconfigured
        : root.dataset[key];
      if (message) statusText.textContent = message;
    }
  }

  async function fetchStatus() {
    try {
      const res = await fetch("/api/webinar/status", { headers: { Accept: "application/json" } });
      const data = await res.json().catch(() => ({}));
      if (data.ok) setStatus(data.status, data.configured !== false);
    } catch {
      // Keep the server-rendered notice if the request fails.
    }
  }

  function showMessage(text, type) {
    if (!msg) return;
    msg.textContent = text;
    msg.className = `alert-box ${type === "error" ? "alert-error" : "alert-success"}`;
    msg.classList.remove("hidden");
  }

  if (form) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (msg) msg.classList.add("hidden");

      const name = String(form.elements.name?.value || "").trim();
      const email = String(form.elements.email?.value || "").trim();

      if (name.length < 2) {
        showMessage("Please enter your name.", "error");
        form.elements.name?.focus();
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showMessage("Please enter a valid email address.", "error");
        form.elements.email?.focus();
        return;
      }

      if (submit) {
        submit.disabled = true;
        submit.textContent = "Sending…";
      }

      try {
        const res = await fetch("/api/webinar/register", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ name, email }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          showMessage(data.message || "Check your inbox. Your join link is on the way.", "success");
          form.elements.email.value = "";
        } else {
          showMessage(data.message || "Registration failed. Please try again.", "error");
        }
      } catch {
        showMessage("Could not connect. Please try again.", "error");
      } finally {
        if (submit) {
          submit.disabled = false;
          submit.textContent = root.dataset.submit || "Email my join link";
        }
      }
    });
  }

  fetchStatus();
  setInterval(fetchStatus, 60000);
})();
