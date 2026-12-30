(() => {
  const form = document.querySelector("#complete-form");
  const emailInput = document.querySelector("#complete-email");
  const codeInput = document.querySelector("#complete-code");
  const nameInput = document.querySelector("#complete-name");
  const phoneInput = document.querySelector("#complete-phone");
  const passwordInput = document.querySelector("#complete-password");
  const confirmInput = document.querySelector("#complete-confirm");
  const submitBtn = document.querySelector("#complete-submit-btn");
  const errorBox = document.querySelector("#complete-error-msg");

  const params = new URLSearchParams(window.location.search);
  const presetEmail = params.get("email");
  if (presetEmail && emailInput) emailInput.value = presetEmail;

  if (codeInput) {
    codeInput.addEventListener("input", () => {
      const cleaned = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
      codeInput.value = cleaned.length > 5 ? `${cleaned.slice(0, 5)}-${cleaned.slice(5)}` : cleaned;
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
