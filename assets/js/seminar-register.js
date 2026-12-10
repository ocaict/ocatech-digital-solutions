// Seminar / tutorial registration form for the Online Classroom page.
// Submits name + email to /api/{purpose}/register and shows inline feedback.

(() => {
  const form = document.querySelector("#seminar-register-form");
  const msg = document.querySelector("#register-msg");
  const submitBtn = document.querySelector("#reg-submit-btn");
  if (!form || !msg || !submitBtn) return;

  function show(msgText, type) {
    msg.textContent = msgText;
    msg.className = "alert-box " + (type === "error" ? "alert-error" : "alert-success");
    msg.classList.remove("hidden");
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
        form.reset();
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
