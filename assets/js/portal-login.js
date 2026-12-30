(() => {
  const form = document.querySelector("#portal-login-form");
  const identifierInput = document.querySelector("#login-identifier");
  const secretInput = document.querySelector("#login-secret");
  const submitBtn = document.querySelector("#login-submit-btn");
  const continueBtn = document.querySelector("#login-continue-btn");
  const passwordBlock = document.querySelector("#login-password-block");
  const completeBlock = document.querySelector("#login-complete-block");
  const completeLink = document.querySelector("#login-complete-link");
  const errorBox = document.querySelector("#login-error-msg");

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
      const res = await fetch("/api/portal/me", { credentials: "same-origin" });
      if (res.ok) {
        const data = await res.json();
        if (data.ok && (data.student || data.account)) {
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

  function setBusy(button, busy, busyText, idleText) {
    if (!button) return;
    button.disabled = busy;
    button.textContent = busy ? busyText : idleText;
  }

  if (!form) return;

  if (continueBtn) {
    continueBtn.addEventListener("click", async (event) => {
      event.preventDefault();
      hideError();
      const email = identifierInput ? identifierInput.value.trim() : "";
      if (!email) {
        showError("Enter your email address.");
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

        if (data.status === "needs-completion") {
          // Hide the email input and Continue button once the email is checked.
          if (identifierInput) {
            const emailGroup = identifierInput.closest(".form-group");
            if (emailGroup) emailGroup.classList.add("hidden");
          }
          if (continueBtn) continueBtn.classList.add("hidden");
          if (completeBlock) completeBlock.classList.remove("hidden");
          if (passwordBlock) passwordBlock.classList.add("hidden");
          if (completeLink) {
            completeLink.href = "/portal/complete-registration/?email=" + encodeURIComponent(email);
          }
        } else if (data.status === "registered") {
          if (passwordBlock) passwordBlock.classList.remove("hidden");
          if (completeBlock) completeBlock.classList.add("hidden");
          if (secretInput) secretInput.focus();
        } else {
          // Unknown: show password anyway so behaviour is consistent.
          if (passwordBlock) passwordBlock.classList.remove("hidden");
          if (completeBlock) completeBlock.classList.add("hidden");
          if (secretInput) secretInput.focus();
        }
      } catch (err) {
        showError(err.message || "Unable to check the email. Check your network and try again.");
      } finally {
        setBusy(continueBtn, false, "", "Continue");
      }
    });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!identifierInput || !secretInput) return;

    const email = identifierInput.value.trim();
    const password = secretInput.value;

    hideError();

    if (!email) {
      showError("Enter your email address.");
      identifierInput.focus();
      return;
    }

    if (!password) {
      showError("Enter your password.");
      secretInput.focus();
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
        throw new Error(data.message || "Email or password is incorrect.");
      }

      window.location.href = data.redirect || nextUrl;
    } catch (error) {
      showError(error.message || "Unable to sign in. Check your network and try again.");
      setBusy(submitBtn, false, "", "Sign in");
    }
  });
})();
