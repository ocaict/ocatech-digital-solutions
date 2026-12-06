(() => {
  const form = document.querySelector("#portal-activate-form");
  const emailInput = document.querySelector("#activate-email");
  const codeInput = document.querySelector("#activate-code");
  const passwordInput = document.querySelector("#activate-password");
  const confirmInput = document.querySelector("#activate-confirm");
  const submitBtn = document.querySelector("#activate-submit-btn");
  const errorBox = document.querySelector("#activate-error-msg");

  // Prefill the email and code when arriving from a link that already knows them.
  const params = new URLSearchParams(window.location.search);
  const presetEmail = params.get("email");
  const presetCode = params.get("code");
  if (presetEmail && emailInput) emailInput.value = presetEmail;
  if (presetCode && codeInput) codeInput.value = presetCode;

  if (codeInput) {
    // Codes are shown as ABCDE-FGHJK; accept typed spaces and lowercase.
    codeInput.addEventListener("input", () => {
      const cleaned = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
      codeInput.value = cleaned.length > 5 ? `${cleaned.slice(0, 5)}-${cleaned.slice(5)}` : cleaned;
    });
  }

  function showError(message) {
    if (!errorBox) return;
    errorBox.textContent = message;
    errorBox.classList.remove("hidden");
    errorBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function setBusy(busy) {
    if (!submitBtn) return;
    submitBtn.disabled = busy;
    submitBtn.textContent = busy ? "Activating…" : "Activate and sign in";
  }

  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = emailInput ? emailInput.value.trim() : "";
    const code = codeInput ? codeInput.value.trim() : "";
    const password = passwordInput ? passwordInput.value : "";
    const confirm = confirmInput ? confirmInput.value : "";

    if (errorBox) {
      errorBox.textContent = "";
      errorBox.classList.add("hidden");
    }

    if (!email || !code) {
      showError("Enter the email address and the activation code the centre gave you.");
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
      const response = await fetch("/api/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, code, password }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.ok) {
        throw new Error(data.message || "Could not activate the account.");
      }

      window.location.href = "/portal/";
    } catch (error) {
      showError(error.message || "Unable to activate. Check your network and try again.");
      setBusy(false);
    }
  });
})();
