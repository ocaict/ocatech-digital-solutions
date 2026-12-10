// Seminar / tutorial registration form for the Online Classroom page.
// Submits name + email to /api/{purpose}/register, then (when JAAS is enabled)
// mints a JAAS JWT and stores user details in localStorage for the join button.

(() => {
  const form = document.querySelector("#seminar-register-form");
  const msg = document.querySelector("#register-msg");
  const submitBtn = document.querySelector("#reg-submit-btn");
  const jaasEnabled = document.querySelector('meta[name="jaas-enabled"]')?.getAttribute("content") === "true";

  if (!form || !msg || !submitBtn) return;

  function show(msgText, type) {
    msg.textContent = msgText;
    msg.className = "alert-box " + (type === "error" ? "alert-error" : "alert-success");
    msg.classList.remove("hidden");
  }

  function storeUserDetails(email, name, purpose) {
    try {
      if (email) localStorage.setItem("ocatech_classroom_email", email);
      if (name) localStorage.setItem("ocatech_classroom_name", name);
      if (purpose) localStorage.setItem("ocatech_classroom_purpose", purpose);
    } catch {}
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    msg.classList.add("hidden");
    submitBtn.disabled = true;
    submitBtn.textContent = "Sending...";

    const name = form.elements.name.value.trim();
    const email = form.elements.email.value.trim();
    const purpose = form.elements.purpose.value;

    try {
      const res = await fetch(`/api/${purpose}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        show(data.message || "Registration received.", "success");

        // Store user details so the join button can mint a JWT later.
        storeUserDetails(email, name, purpose);

        // When JAAS is enabled, mint a token for the verified user.
        if (jaasEnabled) {
          try {
            const tokenRes = await fetch("/api/jaas/token", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email, name, purpose }),
            });
            const tokenData = await tokenRes.json().catch(() => ({}));
            if (tokenRes.ok && tokenData.ok && tokenData.token) {
              show((data.message || "Registration received.") + " Your classroom link is ready.", "success");
            } else {
              show((data.message || "Registration received.") + " Use the Join class button to enter the classroom.", "info");
            }
          } catch {
            show((data.message || "Registration received.") + " Use the Join class button to enter the classroom.", "info");
          }
        }
      } else {
        show(data.message || "Registration failed. Please try again.", "error");
      }
    } catch {
      show("Could not connect. Please try again.", "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Register \u2192";
    }
  });
})();
