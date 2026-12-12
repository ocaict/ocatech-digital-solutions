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
  const sentPanel = document.querySelector("#webinar-sent");
  const sentText = document.querySelector("#webinar-sent-text");
  const sentMsg = document.querySelector("#webinar-sent-msg");
  const resendBtn = document.querySelector("#webinar-resend");
  const changeBtn = document.querySelector("#webinar-change");

  const labels = { scheduled: "Not started", live: "Live now", ended: "Ended" };
  const calendarBlock = document.querySelector("#webinar-calendar");
  const calendarWhen = document.querySelector("#webinar-calendar-when");
  const calendarIcs = document.querySelector("#webinar-calendar-ics");
  const calendarGoogle = document.querySelector("#webinar-calendar-google");
  let lastEntry = { name: "", email: "" };
  let sending = false;

  function parseWhen(value) {
    if (!value) return null;
    const iso = String(value).includes("T") ? value : `${String(value).replace(" ", "T")}Z`;
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function formatWhen(date) {
    return date.toLocaleString(undefined, {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  // Google Calendar wants UTC stamps: 20261220T170000Z
  function calendarStamp(date) {
    return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  }

  function showCalendar(startValue, endValue, title) {
    const start = parseWhen(startValue);
    if (!start || !calendarBlock) {
      if (calendarBlock) calendarBlock.hidden = true;
      return;
    }
    const end = parseWhen(endValue) || new Date(start.getTime() + 90 * 60 * 1000);
    const when = formatWhen(start);
    const label = (root.dataset.calendarLabel || "Next session: {when}").replace("{when}", () => when);
    if (calendarWhen) calendarWhen.textContent = label;
    if (calendarIcs) {
      calendarIcs.href = "/api/webinar/calendar.ics";
      calendarIcs.setAttribute("download", "ocatech-webinar.ics");
    }
    if (calendarGoogle) {
      const params = new URLSearchParams({
        action: "TEMPLATE",
        text: title || "OCATECH live webinar",
        dates: `${calendarStamp(start)}/${calendarStamp(end)}`,
        details: `Register at ${location.origin}/webinar/ and open the personal join link we email you.`,
        location: "Online",
      });
      calendarGoogle.href = `https://calendar.google.com/calendar/render?${params.toString()}`;
    }
    calendarBlock.hidden = false;
  }

  function setStatus(data) {
    const status = data.status;
    const configured = data.configured !== false;
    const title = String(data.title || "");
    const key = status === "live" || status === "ended" ? status : "scheduled";
    if (badge) {
      badge.textContent = labels[key];
      badge.className = `status-pill status-${key}`;
    }
    if (statusText) {
      let message = !configured && key === "scheduled"
        ? root.dataset.unconfigured
        : root.dataset[key];
      if (key === "live" && title && root.dataset.liveWithTitle) {
        message = root.dataset.liveWithTitle.replace("{title}", () => title);
      }
      if (message) statusText.textContent = message;
    }
    if (calendarBlock) calendarBlock.hidden = true;
    if (key === "scheduled") {
      showCalendar(data.scheduledAt, data.scheduledEndAt, title);
    }
  }

  async function fetchStatus() {
    try {
      const res = await fetch("/api/webinar/status", { headers: { Accept: "application/json" } });
      const data = await res.json().catch(() => ({}));
      if (data.ok) setStatus(data);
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

  function showSentMessage(text, type) {
    if (!sentMsg) return;
    sentMsg.textContent = text;
    sentMsg.className = `alert-box ${type === "error" ? "alert-error" : "alert-success"}`;
    sentMsg.classList.remove("hidden");
  }

  function fill(template, email) {
    return String(template || "").replace("{email}", () => email);
  }

  async function sendLink(entry) {
    const res = await fetch("/api/webinar/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ name: entry.name, email: entry.email }),
    });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  }

  function showSent(email, again = false) {
    if (form) form.hidden = true;
    if (!sentPanel) return;
    sentPanel.hidden = false;
    if (sentText) sentText.textContent = fill(again ? root.dataset.sentAgain : root.dataset.sent, email);
    if (sentMsg) sentMsg.classList.add("hidden");
    if (resendBtn) {
      resendBtn.disabled = false;
      resendBtn.textContent = root.dataset.resend || "Send it again";
    }
    resendBtn?.focus();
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
        const { res, data } = await sendLink({ name, email });
        if (res.ok && data.ok) {
          lastEntry = { name, email };
          showSent(email);
          return;
        }
        showMessage(data.message || "Registration failed. Please try again.", "error");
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

  resendBtn?.addEventListener("click", async () => {
    if (sending || !lastEntry.email) return;
    sending = true;
    resendBtn.disabled = true;
    resendBtn.textContent = "Sending…";
    try {
      const { res, data } = await sendLink(lastEntry);
      if (res.ok && data.ok) {
        showSent(lastEntry.email, true);
      } else {
        showSentMessage(data.message || "Could not send the link. Please try again.", "error");
      }
    } catch {
      showSentMessage("Could not connect. Please try again.", "error");
    } finally {
      sending = false;
      if (resendBtn) {
        resendBtn.disabled = false;
        resendBtn.textContent = root.dataset.resend || "Send it again";
      }
    }
  });

  changeBtn?.addEventListener("click", () => {
    if (sentPanel) sentPanel.hidden = true;
    if (!form) return;
    form.hidden = false;
    const emailField = form.elements.email;
    if (emailField) {
      emailField.value = lastEntry.email || emailField.value;
      emailField.focus();
      emailField.select?.();
    }
  });

  fetchStatus();
  setInterval(fetchStatus, 60000);
})();
