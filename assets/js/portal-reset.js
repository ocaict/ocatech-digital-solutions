(() => {
  const forgotForm = document.querySelector("#portal-forgot-form");
  const forgotEmailInput = document.querySelector("#forgot-email");
  const forgotBtn = document.querySelector("#forgot-submit-btn");
  const forgotMsg = document.querySelector("#forgot-msg");

  const resetForm = document.querySelector("#portal-reset-form");
  const resetEmailInput = document.querySelector("#reset-email");
  const resetCodeInput = document.querySelector("#reset-code");
  const resetPasswordInput = document.querySelector("#reset-password");
  const resetConfirmInput = document.querySelector("#reset-confirm");
  const resetBtn = document.querySelector("#reset-submit-btn");
  const resetError = document.querySelector("#reset-error-msg");

  const params = new URLSearchParams(window.location.search);
  const presetEmail = params.get("email");
  const presetCode = params.get("code");
  if (presetEmail) {
    if (forgotEmailInput) forgotEmailInput.value = presetEmail;
    if (resetEmailInput) resetEmailInput.value = presetEmail;
  }
  if (presetCode && resetCodeInput) {
    resetCodeInput.value = presetCode;
  }

  if (resetCodeInput) {
    resetCodeInput.addEventListener("input", () => {
      const cleaned = resetCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
      resetCodeInput.value = cleaned.length > 5 ? `${cleaned.slice(0, 5)}-${cleaned.slice(5)}` : cleaned;
    });
  }

  function showBox(el, text, kind = "info") {
    if (!el) return;
    el.textContent = text;
    el.className = `alert-box alert-${kind}`;
    el.classList.remove("hidden");
  }

  if (forgotForm) {
    forgotForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const email = forgotEmailInput ? forgotEmailInput.value.trim() : "";
      if (forgotMsg) forgotMsg.classList.add("hidden");
      if (!email) {
        showBox(forgotMsg, "Enter your email address.", "error");
        return;
      }

      if (forgotBtn) {
        forgotBtn.disabled = true;
        forgotBtn.textContent = "Sending…";
      }

      try {
        const res = await fetch("/api/auth/forgot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ email }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          throw new Error(data.message || "Could not send reset request.");
        }

        if (resetEmailInput && !resetEmailInput.value) {
          resetEmailInput.value = email;
        }
        const msg = data.emailEnabled === false
          ? "Email reset is not turned on yet. Message our front desk on WhatsApp below to get a reset code."
          : data.message;
        showBox(forgotMsg, msg, "success");
      } catch (err) {
        showBox(forgotMsg, err.message || "Unable to send reset request.", "error");
      } finally {
        if (forgotBtn) {
          forgotBtn.disabled = false;
          forgotBtn.textContent = "Send reset email";
        }
      }
    });
  }

  if (resetForm) {
    resetForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const email = resetEmailInput ? resetEmailInput.value.trim() : "";
      const code = resetCodeInput ? resetCodeInput.value.trim() : "";
      const password = resetPasswordInput ? resetPasswordInput.value : "";
      const confirm = resetConfirmInput ? resetConfirmInput.value : "";

      if (resetError) {
        resetError.textContent = "";
        resetError.classList.add("hidden");
      }

      if (!email || !code) {
        showBox(resetError, "Enter your email address and reset code.", "error");
        return;
      }
      const passwordErr = window.validateStrongPassword
        ? window.validateStrongPassword(password, email)
        : (password.length < 8 ? "Use at least 8 characters with uppercase, lowercase, a number, and a symbol (for example !@#$)." : "");
      if (passwordErr) {
        showBox(resetError, passwordErr, "error");
        if (resetPasswordInput) resetPasswordInput.focus();
        return;
      }
      if (password !== confirm) {
        showBox(resetError, "The two passwords do not match.", "error");
        if (resetConfirmInput) resetConfirmInput.focus();
        return;
      }

      if (resetBtn) {
        resetBtn.disabled = true;
        resetBtn.textContent = "Updating password…";
      }

      try {
        const res = await fetch("/api/auth/reset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ email, code, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          throw new Error(data.message || "Could not update password.");
        }
        document.cookie = "ocatech_signed_in=1; Path=/; Max-Age=1209600; SameSite=Lax; Secure";
        window.location.href = "/portal/";
      } catch (err) {
        showBox(resetError, err.message || "Unable to reset password.", "error");
        if (resetBtn) {
          resetBtn.disabled = false;
          resetBtn.textContent = "Update password and sign in";
        }
      }
    });
  }
})();
