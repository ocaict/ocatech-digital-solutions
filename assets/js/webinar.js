// Public webinar page: live status, email verification via 6-digit code,
// and instant room entry once verified on thisbrowser.
(() => {
  const root = document.querySelector("[data-webinar]");
  if (!root) return;

  // --- Paid webinar state ---
  let webinarIsPaid = false;
  let webinarPriceCents = 0;
  let webinarPriceDisplay = "₦0";

  // --- Paid webinar UI elements ---
  const paidNotice = document.querySelector("#webinar-paid-notice");
  const priceAmountEl = document.querySelector("#webinar-price-amount");
  const payNowBtn = document.querySelector("#webinar-pay-now-btn");

  // --- Show paid webinar notice ---
  // The paid notice HTML is injected dynamically if not present in the server-rendered HTML
  function injectPaidNotice() {
    const registerSection = document.querySelector("#register");
    if (!registerSection) return;

    // Check if paid notice already exists
    let paidNotice = document.querySelector("#webinar-paid-notice");
    if (paidNotice) return; // Already injected

    // Create paid notice HTML
    const noticeHtml = `
      <div id="webinar-paid-notice" class="paid-webinar-notice">
        <p>This is a paid webinar. Price: <span id="webinar-price-amount">₦0</span></p>
        <button type="button" id="webinar-pay-now-btn" class="button button-small button-full pay-now-btn">Pay &amp; Register</button>
      </div>
    `;

    // Insert after the heading, before the form
    const heading = registerSection.querySelector("h2.section-heading");
    if (heading) {
      heading.insertAdjacentHTML("afterend", noticeHtml);
    } else {
      // Fallback: inject before the form
      const form = registerSection.querySelector("form");
      if (form) {
        form.before(noticeHtml);
      }
    }
  }

  async function loadWebinarType() {
    try {
      injectPaidNotice(); // Ensure paid notice HTML exists before fetching

      const res = await fetch("/api/webinar/session", { credentials: "same-origin", headers: { Accept: "application/json" } });
      const data = await res.json().catch(() => ({}));
      if (data.ok && data.session) {
        webinarIsPaid = data.session.is_paid === true;
        webinarPriceCents = data.session.price_cents || 0;
        webinarPriceDisplay = webinarPriceCents > 0 ? `${(webinarPriceCents / 100).toLocaleString()}` : "₦0";
        const priceAmountEl = document.querySelector("#webinar-price-amount");
        const payNowBtn = document.querySelector("#webinar-pay-now-btn");
        if (priceAmountEl) priceAmountEl.textContent = webinarPriceDisplay;
        if (paidNotice) paidNotice.classList.toggle("hidden", !webinarIsPaid);
        if (payNowBtn) {
          payNowBtn.dataset.price = webinarPriceDisplay;
          payNowBtn.onclick = handlePayNow;
        }
      }
    } catch {
      // If the fetch fails, assume free webinar (hide paid notice)
    }
  }

  // --- Handle "Pay & Register" button ---
  async function handlePayNow() {
    if (payNowBtn.disabled) return;
    payNowBtn.disabled = true;
    payNowBtn.textContent = "Processing payment…";
    try {
      // For MVP, just mark the registrant as paid via host action.
      // In a full implementation, this would redirect to a payment gateway.
    } catch {
      showMessage("Could not process payment. Please try again.", "error");
    } finally {
      payNowBtn.disabled = false;
      payNowBtn.textContent = "Pay & Register";
    }
  }

  // --- Show paid webinar notice ---
  loadWebinarType();

  const badge = document.querySelector("#webinar-status");
  const statusText = document.querySelector("#webinar-status-text");
  const spotsEl = document.querySelector("#webinar-spots");
  const calendarBlock = document.querySelector("#webinar-calendar");
  const calendarWhen = document.querySelector("#webinar-calendar-when");
  const calendarIcs = document.querySelector("#webinar-calendar-ics");
  const calendarGoogle = document.querySelector("#webinar-calendar-google");

  const form = document.querySelector("#webinar-register-form");
  const msg = document.querySelector("#webinar-msg");
  const submit = document.querySelector("#webinar-submit");

  const sentPanel = document.querySelector("#webinar-sent");
  const sentText = document.querySelector("#webinar-sent-text");
  const sentMsg = document.querySelector("#webinar-sent-msg");
  const otpForm = document.querySelector("#webinar-otp-form");
  const otpInput = document.querySelector("#webinar-otp");
  const otpSubmit = document.querySelector("#webinar-otp-submit");
  const resendBtn = document.querySelector("#webinar-resend");
  const changeBtn = document.querySelector("#webinar-change");
  const sentCalendar = document.querySelector("#webinar-sent-calendar");
  const sentIcs = document.querySelector("#webinar-sent-ics");
  const sentGoogle = document.querySelector("#webinar-sent-google");

  const readyPanel = document.querySelector("#webinar-ready");
  const readyEmailEl = document.querySelector("#webinar-ready-email");
  const readyCalendar = document.querySelector("#webinar-ready-calendar");
  const readyIcs = document.querySelector("#webinar-ready-ics");
  const readyGoogle = document.querySelector("#webinar-ready-google");
  const logoutBtn = document.querySelector("#webinar-logout");

  const labels = { scheduled: "Not started", live: "Live now", ended: "Ended" };
  let lastEntry = { email: "", reminders: false, website: "" };
  let sending = false;
  let verifying = false;
  let activePanel = "form";
  let lastSchedule = { scheduledAt: null, scheduledEndAt: null, title: "" };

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

  function calendarStamp(date) {
    return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  }

  function showCalendar(startValue, endValue, title, targetBlock = calendarBlock, targetIcs = calendarIcs, targetGoogle = calendarGoogle) {
    const start = parseWhen(startValue);
    if (!start || !targetBlock) {
      if (targetBlock) targetBlock.hidden = true;
      return;
    }
    const end = parseWhen(endValue) || new Date(start.getTime() + 90 * 60 * 1000);
    const when = formatWhen(start);
    const label = (root.dataset.calendarLabel || "Next session: {when}").replace("{when}", () => when);
    if (targetBlock === calendarBlock && calendarWhen) calendarWhen.textContent = label;
    if (targetIcs) {
      targetIcs.href = "/api/webinar/calendar.ics";
      targetIcs.setAttribute("download", "ocatech-webinar.ics");
    }
    if (targetGoogle) {
      const params = new URLSearchParams({
        action: "TEMPLATE",
        text: title || "OCATECH live webinar",
        dates: `${calendarStamp(start)}/${calendarStamp(end)}`,
        details: `Visit ${location.origin}/webinar/ when class is live to enter directly.`,
        location: "Online",
      });
      targetGoogle.href = `https://calendar.google.com/calendar/render?${params.toString()}`;
    }
    targetBlock.hidden = false;
  }

  function showPanel(panel) {
    activePanel = panel;
    if (form) form.hidden = panel !== "form";
    if (sentPanel) sentPanel.hidden = panel !== "verify";
    if (readyPanel) readyPanel.hidden = panel !== "ready";
  }

  function showReady(email, schedule = lastSchedule) {
    if (readyEmailEl) readyEmailEl.textContent = email || "";
    if (readyCalendar) {
      if (schedule?.scheduledAt) showCalendar(schedule.scheduledAt, schedule.scheduledEndAt, schedule.title, readyCalendar, readyIcs, readyGoogle);
      else readyCalendar.hidden = true;
    }
    showPanel("ready");
  }

  function setStatus(data) {
    const status = data.status;
    const configured = data.configured !== false;
    const title = String(data.title || "");
    const key = status === "live" || status === "ended" ? status : "scheduled";
    lastSchedule = {
      scheduledAt: key === "scheduled" ? (data.scheduledAt || null) : null,
      scheduledEndAt: key === "scheduled" ? (data.scheduledEndAt || null) : null,
      title,
    };
    const scheduledStart = key === "scheduled" ? parseWhen(data.scheduledAt) : null;

    if (badge) {
      badge.textContent = key === "scheduled" && scheduledStart
        ? (root.dataset.scheduledLabel || "Scheduled")
        : labels[key];
      badge.className = `status-pill status-${key}`;
    }
    if (statusText) {
      let message = !configured && key === "scheduled"
        ? root.dataset.unconfigured
        : root.dataset[key];
      if (key === "scheduled" && scheduledStart && root.dataset.scheduledWithTitle) {
        message = root.dataset.scheduledWithTitle
          .replace("{title}", () => title || "OCATECH live webinar")
          .replace("{when}", () => formatWhen(scheduledStart));
      } else if (key === "live" && title && root.dataset.liveWithTitle) {
        message = root.dataset.liveWithTitle.replace("{title}", () => title);
      }
      if (message) statusText.textContent = message;
    }
    if (spotsEl) {
      if (data.isFull) {
        spotsEl.textContent = root.dataset.fullNotice || "New registrations are full. Already registered? Enter your email below.";
        spotsEl.className = "webinar-spots webinar-spots-full";
        spotsEl.hidden = false;
      } else if (typeof data.spotsRemaining === "number" && data.maxRegistrants > 0) {
        const tmpl = data.spotsRemaining === 1
          ? (root.dataset.spotOneLeft || "1 spot left")
          : (root.dataset.spotsLeft || "{n} spots left");
        spotsEl.textContent = tmpl.replace("{n}", () => String(data.spotsRemaining));
        spotsEl.className = "webinar-spots";
        spotsEl.hidden = false;
      } else {
        spotsEl.hidden = true;
      }
    }

    if (calendarBlock) calendarBlock.hidden = true;
    if (key === "scheduled") {
      showCalendar(data.scheduledAt, data.scheduledEndAt, title);
    }

    if (data.verified && data.signedInEmail && activePanel !== "verify") {
      showReady(data.signedInEmail, lastSchedule);
    } else if (!data.verified && activePanel === "ready") {
      showPanel("form");
    }
  }

  async function fetchStatus() {
    try {
      const res = await fetch("/api/webinar/status", { credentials: "same-origin", headers: { Accept: "application/json" } });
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

  async function sendCode(entry) {
    const res = await fetch("/api/webinar/register", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        email: entry.email,
        reminders: Boolean(entry.reminders),
        website: entry.website || "",
      }),
    });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  }

  function showSent(email, again = false, data = null) {
    showPanel("verify");
    if (sentText) sentText.textContent = fill(again ? root.dataset.sentAgain : root.dataset.sent, email);
    if (sentMsg) sentMsg.classList.add("hidden");
    const schedAt = data?.scheduledAt || lastSchedule.scheduledAt;
    const schedEnd = data?.scheduledEndAt || lastSchedule.scheduledEndAt;
    const schedTitle = data?.title || lastSchedule.title;
    if (sentCalendar) {
      if (schedAt) showCalendar(schedAt, schedEnd, schedTitle, sentCalendar, sentIcs, sentGoogle);
      else sentCalendar.hidden = true;
    }
    if (resendBtn) {
      resendBtn.disabled = false;
      resendBtn.textContent = root.dataset.resend || "Send code again";
    }
    if (otpInput) {
      if (!again) otpInput.value = "";
      otpInput.focus();
    }
  }

  if (form) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (msg) msg.classList.add("hidden");

      const email = String(form.elements.email?.value || "").trim();
      const reminders = Boolean(form.elements.reminders?.checked);
      const website = String(form.elements.website?.value || "");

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
        const entry = { email, reminders, website };
        const { res, data } = await sendCode(entry);
        if (res.ok && data.ok) {
          lastEntry = entry;
          showSent(email, false, data);
          return;
        }
        showMessage(data.message || "Could not send code. Please try again.", "error");
      } catch {
        showMessage("Could not connect. Please try again.", "error");
      } finally {
        if (submit) {
          submit.disabled = false;
          submit.textContent = root.dataset.submit || "Get verification code";
        }
      }
    });
  }

  if (otpForm) {
    otpForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (verifying) return;
      if (sentMsg) sentMsg.classList.add("hidden");
      const code = String(otpInput?.value || "").replace(/\D/g, "");
      if (code.length !== 6) {
        showSentMessage("Enter the 6-digit code from your email.", "error");
        otpInput?.focus();
        return;
      }

      verifying = true;
      if (otpSubmit) {
        otpSubmit.disabled = true;
        otpSubmit.textContent = "Verifying…";
      }
      try {
        const res = await fetch("/api/webinar/verify-code", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            email: lastEntry.email,
            code,
            reminders: Boolean(lastEntry.reminders),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          showReady(data.email || lastEntry.email, lastSchedule);
          document.querySelector("#webinar-enter-room")?.focus();
          return;
        }
        showSentMessage(data.message || "Could not verify that code.", "error");
        otpInput?.focus();
        otpInput?.select?.();
      } catch {
        showSentMessage("Could not connect. Please try again.", "error");
      } finally {
        verifying = false;
        if (otpSubmit) {
          otpSubmit.disabled = false;
          otpSubmit.textContent = root.dataset.verify || "Verify & unlock room";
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
      const { res, data } = await sendCode(lastEntry);
      if (res.ok && data.ok) {
        showSent(lastEntry.email, true, data);
      } else {
        showSentMessage(data.message || "Could not send a new code. Please try again.", "error");
      }
    } catch {
      showSentMessage("Could not connect. Please try again.", "error");
    } finally {
      sending = false;
      if (resendBtn) {
        resendBtn.disabled = false;
        resendBtn.textContent = root.dataset.resend || "Send code again";
      }
    }
  });

  changeBtn?.addEventListener("click", () => {
    showPanel("form");
    const emailField = form?.elements.email;
    if (emailField) {
      emailField.value = lastEntry.email || emailField.value;
      emailField.focus();
      emailField.select?.();
    }
  });

  logoutBtn?.addEventListener("click", async () => {
    try {
      await fetch("/api/webinar/logout", { method: "POST", credentials: "same-origin" });
    } catch {}
    showPanel("form");
    form?.elements.email?.focus();
  });

  fetchStatus();
  setInterval(fetchStatus, 60000);
})();
