(() => {
  const form = document.querySelector("#complete-form");
  const emailInput = document.querySelector("#complete-email");
  const codeInput = document.querySelector("#complete-code");
  const nameInput = document.querySelector("#complete-name");
  const phoneInput = document.querySelector("#complete-phone");
  const passwordInput = document.querySelector("#complete-password");
  const confirmInput = document.querySelector("#complete-confirm");
  const submitBtn = document.querySelector("#complete-submit-btn");
  const sendBtn = document.querySelector("#complete-send-code-btn");
  const sendStatus = document.querySelector("#complete-send-status");
  const errorBox = document.querySelector("#complete-error-msg");
  const changeEmailBtn = document.querySelector("#complete-change-email-btn");
  const passwordToggle = document.querySelector("#complete-password-toggle");

  const params = new URLSearchParams(window.location.search);
  const rawNext = String(params.get("next") || "");
  const blockedNext = /^\/portal\/(login|register|activate|reset|complete-registration)(\/|$|\?)/.test(rawNext);
  const nextUrl = rawNext.startsWith("/") && !rawNext.startsWith("//") && !blockedNext
    ? rawNext
    : "/portal/?welcome=registration-complete";

  const fields = {
    email: { input: emailInput, error: document.querySelector("#complete-email-error") },
    code: { input: codeInput, error: document.querySelector("#complete-code-error") },
    name: { input: nameInput, error: document.querySelector("#complete-name-error") },
    password: { input: passwordInput, error: document.querySelector("#complete-password-error") },
    confirm: { input: confirmInput, error: document.querySelector("#complete-confirm-error") },
  };

  const presetEmail = params.get("email");
  const presetCode = params.get("code");
  if (presetEmail && emailInput) emailInput.value = presetEmail;
  if (presetCode && codeInput) codeInput.value = presetCode;

  if (codeInput) {
    codeInput.addEventListener("input", () => {
      codeInput.value = codeInput.value.replace(/\D/g, "").slice(0, 6);
    });
  }

  let cooldownTimer = null;
  let locked = false;

  function showError(msg) {
    if (!errorBox) return;
    errorBox.textContent = msg;
    errorBox.classList.remove("hidden");
  }

  function hideError() {
    if (!errorBox) return;
    errorBox.textContent = "";
    errorBox.classList.add("hidden");
  }

  function showSendStatus(msg) {
    if (!sendStatus) return;
    sendStatus.textContent = msg;
    sendStatus.classList.remove("hidden");
  }

  function hideSendStatus() {
    if (!sendStatus) return;
    sendStatus.textContent = "";
    sendStatus.classList.add("hidden");
  }

  function setFieldError(key, msg) {
    const field = fields[key];
    if (!field || !field.input) return;
    field.input.classList.add("field-error");
    field.input.setAttribute("aria-invalid", "true");
    if (field.error) {
      field.error.textContent = msg;
      field.error.classList.remove("hidden");
    }
  }

  function clearFieldError(key) {
    const field = fields[key];
    if (!field || !field.input) return;
    field.input.classList.remove("field-error");
    field.input.removeAttribute("aria-invalid");
    if (field.error) {
      field.error.textContent = "";
      field.error.classList.add("hidden");
    }
  }

  function clearAllFieldErrors() {
    Object.keys(fields).forEach(clearFieldError);
  }

  Object.keys(fields).forEach((key) => {
    const input = fields[key].input;
    if (!input) return;
    input.addEventListener("input", () => {
      clearFieldError(key);
      hideError();
    });
  });

  function setBusy(busy) {
    if (!submitBtn) return;
    submitBtn.disabled = busy;
    submitBtn.textContent = busy ? "Completing…" : "Complete registration";
  }

  function setEmailLocked(isLocked) {
    locked = isLocked;
    if (emailInput) {
      emailInput.readOnly = isLocked;
      if (isLocked) emailInput.setAttribute("aria-readonly", "true");
      else emailInput.removeAttribute("aria-readonly");
    }
    if (changeEmailBtn) changeEmailBtn.classList.toggle("hidden", !isLocked);
  }

  function startCooldown(seconds) {
    if (!sendBtn) return;
    let left = Math.max(0, Math.floor(Number(seconds) || 0));
    if (cooldownTimer) clearInterval(cooldownTimer);
    cooldownTimer = null;
    if (left <= 0) {
      sendBtn.disabled = false;
      sendBtn.textContent = "Resend code";
      return;
    }
    sendBtn.disabled = true;
    sendBtn.textContent = `Resend in ${left}s`;
    cooldownTimer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(cooldownTimer);
        cooldownTimer = null;
        if (sendBtn) {
          sendBtn.disabled = false;
          sendBtn.textContent = "Resend code";
        }
        showSendStatus("You can request a new code now.");
      } else if (sendBtn) {
        sendBtn.textContent = `Resend in ${left}s`;
      }
    }, 1000);
  }

  async function sendCode() {
    hideError();
    clearFieldError("email");
    const email = emailInput ? emailInput.value.trim() : "";
    if (!email) {
      setFieldError("email", "Enter your email address first.");
      if (emailInput) emailInput.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setFieldError("email", "Enter a valid email address, like you@example.com.");
      if (emailInput) emailInput.focus();
      return;
    }
    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.textContent = "Sending…";
    }
    try {
      const res = await fetch("/api/auth/send-completion-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(data.message || "Could not send the code. Please try again.");
      }
      setEmailLocked(true);
      showSendStatus(data.message || "If that email is pending registration, we sent a code. Check your inbox and spam folder.");
      startCooldown(Number(data.retryAfter) > 0 ? Number(data.retryAfter) : 60);
      if (codeInput) codeInput.focus();
    } catch (err) {
      showError(err.message || "Unable to send the code. Check your network and try again.");
      if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.textContent = "Send code to my email";
      }
    }
  }

  if (sendBtn) {
    sendBtn.addEventListener("click", sendCode);
  }

  if (emailInput) {
    emailInput.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      if (locked) {
        if (codeInput) codeInput.focus();
      } else {
        sendCode();
      }
    });
  }

  if (changeEmailBtn) {
    changeEmailBtn.addEventListener("click", () => {
      if (cooldownTimer) {
        clearInterval(cooldownTimer);
        cooldownTimer = null;
      }
      setEmailLocked(false);
      if (codeInput) codeInput.value = "";
      if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.textContent = "Send code to my email";
      }
      hideSendStatus();
      clearFieldError("email");
      clearFieldError("code");
      hideError();
      if (emailInput) emailInput.focus();
    });
  }

  if (passwordToggle && passwordInput) {
    passwordToggle.addEventListener("click", () => {
      const show = passwordInput.type === "password";
      passwordInput.type = show ? "text" : "password";
      passwordToggle.textContent = show ? "Hide" : "Show";
      passwordToggle.setAttribute("aria-label", show ? "Hide password" : "Show password");
      passwordToggle.setAttribute("aria-pressed", String(show));
      passwordInput.focus();
    });
  }

  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideError();
    clearAllFieldErrors();

    const email = emailInput ? emailInput.value.trim() : "";
    const code = codeInput ? codeInput.value.trim() : "";
    const name = nameInput ? nameInput.value.trim() : "";
    const phone = phoneInput ? phoneInput.value.trim() : "";
    const password = passwordInput ? passwordInput.value : "";
    const confirm = confirmInput ? confirmInput.value : "";

    let firstBad = null;
    const fail = (key, msg) => {
      setFieldError(key, msg);
      if (!firstBad && fields[key]) firstBad = fields[key].input;
    };

    if (!email) fail("email", "Enter your email address.");
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      fail("email", "Enter a valid email address, like you@example.com.");
    }
    if (!code) fail("code", "Enter the 6-digit code we sent to your email.");
    else if (code.length !== 6) fail("code", "Enter the 6-digit code we sent to your email.");
    if (!name) fail("name", "Enter your full name.");
    else if (name.length < 2) fail("name", "Enter your full name.");
    if (!password) fail("password", "Choose a new password.");
    else {
      const passwordErr = window.validateStrongPassword
        ? window.validateStrongPassword(password, email)
        : (password.length < 8 ? "Use at least 8 characters with uppercase, lowercase, a number, and a symbol (for example !@#$)." : "");
      if (passwordErr) fail("password", passwordErr);
    }
    if (!confirm) fail("confirm", "Type your password again.");
    else if (password && confirm !== password) fail("confirm", "The two passwords do not match.");

    if (firstBad) {
      firstBad.focus();
      firstBad.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/complete-registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, code, name, phone, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(data.message || "Could not complete registration. Please try again.");
      }
      document.cookie = "ocatech_signed_in=1; Path=/; Max-Age=1209600; SameSite=Lax; Secure";
      if (submitBtn) submitBtn.textContent = "Registration complete. Opening your account…";
      window.location.href = nextUrl;
    } catch (err) {
      showError(err.message || "Unable to complete registration. Check your network and try again.");
      setBusy(false);
    }
  });
})();
