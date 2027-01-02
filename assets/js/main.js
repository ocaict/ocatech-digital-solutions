(() => {
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector("#site-nav");
  const navGroups = nav ? [...nav.querySelectorAll(".nav-group")] : [];
  const closeMobileNav = () => {
    document.body.classList.remove("nav-open");
    toggle?.setAttribute("aria-expanded", "false");
    navGroups.forEach((group) => { group.open = false; });
  };

  if (toggle) {
    toggle.addEventListener("click", () => {
      const open = document.body.classList.toggle("nav-open");
      toggle.setAttribute("aria-expanded", String(open));
      if (!open) navGroups.forEach((group) => { group.open = false; });
    });
  }

  if (nav) {
    navGroups.forEach((group) => {
      group.addEventListener("toggle", () => {
        if (!group.open) return;
        navGroups.forEach((other) => { if (other !== group && other.open) other.open = false; });
      });
    });

    document.addEventListener("click", (event) => {
      navGroups.forEach((group) => {
        if (group.open && !group.contains(event.target)) group.open = false;
      });
      if (document.body.classList.contains("nav-open")
        && !event.target.closest(".site-nav")
        && !event.target.closest(".menu-toggle")) {
        closeMobileNav();
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      const openGroup = navGroups.find((group) => group.open);
      if (openGroup) {
        openGroup.open = false;
        openGroup.querySelector("summary")?.focus();
        return;
      }
      if (document.body.classList.contains("nav-open")) {
        closeMobileNav();
        toggle?.focus();
      }
    });

    nav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        if (document.body.classList.contains("nav-open")) closeMobileNav();
      });
    });
  }

  // Signed-in header: swap "Sign in" for an account menu once a session is confirmed.
  function clearSignedInHint() {
    document.cookie = "ocatech_signed_in=; Path=/; Max-Age=0; SameSite=Lax; Secure";
  }
  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (form && form.getAttribute && form.getAttribute("action") === "/portal/logout") clearSignedInHint();
  }, true);
  document.querySelector("#portal-logout-btn")?.addEventListener("click", clearSignedInHint);

  async function enhanceSignedInNav() {
    if (!nav) return;
    let data = null;
    try {
      const res = await fetch("/api/portal/session", { credentials: "same-origin" });
      data = await res.json();
    } catch {
      return;
    }
    if (!data || !data.signedIn) {
      clearSignedInHint();
      return;
    }
    const actions = nav.querySelector(".nav-actions");
    const portalLink = actions?.querySelector(".nav-portal-link");
    if (!actions || !portalLink) return;

    const staff = Boolean(data.staff);
    const isOwner = staff && (data.role === "owner" || data.role === "admin");

    const details = document.createElement("details");
    details.className = "nav-group nav-account";
    const summary = document.createElement("summary");
    summary.className = "nav-trigger";
    const label = document.createElement("span");
    label.textContent = staff ? (isOwner ? "Admin" : "Staff") : "My account";
    summary.append(label);
    summary.insertAdjacentHTML("beforeend", '<svg class="nav-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>');
    details.append(summary);

    const menu = document.createElement("div");
    menu.className = "nav-menu";
    const nameEl = document.createElement("p");
    nameEl.className = "nav-account-hello";
    nameEl.textContent = data.name ? `Signed in as ${data.name}` : "Signed in";
    menu.append(nameEl);

    const path = location.pathname;
    const links = staff
      ? [[isOwner ? "Admin dashboard" : "Staff dashboard", "/staff/", path === "/staff/" || path === "/staff"]]
      : [
        ["My account", "/portal/", path === "/portal/" || path === "/portal"],
        ["My courses", "/portal/courses/", path.startsWith("/portal/courses/")],
        ["Live classes", "/portal/live/", path.startsWith("/portal/live/")],
        ["Profile", "/portal/profile/", path.startsWith("/portal/profile/")],
      ];
    links.forEach(([text, href, current]) => {
      const link = document.createElement("a");
      link.href = href;
      link.textContent = text;
      if (current) link.setAttribute("aria-current", "page");
      menu.append(link);
    });

    const form = document.createElement("form");
    form.method = "post";
    form.action = staff ? "/api/portal/admin?action=logout" : "/portal/logout";
    if (staff) {
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        try {
          await fetch("/api/portal/admin?action=logout", { method: "POST", credentials: "same-origin" });
        } finally {
          window.location.href = "/";
        }
      });
    }
    const button = document.createElement("button");
    button.type = "submit";
    button.className = "nav-signout";
    button.textContent = "Sign out";
    form.append(button);
    menu.append(form);
    details.append(menu);

    portalLink.replaceWith(details);
    navGroups.push(details);
    details.addEventListener("toggle", () => {
      if (!details.open) return;
      navGroups.forEach((other) => { if (other !== details && other.open) other.open = false; });
    });
  }
  enhanceSignedInNav();

  const courseList = document.querySelector("#course-list");
  if (courseList) {
    const track = new URLSearchParams(location.search).get("track") || "all";
    courseList.querySelectorAll("[data-course-track]").forEach((row) => {
      row.hidden = track !== "all" && row.dataset.courseTrack !== track;
    });
    document.querySelectorAll("[data-track-filter]").forEach((link) => {
      if (link.dataset.trackFilter === track) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  }

  const chatButton = document.querySelector(".chat-open");
  if (chatButton && !document.querySelector("meta[name='chat-src']")?.content) {
    chatButton.disabled = true;
  }

  chatButton?.addEventListener("click", () => {
    if (window.OCATECH_CHAT_READY) return;
    window.OCATECH_CHAT_READY = true;
    const src = document.querySelector("meta[name='chat-src']")?.content;
    if (!src) return;
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    document.head.append(script);
    track("chat_open");
  }, { once: true });

  // Attribution capture
  try {
    const params = new URLSearchParams(location.search);
    ["utm_source", "utm_medium", "utm_campaign"].forEach((key) => {
      const val = params.get(key);
      if (val) sessionStorage.setItem(`ocatech_${key}`, val);
    });
    if (document.referrer && !sessionStorage.getItem("ocatech_referrer")) {
      try {
        const refUrl = new URL(document.referrer, location.href);
        if (refUrl.origin !== location.origin) {
          sessionStorage.setItem("ocatech_referrer", document.referrer);
        }
      } catch { }
    }
  } catch { }

  // Click tracking via sendBeacon
  function track(event) {
    try {
      navigator.sendBeacon("/api/track", JSON.stringify({ event, page: location.pathname }));
    } catch { }
  }

  document.querySelectorAll("[data-track]").forEach((el) => {
    el.addEventListener("click", () => track(el.dataset.track));
  });

  // Tutorial category filtering
  const tutFilters = document.querySelectorAll("[data-tutorial-filter]");
  const tutCards = document.querySelectorAll("[data-tutorial-track]");
  if (tutFilters.length && tutCards.length) {
    tutFilters.forEach((chip) => {
      chip.addEventListener("click", () => {
        const cat = chip.dataset.tutorialFilter;
        tutFilters.forEach((c) => c.classList.toggle("active", c === chip));
        tutCards.forEach((card) => {
          card.hidden = cat !== "all" && card.dataset.tutorialTrack !== cat;
        });
      });
    });
  }

  // Click-to-play video embeds
  document.querySelectorAll(".video-embed-box").forEach((box) => {
    box.addEventListener("click", () => {
      const id = box.dataset.videoId;
      if (!id || box.classList.contains("playing")) return;
      box.classList.add("playing");
      const iframe = document.createElement("iframe");
      iframe.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
      iframe.title = "YouTube video player";
      iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      iframe.allowFullscreen = true;
      box.innerHTML = "";
      box.append(iframe);
    });
  });

  // Shared strong-password check for portal activation, reset, change-password, and staff forms.
  window.validateStrongPassword = (password, email = "") => {
    const value = String(password || "");
    const policyMsg = "Use at least 8 characters with uppercase, lowercase, a number, and a symbol (for example !@#$).";
    if (value.length < 8 || !/[A-Z]/.test(value) || !/[a-z]/.test(value) || !/\d/.test(value) || !/[^A-Za-z0-9\s]/.test(value)) {
      return policyMsg;
    }
    if (value.length > 128) return "Use 128 characters or fewer.";
    if (/(.)\1{3,}/.test(value)) return "Avoid repeating the same character four or more times in a row.";
    const lower = value.toLowerCase();
    const localPart = String(email || "").trim().toLowerCase().split("@")[0];
    if (localPart && localPart.length >= 4 && lower.includes(localPart)) {
      return "Do not include your email address in the password.";
    }
    if (lower.includes("ocatech")) return "Do not use the centre name in the password.";
    return "";
  };

})();
