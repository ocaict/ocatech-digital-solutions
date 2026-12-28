(() => {
  const form = document.querySelector("#staff-accept-form");
  const tokenInput = document.querySelector("#staff-accept-token");
  const passwordInput = document.querySelector("#staff-accept-password");
  const confirmInput = document.querySelector("#staff-accept-confirm");
  const msg = document.querySelector("#staff-accept-msg");
  const forLine = document.querySelector("#staff-accept-for");
  const submitBtn = document.querySelector("#staff-accept-submit");

  const roleLabels = { owner: "Owner", desk: "Front desk", instructor: "Instructor" };
  const token = new URLSearchParams(window.location.search).get("token") || "";
  if (tokenInput) tokenInput.value = token;

  function setMsg(text, type) {
    if (!msg) return;
    msg.textContent = text;
    msg.className = `alert-box alert-${type}`;
    msg.classList.remove("hidden");
  }

  if (!token) {
    setMsg("This page needs an invite link. Open the link from your email.", "error");
    if (form) form.classList.add("hidden");
  } else {
    fetch(`/api/staff/accept?token=${encodeURIComponent(token)}`, { credentials: "same-origin" })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!ok || !data.ok) {
          setMsg(data.message || "This invite link is no longer valid. Ask the centre owner to send a new one.", "error");
          if (form) form.classList.add("hidden");
          return;
        }
        if (forLine) {
          forLine.textContent = `Invite for ${data.staff.name} (${data.staff.email}) · ${roleLabels[data.staff.role] || data.staff.role}`;
          forLine.classList.remove("hidden");
        }
      })
      .catch(() => setMsg("Could not check the invite link. Please try again.", "error"));
  }

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (msg) msg.classList.add("hidden");
      const password = passwordInput ? passwordInput.value : "";
      const confirm = confirmInput ? confirmInput.value : "";
      if (!password || password.length < 8) {
        setMsg("Use at least 8 characters with uppercase, lowercase, a number and a symbol.", "error");
        return;
      }
      if (password !== confirm) {
        setMsg("The two passwords do not match.", "error");
        if (confirmInput) confirmInput.focus();
        return;
      }
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Saving…";
      }
      try {
        const res = await fetch("/api/staff/accept", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ token, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || "Could not set the password. Please try again.");
        setMsg(data.message || "Password set. Sign in with your email and password.", "success");
        form.reset();
        form.classList.add("hidden");
        if (data.redirect) window.setTimeout(() => { window.location.href = data.redirect; }, 1200);
      } catch (err) {
        setMsg(err.message, "error");
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Set password";
        }
      }
    });
  }
})();
