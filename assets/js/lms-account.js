// LMS account shell: mobile sidebar drawer and course project file upload.
// The pages work without JavaScript; this only improves them.
(() => {
  const shell = document.querySelector("[data-lms-account]");
  if (shell) {
    const button = shell.querySelector("[data-account-menu]");
    const sidebar = shell.querySelector("#lms-sidebar");
    const backdrop = shell.querySelector("[data-account-close]");
    const setOpen = (open, moveFocus = true) => {
      if (button) button.setAttribute("aria-expanded", open ? "true" : "false");
      if (sidebar) sidebar.classList.toggle("is-open", open);
      if (backdrop) backdrop.hidden = !open;
      document.body.classList.toggle("lms-drawer-open", open);
      if (!moveFocus) return;
      if (open && sidebar) {
        const first = sidebar.querySelector("a, button");
        if (first) first.focus();
      } else if (button) {
        button.focus();
      }
    };
    if (button && sidebar) {
      button.addEventListener("click", () => {
        setOpen(button.getAttribute("aria-expanded") !== "true");
      });
      if (backdrop) backdrop.addEventListener("click", () => setOpen(false));
      sidebar.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setOpen(false, false)));
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && button.getAttribute("aria-expanded") === "true") setOpen(false);
        if (event.key !== "Tab" || button.getAttribute("aria-expanded") !== "true") return;
        const focusable = [...sidebar.querySelectorAll("a, button, input, select, textarea")].filter((el) => !el.hasAttribute("disabled"));
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      });
    }
  }

  // Account chip menu: close on outside click or Escape.
  const userMenus = [...document.querySelectorAll("[data-user-menu]")];
  if (userMenus.length) {
    document.addEventListener("click", (event) => {
      userMenus.forEach((menu) => {
        if (menu.open && !menu.contains(event.target)) menu.open = false;
      });
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      const openMenu = userMenus.find((menu) => menu.open);
      if (!openMenu) return;
      openMenu.open = false;
      const summary = openMenu.querySelector("summary");
      if (summary) summary.focus();
    });
  }

  // Fill the account name, email and avatar from the light session check.
  if (document.querySelector("[data-account-name], [data-account-email]")) {
    (async () => {
      try {
        const res = await fetch("/api/portal/session", { credentials: "same-origin" });
        const data = await res.json().catch(() => ({}));
        if (!data || !data.signedIn) return;
        const name = String(data.name || "").trim();
        document.querySelectorAll("[data-account-name]").forEach((el) => {
          const current = el.textContent.trim();
          if (name && (!current || current === "My account")) el.textContent = name;
        });
        document.querySelectorAll("[data-account-email]").forEach((el) => {
          if (!el.textContent.trim() && data.email) el.textContent = String(data.email).trim();
        });
        if (name) {
          document.querySelectorAll("[data-account-initial]").forEach((el) => {
            el.textContent = name.slice(0, 1).toUpperCase();
          });
        }
      } catch {}
    })();
  }

  const projectForm = document.querySelector("[data-project-form]");
  if (!projectForm) return;
  const fileInput = projectForm.querySelector("[data-project-file]");
  const urlInput = projectForm.querySelector("[data-project-url]");
  const linkInput = projectForm.querySelector("[data-project-link]");
  const uploadNote = projectForm.querySelector("[data-project-upload-note]");
  if (linkInput && urlInput) {
    linkInput.addEventListener("input", () => {
      urlInput.value = linkInput.value.trim();
    });
  }
  document.querySelectorAll("[data-quiz-timer]").forEach((timer) => {
    const text = timer.querySelector("[data-quiz-timer-text]");
    let seconds = Number(timer.getAttribute("data-seconds") || 0);
    if (!text || !Number.isFinite(seconds) || seconds <= 0) return;
    const paint = () => {
      const minutes = Math.floor(seconds / 60);
      const rest = seconds % 60;
      text.textContent = `${minutes}:${String(rest).padStart(2, "0")}`;
      timer.classList.toggle("is-low", seconds <= 60);
    };
    paint();
    const id = setInterval(() => {
      seconds = Math.max(0, seconds - 1);
      paint();
      if (seconds <= 0) clearInterval(id);
    }, 1000);
  });

  if (fileInput && urlInput) {
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      if (uploadNote) uploadNote.textContent = "Uploading file…";
      const data = new FormData();
      data.set("file", file);
      data.set("purpose", "submissions");
      try {
        const res = await fetch("/api/portal/upload", {
          method: "POST",
          credentials: "same-origin",
          body: data,
        });
        const result = await res.json().catch(() => ({}));
        if (!res.ok || !result.ok) throw new Error(result.message || "Could not upload the file.");
        urlInput.value = result.url || "";
        if (linkInput) linkInput.value = "";
        if (uploadNote) uploadNote.textContent = `Uploaded: ${result.filename || file.name}`;
      } catch (error) {
        if (uploadNote) uploadNote.textContent = error.message || "Could not upload the file.";
      }
    });
  }
})();
