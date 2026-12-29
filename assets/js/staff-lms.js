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

  const reportBody = document.querySelector("#lms-report-body");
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
    document.querySelector("#lms-delivery").value = course.delivery || "self_paced";
    document.querySelector("#lms-sequential").value = course.sequential ? "1" : "0";
    document.querySelector("#lms-certificate-rule").value = course.certificate_rule || "";
    document.querySelector("#lms-summary").value = course.summary || "";
    document.querySelector("#lms-published").checked = Boolean(course.published);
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
          delivery: document.querySelector("#lms-delivery").value,
          sequential: document.querySelector("#lms-sequential").value === "1",
          certificate_rule: document.querySelector("#lms-certificate-rule").value,
          summary: document.querySelector("#lms-summary").value,
          published: document.querySelector("#lms-published").checked,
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
  /* Live class attendance                                            */
  /* ---------------------------------------------------------------- */

  function renderAttendancePicker(data) {
    if (!attSelect) return;
    const lessons = data.liveLessons || [];
    const unique = new Map();
    for (const lesson of lessons) {
      if (!unique.has(lesson.session_id)) unique.set(lesson.session_id, lesson);
    }
    if (!unique.size) {
      attSelect.innerHTML = '<option value="">No live classes attached yet</option>';
      return;
    }
    attSelect.innerHTML = [...unique.values()].map((lesson) =>
      `<option value="${lesson.session_id}">${esc(lesson.title)}${lesson.when ? ` — ${esc(lesson.when)}` : ""} (${esc(lesson.session_cancelled_at ? "cancelled" : lesson.session_status || "scheduled")})</option>`).join("");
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
