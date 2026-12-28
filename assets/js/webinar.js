// Public webinar page: live status, email verification via 6-digit code,
// and instant room entry once verified on thisbrowser.
(() => {
  const root = document.querySelector("[data-webinar]");
  if (!root) return;

  // Paid webinars: the notice is server-rendered but hidden until the public
  // status API confirms the current session is paid. No inline JS, no injection.
  const paidNotice = document.querySelector("#webinar-paid-notice");
  const priceAmountEl = document.querySelector("#webinar-price-amount");
  const payStackBtn = document.querySelector("#webinar-pay-stack-btn");
  const payMsgEl = document.querySelector("#webinar-pay-msg");
  const manualDetailsEl = document.querySelector("#manual-payment-details");
  const manualBankEl = document.querySelector("#manual-bank-name");
  const manualAccountNameEl = document.querySelector("#manual-account-name");
  const manualAccountNumberEl = document.querySelector("#manual-account-number");
  const manualInstructionsEl = document.querySelector("#manual-payment-instructions");
  const manualCopyBtn = document.querySelector("#manual-copy-btn");
  const payNowBtn = document.querySelector("#webinar-pay-now-btn");
  const payActionsEl = document.querySelector("#webinar-pay-actions");
  const paidHelpEl = document.querySelector("#webinar-paid-help");
  const underReviewEl = document.querySelector("#webinar-under-review");
  const claimBtn = document.querySelector("#webinar-bank-claim-btn");
  const readyPaymentNote = document.querySelector("#webinar-ready-payment-note");
  let manualAccountNumber = "";
  let claimPending = false;

  function paidPriceLabel(data) {
    // Always return a proper naira-prefixed price. The naira sign ₦ is
    // prepended manually so it never depends on locale font support.
    const cents = Math.max(0, Math.round(Number(data.priceCents || 0)));
    const amount = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 2 }).format(cents / 100);
    return `₦${amount}`;
  }

  function priceCentsFromData(data) {
    return Math.max(0, Math.round(Number(data.priceCents || 0)));
  }

  function showPayMessage(text, type) {
    if (!payMsgEl) return;
    payMsgEl.textContent = text;
    payMsgEl.className = `alert-box ${type === "error" ? "alert-error" : "alert-success"}`;
    payMsgEl.classList.remove("hidden");
  }

  function renderManualPayment(manual) {
    const available = Boolean(manual?.available);
    manualAccountNumber = available ? String(manual.accountNumber || "") : "";
    if (manualDetailsEl) manualDetailsEl.hidden = !available;
    if (!available) return;
    if (manualBankEl) manualBankEl.textContent = String(manual.bankName || "");
    if (manualAccountNameEl) manualAccountNameEl.textContent = String(manual.accountName || "");
    if (manualAccountNumberEl) manualAccountNumberEl.textContent = manualAccountNumber;
    const instructions = String(manual.instructions || "").trim();
    if (manualInstructionsEl) {
      manualInstructionsEl.textContent = instructions;
      manualInstructionsEl.hidden = !instructions;
    }
  }

  manualCopyBtn?.addEventListener("click", async () => {
    if (!manualAccountNumber) return;
    try {
      await navigator.clipboard.writeText(manualAccountNumber);
      showPayMessage(root.dataset.accountCopied || "Account number copied.", "success");
    } catch {
      // Selecting the number lets the visitor copy it by hand.
      if (manualAccountNumberEl) {
        const range = document.createRange();
        range.selectNodeContents(manualAccountNumberEl);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
    }
  });

  claimBtn?.addEventListener("click", async () => {
    if (claimPending || claimBtn.disabled) return;
    claimPending = true;
    claimBtn.disabled = true;
    claimBtn.textContent = root.dataset.claimSending || "Sending…";
    try {
      const res = await fetch("/api/webinar/pay/claim", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: "{}",
      });
      const result = await res.json().catch(() => ({}));
      if (res.ok && result.ok) {
        showPayMessage(result.message || root.dataset.claimDone || "Payment under review.", "success");
        await fetchStatus();
      } else {
        showPayMessage(result.message || root.dataset.claimError || "Could not send your payment notice. Please try again.", "error");
      }
    } catch {
      showPayMessage(root.dataset.claimError || "Could not send your payment notice. Please try again.", "error");
    }
    claimPending = false;
    claimBtn.disabled = false;
    claimBtn.textContent = root.dataset.claim || "I have paid by bank transfer";
  });

  const badge = document.querySelector("#webinar-status");
  const statusHeading = document.querySelector("#webinar-status-heading");
  const statusText = document.querySelector("#webinar-status-text");
  const spotsEl = document.querySelector("#webinar-spots");
  const calendarBlock = document.querySelector("#webinar-calendar");
  const calendarWhen = document.querySelector("#webinar-calendar-when");
  const calendarIcs = document.querySelector("#webinar-calendar-ics");
  const calendarGoogle = document.querySelector("#webinar-calendar-google");

  const form = document.querySelector("#webinar-register-form");
  const formHeadingEl = document.querySelector("#webinar-register-heading");
  const formIntroEl = document.querySelector("#webinar-register-intro");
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
  const readyActions = document.querySelector("#webinar-ready-actions");
  const readyNoWebinarEl = document.querySelector("#webinar-ready-nosession");
  const enterRoomBtn = document.querySelector("#webinar-enter-room");
  const bookBtn = document.querySelector("#webinar-book-btn");
  const waitlistBtn = document.querySelector("#webinar-waitlist-btn");
  const readyMsgEl = document.querySelector("#webinar-ready-msg");
  const readyBookNote = document.querySelector("#webinar-ready-book-note");
  const readyCalendar = document.querySelector("#webinar-ready-calendar");
  const readyIcs = document.querySelector("#webinar-ready-ics");
  const readyGoogle = document.querySelector("#webinar-ready-google");
  const logoutBtn = document.querySelector("#webinar-logout");
  const accountLink = document.querySelector("#webinar-account-link");
  const createAccountNote = document.querySelector("#webinar-create-account");
  const createAccountLink = document.querySelector("#webinar-create-account-link");

  const labels = { scheduled: "Not started", live: "Live now", ended: "Ended", cancelled: "Cancelled" };
  let lastEntry = { email: "", reminders: false, website: "" };
  let booking = false;
  let waitlisting = false;
  let sending = false;
  let verifying = false;
  let activePanel = "form";
  let lastSchedule = { scheduledAt: null, scheduledEndAt: null, title: "" };
  let countdownTimer = null;
  let canJoinCurrentSession = false;
  let latestStatus = null;

  const countdownEl = document.querySelector("#webinar-countdown");
  const paymentStatusEl = document.querySelector("#webinar-payment-status");
  const paymentBadgeEl = document.querySelector("#webinar-payment-badge");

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

  function updateCountdown(ms) {
    if (!countdownEl) return;
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const parts = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0 || days > 0) parts.push(`${hours}h`);
    if (minutes > 0 || hours > 0 || days > 0) parts.push(`${minutes}m`);
    parts.push(`${seconds}s`);
    countdownEl.textContent = `Starts in ${parts.join(" ")}`;
    countdownEl.title = `Session starts at ${new Date(Date.now() + ms).toLocaleString()}`;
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

  function canEnterRoomNow() {
    const data = latestStatus;
    if (!data) return false;
    const status = data.status;
    const hasScheduledSession = data.hasScheduledSession === true || Boolean(data.scheduledAt);
    const activeSession = status === "live" || (status === "scheduled" && hasScheduledSession);
    const paidActive = activeSession && data.isPaid === true && priceCentsFromData(data) > 0;
    const verified = Boolean(data.verified && data.signedInEmail);
    const booked = data.booked === true;
    const paid = data.paymentStatus === "paid" || data.paymentRequired === false;
    if (!activeSession || !verified || !booked) return false;
    if (paidActive && !paid) return false;
    return true;
  }

  function showReadyMessage(text, type) {
    if (!readyMsgEl) return;
    readyMsgEl.textContent = text;
    readyMsgEl.className = `alert-box ${type === "error" ? "alert-error" : "alert-success"}`;
    readyMsgEl.classList.remove("hidden");
  }

  function showReady(email, schedule = lastSchedule, name = "") {
    const data = latestStatus;
    const accountSignedIn = data?.accountSignedIn === true;
    if (readyEmailEl) readyEmailEl.textContent = name && email ? `${name} (${email})` : (email || "");
    if (logoutBtn) logoutBtn.hidden = accountSignedIn;
    if (accountLink) accountLink.hidden = !accountSignedIn;
    if (createAccountNote) {
      createAccountNote.hidden = accountSignedIn;
      if (!accountSignedIn && createAccountLink && email) {
        createAccountLink.href = `/portal/register/?email=${encodeURIComponent(email)}`;
      }
    }
    const canEnter = canEnterRoomNow();
    const status = data?.status;
    const hasScheduledSession = data?.hasScheduledSession === true || Boolean(data?.scheduledAt);
    const cancelled = status === "cancelled";
    const activeSession = !cancelled && (status === "live" || (status === "scheduled" && hasScheduledSession));
    const booked = data?.booked === true;
    const waitlisted = data?.waitlisted === true;
    const paidActive = Boolean(activeSession && data?.isPaid === true && priceCentsFromData(data) > 0);
    const paymentStatus = data?.paymentStatus || "";
    const needsBooking = Boolean(data?.verified && data?.signedInEmail && activeSession && !booked && !waitlisted);
    const wantsWaitlist = Boolean(data?.verified && data?.signedInEmail && activeSession && !booked && !waitlisted && data?.isFull === true);
    const waitingForPayment = Boolean(data?.verified && data?.signedInEmail && booked && paidActive && !canEnter);
    if (readyActions) readyActions.hidden = !canEnter && !needsBooking && !wantsWaitlist;
    if (bookBtn) bookBtn.hidden = !needsBooking;
    if (waitlistBtn) waitlistBtn.hidden = !wantsWaitlist;
    if (enterRoomBtn) enterRoomBtn.hidden = !canEnter;
    if (readyNoWebinarEl) readyNoWebinarEl.hidden = activeSession || cancelled;
    if (readyBookNote) {
      if (waitlisted) {
        readyBookNote.hidden = false;
        const position = Number(data?.waitlistPosition || 0);
        readyBookNote.textContent = position > 1
          ? (root.dataset.waitlistNote || "You are #{n} on the waitlist for this webinar. We will email you if a seat opens up.").replace("{n}", () => String(position))
          : (root.dataset.waitlistNoteQueue || "You are on the waitlist for this webinar. We will email you if a seat opens up.");
      } else if (needsBooking) {
        readyBookNote.hidden = false;
        readyBookNote.textContent = wantsWaitlist
          ? (root.dataset.fullWaitlistNotice || root.dataset.fullNotice || "")
          : paidActive
          ? (root.dataset.notBookedPaidNote || "")
          : (root.dataset.notBookedNote || "");
        if (wantsWaitlist) bookBtn.hidden = true;
      } else if (booked && activeSession && status === "scheduled" && !waitingForPayment) {
        readyBookNote.hidden = false;
        readyBookNote.textContent = root.dataset.bookedScheduledNote || "";
      } else {
        readyBookNote.hidden = true;
        readyBookNote.textContent = "";
      }
    }
    if (readyPaymentNote) {
      readyPaymentNote.hidden = !waitingForPayment;
      if (waitingForPayment) {
        readyPaymentNote.textContent = paymentStatus === "under_review"
          ? (root.dataset.readyPaymentReview || root.dataset.underReview || "")
          : (root.dataset.readyPayment || "");
      }
    }
    if (readyCalendar) {
      if (canEnter && schedule?.scheduledAt) showCalendar(schedule.scheduledAt, schedule.scheduledEndAt, schedule.title, readyCalendar, readyIcs, readyGoogle);
      else readyCalendar.hidden = true;
    }
    showPanel("ready");
  }

  function setStatus(data) {
    latestStatus = data;
    const status = data.status;
    const configured = data.configured !== false;
    const hasScheduledSession = data.hasScheduledSession === true || Boolean(data.scheduledAt);
    const cancelled = status === "cancelled";
    const noWebinar = status === "scheduled" && !hasScheduledSession;
    const activeSession = !cancelled && (status === "live" || (status === "scheduled" && hasScheduledSession));
    const isPaid = activeSession && data.isPaid === true;
    const priceCents = priceCentsFromData(data);
    const paidActive = isPaid && priceCents > 0;
    if (paidNotice) paidNotice.hidden = !paidActive;
    if (priceAmountEl) {
      priceAmountEl.textContent = paidActive
        ? `${root.dataset.priceLabel || "Price:"} ${data.priceDisplay || paidPriceLabel(data)}`
        : "";
    }
    const verified = Boolean(data.verified && data.signedInEmail);
    const booked = data.booked === true;
    const waitlisted = data.waitlisted === true;
    const paymentStatus = data.paymentStatus || (paidActive && data.paymentRequired === false ? "paid" : "unpaid");
    const alreadyPaid = paidActive && verified && booked && paymentStatus === "paid";
    const underReview = paidActive && verified && booked && paymentStatus === "under_review";
    const canPay = paidActive && verified && booked && !alreadyPaid && !underReview;
    const paystackAvailable = data.paystackAvailable !== false;
    renderManualPayment(canPay ? data.manualPayment : null);
    if (payActionsEl) payActionsEl.hidden = !canPay;
    if (manualDetailsEl && (!canPay || !data.manualPayment?.available)) manualDetailsEl.hidden = true;
    if (underReviewEl) underReviewEl.hidden = !underReview;
    if (payNowBtn) payNowBtn.hidden = !canPay || !data.manualPayment?.available;
    if (claimBtn) claimBtn.hidden = !canPay || !data.manualPayment?.available;
    if (paidHelpEl) {
      paidHelpEl.textContent = !paidActive
        ? ""
        : !verified
          ? (root.dataset.paidHelpUnverified || "")
          : !booked
            ? (root.dataset.paidHelpBookFirst || "")
            : alreadyPaid
              ? (root.dataset.paidHelpPaid || "")
              : underReview
                ? (root.dataset.paidHelpReview || "")
                : (root.dataset.paidHelp || "");
    }
    if (payStackBtn) {
      payStackBtn.hidden = !canPay || !paystackAvailable;
      if (canPay && paystackAvailable && !payStackBtn.dataset.listener) {
        payStackBtn.dataset.listener = "1";
        payStackBtn.addEventListener("click", async () => {
          if (payStackBtn.disabled) return;
          const current = latestStatus || data;
          const emailInput = document.querySelector("#webinar-email");
          const email = (current.signedInEmail || "") || (emailInput && emailInput.value) || "";
          if (!current.verified && !current.signedInEmail) {
            showPayMessage(root.dataset.payFirst || "Verify your email below first, then pay.", "error");
            return;
          }
          if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            showPayMessage(root.dataset.payFirst || "Verify your email below first, then pay.", "error");
            return;
          }
          payStackBtn.disabled = true;
          payStackBtn.textContent = "Starting payment…";
          try {
            const res = await fetch("/api/webinar/pay/init", {
              method: "POST",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email }),
            });
            const result = await res.json().catch(() => ({}));
            if (result.ok && result.authorization_url) {
              window.location.href = result.authorization_url;
            } else {
              showPayMessage(result.message || "Could not start the payment. Please try again.", "error");
            }
          } catch {
            showPayMessage("Could not connect to the payment gateway. Please try again or message us on WhatsApp.", "error");
          }
          payStackBtn.disabled = false;
          payStackBtn.textContent = root.dataset.payButton || "Pay online with Paystack";
        });
      }
    }
    const title = String(data.title || "");
    const key = status === "live" || status === "ended" ? status : "scheduled";
    lastSchedule = {
      scheduledAt: key === "scheduled" && hasScheduledSession ? (data.scheduledAt || null) : null,
      scheduledEndAt: key === "scheduled" && hasScheduledSession ? (data.scheduledEndAt || null) : null,
      title,
    };
    const scheduledStart = key === "scheduled" && hasScheduledSession ? parseWhen(data.scheduledAt) : null;
    canJoinCurrentSession = status === "live" || Boolean(scheduledStart);

    // Countdown timer for scheduled sessions
    if (countdownEl) {
      if (key === "scheduled" && scheduledStart) {
        const now = new Date();
        const remaining = scheduledStart.getTime() - now.getTime();
        if (remaining > 0) {
          countdownEl.hidden = false;
          updateCountdown(remaining);
          if (countdownTimer) clearInterval(countdownTimer);
          countdownTimer = setInterval(() => {
            const now2 = new Date();
            const rem2 = scheduledStart.getTime() - now2.getTime();
            if (rem2 > 0) {
              updateCountdown(rem2);
            } else {
              countdownEl.hidden = true;
              if (countdownTimer) clearInterval(countdownTimer);
            }
          }, 1000);
        } else {
          countdownEl.hidden = true;
          if (countdownTimer) clearInterval(countdownTimer);
        }
      } else {
        countdownEl.hidden = true;
        if (countdownTimer) clearInterval(countdownTimer);
      }
    }

    // Payment status badge for verified users on active paid sessions
    if (paymentStatusEl && paymentBadgeEl && paidActive) {
      if (verified && booked) {
        paymentBadgeEl.textContent = alreadyPaid
          ? (root.dataset.badgePaid || "Seat confirmed.")
          : underReview
            ? (root.dataset.badgeReview || root.dataset.underReview || "Payment under review.")
            : String(root.dataset.badgeUnpaid || "Seat not paid yet ({price}).").replace("{price}", () => paidPriceLabel(data));
        paymentBadgeEl.className = `payment-badge ${alreadyPaid ? "payment-paid" : underReview ? "payment-review" : "payment-unpaid"}`;
        paymentStatusEl.hidden = false;
      } else {
        paymentStatusEl.hidden = true;
      }
    } else if (paymentStatusEl) {
      paymentStatusEl.hidden = true;
    }

    if (statusHeading) {
      statusHeading.textContent = cancelled
        ? (root.dataset.cancelledHeading || "This session was cancelled")
        : noWebinar
        ? (root.dataset.noWebinarHeading || "No live webinar right now")
        : (root.dataset.heading || "Next webinar");
    }
    if (badge) {
      badge.textContent = cancelled
        ? (root.dataset.cancelledLabel || "Cancelled")
        : noWebinar
        ? (root.dataset.noWebinarLabel || "No webinar scheduled")
        : key === "scheduled" && scheduledStart
        ? (root.dataset.scheduledLabel || "Scheduled")
        : labels[key];
      badge.className = `status-pill ${cancelled || noWebinar ? "status-none" : `status-${key}`}`;
    }
    if (statusText) {
      let message = cancelled
        ? (root.dataset.cancelled || "")
        : noWebinar
        ? (root.dataset.noWebinar || "")
        : !configured && key === "scheduled"
        ? root.dataset.unconfigured
        : root.dataset[key];
      if (!cancelled && key === "scheduled" && scheduledStart && root.dataset.scheduledWithTitle) {
        message = root.dataset.scheduledWithTitle
          .replace("{title}", () => title || "OCATECH live webinar")
          .replace("{when}", () => formatWhen(scheduledStart));
      } else if (!cancelled && key === "live" && title && root.dataset.liveWithTitle) {
        message = root.dataset.liveWithTitle.replace("{title}", () => title);
      }
      if (message) statusText.textContent = message;
    }
    if (formHeadingEl) {
      formHeadingEl.textContent = noWebinar
        ? (root.dataset.noWebinarFormHeading || formHeadingEl.textContent)
        : (root.dataset.formHeading || "Verify your email to join");
    }
    if (formIntroEl) {
      formIntroEl.textContent = noWebinar
        ? (root.dataset.noWebinarFormIntro || formIntroEl.textContent)
        : (root.dataset.formIntro || "");
    }
    if (spotsEl) {
      if (!activeSession) {
        spotsEl.hidden = true;
      } else if (data.isFull) {
        spotsEl.textContent = root.dataset.fullWaitlistNotice || root.dataset.fullNotice || "New registrations are full. Already registered? Enter your email below.";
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
    if (key === "scheduled" && scheduledStart) {
      showCalendar(data.scheduledAt, data.scheduledEndAt, title);
    }

    if (data.verified && data.signedInEmail && activePanel !== "verify") {
      showReady(data.signedInEmail, lastSchedule, data.signedInName || "");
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
          await fetchStatus();
          const enterBtn = document.querySelector("#webinar-enter-room");
          if (enterBtn && !enterBtn.hidden) enterBtn.focus();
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

  bookBtn?.addEventListener("click", async () => {
    if (booking || bookBtn.disabled) return;
    booking = true;
    bookBtn.disabled = true;
    bookBtn.textContent = root.dataset.booking || "Registering…";
    if (readyMsgEl) readyMsgEl.classList.add("hidden");
    try {
      const res = await fetch("/api/webinar/book", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: "{}",
      });
      const result = await res.json().catch(() => ({}));
      if (res.ok && result.ok) {
        showReadyMessage(root.dataset.bookDone || "You are registered for this webinar.", "success");
        await fetchStatus();
      } else {
        showReadyMessage(result.message || root.dataset.bookError || "Could not register for this webinar. Please try again.", "error");
      }
    } catch {
      showReadyMessage(root.dataset.bookError || "Could not register for this webinar. Please try again.", "error");
    }
    booking = false;
    bookBtn.disabled = false;
    bookBtn.textContent = root.dataset.bookButton || "Book my seat";
  });

  waitlistBtn?.addEventListener("click", async () => {
    if (waitlisting || waitlistBtn.disabled) return;
    waitlisting = true;
    waitlistBtn.disabled = true;
    waitlistBtn.textContent = root.dataset.waitlistJoining || "Joining…";
    if (readyMsgEl) readyMsgEl.classList.add("hidden");
    try {
      const res = await fetch("/api/webinar/waitlist", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: "{}",
      });
      const result = await res.json().catch(() => ({}));
      if (res.ok && result.ok) {
        showReadyMessage(
          result.booked
            ? (result.message || root.dataset.waitlistBooked || "There was space after all — your seat is confirmed.")
            : (result.message || root.dataset.waitlistDone || "You are on the waitlist. We will email you if a seat opens up."),
          "success",
        );
        await fetchStatus();
      } else {
        showReadyMessage(result.message || root.dataset.waitlistError || "Could not join the waitlist. Please try again.", "error");
      }
    } catch {
      showReadyMessage(root.dataset.waitlistError || "Could not join the waitlist. Please try again.", "error");
    }
    waitlisting = false;
    waitlistBtn.disabled = false;
    waitlistBtn.textContent = root.dataset.waitlistButton || "Join the waitlist";
  });

  logoutBtn?.addEventListener("click", async () => {
    try {
      await fetch("/api/webinar/logout", { method: "POST", credentials: "same-origin" });
    } catch {}
    showPanel("form");
    form?.elements.email?.focus();
  });

  // Show a message when Paystack sends the visitor back after payment.
  try {
    const params = new URLSearchParams(location.search);
    if (params.get("paid") === "1") {
      showPayMessage(root.dataset.paymentSuccess || "Payment received. Your seat is confirmed for this webinar.", "success");
      history.replaceState(null, "", location.pathname);
    } else if (params.get("error")) {
      showPayMessage(root.dataset.paymentError || "We could not confirm that payment yet. If you have paid, send your receipt on WhatsApp.", "error");
      history.replaceState(null, "", location.pathname);
    }
  } catch {}

  fetchStatus();
  setInterval(fetchStatus, 30000);
})();
