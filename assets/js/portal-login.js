(() => {
  const form = document.querySelector("#portal-login-form");
  const identifierInput = document.querySelector("#login-identifier");
  const secretInput = document.querySelector("#login-secret");
  const submitBtn = document.querySelector("#login-submit-btn");
  const errorBox = document.querySelector("#login-error-msg");
  const waResetLink = document.querySelector("#wa-reset-link");

  // A safe place to go after sign-in. Same-site paths only; never another site.
  const loginParams = new URLSearchParams(window.location.search);
  const rawNext = String(loginParams.get("next") || "");
  const nextUrl = rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/portal")
    ? rawNext
    : "/portal/";

  // Already signed in? Go straight to the dashboard.
  (async () => {
    try {
      const res = await fetch("/api/portal/me", { credentials: "same-origin" });
      if (res.ok) {
        const data = await res.json();
        if (data.ok && (data.student || data.account)) {
          // Delay redirect slightly to allow cookie to be fully set
          setTimeout(() => { window.location.href = nextUrl; }, 100);
        }
      }
    } catch {}
  })();

  if (identifierInput && waResetLink) {
    identifierInput.addEventListener("input", () => {
      const value = identifierInput.value.trim();
      const message = value
        ? `Hello OCATECH, I need help signing in to my OCATECH account. My email is: ${value}`
        : "Hello OCATECH, I need help signing in to my OCATECH account.";
      waResetLink.href = `https://wa.me/2348165321429?text=${encodeURIComponent(message)}`;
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
    submitBtn.textContent = busy ? "Signing in…" : "Sign in";
  }

  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!identifierInput || !secretInput) return;

    const email = identifierInput.value.trim();
    const password = secretInput.value;

    if (errorBox) {
      errorBox.textContent = "";
      errorBox.classList.add("hidden");
    }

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

    setBusy(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json().catch(() => ({}));

      // Email not confirmed yet: go to the code step on the sign-up page.
      if (data && data.needsVerification && email) {
        window.location.href = `/portal/register/?email=${encodeURIComponent(email)}&step=verify`;
        return;
      }

      if (!response.ok || !data.ok) {
        throw new Error(data.message || "Email or password is incorrect.");
      }

      window.location.href = nextUrl;
    } catch (error) {
      showError(error.message || "Unable to sign in. Check your network and try again.");
      setBusy(false);
    }
  });
})();
