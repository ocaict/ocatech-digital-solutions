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

  const params = new URLSearchParams(window.location.search);
  const presetEmail = params.get("email");
  const presetCode = params.get("code");
  if (presetEmail && emailInput) emailInput.value = presetEmail;
  if (presetCode && codeInput) codeInput.value = presetCode;

  if (codeInput) {
    codeInput.addEventListener("input", () => {
      codeInput.value = codeInput.value.replace(/\\D/g, "").slice(0, 6);
    });
  }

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

  function setBusy(busy) {
    if (!submitBtn) return;
    submitBtn.disabled = busy;
    submitBtn.textContent = busy ? "Completing…" : "Complete registration";
  }

  function setSendBusy(busy, label) {
    if (!sendBtn) return;
    sendBtn.disabled = busy;
    sendBtn.textContent = label || (busy ? "Sending…" : "Send code to my email");
  }

  function showSendStatus(msg) {
    if (!sendStatus) return;
    sendStatus.textContent = msg;
    sendStatus.classList.remove("hidden");
  }

  if (sendBtn) {
    sendBtn.addEventListener("click", async () => {
      hideError();
      const email = emailInput ? emailInput.value.trim() : "";
      if (!email) {
        showError("Enter your email address first.");
        if (emailInput) emailInput.focus();
        return;
      }
      setSendBusy(true, "Sending…");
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
        showSendStatus(data.message || "If that email is pending registration, we sent a code.");
        if (data.retryAfter) {
          let left = Number(data.retryAfter);
          const timer = setInterval(() => {
            left -= 1;
            if (left <= 0) {
              clearInterval(timer);
              setSendBusy(false, "Send code to my email");
              showSendStatus("You can request a new code now.");
            } else {
              setSendBusy(true, `Wait ${left}s`);
            }
          }, 1000);
        } else {
          setSendBusy(false, "Send code to my email");
        }
      } catch (err) {
        showError(err.message || "Unable to send the code. Check your network and try again.");
        setSendBusy(false, "Send code to my email");
      }
    });
  }

  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideError();

    const email = emailInput ? emailInput.value.trim() : "";
    const code = codeInput ? codeInput.value.trim() : "";
    const name = nameInput ? nameInput.value.trim() : "";
    const phone = phoneInput ? phoneInput.value.trim() : "";
    const password = passwordInput ? passwordInput.value : "";
    const confirm = confirmInput ? confirmInput.value : "";

    if (!email || !code || !name || !password) {
      showError("Fill in all required fields.");
      return;
    }
    if (code.length !== 6) {
      showError("Enter the 6-digit code we sent.");
      if (codeInput) codeInput.focus();
      return;
    }
    const passwordErr = window.validateStrongPassword
      ? window.validateStrongPassword(password, email)
      : (password.length < 8 ? "Use at least 8 characters with uppercase, lowercase, a number, and a symbol (for example !@#$)." : "");
    if (passwordErr) {
      showError(passwordErr);
      if (passwordInput) passwordInput.focus();
      return;
    }
    if (password !== confirm) {
      showError("The two passwords do not match.");
      if (confirmInput) confirmInput.focus();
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
      window.location.href = "/portal/";
    } catch (err) {
      showError(err.message || "Unable to complete registration. Check your network and try again.");
      setBusy(false);
    }
  });
})();
