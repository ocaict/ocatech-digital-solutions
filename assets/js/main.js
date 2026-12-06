(() => {
  const toggle = document.querySelector(".menu-toggle");
  if (toggle) {
    toggle.addEventListener("click", () => {
      const open = document.body.classList.toggle("nav-open");
      toggle.setAttribute("aria-expanded", String(open));
    });
  }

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
      } catch {}
    }
  } catch {}

  // Click tracking via sendBeacon
  function track(event) {
    try {
      navigator.sendBeacon("/api/track", JSON.stringify({ event, page: location.pathname }));
    } catch {}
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

  // Blog category filtering
  const blogFilters = document.querySelectorAll("[data-blog-filter]");
  const blogCards = document.querySelectorAll("[data-blog-category]");
  if (blogFilters.length && blogCards.length) {
    blogFilters.forEach((chip) => {
      chip.addEventListener("click", () => {
        const cat = chip.dataset.blogFilter;
        blogFilters.forEach((c) => c.classList.toggle("active", c === chip));
        blogCards.forEach((card) => {
          card.hidden = cat !== "all" && card.dataset.blogCategory !== cat;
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

  // Blog TOC smooth scroll & scrollspy
  const tocLinks = document.querySelectorAll(".toc-list a[href^='#']");
  if (tocLinks.length) {
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    tocLinks.forEach((link) => {
      link.addEventListener("click", (e) => {
        const targetId = link.getAttribute("href")?.slice(1);
        const targetEl = targetId ? document.getElementById(targetId) : null;
        if (!targetEl) return;

        e.preventDefault();
        targetEl.scrollIntoView({
          behavior: prefersReducedMotion ? "auto" : "smooth",
          block: "start",
        });

        if (history.pushState) {
          history.pushState(null, "", `#${targetId}`);
        } else {
          location.hash = targetId;
        }

        targetEl.setAttribute("tabindex", "-1");
        targetEl.focus({ preventScroll: true });
      });
    });

    const headings = Array.from(tocLinks)
      .map((link) => {
        const id = link.getAttribute("href")?.slice(1);
        return id ? document.getElementById(id) : null;
      })
      .filter(Boolean);

    if (headings.length && "IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const activeId = entry.target.id;
              tocLinks.forEach((link) => {
                const isMatch = link.getAttribute("href") === `#${activeId}`;
                link.classList.toggle("active", isMatch);
                if (isMatch) link.setAttribute("aria-current", "location");
                else link.removeAttribute("aria-current");
              });
            }
          });
        },
        { rootMargin: "-80px 0px -65% 0px", threshold: 0 }
      );

      headings.forEach((h) => observer.observe(h));
    }
  }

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

  // Prospectus Print Handler
  const printProspectusBtn = document.querySelector("#print-prospectus-btn");
  if (printProspectusBtn) {
    printProspectusBtn.addEventListener("click", () => window.print());
  }
})();
