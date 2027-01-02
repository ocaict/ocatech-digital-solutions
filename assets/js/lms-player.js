// Learner course player: outline drawer, lesson progress and activity (Phase 2).
// The pages work without JavaScript; this only improves them.
(() => {
  // Mobile outline drawer.
  const shell = document.querySelector("[data-lms-player-shell]");
  if (shell) {
    const button = shell.querySelector("[data-outline-menu]");
    const outline = shell.querySelector("#lms-outline");
    const backdrop = shell.querySelector("[data-outline-close]");
    if (button && outline) {
      const setOpen = (open, moveFocus = true) => {
        button.setAttribute("aria-expanded", open ? "true" : "false");
        outline.classList.toggle("is-open", open);
        if (backdrop) backdrop.hidden = !open;
        document.body.classList.toggle("lms-drawer-open", open);
        if (!moveFocus) return;
        if (open) {
          const current = outline.querySelector('[aria-current="page"]');
          const first = current || outline.querySelector("a, button");
          if (first) {
            first.focus();
            if (current && typeof current.scrollIntoView === "function") {
              current.scrollIntoView({ block: "center" });
            }
          }
        } else {
          button.focus();
        }
      };
      button.addEventListener("click", () => {
        setOpen(button.getAttribute("aria-expanded") !== "true");
      });
      if (backdrop) backdrop.addEventListener("click", () => setOpen(false));
      outline.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setOpen(false, false)));
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && button.getAttribute("aria-expanded") === "true") setOpen(false);
        if (event.key !== "Tab" || button.getAttribute("aria-expanded") !== "true") return;
        const focusable = [...outline.querySelectorAll("a, button, input, select, textarea")].filter((el) => !el.hasAttribute("disabled"));
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      });
    }
  }

  // Outline search: filter lesson and quiz rows. Hidden without JavaScript.
  const searchWrap = shell ? shell.querySelector("[data-outline-search]") : null;
  if (searchWrap) {
    const input = searchWrap.querySelector("[data-outline-search-input]");
    const status = searchWrap.querySelector("[data-outline-search-status]");
    const modules = shell.querySelectorAll(".lms-outline-module");
    if (input) {
      searchWrap.hidden = false;
      const apply = () => {
        const query = input.value.trim().toLowerCase();
        let shown = 0;
        modules.forEach((module) => {
          const title = module.querySelector(".lms-outline-module-title");
          const details = module.querySelector(".lms-outline-details");
          const moduleMatch = Boolean(query) && title && title.textContent.toLowerCase().includes(query);
          let moduleShown = 0;
          module.querySelectorAll(".lms-outline-item").forEach((item) => {
            const match = !query || moduleMatch || (item.textContent || "").toLowerCase().includes(query);
            item.hidden = !match;
            if (match) moduleShown += 1;
          });
          module.hidden = Boolean(query) && moduleShown === 0;
          if (details && query && moduleShown > 0) details.open = true;
          shown += moduleShown;
        });
        if (status) status.textContent = query && shown === 0 ? "No lessons match." : "";
      };
      input.addEventListener("input", apply);
    }
  }

  // Keep one course outline module open and make module headers easy to scan.
  const outlineNav = shell ? shell.querySelector(".lms-outline-nav") : null;
  if (outlineNav) {
    const details = [...outlineNav.querySelectorAll("[data-outline-module]")];
    details.forEach((detail) => {
      detail.addEventListener("toggle", () => {
        if (!detail.open) return;
        details.forEach((other) => {
          if (other !== detail) other.open = false;
        });
      });
    });
    const summaries = details.map((detail) => detail.querySelector(".lms-outline-module-head")).filter(Boolean);
    summaries.forEach((summary, index) => {
      summary.setAttribute("tabindex", "0");
      summary.addEventListener("keydown", (event) => {
        let targetIndex = null;
        if (event.key === "ArrowDown") targetIndex = Math.min(summaries.length - 1, index + 1);
        if (event.key === "ArrowUp") targetIndex = Math.max(0, index - 1);
        if (event.key === "Home") targetIndex = 0;
        if (event.key === "End") targetIndex = summaries.length - 1;
        if (targetIndex !== null) {
          event.preventDefault();
          summaries[targetIndex].focus();
        }
        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
          event.preventDefault();
          const detail = summaries[index].closest("details");
          if (detail) detail.open = event.key === "ArrowRight";
        }
      });
    });
  }

  // Lesson section navigation and reading progress.
  if (shell) {
    const toc = shell.querySelector("[data-lms-lesson-toc]");
    if (toc && window.matchMedia("(min-width: 901px)").matches) toc.open = true;
    if (toc) {
      toc.querySelectorAll("nav a").forEach((link) => {
        link.addEventListener("click", () => {
          if (window.matchMedia("(max-width: 900px)").matches) toc.open = false;
        });
      });
    }
    const body = shell.querySelector("[data-lms-body]");
    const progress = shell.querySelector("[data-lms-reading-progress]");
    const bar = progress ? progress.querySelector("[data-lms-reading-bar]") : null;
    const label = progress ? progress.querySelector("[data-lms-reading-label]") : null;
    if (body && bar && label) {
      let frame = 0;
      const update = () => {
        frame = 0;
        const rect = body.getBoundingClientRect();
        const viewportLine = Math.min(window.innerHeight * 0.72, window.innerHeight - 96);
        const height = Math.max(1, rect.height);
        const travelled = viewportLine - rect.top;
        const percent = Math.max(0, Math.min(100, Math.round((travelled / height) * 100)));
        bar.value = percent;
        bar.textContent = `${percent}%`;
        bar.setAttribute("aria-label", `Lesson reading progress (${percent}%)`);
        label.textContent = `${percent}% read`;
      };
      const requestUpdate = () => {
        if (!frame) frame = window.requestAnimationFrame(update);
      };
      window.addEventListener("scroll", requestUpdate, { passive: true });
      window.addEventListener("resize", requestUpdate);
      update();
    }
  }

  // Private lesson notes drawer.
  if (shell) {
    const trigger = shell.querySelector("[data-notes-menu]");
    const drawer = shell.querySelector("#lms-notes-drawer");
    const backdrop = shell.querySelector("[data-notes-close][class*=\"backdrop\"]");
    const closeButton = shell.querySelector(".lms-notes-close[data-notes-close]");
    const fallback = shell.querySelector("[data-lms-notes-fallback]");
    const form = drawer ? drawer.querySelector("[data-lms-notes-form]") : null;
    const input = drawer ? drawer.querySelector("[data-lms-notes-input]") : null;
    const count = drawer ? drawer.querySelector("[data-lms-notes-count]") : null;
    const status = drawer ? drawer.querySelector("[data-lms-notes-status]") : null;
    if (trigger && drawer) {
      trigger.hidden = false;
      if (fallback) fallback.hidden = true;
      const setOpen = (open, moveFocus = true) => {
        trigger.setAttribute("aria-expanded", open ? "true" : "false");
        drawer.hidden = !open;
        if (backdrop) backdrop.hidden = !open;
        document.body.classList.toggle("lms-notes-drawer-open", open);
        if (!moveFocus) return;
        if (open) {
          if (input) {
            input.focus();
            if (typeof input.setSelectionRange === "function") {
              input.setSelectionRange(input.value.length, input.value.length);
            }
          }
        } else {
          trigger.focus();
        }
      };
      trigger.addEventListener("click", () => setOpen(trigger.getAttribute("aria-expanded") !== "true"));
      if (backdrop) backdrop.addEventListener("click", () => setOpen(false));
      if (closeButton) closeButton.addEventListener("click", () => setOpen(false));
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && trigger.getAttribute("aria-expanded") === "true") {
          event.preventDefault();
          setOpen(false);
        }
        if (event.key !== "Tab" || trigger.getAttribute("aria-expanded") !== "true") return;
        const focusable = [...drawer.querySelectorAll("button, textarea, input, select, a")].filter((el) => !el.hasAttribute("disabled"));
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      });
      if (input && count) {
        const updateCount = () => {
          count.textContent = `${input.value.length}/2000`;
        };
        input.addEventListener("input", updateCount);
      }
      if (form && input) {
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const submit = form.querySelector('button[type="submit"]');
          if (submit) submit.disabled = true;
          if (status) status.textContent = "Saving…";
          try {
            const res = await fetch(form.getAttribute("action"), {
              method: "POST",
              credentials: "same-origin",
              headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
              },
              body: JSON.stringify({ note: input.value }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.ok) throw new Error(data.message || "Could not save the note.");
            if (status) status.textContent = data.cleared ? "Note cleared." : "Note saved.";
            const fallbackInput = fallback ? fallback.querySelector("textarea") : null;
            if (fallbackInput) fallbackInput.value = data.note || "";
          } catch (error) {
            if (status) status.textContent = error.message || "Could not save the note.";
          } finally {
            if (submit) submit.disabled = false;
          }
        });
      }
    }
  }

  // Lesson activity: record last viewed, time spent and video position.
  // Failures are ignored.
  const activityUrl = document.body.dataset.lmsActivityUrl || "";
  const maxSeconds = 300;
  let last = Date.now();
  let pending = 0;
  function sendActivity(extra) {
    if (!activityUrl) return;
    const now = Date.now();
    const delta = Math.max(0, Math.round((now - last) / 1000));
    last = now;
    pending = Math.min(maxSeconds, pending + delta);
    const seconds = Math.min(maxSeconds, pending);
    pending -= seconds;
    const payload = { seconds };
    if (extra && typeof extra.mediaPercent === "number") payload.mediaPercent = extra.mediaPercent;
    try {
      fetch(activityUrl, {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => {});
    } catch {}
  }
  if (activityUrl) {
    sendActivity();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") sendActivity();
    });
    window.addEventListener("pagehide", () => sendActivity());
  }

  // Player keyboard shortcuts: [ previous lesson, ] next lesson, / search outline.
  if (shell) {
    document.addEventListener("keydown", (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      const tag = target && target.tagName ? target.tagName.toUpperCase() : "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (target && target.isContentEditable)) return;
      if (event.key === "/") {
        const searchInput = shell.querySelector("[data-outline-search-input]");
        if (searchInput) {
          event.preventDefault();
          searchInput.focus();
        }
      } else if (event.key === "[") {
        const prevLink = document.querySelector('.lms-lesson-nav a.lms-nav-btn:not(.lms-nav-next)');
        if (prevLink && prevLink.href) {
          event.preventDefault();
          window.location.href = prevLink.href;
        }
      } else if (event.key === "]") {
        const nextLink = document.querySelector('[data-lms-next-link]');
        if (nextLink && nextLink.href) {
          event.preventDefault();
          window.location.href = nextLink.href;
        }
      }
    });
  }

  // Click-to-load YouTube player. No YouTube frame loads until the learner taps play.
  document.querySelectorAll("[data-lms-video]").forEach((player) => {
    const button = player.querySelector("[data-lms-video-play]");
    if (!button) return;
    let timer = null;
    button.addEventListener("click", () => {
      const id = player.getAttribute("data-video-id") || "";
      if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;
      const frame = document.createElement("iframe");
      frame.className = "lms-video-frame";
      frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
      frame.title = player.getAttribute("data-video-title") || "Lesson video";
      frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      frame.setAttribute("allowfullscreen", "");
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      player.replaceChildren(frame);
      frame.focus();
      // Report 90% video position once the learner has stayed on the video for
      // about 90% of the lesson duration (an estimate; no YouTube API is loaded).
      const total = Number(player.getAttribute("data-video-seconds") || 0);
      if (total > 0 && !timer) {
        let watched = 0;
        let reported = false;
        timer = window.setInterval(() => {
          if (document.visibilityState !== "visible") return;
          watched += 1;
          if (!reported && watched >= Math.ceil(total * 0.9)) {
            reported = true;
            sendActivity({ mediaPercent: 90 });
            window.clearInterval(timer);
            timer = null;
          }
        }, 1000);
      }
    });
  });

  // Lesson progress form: fetch save and stay on the lesson page.
  const form = document.querySelector("[data-lms-progress-form]");
  if (!form) return;

  const button = form.querySelector("[data-lms-progress-btn]");
  const doneInput = form.querySelector('input[name="done"]');
  const note = document.querySelector("[data-lms-save-note]");
  const progressWrap = document.querySelector("[data-lms-progress]");
  const progressText = document.querySelector("[data-lms-progress-text]");
  const progressBar = progressWrap ? progressWrap.querySelector("progress") : null;

  function updateProgress(progress) {
    if (!progress) return;
    if (progressText) progressText.textContent = `${progress.done} of ${progress.total} lessons done`;
    if (progressBar) {
      progressBar.max = progress.total || 1;
      progressBar.value = progress.done;
      progressBar.setAttribute("aria-label", `Course progress (${progress.percent || 0}%)`);
    }
  }

  function updateOutline(done) {
    const item = document.querySelector(".lms-outline-item.is-current");
    if (!item) return;
    item.classList.toggle("is-done", done);
    const state = item.querySelector(".lms-outline-state");
    if (state) state.textContent = done ? "Done" : "Current";
  }

  // After a save, a sequential course may unlock the next lesson. Update the
  // Next link and the outline row without leaving the lesson page.
  function updateNext(nextUrl, nextTitle) {
    if (!nextUrl) return;
    let path = "";
    try {
      path = new URL(nextUrl, window.location.origin).pathname;
    } catch {
      return;
    }
    if (path === window.location.pathname) return;
    const link = document.querySelector("[data-lms-next-link]");
    if (link) {
      link.setAttribute("href", nextUrl);
      link.classList.remove("button-outline");
      link.classList.add("lms-nav-btn", "lms-nav-next");
      const icon = document.createElement("span");
      icon.className = "lms-nav-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.innerHTML = "&#8594;";
      const dir = document.createElement("span");
      dir.className = "lms-nav-dir";
      dir.textContent = "Next";
      const title = document.createElement("span");
      title.className = "lms-nav-title";
      title.textContent = nextTitle || "Next lesson";
      link.replaceChildren(icon, dir, title);
    }
    const unlockRow = (selector) => {
      const item = document.querySelector(selector);
      if (!item || !item.classList.contains("is-locked")) return;
      const row = item.querySelector(".lms-outline-row");
      if (!row) return;
      const anchor = document.createElement("a");
      anchor.setAttribute("href", nextUrl);
      const title = row.querySelector(".lms-outline-title");
      const meta = row.querySelector(".lms-outline-meta");
      if (title) anchor.append(title);
      if (meta) anchor.append(meta);
      const state = row.querySelector(".lms-outline-state");
      if (state) state.remove();
      row.replaceWith(anchor);
      item.classList.remove("is-locked");
    };
    const lessonMatch = path.match(/\/lessons\/(\d+)\//);
    const quizMatch = path.match(/\/quizzes\/(\d+)\//);
    if (lessonMatch) unlockRow(`.lms-outline-item[data-lesson-id="${lessonMatch[1]}"]`);
    else if (quizMatch) unlockRow(`.lms-outline-item[data-quiz-id="${quizMatch[1]}"]`);
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!button || button.disabled) return;
    button.disabled = true;
    if (note) note.textContent = "Saving…";

    const body = new URLSearchParams();
    body.set("done", doneInput ? doneInput.value : "1");

    try {
      const res = await fetch(form.getAttribute("action"), {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: body.toString(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.message || "Could not save. Please try again.");

      const done = Boolean(data.done);
      updateProgress(data.progress);
      updateOutline(done);
      if (done) updateNext(data.next_url, data.next_title);
      if (doneInput) doneInput.value = done ? "0" : "1";
      button.textContent = done ? "Mark not done" : "Mark done";
      button.classList.toggle("button-outline", done);
      if (note) {
        const savedProgress = data.progress ? ` ${data.progress.done} of ${data.progress.total} lessons done.` : "";
        note.textContent = done ? `Saved as done.${savedProgress}` : "Saved as not done.";
      }
      button.disabled = false;
    } catch (error) {
      if (note) note.textContent = error.message || "Could not save. Please try again.";
      button.disabled = false;
    }
  });
})();
