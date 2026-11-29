(() => {
  const form = document.querySelector("#portal-login-form");
  const identifierInput = document.querySelector("#login-identifier");
  const pinInput = document.querySelector("#login-pin");
  const submitBtn = document.querySelector("#login-submit-btn");
  const errorBox = document.querySelector("#login-error-msg");
  const waResetLink = document.querySelector("#wa-reset-pin-link");

  // Check if student already has active session
  (async () => {
    try {
      const res = await fetch("/api/portal/me", { credentials: "same-origin" });
      if (res.ok) {
        const data = await res.json();
        if (data.ok && data.student) {
          window.location.href = "/portal/";
        }
      }
    } catch {}
  })();

  // Dynamically update WhatsApp reset link with entered phone or ID
  if (identifierInput && waResetLink) {
    identifierInput.addEventListener("input", () => {
      const val = identifierInput.value.trim();
      const baseMsg = val
        ? `Hello OCATECH, I need help resetting my Student Portal PIN. My registered phone/ID is: ${val}`
        : "Hello OCATECH, I need help resetting my Student Portal PIN.";
      waResetLink.href = `https://wa.me/2348165321429?text=${encodeURIComponent(baseMsg)}`;
    });
  }

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!identifierInput || !pinInput) return;

      const identifier = identifierInput.value.trim();
      const pin = pinInput.value.trim();

      if (errorBox) {
        errorBox.textContent = "";
        errorBox.classList.add("hidden");
      }

      if (!identifier) {
        showError("Please enter your registered phone number or Student ID.");
        identifierInput.focus();
        return;
      }

      if (!pin || pin.length < 4) {
        showError("Please enter your 4-digit PIN (default is the last 4 digits of your phone).");
        pinInput.focus();
        return;
      }

      const origText = submitBtn ? submitBtn.textContent : "Logging in...";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Verifying Credentials...";
      }

      try {
        const res = await fetch("/api/portal/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ identifier, pin }),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok || !data.ok) {
          throw new Error(data.message || "Invalid phone number or PIN. Please try again.");
        }

        // Login successful: redirect to student dashboard
        window.location.href = "/portal/";
      } catch (err) {
        showError(err.message || "Unable to sign in. Please check your network and try again.");
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = origText;
        }
      }
    });
  }

  function showError(msg) {
    if (!errorBox) return;
    errorBox.textContent = msg;
    errorBox.classList.remove("hidden");
    errorBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
})();
