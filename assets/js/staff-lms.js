// Staff course builder, class groups, live-class attendance and course reports
// (Phase 3.4). Works on /staff/ inside the Courses tab. All values from the
// server are escaped before they go into HTML. No inline scripts or styles.

(() => {
  const courseSelect = document.querySelector("#lms-course-select");
  if (!courseSelect) return;

  const msgBox = document.querySelector("#lms-msg");
  const previewWrap = document.querySelector("#lms-preview-link-wrap");
  const previewLink = document.querySelector("#lms-preview-link");
  const subtabButtons = [...document.querySelectorAll("[data-lms-view]")];
  const viewPanels = [...document.querySelectorAll("[data-lms-panel]")];

  const settingsCard = document.querySelector("#lms-course-settings");
  const settingsForm = document.querySelector("#lms-settings-form");
  const createCourseForm = document.querySelector("#lms-create-course-form");
  const modulesWrap = document.querySelector("#lms-modules-wrap");
  const modulesList = document.querySelector("#lms-modules");
  const addModuleForm = document.querySelector("#lms-add-module-form");

  const groupForm = document.querySelector("#lms-group-form");
  const groupIdInput = document.querySelector("#lms-group-id");
  const groupNameInput = document.querySelector("#lms-group-name");
  const groupStartInput = document.querySelector("#lms-group-start");
  const groupScheduleInput = document.querySelector("#lms-group-schedule");
  const groupInstructorSelect = document.querySelector("#lms-group-instructor");
  const groupModeInput = document.querySelector("#lms-group-mode");
  const groupCapacityInput = document.querySelector("#lms-group-capacity");
  const groupStatusSelect = document.querySelector("#lms-group-status");
  const groupSubmitBtn = document.querySelector("#lms-group-submit");
  const groupCancelBtn = document.querySelector("#lms-group-cancel");
  const groupsList = document.querySelector("#lms-groups-list");

  const assignCard = document.querySelector("#lms-assign-card");
  const assignTitle = document.querySelector("#lms-assign-title");
  const assignLearners = document.querySelector("#lms-assign-learners");
  const assignSaveBtn = document.querySelector("#lms-assign-save");
  const assignCancelBtn = document.querySelector("#lms-assign-cancel");

  const attSelect = document.querySelector("#lms-att-select");
  const attLoadBtn = document.querySelector("#lms-att-load");
  const attBody = document.querySelector("#lms-att-body");
  const attActions = document.querySelector("#lms-att-actions");
  const attSaveBtn = document.querySelector("#lms-att-save");

  const classForm = document.querySelector("#lms-class-form");
  const classMsg = document.querySelector("#lms-class-msg");
  const classIdInput = document.querySelector("#lms-class-id");
  const classSourceInput = document.querySelector("#lms-class-source");
  const classTitleInput = document.querySelector("#lms-class-title");
  const classWhenInput = document.querySelector("#lms-class-when");
  const classDurationInput = document.querySelector("#lms-class-duration");
  const classModuleSelect = document.querySelector("#lms-class-module");
  const classGroupSelect = document.querySelector("#lms-class-group");
  const classPublishedSelect = document.querySelector("#lms-class-published");
  const classSubmitBtn = document.querySelector("#lms-class-submit");
  const classCancelBtn = document.querySelector("#lms-class-cancel");
  const liveList = document.querySelector("#lms-live-list");

  const reportBody = document.querySelector("#lms-report-body");
  const reportReadiness = document.querySelector("#lms-report-readiness");
  const reportProjects = document.querySelector("#lms-report-projects");
  const reportExport = document.querySelector("#lms-report-export");

  const KIND_LABELS = {
    text: "Reading",
    video: "Video link",
    file: "File",
    link: "Link",
    live: "Live class",
  };

  let role = "";
  let courses = [];
  let currentSlug = "";
  let currentView = "builder";
  let builder = null;
  let groupsData = null;
  let assignGroupId = null;
  let attendanceData = null;

  const canBuild = () => ["owner", "admin", "instructor"].includes(role);
  const canIssue = () => ["owner", "admin", "desk"].includes(role);

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[char]));
  }

  function setMsg(text, kind = "success") {
    if (!msgBox) return;
    if (!text) {
      msgBox.textContent = "";
      msgBox.className = "alert-box hidden";
      return;
    }
    msgBox.textContent = text;
    msgBox.className = `alert-box alert-${kind === "error" ? "error" : "success"}`;
  }

  function setClassMsg(text, kind = "success") {
    if (!classMsg) return;
    if (!text) {
      classMsg.textContent = "";
      classMsg.className = "alert-box hidden";
      return;
    }
    classMsg.textContent = text;
    classMsg.className = `alert-box alert-${kind === "error" ? "error" : "success"}`;
  }

  function toLocalInput(value) {
    if (!value) return "";
    const text = String(value);
    const date = new Date(text.includes("T") ? text : `${text.replace(" ", "T")}Z`);
    if (Number.isNaN(date.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  async function getJson(path) {
    const res = await fetch(path, { credentials: "same-origin" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) throw new Error(data.message || "Could not load data.");
    return data;
  }

  async function postJson(action, body) {
    const res = await fetch(`/api/staff/lms?action=${encodeURIComponent(action)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.message || "Could not save the change.");
    return data;
  }

  function niceDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
  }

  function naira(value) {
    return `₦${Number(value || 0).toLocaleString("en-NG")}`;
  }

  /* ---------------------------------------------------------------- */
  /* Tabs inside the Courses panel                                    */
  /* ---------------------------------------------------------------- */

  function setView(name) {
    if (name === "builder" && !canBuild()) name = "classes";
    currentView = name;
    for (const button of subtabButtons) {
      const active = button.getAttribute("data-lms-view") === name;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
    }
    for (const panel of viewPanels) {
      panel.classList.toggle("hidden", panel.getAttribute("data-lms-panel") !== name);
    }
    refreshActiveView();
  }

  function refreshActiveView() {
    if (!currentSlug) return;
    if (currentView === "builder" && canBuild()) loadBuilder(currentSlug);
    else if (currentView === "classes") loadGroups(currentSlug);
    else if (currentView === "reports") loadReport(currentSlug);
  }

  for (const button of subtabButtons) {
    button.addEventListener("click", () => setView(button.getAttribute("data-lms-view")));
  }

  /* ---------------------------------------------------------------- */
  /* Course picker                                                    */
  /* ---------------------------------------------------------------- */

  async function loadCourses() {
    try {
      const data = await getJson("/api/staff/lms?action=courses");
      courses = data.courses || [];
      const selected = courseSelect.value || new URLSearchParams(window.location.search).get("course") || "";
      courseSelect.innerHTML = '<option value="">Choose a course…</option>' + courses.map((course) => {
        const status = course.published ? "Published" : "Draft";
        return `<option value="${esc(course.slug)}">${esc(course.title)} (${esc(status)})</option>`;
      }).join("");
      const wanted = courses.find((course) => course.slug === selected) ? selected : (courses[0]?.slug || "");
      if (wanted) {
        courseSelect.value = wanted;
        selectCourse(wanted);
      }
    } catch (error) {
      setMsg(error.message, "error");
    }
  }

  function selectCourse(slug) {
    currentSlug = slug || "";
    if (!currentSlug) {
      settingsCard?.classList.add("hidden");
      modulesWrap?.classList.add("hidden");
      if (previewWrap) previewWrap.classList.add("hidden");
      return;
    }
    if (previewWrap) previewWrap.classList.remove("hidden");
    if (previewLink) previewLink.href = `/staff/preview/${encodeURIComponent(currentSlug)}/`;
    refreshActiveView();
  }

  courseSelect.addEventListener("change", () => {
    setMsg("");
    selectCourse(courseSelect.value);
  });

  /* ---------------------------------------------------------------- */
  /* Builder: settings, modules, lessons                              */
  /* ---------------------------------------------------------------- */

  async function loadBuilder(slug) {
    try {
      const data = await getJson(`/api/staff/lms?action=course&course=${encodeURIComponent(slug)}`);
      builder = data;
      renderSettings(data.course);
      renderModules(data);
    } catch (error) {
      setMsg(error.message, "error");
    }
  }

  function renderSettings(course) {
    if (!settingsCard) return;
    settingsCard.classList.remove("hidden");
    const titleInput = document.querySelector("#lms-course-title");
    if (titleInput) {
      titleInput.value = course.title || "";
      titleInput.readOnly = !course.is_custom;
    }
    const feeInput = document.querySelector("#lms-fee");
    if (feeInput) feeInput.value = course.fee ?? 0;
    document.querySelector("#lms-delivery").value = course.delivery || "self_paced";
    document.querySelector("#lms-sequential").value = course.sequential ? "1" : "0";
    document.querySelector("#lms-certificate-rule").value = course.certificate_rule || "";
    document.querySelector("#lms-summary").value = course.summary || "";
    document.querySelector("#lms-published").checked = Boolean(course.published);
    document.querySelector("#lms-require-lessons").checked = course.require_lessons !== false;
    document.querySelector("#lms-require-project").checked = Boolean(course.require_project);
    document.querySelector("#lms-require-fees").checked = Boolean(course.require_fees);
    const examBox = document.querySelector("#lms-require-exam");
    if (examBox) {
      examBox.checked = false;
      examBox.disabled = true;
    }
    document.querySelector("#lms-project-title").value = course.project_title || "";
    document.querySelector("#lms-project-instructions").value = course.project_instructions || "";
    document.querySelector("#lms-project-due-date").value = course.project_due_date || "";
    document.querySelector("#lms-project-published").checked = Boolean(course.project_published);
  }

  if (settingsForm) {
    settingsForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!currentSlug) return;
      setMsg("");
      const button = document.querySelector("#lms-settings-submit");
      if (button) button.disabled = true;
      try {
        const data = await postJson("save-course", {
          course_slug: currentSlug,
          title: document.querySelector("#lms-course-title")?.value || "",
          fee: document.querySelector("#lms-fee")?.value ?? "",
          delivery: document.querySelector("#lms-delivery").value,
          sequential: document.querySelector("#lms-sequential").value === "1",
          certificate_rule: document.querySelector("#lms-certificate-rule").value,
          summary: document.querySelector("#lms-summary").value,
          published: document.querySelector("#lms-published").checked,
          project_title: document.querySelector("#lms-project-title").value,
          project_instructions: document.querySelector("#lms-project-instructions").value,
          project_due_date: document.querySelector("#lms-project-due-date").value,
          project_published: document.querySelector("#lms-project-published").checked,
          require_lessons: document.querySelector("#lms-require-lessons").checked,
          require_project: document.querySelector("#lms-require-project").checked,
          require_fees: document.querySelector("#lms-require-fees").checked,
        });
        setMsg(data.message, "success");
        loadBuilder(currentSlug);
      } catch (error) {
        setMsg(error.message, "error");
      } finally {
        if (button) button.disabled = false;
      }
    });
  }

  if (createCourseForm) {
    createCourseForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      setMsg("");
      const button = document.querySelector("#lms-create-course-submit");
      if (button) button.disabled = true;
      try {
        const data = await postJson("create-course", {
          title: document.querySelector("#lms-new-course-title")?.value || "",
          fee: document.querySelector("#lms-new-course-fee")?.value ?? "",
          delivery: document.querySelector("#lms-new-course-delivery")?.value || "hybrid",
          summary: document.querySelector("#lms-new-course-summary")?.value || "",
        });
        setMsg(data.message, "success");
        createCourseForm.reset();
        await loadCourses();
        if (data.course?.slug) {
          courseSelect.value = data.course.slug;
          selectCourse(data.course.slug);
        }
      } catch (error) {
        setMsg(error.message, "error");
      } finally {
        if (button) button.disabled = false;
      }
    });
  }

  if (addModuleForm) {
    addModuleForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!currentSlug) return;
      const input = document.querySelector("#lms-new-module-title");
      const title = input ? input.value.trim() : "";
      if (!title) return;
      setMsg("");
      try {
        const data = await postJson("add-module", { course_slug: currentSlug, title });
        if (input) input.value = "";
        setMsg(data.message, "success");
        loadBuilder(currentSlug);
      } catch (error) {
        setMsg(error.message, "error");
      }
    });
  }

  function sessionOptions(selectedId, sessions, lesson) {
    const options = ['<option value="">New live class (set a date and time below)</option>'];
    const seen = new Set();
    for (const session of sessions || []) {
      seen.add(Number(session.id));
      const label = `${session.title || "Live class"} — ${session.status}${session.when ? `, ${session.when}` : ""}`;
      options.push(`<option value="${Number(session.id)}"${Number(selectedId) === Number(session.id) ? " selected" : ""}>${esc(label)}</option>`);
    }
    if (selectedId && !seen.has(Number(selectedId))) {
      const title = lesson?.session_title || `Live class #${selectedId}`;
      options.push(`<option value="${Number(selectedId)}" selected>${esc(title)}${lesson?.when ? ` — ${esc(lesson.when)}` : ""}</option>`);
    }
    return options.join("");
  }

  function lessonFormHtml(lesson, moduleId, data) {
    const kind = lesson?.kind || "text";
    const editing = Boolean(lesson);
    return `<form class="admin-form-grid lms-lesson-form" data-module-id="${moduleId}"${editing ? ` data-lesson-id="${lesson.id}"` : ""}>
      <div class="form-group">
        <label for="lms-lesson-title-${editing ? lesson.id : `new-${moduleId}`}">Lesson title *</label>
        <input type="text" id="lms-lesson-title-${editing ? lesson.id : `new-${moduleId}`}" name="title" maxlength="160" required value="${esc(lesson?.title || "")}">
      </div>
      <div class="form-group">
        <label for="lms-lesson-kind-${editing ? lesson.id : `new-${moduleId}`}">Lesson type</label>
        <select id="lms-lesson-kind-${editing ? lesson.id : `new-${moduleId}`}" name="kind">
          ${Object.entries(KIND_LABELS).map(([value, label]) => `<option value="${value}"${kind === value ? " selected" : ""}>${esc(label)}</option>`).join("")}
        </select>
      </div>
      <div class="form-group">
        <label for="lms-lesson-duration-${editing ? lesson.id : `new-${moduleId}`}">Duration in minutes (optional)</label>
        <input type="number" id="lms-lesson-duration-${editing ? lesson.id : `new-${moduleId}`}" name="duration_minutes" min="0" max="600" step="1" value="${lesson?.duration_minutes ?? ""}">
      </div>
      <div class="form-group form-col-full">
        <label for="lms-lesson-body-${editing ? lesson.id : `new-${moduleId}`}">Lesson text (plain paragraphs and lists, no HTML)</label>
        <textarea id="lms-lesson-body-${editing ? lesson.id : `new-${moduleId}`}" name="body" rows="4" maxlength="8000">${esc(lesson?.body || "")}</textarea>
      </div>
      <div class="form-group form-col-full">
        <label for="lms-lesson-url-${editing ? lesson.id : `new-${moduleId}`}">Resource link or uploaded file key</label>
        <input type="text" id="lms-lesson-url-${editing ? lesson.id : `new-${moduleId}`}" name="resource_url" maxlength="500" value="${esc(lesson?.resource_url || "")}" placeholder="https://… or lms/course/file.pdf">
        <small class="form-help">Link and video lessons need a full https link. File lessons need an upload or a full link. Live lessons ignore this field.</small>
        <div class="lms-upload-row">
          <label class="button button-small button-outline lms-upload-label" for="lms-lesson-file-${editing ? lesson.id : `new-${moduleId}`}">Upload a file</label>
          <input type="file" id="lms-lesson-file-${editing ? lesson.id : `new-${moduleId}`}" class="sr-only" data-lms-upload accept=".pdf,.zip,.docx,.xlsx,.pptx,.txt,.csv,.png,.jpg,.jpeg">
          <span class="text-muted" data-lms-upload-note></span>
        </div>
      </div>
      <div class="form-group">
        <label for="lms-lesson-session-${editing ? lesson.id : `new-${moduleId}`}">Live class (for live lessons)</label>
        <select id="lms-lesson-session-${editing ? lesson.id : `new-${moduleId}`}" name="session_id">
          ${sessionOptions(lesson?.session_id || "", data.sessions, lesson)}
        </select>
      </div>
      <div class="form-group">
        <label for="lms-lesson-when-${editing ? lesson.id : `new-${moduleId}`}">New live class date and time</label>
        <input type="datetime-local" id="lms-lesson-when-${editing ? lesson.id : `new-${moduleId}`}" name="session_at">
        <small class="form-help">Used only when no live class is picked above.</small>
      </div>
      <div class="form-group form-col-full">
        <label class="lms-check-label"><input type="checkbox" name="published"${lesson?.published ? " checked" : ""}> Published for learners</label>
      </div>
      <div class="form-group-btn">
        <button type="submit" class="button button-small">${editing ? "Save lesson" : "Add lesson"}</button>
      </div>
    </form>`;
  }

  function lessonHtml(lesson, data) {
    const kindLabel = KIND_LABELS[lesson.kind] || "Lesson";
    const live = lesson.kind === "live"
      ? `<span class="lms-lesson-meta">${esc(lesson.live_state || "scheduled")}${lesson.when ? `, ${esc(lesson.when)}` : ""}</span>`
      : "";
    const pill = lesson.published
      ? '<span class="lms-pill lms-pill-done">Published</span>'
      : '<span class="lms-pill">Draft</span>';
    return `<li class="lms-builder-lesson" data-lesson-id="${lesson.id}">
      <div class="lms-lesson-row">
        <div>
          <strong class="lms-lesson-title">${esc(lesson.title)}</strong>
          <span class="lms-lesson-meta">${esc(kindLabel)}${lesson.duration_minutes ? `, ${Number(lesson.duration_minutes)} min` : ""}</span>
          ${live}
          ${pill}
        </div>
        <div class="lms-inline-actions">
          <button type="button" class="button button-small button-outline" data-lesson-move="up">Up</button>
          <button type="button" class="button button-small button-outline" data-lesson-move="down">Down</button>
          <button type="button" class="button button-small button-quiet" data-lesson-delete>Delete</button>
        </div>
      </div>
      <details class="lms-lesson-edit">
        <summary>Edit lesson</summary>
        ${lessonFormHtml(lesson, lesson.module_id, data)}
      </details>
    </li>`;
  }

  function moduleHtml(module, data) {
    const lessons = module.lessons.length
      ? module.lessons.map((lesson) => lessonHtml(lesson, data)).join("")
      : '<li class="lms-lesson-item is-empty">No lessons yet.</li>';
    return `<div class="portal-section-card lms-module-card" data-module-id="${module.id}">
      <div class="lms-module-head">
        <div class="form-group">
          <label class="sr-only" for="lms-module-title-${module.id}">Module title</label>
          <input type="text" id="lms-module-title-${module.id}" maxlength="160" value="${esc(module.title)}" data-module-title>
        </div>
        <label class="lms-check-label"><input type="checkbox" data-module-published${module.published ? " checked" : ""}> Published</label>
        <div class="lms-inline-actions">
          <button type="button" class="button button-small" data-module-save>Save module</button>
          <button type="button" class="button button-small button-outline" data-module-move="up">Up</button>
          <button type="button" class="button button-small button-outline" data-module-move="down">Down</button>
          <button type="button" class="button button-small button-quiet" data-module-delete>Delete</button>
        </div>
      </div>
      <ol class="lms-builder-lessons">${lessons}</ol>
      <details class="lms-lesson-add">
        <summary>Add a lesson to this module</summary>
        ${lessonFormHtml(null, module.id, data)}
      </details>
    </div>`;
  }

  function renderModules(data) {
    if (!modulesWrap || !modulesList) return;
    modulesWrap.classList.remove("hidden");
    modulesList.innerHTML = data.modules.length
      ? data.modules.map((module) => moduleHtml(module, data)).join("")
      : '<div class="portal-section-card"><p class="text-muted">No modules yet. Add the first module above.</p></div>';
  }

  function lessonPayload(form) {
    const data = new FormData(form);
    const kind = String(data.get("kind") || "text");
    const payload = {
      title: String(data.get("title") || "").trim(),
      kind,
      body: String(data.get("body") || ""),
      duration_minutes: String(data.get("duration_minutes") || ""),
      published: Boolean(form.querySelector('input[name="published"]')?.checked),
    };
    if (kind === "live") {
      const sessionId = String(data.get("session_id") || "");
      if (sessionId) payload.session_id = Number(sessionId);
      const rawWhen = String(data.get("session_at") || "");
      if (!sessionId && rawWhen) {
        const when = new Date(rawWhen);
        if (!Number.isNaN(when.getTime())) payload.session_at = when.toISOString();
      } else if (!sessionId) {
        payload.session_id = 0;
      }
    } else {
      payload.resource_url = String(data.get("resource_url") || "").trim();
    }
    return payload;
  }

  if (modulesList) {
    modulesList.addEventListener("click", async (event) => {
      const moduleCard = event.target.closest(".lms-module-card");
      const lessonItem = event.target.closest(".lms-builder-lesson");
      try {
        const moduleButton = event.target.closest("[data-module-save],[data-module-move],[data-module-delete]");
        if (moduleButton && moduleCard) {
          const id = Number(moduleCard.getAttribute("data-module-id"));
          if (moduleButton.hasAttribute("data-module-save")) {
            const title = moduleCard.querySelector("[data-module-title]")?.value.trim() || "";
            const published = Boolean(moduleCard.querySelector("[data-module-published]")?.checked);
            const data = await postJson("update-module", { id, title, published });
            setMsg(data.message, "success");
            loadBuilder(currentSlug);
          } else if (moduleButton.hasAttribute("data-module-move")) {
            const data = await postJson("move-module", { id, direction: moduleButton.getAttribute("data-module-move") });
            setMsg(data.message, "success");
            loadBuilder(currentSlug);
          } else if (moduleButton.hasAttribute("data-module-delete")) {
            if (!window.confirm("Delete this module? This cannot be undone.")) return;
            const data = await postJson("delete-module", { id });
            setMsg(data.message, "success");
            loadBuilder(currentSlug);
          }
          return;
        }
        const lessonButton = event.target.closest("[data-lesson-move],[data-lesson-delete]");
        if (lessonButton && lessonItem) {
          const id = Number(lessonItem.getAttribute("data-lesson-id"));
          if (lessonButton.hasAttribute("data-lesson-move")) {
            const data = await postJson("move-lesson", { id, direction: lessonButton.getAttribute("data-lesson-move") });
            setMsg(data.message, "success");
            loadBuilder(currentSlug);
          } else if (lessonButton.hasAttribute("data-lesson-delete")) {
            if (!window.confirm("Delete this lesson? Learner progress for it is removed too.")) return;
            const data = await postJson("delete-lesson", { id });
            setMsg(data.message, "success");
            loadBuilder(currentSlug);
          }
        }
      } catch (error) {
        setMsg(error.message, "error");
      }
    });

    modulesList.addEventListener("submit", async (event) => {
      const form = event.target.closest(".lms-lesson-form");
      if (!form) return;
      event.preventDefault();
      setMsg("");
      try {
        const lessonId = form.getAttribute("data-lesson-id");
        const payload = lessonPayload(form);
        let data;
        if (lessonId) {
          payload.id = Number(lessonId);
          data = await postJson("update-lesson", payload);
        } else {
          payload.module_id = Number(form.getAttribute("data-module-id"));
          data = await postJson("add-lesson", payload);
        }
        setMsg(data.message, "success");
        loadBuilder(currentSlug);
      } catch (error) {
        setMsg(error.message, "error");
      }
    });

    modulesList.addEventListener("change", async (event) => {
      const input = event.target.closest("[data-lms-upload]");
      if (!input || !input.files?.length) return;
      const form = input.closest(".lms-lesson-form");
      const note = form?.querySelector("[data-lms-upload-note]");
      const file = input.files[0];
      if (note) note.textContent = "Uploading…";
      try {
        const body = new FormData();
        body.append("file", file);
        body.append("purpose", "lms");
        body.append("course", currentSlug);
        const res = await fetch("/api/portal/upload", { method: "POST", credentials: "same-origin", body });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.message || "Could not upload the file.");
        const urlInput = form?.querySelector('input[name="resource_url"]');
        if (urlInput) urlInput.value = data.key || "";
        if (note) note.textContent = `Uploaded: ${data.filename || file.name}`;
        setMsg("File uploaded. Save the lesson to keep it.", "success");
      } catch (error) {
        if (note) note.textContent = "";
        setMsg(error.message, "error");
      } finally {
        input.value = "";
      }
    });
  }

  /* ---------------------------------------------------------------- */
  /* Class groups                                                     */
  /* ---------------------------------------------------------------- */

  function resetGroupForm() {
    if (groupIdInput) groupIdInput.value = "";
    groupForm?.reset();
    if (groupStatusSelect) groupStatusSelect.value = "active";
    if (groupCancelBtn) groupCancelBtn.classList.add("hidden");
    if (groupSubmitBtn) groupSubmitBtn.textContent = "Save group";
  }

  async function loadGroups(slug) {
    try {
      const data = await getJson(`/api/staff/lms?action=groups&course=${encodeURIComponent(slug)}`);
      groupsData = data;
      if (groupInstructorSelect) {
        const current = groupInstructorSelect.value;
        groupInstructorSelect.innerHTML = '<option value="">Not assigned</option>' + (data.instructors || []).map((person) =>
          `<option value="${esc(person.staff_id)}">${esc(person.name)} (${esc(person.role)})</option>`).join("");
        groupInstructorSelect.value = current;
      }
      renderGroups(data);
      renderLiveClasses(data);
      populateClassSelects(data);
      renderAttendancePicker(data);
      if (assignGroupId && !data.groups.some((group) => group.id === assignGroupId)) {
        assignCard?.classList.add("hidden");
        assignGroupId = null;
      }
    } catch (error) {
      setMsg(error.message, "error");
    }
  }

  function renderGroups(data) {
    if (!groupsList) return;
    if (!data.groups.length) {
      groupsList.innerHTML = '<div class="portal-section-card"><p class="text-muted">No groups for this course yet. Add one above.</p></div>';
      return;
    }
    groupsList.innerHTML = data.groups.map((group) => {
      const capacity = group.capacity == null ? "No limit" : `${group.member_count} of ${group.capacity}`;
      return `<div class="portal-section-card lms-group-card" data-group-id="${group.id}">
        <h4 class="portal-card-heading">${esc(group.name)} <span class="lms-pill">${esc(group.status)}</span></h4>
        <p class="text-muted">Schedule: ${esc(group.schedule || "not set")} · Start: ${esc(group.start_date || "not set")} · Teacher: ${esc(group.instructor_name || "not assigned")} · Mode: ${esc(group.mode || "not set")} · Learners: ${esc(capacity)}</p>
        <div class="lms-inline-actions">
          <button type="button" class="button button-small button-outline" data-group-edit>Edit</button>
          <button type="button" class="button button-small" data-group-assign>Assign learners</button>
        </div>
      </div>`;
    }).join("");
  }

  if (groupsList) {
    groupsList.addEventListener("click", (event) => {
      const card = event.target.closest(".lms-group-card");
      if (!card || !groupsData) return;
      const groupId = Number(card.getAttribute("data-group-id"));
      const group = groupsData.groups.find((item) => item.id === groupId);
      if (!group) return;
      if (event.target.closest("[data-group-edit]")) {
        if (groupIdInput) groupIdInput.value = String(group.id);
        if (groupNameInput) groupNameInput.value = group.name || "";
        if (groupStartInput) groupStartInput.value = group.start_date || "";
        if (groupScheduleInput) groupScheduleInput.value = group.schedule || "";
        if (groupInstructorSelect) groupInstructorSelect.value = group.instructor_staff_id || "";
        if (groupModeInput) groupModeInput.value = group.mode || "";
        if (groupCapacityInput) groupCapacityInput.value = group.capacity == null ? "" : String(group.capacity);
        if (groupStatusSelect) groupStatusSelect.value = group.status || "active";
        if (groupSubmitBtn) groupSubmitBtn.textContent = "Save changes";
        if (groupCancelBtn) groupCancelBtn.classList.remove("hidden");
        groupForm?.scrollIntoView({ block: "start" });
        return;
      }
      if (event.target.closest("[data-group-assign]")) {
        openAssign(group);
      }
    });
  }

  if (groupCancelBtn) {
    groupCancelBtn.addEventListener("click", resetGroupForm);
  }

  if (groupForm) {
    groupForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!currentSlug) return;
      setMsg("");
      const id = Number(groupIdInput?.value || 0);
      const body = {
        course_slug: currentSlug,
        name: groupNameInput?.value.trim() || "",
        start_date: groupStartInput?.value || "",
        schedule: groupScheduleInput?.value.trim() || "",
        instructor_staff_id: groupInstructorSelect?.value || "",
        mode: groupModeInput?.value.trim() || "",
        capacity: groupCapacityInput?.value === "" ? null : Number(groupCapacityInput.value),
        status: groupStatusSelect?.value || "active",
      };
      if (id > 0) body.id = id;
      try {
        const data = await postJson("save-group", body);
        setMsg(data.message, "success");
        resetGroupForm();
        loadGroups(currentSlug);
      } catch (error) {
        setMsg(error.message, "error");
      }
    });
  }

  function openAssign(group) {
    if (!assignCard || !assignLearners || !groupsData) return;
    assignGroupId = group.id;
    assignCard.classList.remove("hidden");
    if (assignTitle) assignTitle.textContent = `Assign learners to ${group.name}`;
    if (!groupsData.learners.length) {
      assignLearners.innerHTML = '<p class="text-muted">No enrolled learners in this course yet.</p>';
    } else {
      assignLearners.innerHTML = groupsData.learners.map((learner) => {
        const checked = learner.group_id === group.id ? " checked" : "";
        return `<label class="lms-check-label lms-assign-row">
          <input type="checkbox" value="${esc(learner.enrolment_id)}" data-assign-learner${checked}>
          <span>${esc(learner.name)} <span class="text-muted">(${esc(learner.email || learner.student_id)}, ${esc(learner.status)}${learner.group_name ? `, ${esc(learner.group_name)}` : ""})</span></span>
        </label>`;
      }).join("");
    }
    assignCard.scrollIntoView({ block: "start" });
  }

  if (assignCancelBtn) {
    assignCancelBtn.addEventListener("click", () => {
      assignCard?.classList.add("hidden");
      assignGroupId = null;
    });
  }

  if (assignSaveBtn) {
    assignSaveBtn.addEventListener("click", async () => {
      if (!assignGroupId) return;
      setMsg("");
      const ids = [...assignLearners.querySelectorAll("[data-assign-learner]:checked")].map((input) => input.value);
      try {
        const data = await postJson("assign-group", { group_id: assignGroupId, enrolment_ids: ids });
        setMsg(data.message, "success");
        assignCard?.classList.add("hidden");
        assignGroupId = null;
        loadGroups(currentSlug);
      } catch (error) {
        setMsg(error.message, "error");
      }
    });
  }

  /* ---------------------------------------------------------------- */
  /* Live classes (schedule, reschedule, cancel, start)               */
  /* ---------------------------------------------------------------- */

  function populateClassSelects(data) {
    if (classModuleSelect) {
      const current = classModuleSelect.value;
      classModuleSelect.innerHTML = '<option value="">Extra class (not in lesson order)</option>' + (data.modules || []).map((module) =>
        `<option value="${module.id}">${esc(module.title)}${module.published ? "" : " (draft)"}</option>`).join("");
      classModuleSelect.value = current;
    }
    if (classGroupSelect) {
      const current = classGroupSelect.value;
      classGroupSelect.innerHTML = '<option value="">Whole course</option>' + (data.groups || []).map((group) =>
        `<option value="${group.id}">${esc(group.name)} (${group.member_count})</option>`).join("");
      classGroupSelect.value = current;
    }
  }

  function resetClassForm() {
    if (classIdInput) classIdInput.value = "";
    if (classSourceInput) classSourceInput.value = "";
    classForm?.reset();
    if (classDurationInput) classDurationInput.value = "60";
    if (classPublishedSelect) classPublishedSelect.value = "1";
    if (classSubmitBtn) classSubmitBtn.textContent = "Schedule live class";
    if (classCancelBtn) classCancelBtn.classList.add("hidden");
    if (classModuleSelect) classModuleSelect.value = "";
    if (classGroupSelect) classGroupSelect.value = "";
  }

  function renderLiveClasses(data) {
    if (!liveList) return;
    const items = data.liveClasses || [];
    if (!items.length) {
      liveList.innerHTML = '<p class="text-muted">No live classes for this course yet. Live classes are optional.</p>';
      return;
    }
    liveList.innerHTML = items.map((item) => {
      const stateLabel = item.state === "live" ? "Live now" : item.state;
      const meta = [
        item.when || "Date not set",
        item.source === "lesson" ? "In module order" : "Extra class",
        item.group_id ? `Group: ${item.group_name || "group"}` : "Whole course",
      ].join(" · ");
      const pill = `<span class="lms-pill${item.state === "live" ? " lms-pill-done" : ""}">${esc(stateLabel)}</span>`;
      const draft = item.published ? "" : '<span class="lms-pill">Draft</span>';
      const actions = [];
      if (canBuild()) {
        if (item.state === "scheduled" || item.state === "live") {
          const label = item.state === "live" ? "Host room" : "Start class";
          actions.push(`<a class="button button-small" href="/staff/live/${Number(item.session_id)}/" target="_blank" rel="noopener">${label}<span class="sr-only"> (opens in a new tab)</span></a>`);
        }
        if (item.state === "scheduled") {
          actions.push('<button type="button" class="button button-small button-outline" data-class-edit>Reschedule</button>');
          actions.push('<button type="button" class="button button-small button-quiet" data-class-cancel>Cancel class</button>');
        }
      }
      return `<div class="portal-section-card lms-class-card" data-class-source="${esc(item.source)}" data-class-id="${Number(item.id)}" data-session-id="${Number(item.session_id)}">
        <h4 class="portal-card-heading">${esc(item.title)} ${pill} ${draft}</h4>
        <p class="text-muted">${esc(meta)}</p>
        ${actions.length ? `<div class="lms-inline-actions">${actions.join("")}</div>` : ""}
      </div>`;
    }).join("");
  }

  if (liveList) {
    liveList.addEventListener("click", async (event) => {
      const card = event.target.closest(".lms-class-card");
      if (!card || !groupsData) return;
      const source = card.getAttribute("data-class-source") || "lesson";
      const id = Number(card.getAttribute("data-class-id") || 0);
      const item = (groupsData.liveClasses || []).find((row) => row.source === source && row.id === id);
      if (!item) return;
      if (event.target.closest("[data-class-edit]")) {
        if (classIdInput) classIdInput.value = String(item.id);
        if (classSourceInput) classSourceInput.value = item.source;
        if (classTitleInput) classTitleInput.value = item.title || "";
        if (classWhenInput) classWhenInput.value = toLocalInput(item.scheduled_at);
        if (classDurationInput) classDurationInput.value = String(item.duration_minutes || 60);
        if (classPublishedSelect) classPublishedSelect.value = item.published ? "1" : "0";
        if (classModuleSelect) classModuleSelect.value = "";
        if (classGroupSelect) classGroupSelect.value = item.group_id ? String(item.group_id) : "";
        if (item.source === "lesson") {
          if (classModuleSelect) classModuleSelect.disabled = true;
          if (classGroupSelect) classGroupSelect.disabled = true;
        } else {
          if (classModuleSelect) classModuleSelect.disabled = true;
          if (classGroupSelect) classGroupSelect.disabled = false;
        }
        if (classSubmitBtn) classSubmitBtn.textContent = "Save class";
        if (classCancelBtn) classCancelBtn.classList.remove("hidden");
        setClassMsg("", "success");
        classForm?.scrollIntoView({ block: "start" });
        return;
      }
      if (event.target.closest("[data-class-cancel]")) {
        if (!window.confirm("Cancel this live class? Learners will see that it was cancelled.")) return;
        setClassMsg("");
        try {
          const data = await postJson("cancel-class", { course_slug: currentSlug, source: item.source, id: item.id });
          setClassMsg(data.message, "success");
          loadGroups(currentSlug);
        } catch (error) {
          setClassMsg(error.message, "error");
        }
      }
    });
  }

  if (classCancelBtn) {
    classCancelBtn.addEventListener("click", () => {
      resetClassForm();
      if (classModuleSelect) classModuleSelect.disabled = false;
      if (classGroupSelect) classGroupSelect.disabled = false;
      setClassMsg("", "success");
    });
  }

  if (classForm) {
    classForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!currentSlug) return;
      setClassMsg("");
      const rawWhen = classWhenInput?.value || "";
      const when = rawWhen ? new Date(rawWhen) : null;
      if (!when || Number.isNaN(when.getTime())) {
        setClassMsg("Choose a valid date and time for the class.", "error");
        return;
      }
      const id = Number(classIdInput?.value || 0);
      const source = classSourceInput?.value || "";
      const payload = {
        course_slug: currentSlug,
        title: classTitleInput?.value.trim() || "",
        session_at: when.toISOString(),
        duration_minutes: classDurationInput?.value || "60",
        published: classPublishedSelect?.value === "1",
      };
      if (id > 0) {
        payload.source = source;
        payload.id = id;
        if (source === "extra") payload.group_id = classGroupSelect?.value || "";
      } else {
        payload.module_id = classModuleSelect?.value ? Number(classModuleSelect.value) : 0;
        if (!payload.module_id) payload.group_id = classGroupSelect?.value || "";
      }
      if (classSubmitBtn) classSubmitBtn.disabled = true;
      try {
        const data = await postJson(id > 0 ? "update-class" : "schedule-class", payload);
        setClassMsg(data.message, "success");
        resetClassForm();
        if (classModuleSelect) classModuleSelect.disabled = false;
        if (classGroupSelect) classGroupSelect.disabled = false;
        loadGroups(currentSlug);
      } catch (error) {
        setClassMsg(error.message, "error");
      } finally {
        if (classSubmitBtn) classSubmitBtn.disabled = false;
      }
    });
  }

  /* ---------------------------------------------------------------- */
  /* Live class attendance                                            */
  /* ---------------------------------------------------------------- */

  function renderAttendancePicker(data) {
    if (!attSelect) return;
    const classes = data.liveClasses || data.liveLessons || [];
    const unique = new Map();
    for (const item of classes) {
      if (!unique.has(item.session_id)) unique.set(item.session_id, item);
    }
    if (!unique.size) {
      attSelect.innerHTML = '<option value="">No live classes attached yet</option>';
      return;
    }
    attSelect.innerHTML = [...unique.values()].map((item) =>
      `<option value="${item.session_id}">${esc(item.title)}${item.when ? ` — ${esc(item.when)}` : ""} (${esc(item.state || "scheduled")})</option>`).join("");
  }

  async function loadAttendance() {
    if (!currentSlug || !attSelect || !attSelect.value) {
      if (attBody) attBody.innerHTML = '<p class="text-muted">No live class selected.</p>';
      return;
    }
    setMsg("");
    try {
      const data = await getJson(`/api/staff/lms?action=attendance&course=${encodeURIComponent(currentSlug)}&session=${encodeURIComponent(attSelect.value)}`);
      attendanceData = data;
      renderAttendance(data);
    } catch (error) {
      setMsg(error.message, "error");
    }
  }

  function renderAttendance(data) {
    if (!attBody) return;
    const rows = (data.learners || []).map((learner) => {
      const status = learner.attendance_status || "unrecorded";
      const options = [["unrecorded", "Not marked"], ["present", "Present"], ["absent", "Absent"]]
        .map(([value, label]) => `<option value="${value}"${status === value ? " selected" : ""}>${label}</option>`).join("");
      return `<tr>
        <td>${esc(learner.name)}<br><span class="text-muted">${esc(learner.email || learner.student_id)}</span></td>
        <td>${learner.joined_online ? "Joined online" : "Not seen online"}</td>
        <td><label class="sr-only" for="lms-att-${esc(learner.enrolment_id)}">Attendance for ${esc(learner.name)}</label>
          <select id="lms-att-${esc(learner.enrolment_id)}" data-att-learner="${esc(learner.enrolment_id)}">${options}</select></td>
      </tr>`;
    }).join("");
    const online = (data.online || []).length
      ? `<p class="text-muted">Online joins in the live room: ${data.online.map((row) => esc(row.name || row.email)).join(", ")}</p>`
      : '<p class="text-muted">No online joins recorded for this class yet.</p>';
    attBody.innerHTML = `<p class="text-muted">${esc(data.session.title)}${data.session.when ? ` — ${esc(data.session.when)}` : ""}. Date used for attendance: ${esc(data.session.date)}.</p>
      <div class="table-responsive"><table class="admin-table">
        <thead><tr><th scope="col">Learner</th><th scope="col">Online status</th><th scope="col">Attendance</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="3" class="text-center py-4 text-muted">No learners in this course yet.</td></tr>'}</tbody>
      </table></div>${online}`;
    attActions?.classList.remove("hidden");
  }

  if (attLoadBtn) {
    attLoadBtn.addEventListener("click", loadAttendance);
  }

  if (attSaveBtn) {
    attSaveBtn.addEventListener("click", async () => {
      if (!currentSlug || !attSelect?.value || !attendanceData) return;
      setMsg("");
      const records = [...attBody.querySelectorAll("[data-att-learner]")]
        .filter((select) => ["present", "absent"].includes(select.value))
        .map((select) => ({ enrolment_id: select.getAttribute("data-att-learner"), status: select.value }));
      if (!records.length) {
        setMsg("Mark at least one learner as present or absent.", "error");
        return;
      }
      try {
        const data = await postJson("mark-attendance", {
          course_slug: currentSlug,
          session_id: Number(attSelect.value),
          date: attendanceData.session.date,
          records,
        });
        setMsg(data.message, "success");
        loadAttendance();
      } catch (error) {
        setMsg(error.message, "error");
      }
    });
  }

  /* ---------------------------------------------------------------- */
  /* Reports                                                          */
  /* ---------------------------------------------------------------- */

  async function loadReport(slug) {
    try {
      const data = await getJson(`/api/staff/lms?action=report&course=${encodeURIComponent(slug)}`);
      renderReport(data.report);
    } catch (error) {
      setMsg(error.message, "error");
    }
  }

  function safeProjectUrl(value) {
    const text = String(value || "").trim();
    if (/^https?:\/\//i.test(text) || text.startsWith("/api/portal/files/")) return text;
    return "";
  }

  function renderReadiness(report) {
    if (!reportReadiness) return;
    const rows = report.certificate_readiness || [];
    if (!rows.length) {
      reportReadiness.innerHTML = '<h3 class="portal-card-heading">Certificate readiness</h3><p class="text-muted">No active or completed learners on this course yet.</p>';
      return;
    }
    const body = rows
      .map((row) => {
        let certCell;
        if (row.certificate_code) {
          certCell = `<a class="text-link" href="/verify/?code=${encodeURIComponent(row.certificate_code)}" target="_blank" rel="noopener noreferrer">${esc(row.certificate_code)}</a>`;
        } else if (row.eligible) {
          certCell = canIssue()
            ? `<button type="button" class="button button-small" data-lms-issue="${esc(row.enrolment_id)}" data-name="${esc(row.name)}">Issue certificate</button>`
            : '<span class="text-muted">Ready. Owner or front desk can issue.</span>';
        } else {
          certCell = `<span class="text-muted">${esc((row.missing || []).join("; ") || "Not ready")}</span>`;
        }
        const result = row.eligible
          ? '<span class="lms-pill lms-pill-done">Ready</span>'
          : '<span class="lms-pill">Not yet</span>';
        return `<tr>
          <td>${esc(row.name)}</td>
          <td>${row.lessons_done} of ${row.lessons_total}</td>
          <td>${esc(row.project_status_label || "Not submitted")}</td>
          <td>${esc(row.fees_label || "")}</td>
          <td>${result}</td>
          <td>${certCell}</td>
        </tr>`;
      })
      .join("");
    reportReadiness.innerHTML = `<h3 class="portal-card-heading">Certificate readiness</h3>
      <p class="text-muted">Checked against the course rule. Live attendance is not required. Learners must be active or completed.</p>
      <div class="lms-table-wrap"><table class="lms-table">
        <thead><tr><th>Learner</th><th>Lessons</th><th>Project</th><th>Fees</th><th>Result</th><th>Certificate</th></tr></thead>
        <tbody>${body}</tbody>
      </table></div>`;
  }

  function renderProjects(report) {
    if (!reportProjects) return;
    const items = report.projects || [];
    const rule = report.rule || {};
    const project = report.project || {};
    const ruleSummary = [
      rule.require_lessons ? "lessons done" : "",
      rule.require_project ? "project approved" : "",
      rule.require_fees ? "fees paid" : "",
    ].filter(Boolean).join(", ") || "no checks ticked";
    const projectNote = project.published && project.title
      ? `Final project: <strong>${esc(project.title)}</strong>${project.due_date ? ` — due ${esc(project.due_date)}` : ""}.`
      : "No final project is shown to learners yet. Set the title and tick Show project in Builder.";
    const list = items.length
      ? items
          .map((row) => {
            const url = safeProjectUrl(row.project_url);
            const link = url
              ? `<p><a class="text-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open submission</a></p>`
              : "";
            const notes = row.notes ? `<p class="text-muted">Learner notes: ${esc(row.notes)}</p>` : "";
            const feedback = row.trainer_feedback
              ? `<p class="lms-project-feedback"><strong>Feedback:</strong> ${esc(row.trainer_feedback)}</p>`
              : "";
            const reviewForm = canBuild()
              ? `<div class="lms-review-actions">
                  <label class="sr-only" for="lms-feedback-${esc(row.enrolment_id)}">Feedback for ${esc(row.name)}</label>
                  <textarea id="lms-feedback-${esc(row.enrolment_id)}" rows="2" maxlength="500" placeholder="Short feedback for the learner">${esc(row.trainer_feedback || "")}</textarea>
                  <div class="lms-inline-actions">
                    <button type="button" class="button button-small" data-lms-review="${esc(row.enrolment_id)}" data-status="approved" data-name="${esc(row.name)}">Approve</button>
                    <button type="button" class="button button-small button-outline" data-lms-review="${esc(row.enrolment_id)}" data-status="revision_requested" data-name="${esc(row.name)}">Needs work</button>
                  </div>
                </div>`
              : "";
            return `<div class="lms-project-review" data-enrolment="${esc(row.enrolment_id)}">
              <p><strong>${esc(row.name)}</strong> — ${esc(row.project_title)}</p>
              <p class="lms-lesson-meta">Status: ${esc(row.status_label)} · Submitted ${esc(niceDate(row.submitted_at))}${row.reviewed_at ? ` · Reviewed ${esc(niceDate(row.reviewed_at))}` : ""}</p>
              ${link}${notes}${feedback}${reviewForm}
            </div>`;
          })
          .join("")
      : '<p class="text-muted">No project submissions for this course yet.</p>';
    reportProjects.innerHTML = `<h3 class="portal-card-heading">Project review</h3>
      <p class="text-muted">${projectNote} Certificate rule: ${esc(ruleSummary)}.${rule.note ? ` Note to learners: ${esc(rule.note)}` : ""}</p>
      ${list}`;
  }

  if (reportReadiness) {
    reportReadiness.addEventListener("click", async (event) => {
      const btn = event.target.closest("[data-lms-issue]");
      if (!btn || !currentSlug) return;
      const enrolmentId = btn.getAttribute("data-lms-issue");
      const name = btn.getAttribute("data-name") || "this learner";
      if (!window.confirm(`Issue a certificate for ${name}? The course will be marked completed.`)) return;
      btn.disabled = true;
      try {
        const data = await postJson("issue-certificate", { course_slug: currentSlug, enrolment_id: enrolmentId });
        setMsg(data.message, "success");
        loadReport(currentSlug);
      } catch (error) {
        setMsg(error.message, "error");
        btn.disabled = false;
      }
    });
  }

  if (reportProjects) {
    reportProjects.addEventListener("click", async (event) => {
      const btn = event.target.closest("[data-lms-review]");
      if (!btn || !currentSlug) return;
      const enrolmentId = btn.getAttribute("data-lms-review");
      const status = btn.getAttribute("data-status");
      const wrap = btn.closest(".lms-project-review");
      const box = wrap ? wrap.querySelector("textarea") : null;
      const feedback = box ? box.value.trim() : "";
      if (status === "revision_requested" && !feedback) {
        setMsg("Add a short feedback note so the learner knows what to fix.", "error");
        if (box) box.focus();
        return;
      }
      if (!window.confirm(status === "approved" ? "Approve this project?" : "Mark this project as needs work?")) return;
      btn.disabled = true;
      try {
        const data = await postJson("review-project", { course_slug: currentSlug, enrolment_id: enrolmentId, status, feedback });
        setMsg(data.message, "success");
        loadReport(currentSlug);
      } catch (error) {
        setMsg(error.message, "error");
        btn.disabled = false;
      }
    });
  }

  function renderReport(report) {
    if (!reportBody) return;
    const next = report.next_class
      ? `${esc(report.next_class.title)}${report.next_class.when ? ` — ${esc(report.next_class.when)}` : ""}`
      : "None scheduled";
    const groups = report.groups.length
      ? report.groups.map((group) => `${esc(group.name)} (${group.member_count})`).join(", ")
      : "No groups yet";
    reportBody.innerHTML = `<div class="metrics-grid admin-metrics-grid">
      <div class="metric-card"><span class="metric-label">Enrolled</span><strong class="metric-val">${report.enrolled}</strong></div>
      <div class="metric-card"><span class="metric-label">Active</span><strong class="metric-val">${report.active}</strong></div>
      <div class="metric-card"><span class="metric-label">Completed</span><strong class="metric-val">${report.completed}</strong></div>
      <div class="metric-card"><span class="metric-label">Fees due</span><strong class="metric-val text-orange">${naira(report.fees.due)}</strong></div>
    </div>
    <ul class="lms-report-list">
      <li><strong>Fees:</strong> billed ${naira(report.fees.billed)}, paid ${naira(report.fees.paid)}, due ${naira(report.fees.due)} across ${report.fees.learners_with_balance} learner${report.fees.learners_with_balance === 1 ? "" : "s"}.</li>
      <li><strong>Lessons:</strong> ${report.lessons.published} of ${report.lessons.total} published in ${report.modules.published} of ${report.modules.total} published modules.</li>
      <li><strong>Quiz and exam pass rate:</strong> Not available yet (quizzes arrive in Phase 3.7).</li>
      <li><strong>Next class:</strong> ${next}</li>
      <li><strong>Groups:</strong> ${groups}</li>
    </ul>
    <p class="text-muted">Generated ${esc(niceDate(report.generated_at))}.</p>`;
    renderReadiness(report);
    renderProjects(report);
    if (reportExport) {
      reportExport.href = `/api/staff/lms/export?course=${encodeURIComponent(report.slug)}`;
      reportExport.classList.remove("hidden");
    }
  }

  /* ---------------------------------------------------------------- */
  /* Start                                                            */
  /* ---------------------------------------------------------------- */

  async function start() {
    try {
      const res = await fetch("/api/portal/admin?action=me", { credentials: "same-origin" });
      if (!res.ok) return;
      const data = await res.json();
      role = data?.staff?.role || "";
    } catch {
      return;
    }
    if (!canBuild()) {
      const builderTab = document.querySelector("#lms-subtab-builder");
      if (builderTab) builderTab.classList.add("hidden");
      settingsCard?.classList.add("hidden");
      modulesWrap?.classList.add("hidden");
      currentView = "classes";
      setView("classes");
    } else {
      currentView = "builder";
      setView("builder");
    }
    await loadCourses();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
