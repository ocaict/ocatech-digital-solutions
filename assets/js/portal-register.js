(() => {
  const registerCard = document.querySelector("#register-card");
  const verifyCard = document.querySelector("#verify-card");
  const registerForm = document.querySelector("#portal-register-form");
  const verifyForm = document.querySelector("#portal-verify-form");
  const nameInput = document.querySelector("#register-name");
  const emailInput = document.querySelector("#register-email");
  const phoneInput = document.querySelector("#register-phone");
  const passwordInput = document.querySelector("#register-password");
  const confirmInput = document.querySelector("#register-confirm");
  const honeypotInput = document.querySelector("#register-website");
  const registerError = document.querySelector("#register-error-msg");
  const registerBtn = document.querySelector("#register-submit-btn");
  const verifyEmailShown = document.querySelector("#verify-email-shown");
  const codeInput = document.querySelector("#verify-code");
  const verifyError = document.querySelector("#verify-error-msg");
  const verifyBtn = document.querySelector("#verify-submit-btn");
  const resendBtn = document.querySelector("#resend-code-btn");
  const changeEmailBtn = document.querySelector("#change-email-btn");
  const verifyMsg = document.querySelector("#verify-msg");

  let pendingEmail = "";
  let resendTimer = null;

  function showBox(box, message) {
    if (!box) return;
    box.textContent = message;
    box.classList.remove("hidden");
    if (message) box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function hideBox(box) {
    if (!box) return;
    box.textContent = "";
    box.classList.add("hidden");
  }

  function showVerifyStep(email, message) {
    pendingEmail = String(email || "").trim().toLowerCase();
    if (verifyEmailShown) verifyEmailShown.textContent = pendingEmail;
    if (registerCard) registerCard.classList.add("hidden");
    if (verifyCard) verifyCard.classList.remove("hidden");
    hideBox(registerError);
    if (message) showBox(verifyMsg, message);
    if (codeInput) {
      codeInput.value = "";
      codeInput.focus();
    }
  }

  function showRegisterStep() {
    if (verifyCard) verifyCard.classList.add("hidden");
    if (registerCard) registerCard.classList.remove("hidden");
    hideBox(verifyError);
    hideBox(verifyMsg);
    if (emailInput) emailInput.focus();
  }

  function setBusy(button, busy, busyText, idleText) {
    if (!button) return;
    button.disabled = busy;
    button.textContent = busy ? busyText : idleText;
  }

  function startResendCooldown(seconds) {
    if (!resendBtn) return;
    let left = Math.max(1, Number(seconds) || 60);
    if (resendTimer) clearInterval(resendTimer);
    resendBtn.disabled = true;
    resendBtn.textContent = `Resend code (${left}s)`;
    resendTimer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(resendTimer);
        resendTimer = null;
        resendBtn.disabled = false;
        resendBtn.textContent = "Resend code";
      } else {
        resendBtn.textContent = `Resend code (${left}s)`;
      }
    }, 1000);
  }

  // Arriving from a sign-in attempt with an unconfirmed email.
  const params = new URLSearchParams(window.location.search);
  const presetEmail = params.get("email");
  if (presetEmail && emailInput) emailInput.value = presetEmail;
  if (presetEmail && params.get("step") === "verify") {
    showVerifyStep(presetEmail);
  }

  if (codeInput) {
    codeInput.addEventListener("input", () => {
      codeInput.value = codeInput.value.replace(/\D/g, "").slice(0, 6);
    });
  }

  if (registerForm) {
    registerForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      hideBox(registerError);

      const name = nameInput ? nameInput.value.trim() : "";
      const email = emailInput ? emailInput.value.trim() : "";
      const phone = phoneInput ? phoneInput.value.trim() : "";
      const password = passwordInput ? passwordInput.value : "";
      const confirm = confirmInput ? confirmInput.value : "";
      const website = honeypotInput ? honeypotInput.value : "";

      if (name.length < 2) {
        showBox(registerError, "Enter your full name.");
        if (nameInput) nameInput.focus();
        return;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        showBox(registerError, "Enter a valid email address.");
        if (emailInput) emailInput.focus();
        return;
      }
      const passwordErr = window.validateStrongPassword
        ? window.validateStrongPassword(password, email)
        : (password.length < 8 ? "Use at least 8 characters with uppercase, lowercase, a number, and a symbol (for example !@#$)." : "");
      if (passwordErr) {
        showBox(registerError, passwordErr);
        if (passwordInput) passwordInput.focus();
        return;
      }
      if (password !== confirm) {
        showBox(registerError, "The two passwords do not match.");
        if (confirmInput) confirmInput.focus();
        return;
      }

      setBusy(registerBtn, true, "Creating account…", "Create account");
      try {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ name, email, phone, password, website }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          throw new Error(data.message || "Could not create the account. Please try again.");
        }
        showVerifyStep(email, data.message || "");
        startResendCooldown(60);
      } catch (err) {
        showBox(registerError, err.message || "Unable to create the account. Check your network and try again.");
      } finally {
        setBusy(registerBtn, false, "", "Create account");
      }
    });
  }

  if (verifyForm) {
    verifyForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      hideBox(verifyError);

      const code = codeInput ? codeInput.value.trim() : "";
      if (code.length !== 6) {
        showBox(verifyError, "Enter the 6-digit code from your email.");
        if (codeInput) codeInput.focus();
        return;
      }

      setBusy(verifyBtn, true, "Confirming…", "Confirm email");
      try {
        const res = await fetch("/api/auth/verify-account", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ email: pendingEmail, code }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          throw new Error(data.message || "That code did not work. Check it or request a new one.");
        }
        document.cookie = "ocatech_signed_in=1; Path=/; Max-Age=1209600; SameSite=Lax; Secure";
        window.location.href = "/portal/";
      } catch (err) {
        showBox(verifyError, err.message || "Could not confirm the code. Check your network and try again.");
        setBusy(verifyBtn, false, "", "Confirm email");
      }
    });
  }

  if (resendBtn) {
    resendBtn.addEventListener("click", async () => {
      if (!pendingEmail) return;
      hideBox(verifyError);
      hideBox(verifyMsg);
      resendBtn.disabled = true;
      resendBtn.textContent = "Sending…";
      try {
        const res = await fetch("/api/auth/resend-verification", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ email: pendingEmail }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          throw new Error(data.message || "Could not send a new code. Please try again in a minute.");
        }
        showBox(verifyMsg, data.message || "We sent a new code. Check your inbox and spam folder.");
        startResendCooldown(data.retryAfter || 60);
      } catch (err) {
        showBox(verifyError, err.message || "Unable to send a new code. Check your network and try again.");
        resendBtn.disabled = false;
        resendBtn.textContent = "Resend code";
      }
    });
  }

  if (changeEmailBtn) {
    changeEmailBtn.addEventListener("click", () => {
      if (emailInput && pendingEmail) emailInput.value = pendingEmail;
      showRegisterStep();
    });
  }
})();
