(() => {
  const form = document.querySelector("#portal-login-form");
  const identifierInput = document.querySelector("#login-identifier");
  const secretInput = document.querySelector("#login-secret");
  const submitBtn = document.querySelector("#login-submit-btn");
  const continueBtn = document.querySelector("#login-continue-btn");
  const emailGroup = document.querySelector("#login-email-group");
  const passwordBlock = document.querySelector("#login-password-block");
  const completeBlock = document.querySelector("#login-complete-block");
  const completeLink = document.querySelector("#login-complete-link");
  const errorBox = document.querySelector("#login-error-msg");
  const identifierError = document.querySelector("#login-identifier-error");
  const secretError = document.querySelector("#login-secret-error");
  const changeEmailBtn = document.querySelector("#login-change-email-btn");
  const passwordToggle = document.querySelector("#login-password-toggle");

  // A safe place to go after sign-in. Same-site paths only; never another site.
  const loginParams = new URLSearchParams(window.location.search);
  const rawNext = String(loginParams.get("next") || "");
  const blockedNext = /^\/portal\/(login|register|activate|reset)(\/|$|\?)/.test(rawNext);
  const nextUrl = rawNext.startsWith("/") && !rawNext.startsWith("//") && !blockedNext
    ? rawNext
    : "/portal/";

  // Already signed in? Go straight to the dashboard.
  (async () => {
    try {
      const res = await fetch("/api/portal/session", { credentials: "same-origin" });
      if (res.ok) {
        const data = await res.json();
        if (data.ok && data.signedIn && (!data.staff || nextUrl.startsWith("/staff"))) {
          setTimeout(() => { window.location.href = nextUrl; }, 100);
        }
      }
    } catch {}
  })();

  function showError(message) {
    if (!errorBox) return;
    errorBox.textContent = message;
    errorBox.classList.remove("hidden");
    errorBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function hideError() {
    if (!errorBox) return;
    errorBox.textContent = "";
    errorBox.classList.add("hidden");
  }

  function setFieldError(input, errorEl, msg) {
    if (input) {
      input.classList.add("field-error");
      input.setAttribute("aria-invalid", "true");
    }
    if (errorEl) {
      errorEl.textContent = msg;
      errorEl.classList.remove("hidden");
    }
  }

  function clearFieldError(input, errorEl) {
    if (input) {
      input.classList.remove("field-error");
      input.removeAttribute("aria-invalid");
    }
    if (errorEl) {
      errorEl.textContent = "";
      errorEl.classList.add("hidden");
    }
  }

  function clearAllFieldErrors() {
    clearFieldError(identifierInput, identifierError);
    clearFieldError(secretInput, secretError);
  }

  identifierInput?.addEventListener("input", () => {
    clearFieldError(identifierInput, identifierError);
    hideError();
  });
  secretInput?.addEventListener("input", () => {
    clearFieldError(secretInput, secretError);
    hideError();
  });

  function setBusy(button, busy, busyText, idleText) {
    if (!button) return;
    button.disabled = busy;
    button.textContent = busy ? busyText : idleText;
  }

  function setStep(step) {
    if (step === "email") {
      if (emailGroup) emailGroup.classList.remove("hidden");
      if (continueBtn) continueBtn.classList.remove("hidden");
      if (passwordBlock) passwordBlock.classList.add("hidden");
      if (completeBlock) completeBlock.classList.add("hidden");
      if (changeEmailBtn) changeEmailBtn.classList.add("hidden");
    } else {
      if (emailGroup) emailGroup.classList.add("hidden");
      if (continueBtn) continueBtn.classList.add("hidden");
      if (changeEmailBtn) changeEmailBtn.classList.remove("hidden");
    }
  }

  async function checkEmail() {
    hideError();
    clearAllFieldErrors();
    const email = identifierInput ? identifierInput.value.trim() : "";
    if (!email) {
      setFieldError(identifierInput, identifierError, "Enter your email address.");
      if (identifierInput) identifierInput.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setFieldError(identifierInput, identifierError, "Enter a valid email address, like you@example.com.");
      if (identifierInput) identifierInput.focus();
      return;
    }

    setBusy(continueBtn, true, "Checking…", "Continue");
    try {
      const response = await fetch("/api/auth/check-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        throw new Error(data.message || "Could not check this email. Please try again.");
      }

      setStep("checked");
      if (data.status === "needs-completion") {
        if (completeBlock) completeBlock.classList.remove("hidden");
        if (passwordBlock) passwordBlock.classList.add("hidden");
        if (completeLink) {
          completeLink.href = "/portal/complete-registration/?email=" + encodeURIComponent(email);
          completeLink.focus();
        }
      } else {
        // Registered or unknown: show password so both behave the same.
        if (passwordBlock) passwordBlock.classList.remove("hidden");
        if (completeBlock) completeBlock.classList.add("hidden");
        if (secretInput) secretInput.focus();
      }
    } catch (err) {
      showError(err.message || "Unable to check the email. Check your network and try again.");
    } finally {
      setBusy(continueBtn, false, "", "Continue");
    }
  }

  if (!form) return;

  if (continueBtn) {
    continueBtn.addEventListener("click", (event) => {
      event.preventDefault();
      checkEmail();
    });
  }

  if (identifierInput) {
    identifierInput.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      if (passwordBlock && !passwordBlock.classList.contains("hidden")) return;
      event.preventDefault();
      checkEmail();
    });
  }

  if (changeEmailBtn) {
    changeEmailBtn.addEventListener("click", () => {
      clearAllFieldErrors();
      hideError();
      if (secretInput) secretInput.value = "";
      if (completeLink) completeLink.href = "/portal/complete-registration/";
      setStep("email");
      if (identifierInput) {
        identifierInput.focus();
        identifierInput.select();
      }
    });
  }

  if (passwordToggle && secretInput) {
    passwordToggle.addEventListener("click", () => {
      const show = secretInput.type === "password";
      secretInput.type = show ? "text" : "password";
      passwordToggle.textContent = show ? "Hide" : "Show";
      passwordToggle.setAttribute("aria-label", show ? "Hide password" : "Show password");
      passwordToggle.setAttribute("aria-pressed", String(show));
      secretInput.focus();
    });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    // Enter in the email box before the password step runs the email check.
    if (!passwordBlock || passwordBlock.classList.contains("hidden")) {
      if (completeBlock && !completeBlock.classList.contains("hidden")) return;
      checkEmail();
      return;
    }

    if (!identifierInput || !secretInput) return;

    const email = identifierInput.value.trim();
    const password = secretInput.value;

    hideError();
    clearAllFieldErrors();

    let firstBad = null;
    if (!email) {
      setFieldError(identifierInput, identifierError, "Enter your email address.");
      firstBad = identifierInput;
    }
    if (!password) {
      setFieldError(secretInput, secretError, "Enter your password.");
      if (!firstBad) firstBad = secretInput;
    }
    if (firstBad) {
      firstBad.focus();
      return;
    }

    setBusy(submitBtn, true, "Signing in…", "Sign in");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json().catch(() => ({}));

      if (data && data.needsVerification && email) {
        window.location.href = `/portal/register/?email=${encodeURIComponent(email)}&step=verify`;
        return;
      }

      if (!response.ok || !data.ok) {
        if (response.status === 401) {
          setFieldError(secretInput, secretError, data.message || "Email or password is incorrect.");
          secretInput.focus();
        } else {
          showError(data.message || "Email or password is incorrect.");
        }
        setBusy(submitBtn, false, "", "Sign in");
        return;
      }

      document.cookie = "ocatech_signed_in=1; Path=/; Max-Age=1209600; SameSite=Lax; Secure";
      window.location.href = data.redirect || nextUrl;
    } catch (error) {
      showError(error.message || "Unable to sign in. Check your network and try again.");
      setBusy(submitBtn, false, "", "Sign in");
    }
  });
})();
