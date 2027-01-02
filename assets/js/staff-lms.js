// Staff course builder, class groups, live-class attendance and course reports
// (Phase 3.4). Works on /staff/ inside the Courses tab. All values from the
// server are escaped before they go into HTML. No inline scripts or styles.

(() => {
  if (!document.querySelector(".lms-workspace-card")) return;

  const msgBox = document.querySelector("#lms-msg");
  const previewWrap = document.querySelector("#lms-preview-link-wrap");
  const previewLink = document.querySelector("#lms-preview-link");
  const subtabButtons = [...document.querySelectorAll("[data-lms-view]")];
  const viewPanels = [...document.querySelectorAll("[data-lms-panel]")];

  const settingsCard = document.querySelector("#lms-course-settings");
  const settingsForm = document.querySelector("#lms-settings-form");
  const settingsDirtyNote = document.querySelector("#lms-settings-dirty");
  const publishChecklist = document.querySelector("#lms-publish-checklist");
  const createCourseForm = document.querySelector("#lms-create-course-form");
  const addModuleFormCard = document.querySelector("#lms-add-module-card");
  const addModuleToggle = document.querySelector("#lms-add-module-toggle");
  const addModuleCancel = document.querySelector("#lms-add-module-cancel");
  const lessonDrawer = document.querySelector("#lms-lesson-drawer");
  const lessonDrawerTitle = document.querySelector("#lms-drawer-title");
  const lessonDrawerBody = document.querySelector("#lms-drawer-body");
  const modulesWrap = document.querySelector("#lms-modules-wrap");
  const modulesList = document.querySelector("#lms-modules");
  const addModuleForm = document.querySelector("#lms-add-module-form");

  const groupForm = document.querySelector("#lms-group-form");
  const groupFormCard = document.querySelector("#lms-group-form-card");
  const groupToggle = document.querySelector("#lms-group-toggle");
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
  const classFormCard = document.querySelector("#lms-class-form-card");
  const classToggle = document.querySelector("#lms-class-toggle");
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
  const reportActivity = document.querySelector("#lms-report-activity");
  const reportExport = document.querySelector("#lms-report-export");

  const quizMsg = document.querySelector("#lms-quiz-msg");
  const quizNewBtn = document.querySelector("#lms-quiz-new");
  const quizReloadBtn = document.querySelector("#lms-quiz-reload");
  const quizEditor = document.querySelector("#lms-quiz-editor");
  const quizList = document.querySelector("#lms-quiz-list");
  const quizAttemptsCard = document.querySelector("#lms-quiz-attempts-card");
  const quizAttempts = document.querySelector("#lms-quiz-attempts");
  const quizAttemptsTitle = document.querySelector("#lms-quiz-attempts-title");
  const quizAttemptsClose = document.querySelector("#lms-quiz-attempts-close");
  const quizGroupFilter = document.querySelector("#lms-quiz-group-filter");

  const KIND_LABELS = {
    text: "Reading",
    video: "Video link",
    file: "File",
    link: "Link",
    live: "Live class",
  };

  const DRAG_GLYPH =
    '<svg width="12" height="18" viewBox="0 0 12 18" aria-hidden="true" focusable="false"><circle cx="3" cy="3" r="1.6" fill="currentColor"/><circle cx="9" cy="3" r="1.6" fill="currentColor"/><circle cx="3" cy="9" r="1.6" fill="currentColor"/><circle cx="9" cy="9" r="1.6" fill="currentColor"/><circle cx="3" cy="15" r="1.6" fill="currentColor"/><circle cx="9" cy="15" r="1.6" fill="currentColor"/></svg>';
  const UP_GLYPH = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"></path><path d="M5 12l7-7 7 7"></path></svg>';
  const DOWN_GLYPH = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"></path><path d="M5 12l7 7 7-7"></path></svg>';
  const CHEVRON_GLYPH = '<svg class="lms-module-chevron" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"></path></svg>';
  const PENCIL_GLYPH = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L20 8l-4-4L4 16z"></path><path d="M14 6l4 4"></path></svg>';
  const KIND_ICONS = {
    text: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"></path><path d="M9 12h6"></path><path d="M9 16h6"></path></svg>',
    video: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M10 8.5l5 3.5-5 3.5z"></path></svg>',
    file: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11l-8.5 8.5a5 5 0 01-7-7L13 4a3.5 3.5 0 015 5l-8.5 8.5a2 2 0 01-3-3L14 7"></path></svg>',
    link: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1.5 1.5"></path><path d="M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0011 18.7l1.5-1.5"></path></svg>',
    live: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="13" height="12" rx="2"></rect><path d="M16 10l5-3v10l-5-3z"></path></svg>',
  };

  let role = "";
  let courses = [];
  let currentSlug = "";
  let currentView = "builder";
  let builder = null;
  let groupsData = null;
  let assignGroupId = null;
  let attendanceData = null;
  let quizzes = [];
  let editingQuizId = null;
  let editingQuiz = null;
  let editingQuestionId = null;
  let attemptsQuizId = null;
  let attemptsQuiz = null;
  let attemptsGroup = "";
  let drawerReturnFocus = null;
  let settingsDirty = false;
  let pendingBuilderFocus = null;
  const collapsedModules = new Set();

  const canBuild = () => ["owner", "admin", "instructor"].includes(role);
  const canIssue = () => ["owner", "admin", "desk"].includes(role);

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[char]));
  }

  function setFormCardOpen(card, toggle, open) {
    if (!card) return;
    card.classList.toggle("hidden", !open);
    if (toggle) toggle.setAttribute("aria-expanded", open ? "true" : "false");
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

  let announceTimer = null;
  function announce(text) {
    const region = document.querySelector("#lms-live");
    if (!region || !text) return;
    region.textContent = "";
    window.clearTimeout(announceTimer);
    announceTimer = window.setTimeout(() => {
      region.textContent = text;
    }, 60);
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

  function setView(name, historyMode = "replace") {
    if ((name === "builder" || name === "quizzes" || name === "settings") && !canBuild()) name = "classes";
    if (!["builder", "settings", "classes", "reports", "quizzes"].includes(name)) name = canBuild() ? "builder" : "classes";
    currentView = name;
    for (const button of subtabButtons) {
      const active = button.getAttribute("data-lms-view") === name;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
      button.tabIndex = active ? 0 : -1;
    }
    for (const panel of viewPanels) {
      panel.classList.toggle("hidden", panel.getAttribute("data-lms-panel") !== name);
    }
    refreshActiveView();
    if (currentSlug) syncCourseUrl(historyMode);
  }

  function refreshActiveView() {
    if (!currentSlug) return;
    if ((currentView === "builder" || currentView === "settings") && canBuild()) loadBuilder(currentSlug);
    else if (currentView === "classes") loadGroups(currentSlug);
    else if (currentView === "reports") loadReport(currentSlug);
    else if (currentView === "quizzes" && canBuild()) loadQuizzes(currentSlug);
  }

  for (const button of subtabButtons) {
    button.addEventListener("click", () => setView(button.getAttribute("data-lms-view"), "push"));
    button.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      const visible = subtabButtons.filter((item) => !item.classList.contains("hidden"));
      if (!visible.length) return;
      event.preventDefault();
      let next = visible.indexOf(button);
      if (next < 0) next = 0;
      if (event.key === "ArrowRight") next = (next + 1) % visible.length;
      if (event.key === "ArrowLeft") next = (next - 1 + visible.length) % visible.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = visible.length - 1;
      setView(visible[next].getAttribute("data-lms-view"), "push");
      visible[next].focus();
    });
  }

  /* ---------------------------------------------------------------- */
  /* Course picker                                                    */
  /* ---------------------------------------------------------------- */

  const newCourseToggle = document.querySelector("#lms-new-course-toggle");
  const backToListBtn = document.querySelector("#lms-back-to-list");
  const newCourseCard = document.querySelector("#lms-new-course-card");
  const workspaceCard = document.querySelector(".lms-workspace-card");
  const tabsBar = document.querySelector(".lms-tabs-bar");
  const listView = document.querySelector("#lms-list-view");
  const listTitle = document.querySelector("#lms-list-title");
  let tabCounts = { builder: null, classes: null, quizzes: null };
  const newCourseCancel = document.querySelector("#lms-new-course-cancel");
  const coursesTbody = document.querySelector("#lms-courses-tbody");
  const courseSearch = document.querySelector("#lms-course-search");
  const workspaceTitle = document.querySelector("#lms-workspace-title");
  const workspaceMeta = document.querySelector("#lms-workspace-meta");
  const workspaceStatus = document.querySelector("#lms-workspace-status");
  const coursesList = document.querySelector("#lms-courses-tbody");
  const courseStatusButtons = [...document.querySelectorAll("[data-lms-course-status]")];
  const courseCountEls = [...document.querySelectorAll("[data-lms-course-count]")];
  const coursesTableHead = document.querySelector(".lms-courses-table thead");
  const coursesSearchState = { query: "", status: "all", sortKey: "status", sortDir: "asc" };
  const COURSE_SORT = {
    title: (course) => String(course.title || "").toLowerCase(),
    status: (course) => (course.published ? 0 : 1),
    price: (course) => Number(course.fee || 0),
    content: (course) => Number(course.modules_total || 0) * 10000 + Number(course.lessons_total || 0),
    updated: (course) => String(course.updated_at || ""),
  };

  function deliveryLabel(value) {
    if (value === "hybrid") return "Hybrid";
    if (value === "live") return "Live classes";
    return "Self-paced";
  }

  function formatNaira(value) {
    const number = Number(value || 0);
    if (!number) return "Free";
    return `₦${number.toLocaleString("en-NG")}`;
  }

  function coursesPageActive() {
    const params = new URLSearchParams(window.location.search);
    return params.get("page") === "courses" || (!params.get("page") && window.location.hash.includes("admin-page-courses"));
  }

  function currentViewParam() {
    return currentView === "builder" ? "curriculum" : currentView;
  }

  function normalizeView(value) {
    const raw = String(value || "").toLowerCase();
    if (raw === "live" || raw === "curriculum" || raw === "builder") return raw === "curriculum" ? "builder" : (raw === "live" ? "classes" : "builder");
    if (raw === "settings" || raw === "classes" || raw === "reports" || raw === "quizzes") return raw;
    return "";
  }

  function requestedViewFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const legacy = String(params.get("tab") || "").toLowerCase();
    const view = String(params.get("view") || "").toLowerCase();
    return normalizeView(view || (legacy === "classes" || legacy === "live" || legacy === "reports" || legacy === "quizzes" || legacy === "settings" || legacy === "curriculum" ? legacy : ""));
  }

  function syncCourseUrl(mode = "replace") {
    if (!coursesPageActive()) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("page", "courses");
      url.searchParams.delete("tab");
      if (currentSlug) {
        url.searchParams.set("course", currentSlug);
        url.searchParams.set("view", currentViewParam());
      } else {
        url.searchParams.delete("course");
        url.searchParams.delete("view");
      }
      url.hash = "";
      const next = `${url.pathname}${url.search}`;
      if (window.location.pathname + window.location.search === next) return;
      if (mode === "push") window.history.pushState(null, "", next);
      else window.history.replaceState(null, "", next);
    } catch {
      /* URL state is only an improvement. */
    }
  }

  function renderCourseList() {
    if (!coursesList) return;
    const publishedCount = courses.filter((course) => course.published).length;
    const counts = { all: courses.length, published: publishedCount, draft: courses.length - publishedCount };
    for (const el of courseCountEls) {
      const key = el.getAttribute("data-lms-course-count");
      el.textContent = String(counts[key] ?? 0);
    }
    const query = String(coursesSearchState.query || "").trim().toLowerCase();
    const statusFilter = coursesSearchState.status || "all";
    const filtered = courses.filter((course) => {
      if (statusFilter === "published" && !course.published) return false;
      if (statusFilter === "draft" && course.published) return false;
      if (!query) return true;
      const haystack = [course.title, course.track, deliveryLabel(course.delivery), course.published ? "Published" : "Draft"].join(" ").toLowerCase();
      return haystack.includes(query);
    });
    const sortValue = COURSE_SORT[coursesSearchState.sortKey] || COURSE_SORT.status;
    const direction = coursesSearchState.sortDir === "desc" ? -1 : 1;
    filtered.sort((a, b) => {
      const left = sortValue(a);
      const right = sortValue(b);
      if (left < right) return -1 * direction;
      if (left > right) return 1 * direction;
      return String(a.title || "").localeCompare(String(b.title || ""));
    });
    for (const th of document.querySelectorAll(".lms-courses-table thead th[aria-sort]")) {
      const button = th.querySelector("[data-lms-sort]");
      if (!button) continue;
      const active = button.getAttribute("data-lms-sort") === coursesSearchState.sortKey;
      th.setAttribute("aria-sort", active ? (coursesSearchState.sortDir === "desc" ? "descending" : "ascending") : "none");
    }
    if (!filtered.length) {
      coursesList.innerHTML = '<tr><td colspan="6" class="text-center py-4">No courses match these filters.</td></tr>';
      return;
    }
    coursesList.innerHTML = filtered.map((course) => {
      const modules = Number(course.modules_total || 0);
      const lessons = Number(course.lessons_total || 0);
      const updated = course.updated_at ? String(course.updated_at).slice(0, 10) : "—";
      const content = modules || lessons ? `${modules} module${modules === 1 ? "" : "s"}, ${lessons} lesson${lessons === 1 ? "" : "s"}` : "Empty";
      const status = course.published ? "Published" : "Draft";
      const statusClass = course.published ? "is-live" : "is-draft";
      return `<tr class="lms-admin-course-row" data-course-slug="${esc(course.slug)}">
        <td>
          <strong class="lms-admin-course-title">${esc(course.title)}</strong>
          <span class="text-muted lms-admin-course-sub">${esc(deliveryLabel(course.delivery))}</span>
        </td>
        <td data-label="Status"><span class="lms-badge ${statusClass}">${esc(status)}</span></td>
        <td data-label="Price">${esc(formatNaira(course.fee))}</td>
        <td data-label="Content">${content}</td>
        <td data-label="Updated">${esc(updated)}</td>
        <td><button type="button" class="button button-small button-outline" data-lms-open-course="${esc(course.slug)}">Open course</button></td>
      </tr>`;
    }).join("");
  }

  function updateWorkspaceMeta(course) {
    if (!workspaceTitle || !workspaceMeta) return;
    if (!course) {
      workspaceTitle.textContent = "Select a course";
      workspaceMeta.textContent = "Pick a course from the list to edit it. Changes save only when you click save.";
      if (workspaceStatus) workspaceStatus.className = "lms-badge hidden";
      return;
    }
    workspaceTitle.textContent = course.title || "Untitled course";
    const modules = Number(course.modules_total || 0);
    const lessons = Number(course.lessons_total || 0);
    const bits = [`${modules} module${modules === 1 ? "" : "s"}`, `${lessons} lesson${lessons === 1 ? "" : "s"}`, deliveryLabel(course.delivery), formatNaira(course.fee)];
    workspaceMeta.textContent = bits.join(" · ");
    if (workspaceStatus) {
      workspaceStatus.textContent = course.published ? "Published" : "Draft";
      workspaceStatus.className = `lms-badge ${course.published ? "is-live" : "is-draft"}`;
      workspaceStatus.classList.remove("hidden");
    }
  }

  function resetTabCounts() {
    tabCounts = { builder: null, classes: null, quizzes: null };
    renderTabCounts();
  }

  function renderTabCounts() {
    for (const el of document.querySelectorAll("[data-lms-tab-count]")) {
      const key = el.getAttribute("data-lms-tab-count");
      const value = tabCounts[key];
      if (value == null) {
        el.textContent = "";
        el.classList.add("hidden");
      } else {
        el.textContent = String(value);
        el.classList.remove("hidden");
      }
    }
  }

  function setTabCount(name, value) {
    if (!Object.prototype.hasOwnProperty.call(tabCounts, name)) return;
    const number = Number(value);
    tabCounts[name] = Number.isFinite(number) ? number : null;
    renderTabCounts();
  }

  async function prefetchTabCounts(slug) {
    const requests = [
      getJson(`/api/staff/lms?action=groups&course=${encodeURIComponent(slug)}`)
        .then((data) => ["classes", (data.groups || []).length])
        .catch(() => null),
    ];
    if (canBuild()) {
      requests.push(getJson(`/api/staff/lms?action=quizzes&course=${encodeURIComponent(slug)}`)
        .then((data) => ["quizzes", (data.assessments || []).length])
        .catch(() => null));
    }
    for (const result of await Promise.all(requests)) {
      if (!result || currentSlug !== slug) continue;
      setTabCount(result[0], result[1]);
    }
  }

  function focusHeading(el, scrollTarget) {
    if (!el) return;
    if (scrollTarget) scrollTarget.scrollIntoView({ block: "start" });
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
  }

  function showCourseList(options = {}) {
    closeLessonDrawer();
    currentSlug = "";
    if (workspaceCard) workspaceCard.classList.add("hidden");
    if (tabsBar) tabsBar.classList.add("hidden");
    if (listView) listView.classList.remove("hidden");
    for (const panel of viewPanels) panel.classList.add("hidden");
    if (previewWrap) previewWrap.classList.add("hidden");
    settingsCard?.classList.add("hidden");
    modulesWrap?.classList.add("hidden");
    resetTabCounts();
    updateWorkspaceMeta(null);
    syncCourseUrl("replace");
    if (options.focus) focusHeading(listTitle, listView);
  }

  function openCourse(slug, options = {}) {
    const course = courses.find((item) => item.slug === slug);
    if (!course) return;
    closeLessonDrawer();
    if (currentSlug !== (slug || "")) {
      resetQuizState();
      resetTabCounts();
    }
    currentSlug = slug;
    if (listView) listView.classList.add("hidden");
    if (workspaceCard) workspaceCard.classList.remove("hidden");
    if (tabsBar) tabsBar.classList.remove("hidden");
    updateWorkspaceMeta(course);
    setTabCount("builder", course.modules_total ?? 0);
    if (previewWrap) previewWrap.classList.remove("hidden");
    if (previewLink) previewLink.href = `/staff/preview/${encodeURIComponent(currentSlug)}/`;
    const requestedView = normalizeView(options.view || "");
    const targetView = requestedView || (canBuild() ? "builder" : "classes");
    setView(targetView, options.historyMode === "push" ? "push" : "replace");
    if (options.focus === true || options.historyMode === "push") focusHeading(workspaceTitle, workspaceCard);
    prefetchTabCounts(slug);
  }

  async function loadCourses() {
    try {
      const data = await getJson("/api/staff/lms?action=courses");
      courses = data.courses || [];
      renderCourseList();
      const requestedSlug = new URLSearchParams(window.location.search).get("course") || "";
      if (requestedSlug && courses.some((course) => course.slug === requestedSlug) && coursesPageActive()) {
        openCourse(requestedSlug, { view: requestedViewFromUrl(), historyMode: "replace" });
      } else if (currentSlug && courses.some((course) => course.slug === currentSlug)) {
        updateWorkspaceMeta(courses.find((course) => course.slug === currentSlug));
      }
    } catch (error) {
      setMsg(error.message, "error");
      if (coursesList) coursesList.innerHTML = '<tr><td colspan="6" class="text-center py-4">Could not load courses.</td></tr>';
    }
  }

  if (newCourseToggle && newCourseCard) {
    newCourseToggle.addEventListener("click", () => {
      const open = newCourseCard.classList.contains("hidden");
      newCourseCard.classList.toggle("hidden", !open);
      newCourseToggle.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        const first = newCourseCard.querySelector("input, select, textarea");
        if (first) first.focus();
      }
    });
  }
  if (newCourseCancel && newCourseCard && newCourseToggle) {
    newCourseCancel.addEventListener("click", () => {
      newCourseCard.classList.add("hidden");
      newCourseToggle.setAttribute("aria-expanded", "false");
      createCourseForm?.reset();
      syncPricingFields("lms-new-course-pricing", "lms-new-course-fee-wrap", "lms-new-course-fee");
    });
  }
  if (courseSearch) {
    courseSearch.addEventListener("input", () => {
      coursesSearchState.query = courseSearch.value;
      renderCourseList();
    });
  }
  for (const button of courseStatusButtons) {
    button.addEventListener("click", () => {
      coursesSearchState.status = button.getAttribute("data-lms-course-status") || "all";
      for (const item of courseStatusButtons) {
        const active = item === button;
        item.classList.toggle("active", active);
        item.setAttribute("aria-pressed", active ? "true" : "false");
      }
      renderCourseList();
    });
  }
  if (coursesTableHead) {
    coursesTableHead.addEventListener("click", (event) => {
      const button = event.target.closest("[data-lms-sort]");
      if (!button) return;
      const key = button.getAttribute("data-lms-sort");
      if (!COURSE_SORT[key]) return;
      if (coursesSearchState.sortKey === key) {
        coursesSearchState.sortDir = coursesSearchState.sortDir === "asc" ? "desc" : "asc";
      } else {
        coursesSearchState.sortKey = key;
        coursesSearchState.sortDir = key === "updated" ? "desc" : "asc";
      }
      renderCourseList();
    });
  }
  if (coursesList) {
    coursesList.addEventListener("click", (event) => {
      const row = event.target.closest("tr[data-course-slug]");
      if (!row) return;
      openCourse(row.getAttribute("data-course-slug"), { historyMode: "push" });
    });
  }
  if (backToListBtn) {
    backToListBtn.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      setMsg("");
      showCourseList({ focus: true });
    });
  }

  /* ---------------------------------------------------------------- */
  /* Builder: settings, modules, lessons                              */
  /* ---------------------------------------------------------------- */

  async function loadBuilder(slug) {
    try {
      const data = await getJson(`/api/staff/lms?action=course&course=${encodeURIComponent(slug)}`);
      builder = data;
      if (currentSlug === slug) setTabCount("builder", (data.modules || []).length);
      renderSettings(data.course);
      renderModules(data);
      renderAnnouncements(data);
      renderPublishChecklist(data);
    } catch (error) {
      setMsg(error.message, "error");
    }
  }

  function syncPricingFields(radioName, wrapId, inputId) {
    const choice = document.querySelector(`input[name="${radioName}"]:checked`)?.value || "free";
    const wrap = document.querySelector(`#${wrapId}`);
    const input = document.querySelector(`#${inputId}`);
    const paid = choice === "paid";
    if (wrap) wrap.classList.toggle("hidden", !paid);
    if (input) {
      input.required = paid;
      if (!paid) input.value = "";
    }
  }

  document.querySelectorAll('input[name="lms-pricing"]').forEach((radio) => {
    radio.addEventListener("change", () => syncPricingFields("lms-pricing", "lms-fee-wrap", "lms-fee"));
  });
  document.querySelectorAll('input[name="lms-new-course-pricing"]').forEach((radio) => {
    radio.addEventListener("change", () => syncPricingFields("lms-new-course-pricing", "lms-new-course-fee-wrap", "lms-new-course-fee"));
  });

  function setSettingsDirty(dirty) {
    settingsDirty = Boolean(dirty);
    if (settingsDirtyNote) settingsDirtyNote.classList.toggle("hidden", !settingsDirty);
  }

  function renderPublishChecklist(data) {
    if (!publishChecklist) return;
    const course = data.course || {};
    const modules = data.modules || [];
    const lessons = modules.flatMap((module) => module.lessons || []);
    const price = Number(course.fee || 0);
    const items = [
      { ok: Boolean(String(course.title || "").trim()), label: "Course title is set" },
      { ok: Boolean(String(course.summary || "").trim()), label: "Short summary is added" },
      { ok: modules.some((module) => module.published), label: "At least one module is published" },
      { ok: lessons.some((lesson) => lesson.published), label: "At least one lesson or live class is published" },
      { ok: true, label: price > 0 ? `Paid price is set (${naira(price)})` : "Free course" },
    ];
    publishChecklist.innerHTML = items.map((item) => `<li class="lms-ready-item${item.ok ? " is-ready" : ""}"><span class="lms-ready-mark" aria-hidden="true">${item.ok ? "✓" : "•"}</span><span>${esc(item.label)}</span><span class="sr-only">${item.ok ? " (ready)" : " (not ready)"}</span></li>`).join("");
  }

  function renderSettings(course) {
    if (!settingsCard) return;
    settingsCard.classList.remove("hidden");
    const titleInput = document.querySelector("#lms-course-title");
    if (titleInput) {
      titleInput.value = course.title || "";
      titleInput.readOnly = !course.is_custom;
    }
    const paid = Number(course.fee || 0) > 0;
    const paidRadio = document.querySelector("#lms-paid");
    const freeRadio = document.querySelector("#lms-free");
    if (paidRadio) paidRadio.checked = paid;
    if (freeRadio) freeRadio.checked = !paid;
    const feeInput = document.querySelector("#lms-fee");
    if (feeInput) feeInput.value = paid ? course.fee : "";
    syncPricingFields("lms-pricing", "lms-fee-wrap", "lms-fee");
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
      examBox.checked = Boolean(course.require_exam);
      examBox.disabled = false;
    }
    document.querySelector("#lms-project-title").value = course.project_title || "";
    const projectInstructions = document.querySelector("#lms-project-instructions");
    if (projectInstructions) {
      if (window.LmsEditor) {
        window.LmsEditor.setValue(projectInstructions, course.project_instructions || "", course.project_instructions_format === "html" ? "html" : "text");
      } else {
        projectInstructions.value = course.project_instructions || "";
      }
    }
    document.querySelector("#lms-project-due-date").value = course.project_due_date || "";
    const projectRubric = document.querySelector("#lms-project-rubric");
    if (projectRubric) projectRubric.value = Array.isArray(course.project_rubric) ? course.project_rubric.join("\n") : "";
    document.querySelector("#lms-project-published").checked = Boolean(course.project_published);
    setSettingsDirty(false);
  }

  if (settingsForm) {
    settingsForm.addEventListener("input", () => setSettingsDirty(true));
    settingsForm.addEventListener("change", () => setSettingsDirty(true));
    settingsForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!currentSlug) return;
      setMsg("");
      const button = document.querySelector("#lms-settings-submit");
      if (button) button.disabled = true;
      try {
        if (window.LmsEditor) window.LmsEditor.syncAll(settingsForm);
        const data = await postJson("save-course", {
          course_slug: currentSlug,
          title: document.querySelector("#lms-course-title")?.value || "",
          pricing: document.querySelector('input[name="lms-pricing"]:checked')?.value || "free",
          fee: document.querySelector("#lms-fee")?.value ?? "",
          delivery: document.querySelector("#lms-delivery").value,
          sequential: document.querySelector("#lms-sequential").value === "1",
          certificate_rule: document.querySelector("#lms-certificate-rule").value,
          summary: document.querySelector("#lms-summary").value,
          published: document.querySelector("#lms-published").checked,
          project_title: document.querySelector("#lms-project-title").value,
          project_instructions: document.querySelector("#lms-project-instructions").value,
          project_instructions_format: document.querySelector("#lms-project-instructions")?._lmsRte ? "html" : "text",
          project_rubric: document.querySelector("#lms-project-rubric")?.value || "",
          project_due_date: document.querySelector("#lms-project-due-date").value,
          project_published: document.querySelector("#lms-project-published").checked,
          require_lessons: document.querySelector("#lms-require-lessons").checked,
          require_project: document.querySelector("#lms-require-project").checked,
          require_exam: document.querySelector("#lms-require-exam")?.checked || false,
          require_fees: document.querySelector("#lms-require-fees").checked,
        });
        setMsg(data.message, "success");
        setSettingsDirty(false);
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
          pricing: document.querySelector('input[name="lms-new-course-pricing"]:checked')?.value || "free",
          fee: document.querySelector("#lms-new-course-fee")?.value ?? "",
          delivery: document.querySelector("#lms-new-course-delivery")?.value || "hybrid",
          summary: document.querySelector("#lms-new-course-summary")?.value || "",
        });
        setMsg(data.message, "success");
        createCourseForm.reset();
        syncPricingFields("lms-new-course-pricing", "lms-new-course-fee-wrap", "lms-new-course-fee");
        if (newCourseCard) newCourseCard.classList.add("hidden");
        if (newCourseToggle) newCourseToggle.setAttribute("aria-expanded", "false");
        await loadCourses();
        if (data.course?.slug) {
          openCourse(data.course.slug, { historyMode: "push" });
        }
      } catch (error) {
        setMsg(error.message, "error");
      } finally {
        if (button) button.disabled = false;
      }
    });
  }

  if (addModuleToggle) {
    addModuleToggle.addEventListener("click", () => {
      const open = addModuleFormCard?.classList.contains("hidden");
      setFormCardOpen(addModuleFormCard, addModuleToggle, open);
      if (open) document.querySelector("#lms-new-module-title")?.focus();
    });
  }
  if (addModuleCancel) {
    addModuleCancel.addEventListener("click", () => {
      setFormCardOpen(addModuleFormCard, addModuleToggle, false);
      addModuleForm?.reset();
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
        setFormCardOpen(addModuleFormCard, addModuleToggle, false);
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
    const uid = editing ? lesson.id : `new-${moduleId}`;
    return `<form class="admin-form-grid lms-lesson-form" data-module-id="${moduleId}"${editing ? ` data-lesson-id="${lesson.id}"` : ""}>
      <div class="form-group form-col-full">
        <label for="lms-lesson-title-${uid}">Lesson title *</label>
        <input type="text" id="lms-lesson-title-${uid}" name="title" maxlength="160" required value="${esc(lesson?.title || "")}">
      </div>
      <div class="form-group">
        <label for="lms-lesson-kind-${uid}">Lesson type</label>
        <select id="lms-lesson-kind-${uid}" name="kind">
          ${Object.entries(KIND_LABELS).map(([value, label]) => `<option value="${value}"${kind === value ? " selected" : ""}>${esc(label)}</option>`).join("")}
        </select>
      </div>
      <div class="form-group">
        <label for="lms-lesson-duration-${uid}">Duration in minutes (optional)</label>
        <input type="number" id="lms-lesson-duration-${uid}" name="duration_minutes" min="0" max="600" step="1" value="${lesson?.duration_minutes ?? ""}">
      </div>
      <div class="form-group form-col-full" data-kind-group="text">
        <label for="lms-lesson-body-${uid}">Lesson text</label>
        <textarea id="lms-lesson-body-${uid}" name="body" rows="5" maxlength="8000">${esc(lesson?.body || "")}</textarea>
        <small class="form-help">Use the toolbar for headings, lists, links and code. Pasted text is kept plain.</small>
      </div>
      <div class="form-group form-col-full" data-kind-group="video link file">
        <label for="lms-lesson-url-${uid}" data-resource-label>Resource link *</label>
        <input type="text" id="lms-lesson-url-${uid}" name="resource_url" maxlength="500" value="${esc(lesson?.resource_url || "")}" placeholder="https://… or lms/course/file.pdf">
        <small class="form-help">Video lessons need a YouTube link. Link lessons need a full https link. File lessons need an upload or a full link.</small>
        <div class="lms-upload-row" data-kind-group="file">
          <label class="button button-small button-outline lms-upload-label" for="lms-lesson-file-${uid}">Upload a file</label>
          <input type="file" id="lms-lesson-file-${uid}" class="sr-only" data-lms-upload accept=".pdf,.zip,.docx,.xlsx,.pptx,.txt,.csv,.png,.jpg,.jpeg">
          <span class="text-muted" data-lms-upload-note></span>
        </div>
      </div>
      <div class="form-group" data-kind-group="live">
        <label for="lms-lesson-session-${uid}">Live class</label>
        <select id="lms-lesson-session-${uid}" name="session_id">
          ${sessionOptions(lesson?.session_id || "", data.sessions, lesson)}
        </select>
      </div>
      <div class="form-group" data-kind-group="live">
        <label for="lms-lesson-when-${uid}">New live class date and time</label>
        <input type="datetime-local" id="lms-lesson-when-${uid}" name="session_at">
        <small class="form-help">Used only when no live class is picked above.</small>
      </div>
      <div class="form-group form-col-full">
        <label class="lms-check-label"><input type="checkbox" name="published"${lesson?.published ? " checked" : ""}> Published for learners</label>
      </div>
      <div class="form-group-btn">
        <button type="submit" class="button">${editing ? "Save lesson" : "Add lesson"}</button>
        <button type="button" class="button button-quiet" data-lms-drawer-close>Cancel</button>
      </div>
    </form>`;
  }

  function syncLessonKindFields(form) {
    if (!form) return;
    const kind = form.querySelector('select[name="kind"]')?.value || "text";
    for (const group of form.querySelectorAll("[data-kind-group]")) {
      const kinds = String(group.getAttribute("data-kind-group") || "").split(" ");
      group.classList.toggle("hidden", !kinds.includes(kind));
    }
    const label = form.querySelector("[data-resource-label]");
    if (label) {
      label.textContent = kind === "video" ? "YouTube video link *" : kind === "file" ? "File link or uploaded file key" : "Resource link *";
    }
  }

  function closeLessonDrawer() {
    if (!lessonDrawer) return;
    lessonDrawer.classList.add("hidden");
    lessonDrawer.setAttribute("aria-hidden", "true");
    document.body.classList.remove("lms-drawer-open");
    if (lessonDrawerBody) lessonDrawerBody.innerHTML = "";
    if (drawerReturnFocus && typeof drawerReturnFocus.focus === "function") drawerReturnFocus.focus();
    drawerReturnFocus = null;
  }

  function openLessonDrawer(moduleId, lesson = null) {
    if (!lessonDrawer || !lessonDrawerBody || !builder) return;
    const module = builder.modules.find((item) => item.id === Number(moduleId));
    if (!module) return;
    drawerReturnFocus = document.activeElement;
    if (lessonDrawerTitle) lessonDrawerTitle.textContent = lesson ? "Edit lesson" : "Add lesson";
    lessonDrawerBody.innerHTML = lessonFormHtml(lesson, module.id, builder);
    const form = lessonDrawerBody.querySelector(".lms-lesson-form");
    if (window.LmsEditor) {
      window.LmsEditor.enhance(form?.querySelector('textarea[name="body"]'), {
        max: 8000,
        label: "Lesson text",
        format: lesson?.body_format === "html" ? "html" : "text",
      });
    }
    syncLessonKindFields(form);
    lessonDrawer.classList.remove("hidden");
    lessonDrawer.setAttribute("aria-hidden", "false");
    document.body.classList.add("lms-drawer-open");
    form?.querySelector('input[name="title"]')?.focus();
  }

  function lessonHtml(lesson) {
    const kind = KIND_LABELS[lesson.kind] ? lesson.kind : "text";
    const parts = [KIND_LABELS[kind]];
    if (lesson.duration_minutes) parts.push(`${Number(lesson.duration_minutes)} min`);
    if (kind === "live") {
      parts.push(`${lesson.live_state || "scheduled"}${lesson.when ? `, ${lesson.when}` : ""}`);
    }
    const meta = parts.join(" · ");
    const draft = lesson.published ? "" : '<span class="lms-badge is-draft">Draft</span>';
    const title = esc(lesson.title);
    return `<li class="lms-builder-lesson" data-lesson-id="${lesson.id}">
      <button type="button" class="lms-drag-handle" draggable="true" data-lesson-drag aria-label="Drag to reorder this lesson" title="Drag to reorder">${DRAG_GLYPH}</button>
      <span class="lms-lesson-icon" aria-hidden="true">${KIND_ICONS[kind]}</span>
      <span class="lms-lesson-info">
        <strong class="lms-lesson-title">${title}</strong>
        <span class="lms-lesson-meta">${esc(meta)}</span>
      </span>
      ${draft}
      <div class="lms-inline-actions lms-lesson-actions">
        <button type="button" class="button button-small button-outline lms-icon-button" data-lesson-edit aria-label="Edit lesson: ${title}" title="Edit">${PENCIL_GLYPH}</button>
        <details class="lms-menu">
          <summary class="lms-overflow-btn" aria-label="More actions for ${title}"><span aria-hidden="true">⋯</span></summary>
          <div class="lms-menu-list">
            <button type="button" data-lesson-move="up">Move up</button>
            <button type="button" data-lesson-move="down">Move down</button>
            <button type="button" data-lesson-delete>Delete lesson</button>
          </div>
        </details>
      </div>
    </li>`;
  }

  function moduleMinutes(module) {
    return (module.lessons || []).reduce((sum, lesson) => {
      const minutes = Number(lesson.duration_minutes);
      return sum + (minutes > 0 ? minutes : 0);
    }, 0);
  }

  function moduleHtml(module, index) {
    const lessons = module.lessons || [];
    const count = lessons.length;
    const minutes = moduleMinutes(module);
    const collapsed = collapsedModules.has(Number(module.id));
    const title = esc(module.title || "Untitled module");
    const bodyId = `lms-module-body-${module.id}`;
    const meta = `${count} lesson${count === 1 ? "" : "s"}${minutes ? ` · ${minutes} min` : ""}`;
    const lessonRows = count
      ? lessons.map((lesson) => lessonHtml(lesson)).join("")
      : '<li class="lms-lesson-empty">No lessons yet. Use Add lesson to add one.</li>';
    return `<article class="portal-section-card lms-module-card${collapsed ? " is-collapsed" : ""}" data-module-id="${module.id}">
      <div class="lms-module-head">
        <div class="lms-module-title-wrap">
          <button type="button" class="lms-drag-handle" draggable="true" data-module-drag aria-label="Drag to reorder this module" title="Drag to reorder">${DRAG_GLYPH}</button>
          <h3 class="lms-module-title">
            <button type="button" class="lms-module-toggle" data-module-toggle aria-expanded="${collapsed ? "false" : "true"}" aria-controls="${bodyId}">
              ${CHEVRON_GLYPH}
              <span class="lms-module-number">Module ${index + 1}</span>
              <span class="lms-module-name">${title}</span>
            </button>
          </h3>
          <span class="lms-badge ${module.published ? "is-live" : "is-draft"}">${module.published ? "Published" : "Draft"}</span>
          <span class="text-muted lms-module-meta">${esc(meta)}</span>
        </div>
        <div class="lms-inline-actions lms-module-actions">
          <button type="button" class="button button-small button-outline lms-icon-button" data-module-move="up" aria-label="Move module up: ${title}" title="Move up">${UP_GLYPH}</button>
          <button type="button" class="button button-small button-outline lms-icon-button" data-module-move="down" aria-label="Move module down: ${title}" title="Move down">${DOWN_GLYPH}</button>
          <details class="lms-menu">
            <summary class="lms-overflow-btn" aria-label="More actions for ${title}"><span aria-hidden="true">⋯</span></summary>
            <div class="lms-menu-list">
              <button type="button" data-module-edit>Edit module</button>
              <button type="button" data-module-delete>Delete module</button>
            </div>
          </details>
        </div>
      </div>
      <div class="lms-module-body${collapsed ? " hidden" : ""}" id="${bodyId}" data-module-body>
        <form class="admin-form-grid lms-module-edit-form hidden" data-module-edit-form>
          <div class="form-group">
            <label for="lms-module-title-${module.id}">Module title</label>
            <input type="text" id="lms-module-title-${module.id}" maxlength="160" value="${esc(module.title)}" data-module-title>
          </div>
          <div class="form-group">
            <label for="lms-module-unlock-at-${module.id}">Unlock date (optional)</label>
            <input type="date" id="lms-module-unlock-at-${module.id}" value="${esc(module.unlock_at || "")}" data-module-unlock-at>
          </div>
          <div class="form-group">
            <label for="lms-module-unlock-days-${module.id}">Or unlock days after enrolment</label>
            <input type="number" id="lms-module-unlock-days-${module.id}" min="0" max="3650" step="1" value="${module.unlock_after_days != null ? Number(module.unlock_after_days) : ""}" placeholder="Blank = open immediately" data-module-unlock-days>
          </div>
          <div class="form-group">
            <label class="lms-check-label"><input type="checkbox" data-module-published${module.published ? " checked" : ""}> Published</label>
          </div>
          <div class="form-group-btn">
            <button type="button" class="button button-small" data-module-save>Save module</button>
            <button type="button" class="button button-small button-quiet" data-module-cancel>Cancel</button>
          </div>
        </form>
        <ol class="lms-builder-lessons">${lessonRows}</ol>
        <div class="lms-module-foot">
          <button type="button" class="lms-add-lesson" data-lesson-add="${module.id}"><span aria-hidden="true">+</span> Add lesson</button>
        </div>
      </div>
    </article>`;
  }

  function renderCurriculumSummary(data) {
    const modules = data.modules || [];
    const lessons = modules.flatMap((module) => module.lessons || []);
    const minutes = modules.reduce((sum, module) => sum + moduleMinutes(module), 0);
    const stats = {
      modules: modules.length,
      lessons: lessons.length,
      minutes,
      published: lessons.filter((lesson) => lesson.published).length,
    };
    for (const el of document.querySelectorAll("[data-lms-stat]")) {
      const key = el.getAttribute("data-lms-stat");
      if (key in stats) el.textContent = String(stats[key]);
    }
  }

  function renderModules(data) {
    if (!modulesWrap || !modulesList) return;
    modulesWrap.classList.remove("hidden");
    renderCurriculumSummary(data);
    modulesList.innerHTML = data.modules.length
      ? data.modules.map((module, index) => moduleHtml(module, index)).join("")
      : '<div class="portal-section-card"><p class="text-muted">No modules yet. Use Add module to add one.</p></div>';
    if (pendingBuilderFocus) {
      const selector = pendingBuilderFocus;
      pendingBuilderFocus = null;
      const target = modulesList.querySelector(selector);
      if (target) {
        try {
          target.focus();
        } catch {
          /* Focus is only an improvement. */
        }
      }
    }
  }

  function renderAnnouncements(data) {
    const groupSelect = document.querySelector("#lms-ann-group");
    const listEl = document.querySelector("#lms-announcements-list");
    if (groupSelect) {
      const current = groupSelect.value;
      const groups = data.groups || [];
      groupSelect.innerHTML = '<option value="">All learners in course</option>' +
        groups.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join("");
      if (current) groupSelect.value = current;
    }
    if (!listEl) return;
    const rows = data.announcements || [];
    if (!rows.length) {
      listEl.innerHTML = '<p class="text-muted">No announcements posted yet.</p>';
      return;
    }
    listEl.innerHTML = rows.map((row) => `<div class="lms-announcement-item" data-announcement-id="${row.id}">
      <div class="lms-announcement-head">
        <div>
          <strong>${esc(row.title)}</strong>
          <span class="lms-lesson-meta"> · ${esc(row.group_name || "All learners")}${row.author_name ? ` · ${esc(row.author_name)}` : ""} · ${esc(niceDate(row.created_at))}</span>
        </div>
        <button type="button" class="button button-small button-quiet" data-announcement-delete="${row.id}">Delete</button>
      </div>
      <p>${esc(row.body)}</p>
    </div>`).join("");
  }

  const courseAnnouncementForm = document.querySelector("#lms-announcement-form");
  const courseAnnouncementsList = document.querySelector("#lms-announcements-list");
  if (courseAnnouncementForm) {
    courseAnnouncementForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!currentSlug) return;
      const btn = document.querySelector("#lms-ann-submit");
      if (btn) btn.disabled = true;
      try {
        const data = await postJson("add-announcement", {
          course_slug: currentSlug,
          group_id: document.querySelector("#lms-ann-group")?.value || "",
          title: document.querySelector("#lms-ann-title")?.value || "",
          body: document.querySelector("#lms-ann-body")?.value || "",
        });
        courseAnnouncementForm.reset();
        setMsg(data.message, "success");
        await loadBuilder(currentSlug);
      } catch (error) {
        setMsg(error.message, "error");
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }
  if (courseAnnouncementsList) {
    courseAnnouncementsList.addEventListener("click", async (event) => {
      const btn = event.target.closest("[data-announcement-delete]");
      if (!btn || !currentSlug) return;
      if (!window.confirm("Delete this announcement?")) return;
      btn.disabled = true;
      try {
        const data = await postJson("delete-announcement", { id: Number(btn.getAttribute("data-announcement-delete")) });
        setMsg(data.message, "success");
        await loadBuilder(currentSlug);
      } catch (error) {
        setMsg(error.message, "error");
      } finally {
        btn.disabled = false;
      }
    });
  }

  function lessonPayload(form) {
    if (window.LmsEditor) window.LmsEditor.syncAll(form);
    const data = new FormData(form);
    const kind = String(data.get("kind") || "text");
    const payload = {
      title: String(data.get("title") || "").trim(),
      kind,
      body: String(data.get("body") || ""),
      body_format: form.querySelector('textarea[name="body"]')?._lmsRte ? "html" : "text",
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

  function closeOpenMenu(returnFocus) {
    const menu = document.querySelector(".lms-menu[open]");
    if (!menu) return false;
    menu.removeAttribute("open");
    if (returnFocus) menu.querySelector(":scope > summary")?.focus();
    return true;
  }

  document.addEventListener("toggle", (event) => {
    const menu = event.target;
    if (!(menu instanceof HTMLDetailsElement) || !menu.classList.contains("lms-menu") || !menu.open) return;
    for (const other of document.querySelectorAll(".lms-menu[open]")) {
      if (other !== menu) other.removeAttribute("open");
    }
    const summary = menu.querySelector(":scope > summary");
    if (summary && summary.matches(":focus-visible")) {
      const first = menu.querySelector(".lms-menu-list button");
      if (first) window.requestAnimationFrame(() => first.focus());
    }
  }, true);

  document.addEventListener("pointerdown", (event) => {
    if (event.target.closest && event.target.closest(".lms-menu")) return;
    closeOpenMenu(false);
  });

  document.addEventListener("keydown", (event) => {
    const menu = document.querySelector(".lms-menu[open]");
    if (!menu) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeOpenMenu(true);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const items = [...menu.querySelectorAll(".lms-menu-list button")];
    if (!items.length || !items.includes(document.activeElement)) return;
    event.preventDefault();
    let next = items.indexOf(document.activeElement);
    if (event.key === "ArrowDown") next = (next + 1) % items.length;
    else if (event.key === "ArrowUp") next = (next - 1 + items.length) % items.length;
    else if (event.key === "Home") next = 0;
    else next = items.length - 1;
    items[next].focus();
  });

  if (lessonDrawer) {
    lessonDrawer.addEventListener("click", (event) => {
      if (event.target.closest("[data-lms-drawer-close]")) closeLessonDrawer();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !document.querySelector(".lms-menu[open]") && !lessonDrawer.classList.contains("hidden")) closeLessonDrawer();
    });
  }

  if (lessonDrawerBody) {
    lessonDrawerBody.addEventListener("change", async (event) => {
      const kindSelect = event.target.closest('select[name="kind"]');
      if (kindSelect) {
        syncLessonKindFields(kindSelect.closest("form"));
        return;
      }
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

    lessonDrawerBody.addEventListener("submit", async (event) => {
      const form = event.target.closest(".lms-lesson-form");
      if (!form) return;
      event.preventDefault();
      setMsg("");
      const button = form.querySelector('button[type="submit"]');
      if (button) button.disabled = true;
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
        closeLessonDrawer();
        await loadBuilder(currentSlug);
      } catch (error) {
        setMsg(error.message, "error");
      } finally {
        if (button) button.disabled = false;
      }
    });
  }

  if (modulesList) {
    modulesList.addEventListener("submit", (event) => {
      if (event.target.closest("[data-module-edit-form]")) event.preventDefault();
    });
    modulesList.addEventListener("click", async (event) => {
      const moduleCard = event.target.closest(".lms-module-card");
      const lessonItem = event.target.closest(".lms-builder-lesson");
      try {
        const moduleToggle = event.target.closest("[data-module-toggle]");
        if (moduleToggle && moduleCard) {
          const id = Number(moduleCard.getAttribute("data-module-id"));
          const next = moduleToggle.getAttribute("aria-expanded") !== "true";
          const body = moduleCard.querySelector("[data-module-body]");
          moduleToggle.setAttribute("aria-expanded", next ? "true" : "false");
          moduleCard.classList.toggle("is-collapsed", !next);
          if (body) body.classList.toggle("hidden", !next);
          if (next) collapsedModules.delete(id);
          else collapsedModules.add(id);
          return;
        }
        const moduleButton = event.target.closest("[data-module-edit],[data-module-cancel],[data-module-save],[data-module-move],[data-module-delete]");
        if (moduleButton && moduleCard) {
          const id = Number(moduleCard.getAttribute("data-module-id"));
          if (moduleButton.hasAttribute("data-module-edit")) {
            collapsedModules.delete(id);
            moduleCard.classList.remove("is-collapsed");
            const toggle = moduleCard.querySelector("[data-module-toggle]");
            if (toggle) toggle.setAttribute("aria-expanded", "true");
            moduleCard.querySelector("[data-module-body]")?.classList.remove("hidden");
            moduleCard.querySelector(".lms-menu")?.removeAttribute("open");
            moduleCard.querySelector("[data-module-edit-form]")?.classList.remove("hidden");
            moduleCard.querySelector("[data-module-title]")?.focus();
          } else if (moduleButton.hasAttribute("data-module-cancel")) {
            moduleCard.querySelector("[data-module-edit-form]")?.classList.add("hidden");
          } else if (moduleButton.hasAttribute("data-module-save")) {
            const title = moduleCard.querySelector("[data-module-title]")?.value.trim() || "";
            const published = Boolean(moduleCard.querySelector("[data-module-published]")?.checked);
            const unlock_at = (moduleCard.querySelector("[data-module-unlock-at]")?.value || "").trim();
            const unlock_after_days = (moduleCard.querySelector("[data-module-unlock-days]")?.value || "").trim();
            if (!title) {
              setMsg("Add a module title.", "error");
              return;
            }
            const data = await postJson("update-module", { id, title, published, unlock_at, unlock_after_days });
            setMsg(data.message, "success");
            loadBuilder(currentSlug);
          } else if (moduleButton.hasAttribute("data-module-move")) {
            const direction = moduleButton.getAttribute("data-module-move");
            pendingBuilderFocus = `[data-module-id="${id}"] [data-module-move="${direction}"]`;
            const data = await postJson("move-module", { id, direction });
            setMsg(data.message, "success");
            announce(data.message);
            loadBuilder(currentSlug);
          } else if (moduleButton.hasAttribute("data-module-delete")) {
            if (!window.confirm("Delete this module? This cannot be undone.")) return;
            const data = await postJson("delete-module", { id });
            collapsedModules.delete(id);
            setMsg(data.message, "success");
            loadBuilder(currentSlug);
          }
          return;
        }
        if (event.target.closest("[data-lesson-add]")) {
          const addButton = event.target.closest("[data-lesson-add]");
          const moduleId = Number(addButton.getAttribute("data-lesson-add") || moduleCard?.getAttribute("data-module-id"));
          openLessonDrawer(moduleId);
          return;
        }
        if (event.target.closest("[data-lesson-edit]") && lessonItem) {
          const lessonId = Number(lessonItem.getAttribute("data-lesson-id"));
          const lesson = builder?.modules.flatMap((item) => item.lessons || []).find((item) => Number(item.id) === lessonId);
          lessonItem.querySelector(".lms-menu")?.removeAttribute("open");
          if (lesson) openLessonDrawer(lesson.module_id, lesson);
          return;
        }
        const lessonButton = event.target.closest("[data-lesson-move],[data-lesson-delete]");
        if (lessonButton && lessonItem) {
          const id = Number(lessonItem.getAttribute("data-lesson-id"));
          lessonItem.querySelector(".lms-menu")?.removeAttribute("open");
          if (lessonButton.hasAttribute("data-lesson-move")) {
            const direction = lessonButton.getAttribute("data-lesson-move");
            pendingBuilderFocus = `[data-lesson-id="${id}"] .lms-overflow-btn`;
            const data = await postJson("move-lesson", { id, direction });
            setMsg(data.message, "success");
            announce(data.message);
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

    const dragState = { active: false, kind: "", id: 0, moduleId: 0 };

    function clearDropMarkers() {
      modulesList.querySelectorAll(".is-drop-before,.is-drop-after").forEach((item) => {
        item.classList.remove("is-drop-before", "is-drop-after");
      });
    }

    function clearDragState() {
      clearDropMarkers();
      modulesList.querySelectorAll(".is-dragging").forEach((item) => item.classList.remove("is-dragging"));
      dragState.active = false;
      dragState.kind = "";
      dragState.id = 0;
      dragState.moduleId = 0;
    }

    function moveId(ids, movedId, targetId, after) {
      const from = ids.indexOf(movedId);
      if (from === -1 || movedId === targetId) return null;
      ids.splice(from, 1);
      const targetIndex = ids.indexOf(targetId);
      if (targetIndex === -1) return null;
      ids.splice(targetIndex + (after ? 1 : 0), 0, movedId);
      return ids;
    }

    modulesList.addEventListener("dragstart", (event) => {
      const handle = event.target.closest ? event.target.closest("[data-module-drag],[data-lesson-drag]") : null;
      if (!handle) return;
      const moduleCard = handle.closest(".lms-module-card");
      const lessonItem = handle.closest(".lms-builder-lesson");
      if (handle.hasAttribute("data-module-drag") && moduleCard) {
        dragState.active = true;
        dragState.kind = "module";
        dragState.id = Number(moduleCard.getAttribute("data-module-id"));
        moduleCard.classList.add("is-dragging");
      } else if (handle.hasAttribute("data-lesson-drag") && lessonItem && moduleCard) {
        dragState.active = true;
        dragState.kind = "lesson";
        dragState.id = Number(lessonItem.getAttribute("data-lesson-id"));
        dragState.moduleId = Number(moduleCard.getAttribute("data-module-id"));
        lessonItem.classList.add("is-dragging");
      } else {
        return;
      }
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", String(dragState.id));
      }
    });

    modulesList.addEventListener("dragover", (event) => {
      if (!dragState.active) return;
      if (dragState.kind === "module") {
        const target = event.target.closest(".lms-module-card");
        if (!target || Number(target.getAttribute("data-module-id")) === dragState.id) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
        const rect = target.getBoundingClientRect();
        const after = event.clientY > rect.top + rect.height / 2;
        clearDropMarkers();
        target.classList.add(after ? "is-drop-after" : "is-drop-before");
        return;
      }
      const target = event.target.closest(".lms-builder-lesson");
      const moduleCard = event.target.closest(".lms-module-card");
      if (!target || !moduleCard) return;
      if (Number(moduleCard.getAttribute("data-module-id")) !== dragState.moduleId) return;
      if (Number(target.getAttribute("data-lesson-id")) === dragState.id) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      const rect = target.getBoundingClientRect();
      const after = event.clientY > rect.top + rect.height / 2;
      clearDropMarkers();
      target.classList.add(after ? "is-drop-after" : "is-drop-before");
    });

    modulesList.addEventListener("dragleave", (event) => {
      if (!dragState.active) return;
      if (!modulesList.contains(event.relatedTarget)) clearDropMarkers();
    });

    modulesList.addEventListener("drop", async (event) => {
      if (!dragState.active) return;
      event.preventDefault();
      const { kind, id: movedId, moduleId } = dragState;
      const target = event.target.closest(kind === "module" ? ".lms-module-card" : ".lms-builder-lesson");
      const after = Boolean(target && target.classList.contains("is-drop-after"));
      const before = Boolean(target && target.classList.contains("is-drop-before"));
      clearDragState();
      if (!target || (!after && !before) || !builder) return;
      try {
        if (kind === "module") {
          const ids = builder.modules.map((module) => Number(module.id));
          const order = moveId(ids.slice(), movedId, Number(target.getAttribute("data-module-id")), after);
          if (!order || order.every((value, i) => value === ids[i])) return;
          pendingBuilderFocus = `[data-module-id="${movedId}"] [data-module-drag]`;
          const data = await postJson("reorder-modules", { course_slug: currentSlug, ids: order });
          setMsg(data.message, "success");
          announce(data.message);
          await loadBuilder(currentSlug);
          return;
        }
        const module = builder.modules.find((item) => Number(item.id) === moduleId);
        if (!module) return;
        const ids = (module.lessons || []).map((lesson) => Number(lesson.id));
        const order = moveId(ids.slice(), movedId, Number(target.getAttribute("data-lesson-id")), after);
        if (!order || order.every((value, i) => value === ids[i])) return;
        pendingBuilderFocus = `[data-lesson-id="${movedId}"] [data-lesson-drag]`;
        const data = await postJson("reorder-lessons", { module_id: moduleId, ids: order });
        setMsg(data.message, "success");
        announce(data.message);
        await loadBuilder(currentSlug);
      } catch (error) {
        setMsg(error.message, "error");
      }
    });

    modulesList.addEventListener("dragend", () => clearDragState());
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
    setFormCardOpen(groupFormCard, groupToggle, false);
  }

  if (groupToggle) {
    groupToggle.addEventListener("click", () => {
      const open = groupFormCard?.classList.contains("hidden");
      setFormCardOpen(groupFormCard, groupToggle, open);
      if (open) groupNameInput?.focus();
    });
  }

  async function loadGroups(slug) {
    try {
      const data = await getJson(`/api/staff/lms?action=groups&course=${encodeURIComponent(slug)}`);
      groupsData = data;
      if (currentSlug === slug) setTabCount("classes", (data.groups || []).length);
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
      groupsList.innerHTML = '<div class="portal-section-card"><p class="text-muted">No groups for this course yet. Use New group to add one.</p></div>';
      return;
    }
    const rows = data.groups.map((group) => {
      const capacity = group.capacity == null ? "No limit" : `${group.member_count} of ${group.capacity}`;
      const statusClass = group.status === "active" ? "is-live" : group.status === "cancelled" ? "is-draft" : "";
      return `<div class="lms-list-row lms-group-card" data-group-id="${group.id}">
        <div class="lms-list-main">
          <div class="lms-list-title-row">
            <h4 class="lms-list-title">${esc(group.name)}</h4>
            <span class="lms-badge ${statusClass}">${esc(group.status)}</span>
          </div>
          <dl class="lms-list-meta">
            <div><dt>Schedule</dt><dd>${esc(group.schedule || "Not set")}</dd></div>
            <div><dt>Start</dt><dd>${esc(group.start_date || "Not set")}</dd></div>
            <div><dt>Teacher</dt><dd>${esc(group.instructor_name || "Not assigned")}</dd></div>
            <div><dt>Mode</dt><dd>${esc(group.mode || "Not set")}</dd></div>
            <div><dt>Learners</dt><dd>${esc(capacity)}</dd></div>
          </dl>
        </div>
        <div class="lms-inline-actions">
          <button type="button" class="button button-small button-outline" data-group-edit>Edit</button>
          <button type="button" class="button button-small button-outline" data-group-assign>Assign learners</button>
        </div>
      </div>`;
    }).join("");
    groupsList.innerHTML = `<div class="portal-section-card"><div class="lms-list">${rows}</div></div>`;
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
        setFormCardOpen(groupFormCard, groupToggle, true);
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
    setFormCardOpen(classFormCard, classToggle, false);
  }

  if (classToggle) {
    classToggle.addEventListener("click", () => {
      const open = classFormCard?.classList.contains("hidden");
      setFormCardOpen(classFormCard, classToggle, open);
      if (open) classTitleInput?.focus();
    });
  }

  function renderLiveClasses(data) {
    if (!liveList) return;
    const items = data.liveClasses || [];
    if (!items.length) {
      liveList.innerHTML = '<p class="text-muted">No live classes for this course yet. Live classes are optional.</p>';
      return;
    }
    liveList.innerHTML = `<div class="lms-list">${items.map((item) => {
      const stateLabel = item.state === "live" ? "Live now" : item.state;
      const meta = [
        item.when || "Date not set",
        item.source === "lesson" ? "In module order" : "Extra class",
        item.group_id ? `Group: ${item.group_name || "group"}` : "Whole course",
      ].join(", ");
      const pill = `<span class="lms-badge${item.state === "live" ? " is-live" : ""}">${esc(stateLabel)}</span>`;
      const draft = item.published ? "" : '<span class="lms-badge is-draft">Draft</span>';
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
      return `<div class="lms-list-row lms-class-card" data-class-source="${esc(item.source)}" data-class-id="${Number(item.id)}" data-session-id="${Number(item.session_id)}">
        <div class="lms-list-main">
          <div class="lms-list-title-row">
            <h4 class="lms-list-title">${esc(item.title)}</h4>
            ${pill}
            ${draft}
          </div>
          <p class="lms-list-sub">${esc(meta)}</p>
        </div>
        ${actions.length ? `<div class="lms-inline-actions">${actions.join("")}</div>` : ""}
      </div>`;
    }).join("")}</div>`;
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
        setFormCardOpen(classFormCard, classToggle, true);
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
      rule.require_exam ? "exam passed" : "",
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

  function formatSpent(seconds) {
    const safe = Math.max(0, Number(seconds || 0));
    const mins = Math.round(safe / 60);
    if (!mins) return safe > 0 ? "Under 1 min" : "—";
    if (mins < 60) return `About ${mins} min`;
    const hours = Math.floor(mins / 60);
    const rest = mins % 60;
    return rest ? `About ${hours} h ${rest} min` : `About ${hours} h`;
  }

  function renderActivity(report) {
    if (!reportActivity) return;
    const activity = report.activity || { learners: [], lessons: [] };
    const learners = activity.learners || [];
    const lessons = activity.lessons || [];
    const learnerTable = learners.length
      ? `<div class="lms-table-wrap"><table class="lms-table">
          <thead><tr><th>Learner</th><th>Lessons opened</th><th>Time spent (estimate)</th><th>Last opened</th></tr></thead>
          <tbody>${learners
            .map(
              (row) => `<tr><td>${esc(row.name)}</td><td>${row.lessons_viewed}</td><td>${esc(formatSpent(row.seconds_spent))}</td><td>${row.last_viewed_at ? esc(niceDate(row.last_viewed_at)) : "—"}</td></tr>`,
            )
            .join("")}</tbody>
        </table></div>`
      : '<p class="text-muted">No learners have opened a lesson yet.</p>';
    const lessonTable = lessons.length
      ? `<div class="lms-table-wrap"><table class="lms-table">
          <thead><tr><th>Lesson</th><th>Module</th><th>Learners</th><th>Time spent (estimate)</th></tr></thead>
          <tbody>${lessons
            .map(
              (row) => `<tr><td>${esc(row.title)}</td><td>${esc(row.module_title || "")}</td><td>${row.learners}</td><td>${esc(formatSpent(row.seconds_spent))}</td></tr>`,
            )
            .join("")}</tbody>
        </table></div>`
      : '<p class="text-muted">No lesson activity yet.</p>';
    reportActivity.innerHTML = `<h3 class="portal-card-heading">Learning activity</h3>
      <p class="text-muted">Time spent is an estimate from lesson pages that were open. It is not proof of attendance, and it does not affect certificates.</p>
      <h4 class="lms-report-subhead">By learner</h4>
      ${learnerTable}
      <h4 class="lms-report-subhead">By lesson</h4>
      ${lessonTable}`;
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
    const quizReport = report.quizzes || { total: 0, published: 0, attempts: 0, passed: 0, pass_rate: null, items: [] };
    const quizItems = (quizReport.items || []).map((item) => `${esc(item.title)} (${item.kind === "exam" ? "Exam" : "Quiz"}, ${item.published ? "published" : "draft"}, ${item.question_count} question${item.question_count === 1 ? "" : "s"}, ${item.attempts} attempt${item.attempts === 1 ? "" : "s"}, ${item.passed} passed)`).join("; ");
    const quizSummary = quizReport.total
      ? `${quizReport.published} of ${quizReport.total} published.${quizReport.pass_rate != null ? ` Exam pass rate: ${quizReport.pass_rate}% (${quizReport.passed} of ${quizReport.attempts} submitted exam attempts passed).` : " No submitted exam attempts yet."}${quizItems ? ` ${quizItems}.` : ""}`
      : "No quizzes or exams yet.";
    const passRate = quizReport.pass_rate != null ? `${quizReport.pass_rate}%` : "—";
    reportBody.innerHTML = `<div class="metrics-grid admin-metrics-grid">
      <div class="metric-card"><span class="metric-label">Enrolled</span><strong class="metric-val">${report.enrolled}</strong></div>
      <div class="metric-card"><span class="metric-label">Active</span><strong class="metric-val">${report.active}</strong></div>
      <div class="metric-card"><span class="metric-label">Completed</span><strong class="metric-val">${report.completed}</strong></div>
      <div class="metric-card"><span class="metric-label">Fees due</span><strong class="metric-val text-orange">${naira(report.fees.due)}</strong></div>
      <div class="metric-card"><span class="metric-label">Lessons published</span><strong class="metric-val">${report.lessons.published} of ${report.lessons.total}</strong></div>
      <div class="metric-card"><span class="metric-label">Exam pass rate</span><strong class="metric-val">${esc(passRate)}</strong></div>
    </div>
    <ul class="lms-report-list">
      <li><strong>Fees:</strong> billed ${naira(report.fees.billed)}, paid ${naira(report.fees.paid)}, due ${naira(report.fees.due)} across ${report.fees.learners_with_balance} learner${report.fees.learners_with_balance === 1 ? "" : "s"}.</li>
      <li><strong>Lessons:</strong> ${report.lessons.published} of ${report.lessons.total} published in ${report.modules.published} of ${report.modules.total} published modules.</li>
      <li><strong>Quizzes and exams:</strong> ${quizSummary}</li>
      <li><strong>Next class:</strong> ${next}</li>
      <li><strong>Groups:</strong> ${groups}</li>
    </ul>
    <p class="text-muted">Generated ${esc(niceDate(report.generated_at))}.</p>`;
    renderReadiness(report);
    renderProjects(report);
    renderActivity(report);
    if (reportExport) {
      reportExport.href = `/api/staff/lms/export?course=${encodeURIComponent(report.slug)}`;
      reportExport.classList.remove("hidden");
    }
  }

  /* ---------------------------------------------------------------- */
  /* Quizzes and exams (Phase 3.7)                                    */
  /* ---------------------------------------------------------------- */

  function quizSetMsg(text, kind = "success") {
    if (!quizMsg) return;
    if (!text) {
      quizMsg.textContent = "";
      quizMsg.className = "alert-box hidden";
      return;
    }
    quizMsg.textContent = text;
    quizMsg.className = `alert-box alert-${kind === "error" ? "error" : "success"}`;
  }

  function resetQuizState() {
    quizzes = [];
    editingQuizId = null;
    editingQuiz = null;
    editingQuestionId = null;
    attemptsQuizId = null;
    attemptsQuiz = null;
    attemptsGroup = "";
    if (quizMsg) quizSetMsg("");
    if (quizEditor) quizEditor.innerHTML = "";
    if (quizList) quizList.innerHTML = "";
    if (quizAttemptsCard) quizAttemptsCard.classList.add("hidden");
    if (quizAttempts) quizAttempts.innerHTML = "";
  }

  function quizKindName(kind) {
    return kind === "exam" ? "Exam" : "Practice quiz";
  }

  async function loadQuizzes(slug) {
    if (!currentSlug || !canBuild()) return;
    try {
      if (!builder || builder.course?.slug !== slug) {
        builder = await getJson(`/api/staff/lms?action=course&course=${encodeURIComponent(slug)}`);
      }
      await reloadQuizData();
    } catch (error) {
      quizSetMsg(error.message, "error");
    }
  }

  async function reloadQuizData() {
    const slug = currentSlug;
    const data = await getJson(`/api/staff/lms?action=quizzes&course=${encodeURIComponent(slug)}`);
    quizzes = data.assessments || [];
    if (currentSlug === slug) setTabCount("quizzes", quizzes.length);
    renderQuizList();
    if (editingQuizId != null) {
      if (editingQuizId > 0) {
        editingQuiz = await getJson(`/api/staff/lms?action=quiz&id=${editingQuizId}`);
      }
      renderQuizEditor();
    }
    if (attemptsQuizId > 0) {
      attemptsQuiz = await getJson(`/api/staff/lms?action=quiz&id=${attemptsQuizId}`);
      renderAttemptsCard();
    }
  }

  function renderQuizList() {
    if (!quizList) return;
    if (!quizzes.length) {
      quizList.innerHTML = '<div class="portal-section-card"><p class="text-muted">No quizzes or exams yet. Use “New quiz or exam” to add one.</p></div>';
      return;
    }
    const items = quizzes
      .map((item) => {
        const meta = [
          quizKindName(item.kind),
          item.module_title ? `Module: ${item.module_title}` : "Whole course",
          `${item.question_count} question${item.question_count === 1 ? "" : "s"}`,
          item.kind === "exam" ? `${item.max_attempts} attempt${item.max_attempts === 1 ? "" : "s"}` : "Unlimited attempts",
          `Pass mark ${item.pass_percent}%`,
          item.time_limit_minutes ? `${item.time_limit_minutes} min` : "No time limit",
          `${item.attempt_count} attempt${item.attempt_count === 1 ? "" : "s"}`,
        ].join(", ");
        return `<div class="lms-list-row lms-quiz-admin-item">
          <div class="lms-list-main">
            <div class="lms-list-title-row">
              <strong class="lms-list-title">${esc(item.title)}</strong>
              <span class="lms-badge ${item.published ? "is-live" : "is-draft"}">${item.published ? "Published" : "Draft"}</span>
            </div>
            <p class="lms-list-sub">${esc(meta)}</p>
          </div>
          <div class="lms-inline-actions">
            <button type="button" class="button button-small button-outline" data-lms-quiz-action="edit" data-id="${item.id}">Edit</button>
            <button type="button" class="button button-small button-outline" data-lms-quiz-action="attempts" data-id="${item.id}">Attempts</button>
            <button type="button" class="button button-small button-outline" data-lms-quiz-action="toggle" data-id="${item.id}" data-published="${item.published ? "1" : "0"}">${item.published ? "Hide" : "Publish"}</button>
            <button type="button" class="button button-small button-quiet" data-lms-quiz-action="up" data-id="${item.id}">Move up</button>
            <button type="button" class="button button-small button-quiet" data-lms-quiz-action="down" data-id="${item.id}">Move down</button>
            <button type="button" class="button button-small button-quiet" data-lms-quiz-action="delete" data-id="${item.id}" data-title="${esc(item.title)}">Delete</button>
          </div>
        </div>`;
      })
      .join("");
    quizList.innerHTML = `<div class="portal-section-card"><h3 class="portal-card-heading">Course assessments</h3><div class="lms-list">${items}</div></div>`;
  }

  function moduleOptions(selectedId) {
    const mods = builder?.modules || [];
    return '<option value="">Whole course (no module)</option>' + mods
      .map((m) => `<option value="${m.id}"${Number(selectedId) === Number(m.id) ? " selected" : ""}>${esc(m.title)}${m.published ? "" : " (draft)"}</option>`)
      .join("");
  }

  function renderQuestionForm(questions) {
    const editing = editingQuestionId ? questions.find((q) => Number(q.id) === Number(editingQuestionId)) : null;
    const kind = editing?.kind || "single";
    const options = editing?.options && (editing.kind === "single" || editing.kind === "multi") ? editing.options : [];
    const correct = editing && !Array.isArray(editing.correct) ? Number(editing.correct) : 0;
    const correctMulti = new Set(Array.isArray(editing?.correct) ? editing.correct.map(Number) : []);
    const optionInputs = [0, 1, 2, 3]
      .map((i) => `<div class="form-group"><label for="lms-q-option-${i + 1}">Option ${i + 1}${i < 2 ? " *" : ""}</label><input type="text" id="lms-q-option-${i + 1}" data-quiz-option maxlength="200" value="${esc(options[i] || "")}"></div>`)
      .join("");
    const singleCorrect = [0, 1, 2, 3]
      .map((i) => `<option value="${i + 1}"${editing && kind === "single" && correct === i ? " selected" : ""}>Option ${i + 1}</option>`)
      .join("");
    const multiCorrect = [0, 1, 2, 3]
      .map((i) => `<label class="lms-check-label"><input type="checkbox" data-quiz-multi-correct value="${i}"${correctMulti.has(i) ? " checked" : ""}> Option ${i + 1}</label>`)
      .join("");
    const tfCorrect = `<option value="0"${editing && correct === 0 ? " selected" : ""}>True</option><option value="1"${editing && correct === 1 ? " selected" : ""}>False</option>`;
    return `<form id="lms-question-form" class="admin-form-grid" data-question-id="${editing?.id || ""}">
      <input type="hidden" name="id" value="${editing?.id || ""}">
      <div class="form-group"><label for="lms-q-kind">Question kind</label><select id="lms-q-kind"><option value="single"${kind === "single" ? " selected" : ""}>Single choice (one correct answer)</option><option value="multi"${kind === "multi" ? " selected" : ""}>Multiple answers (tick all that apply)</option><option value="truefalse"${kind === "truefalse" ? " selected" : ""}>True or false</option></select></div>
      <div class="form-group"><label for="lms-q-points">Points</label><input type="number" id="lms-q-points" min="1" max="10" step="1" value="${Number(editing?.points || 1)}"></div>
      <div class="form-group form-col-full"><label for="lms-q-prompt">Question *</label><textarea id="lms-q-prompt" rows="2" maxlength="500" required>${esc(editing?.prompt || "")}</textarea></div>
      <div class="form-col-full lms-question-kind-block${kind === "single" || kind === "multi" ? "" : " hidden"}" data-quiz-kind-block="choices">
        <div class="admin-form-grid">${optionInputs}
        <div class="form-group${kind === "single" ? "" : " hidden"}" data-quiz-kind-block="single"><label for="lms-q-correct-single">Correct answer</label><select id="lms-q-correct-single">${singleCorrect}</select></div>
        <div class="form-group form-col-full${kind === "multi" ? "" : " hidden"}" data-quiz-kind-block="multi"><span class="lms-field-label">Correct answers (tick one or more)</span><div class="lms-multi-correct-row">${multiCorrect}</div></div></div>
      </div>
      <div class="form-col-full lms-question-kind-block${kind === "truefalse" ? "" : " hidden"}" data-quiz-kind-block="truefalse">
        <div class="form-group"><label for="lms-q-correct-tf">Correct answer</label><select id="lms-q-correct-tf">${tfCorrect}</select></div>
      </div>
      <div class="form-group-btn">
        <button type="submit" class="button button-small">${editing ? "Save question" : "Add question"}</button>
        ${editing ? '<button type="button" class="button button-quiet button-small" data-lms-question-action="cancel">Cancel edit</button>' : ""}
      </div>
    </form>`;
  }

  function syncQuestionKindFields() {
    if (!quizEditor) return;
    const kindSel = quizEditor.querySelector("#lms-q-kind");
    if (!kindSel) return;
    const kind = kindSel.value;
    quizEditor.querySelectorAll("[data-quiz-kind-block]").forEach((block) => {
      const target = block.getAttribute("data-quiz-kind-block");
      const show = target === "choices" ? (kind === "single" || kind === "multi") : target === kind;
      block.classList.toggle("hidden", !show);
    });
  }

  function renderQuizEditor() {
    if (!quizEditor) return;
    if (!editingQuiz) {
      quizEditor.innerHTML = "";
      return;
    }
    const quiz = editingQuiz.quiz || {};
    const questions = editingQuiz.questions || [];
    const isNew = !quiz.id;
    const form = `<form id="lms-quiz-form" class="admin-form-grid lms-quiz-editor-form">
      <input type="hidden" name="id" value="${quiz.id || ""}">
      <div class="form-group form-col-full"><label for="lms-quiz-title">Title *</label><input type="text" id="lms-quiz-title" maxlength="160" required value="${esc(quiz.title || "")}" placeholder="e.g. Windows basics quiz"></div>
      <div class="form-group"><label for="lms-quiz-kind">Kind</label><select id="lms-quiz-kind"><option value="quiz"${quiz.kind === "exam" ? "" : " selected"}>Practice quiz (unlimited attempts)</option><option value="exam"${quiz.kind === "exam" ? " selected" : ""}>Exam (graded, attempt limit)</option></select></div>
      <div class="form-group"><label for="lms-quiz-module">Module (optional)</label><select id="lms-quiz-module">${moduleOptions(quiz.module_id)}</select><small class="form-help">Sequential courses open a module quiz after all lessons in that module are done.</small></div>
      <div class="form-group"><label for="lms-quiz-pass">Pass mark (%)</label><input type="number" id="lms-quiz-pass" min="1" max="100" step="1" required value="${Number(quiz.pass_percent || 60)}"></div>
      <div class="form-group"><label for="lms-quiz-attempts">Attempts (exams only)</label><input type="number" id="lms-quiz-attempts" min="1" max="20" step="1" value="${Number(quiz.max_attempts || 2)}"><small class="form-help">Quizzes always allow unlimited attempts.</small></div>
      <div class="form-group"><label for="lms-quiz-time">Time limit in minutes (blank = none)</label><input type="number" id="lms-quiz-time" min="1" max="480" step="1" value="${quiz.time_limit_minutes ? Number(quiz.time_limit_minutes) : ""}"></div>
      <div class="form-group"><label for="lms-quiz-position">Position in course</label><input type="number" id="lms-quiz-position" min="1" max="999" step="1" value="${Number(quiz.position || quizzes.length + 1)}"></div>
      <div class="form-group"><label for="lms-quiz-show">Show learners after submit</label><select id="lms-quiz-show"><option value="score"${quiz.show_result === "score" ? " selected" : ""}>Score only</option><option value="score_and_answers"${quiz.show_result === "score_and_answers" ? " selected" : ""}>Score and answers</option><option value="none"${quiz.show_result === "none" ? " selected" : ""}>Nothing</option></select></div>
      <div class="form-group form-col-full"><label for="lms-quiz-instructions">Instructions (optional)</label><textarea id="lms-quiz-instructions" rows="3" maxlength="2000" placeholder="Add a note that the exam is open book.">${esc(quiz.instructions || "")}</textarea><small class="form-help">Use the toolbar for headings, lists, links and code. Pasted text is kept plain.</small></div>
      <div class="form-group"><label class="lms-check-label" for="lms-quiz-shuffle"><input type="checkbox" id="lms-quiz-shuffle"${quiz.shuffle_questions ? " checked" : ""}> Shuffle questions</label></div>
      <div class="form-group"><label class="lms-check-label" for="lms-quiz-published"><input type="checkbox" id="lms-quiz-published"${quiz.published ? " checked" : ""}> Published (show to learners)</label></div>
      <div class="form-group-btn"><button type="submit" class="button button-small">${isNew ? "Save quiz" : "Save quiz settings"}</button> <button type="button" class="button button-quiet button-small" data-lms-quiz-cancel-edit>Cancel</button></div>
    </form>`;
    let questionsBlock = "";
    if (!isNew) {
      const qList = questions.length
        ? `<div class="lms-module-card lms-quiz-question-list">${questions
            .map((q) => {
              const kindLabel = q.kind === "truefalse" ? "True/False" : q.kind === "multi" ? "Multiple answers" : "Single choice";
              const correctText = Array.isArray(q.correct)
                ? q.correct.map((idx) => esc(q.options[idx] ?? "—")).join(", ")
                : esc(q.options[q.correct] ?? "—");
              return `<div class="lms-project-review" data-question-id="${q.id}">
              <p><strong>${esc(q.prompt)}</strong></p>
              <p class="lms-lesson-meta">${kindLabel} · ${q.points} point${q.points === 1 ? "" : "s"}${q.kind === "single" || q.kind === "multi" ? ` · Options: ${q.options.map(esc).join(" / ")}` : ""} · Correct: ${correctText || "—"}</p>
              <div class="lms-inline-actions">
                <button type="button" class="button button-small" data-lms-question-action="edit" data-id="${q.id}">Edit</button>
                <button type="button" class="button button-small button-quiet" data-lms-question-action="up" data-id="${q.id}">Move up</button>
                <button type="button" class="button button-small button-quiet" data-lms-question-action="down" data-id="${q.id}">Move down</button>
                <button type="button" class="button button-small button-quiet" data-lms-question-action="delete" data-id="${q.id}">Delete</button>
              </div>
            </div>`;
            })
            .join("")}</div>`
        : '<p class="text-muted">No questions yet. Add at least one before publishing.</p>';
      questionsBlock = `<div class="portal-section-card">
        <h3 class="portal-card-heading">Questions (${questions.length})</h3>
        ${qList}
        <p><a class="button button-small button-outline" href="/staff/preview/${encodeURIComponent(currentSlug)}/quizzes/${quiz.id}/" target="_blank" rel="noopener noreferrer">Preview as learner</a></p>
        <h4 class="lms-form-subhead" id="lms-question-form-title">${editingQuestionId ? "Edit question" : "Add a question"}</h4>
        ${renderQuestionForm(questions)}
      </div>`;
    }
    quizEditor.innerHTML = form + questionsBlock;
    if (window.LmsEditor) {
      window.LmsEditor.enhance(quizEditor.querySelector("#lms-quiz-instructions"), {
        max: 2000,
        label: "Instructions",
        format: quiz.instructions_format === "html" ? "html" : "text",
      });
    }
  }

  async function openAttempts(id) {
    if (!quizAttemptsCard) return;
    attemptsQuizId = id;
    attemptsGroup = "";
    attemptsQuiz = await getJson(`/api/staff/lms?action=quiz&id=${id}`);
    renderAttemptsCard();
    quizAttemptsCard.scrollIntoView({ block: "start" });
  }

  function renderAttemptsCard() {
    if (!quizAttemptsCard || !attemptsQuiz) return;
    const quiz = attemptsQuiz.quiz;
    const attempts = attemptsQuiz.attempts || [];
    const groupNames = new Set();
    for (const group of attemptsQuiz.groups || []) groupNames.add(group.name);
    for (const attempt of attempts) if (attempt.group_name) groupNames.add(attempt.group_name);
    if (quizGroupFilter) {
      quizGroupFilter.innerHTML = '<option value="">All learners</option>' + [...groupNames]
        .map((name) => `<option value="${esc(name)}"${attemptsGroup === name ? " selected" : ""}>${esc(name)}</option>`)
        .join("") + `<option value="__none"${attemptsGroup === "__none" ? " selected" : ""}>No group</option>`;
    }
    if (quizAttemptsTitle) quizAttemptsTitle.textContent = `Attempts: ${quiz.title}`;
    renderAttemptsTable();
    quizAttemptsCard.classList.remove("hidden");
  }

  function renderAttemptsTable() {
    if (!quizAttempts || !attemptsQuiz) return;
    const attempts = (attemptsQuiz.attempts || []).filter((attempt) => {
      if (!attemptsGroup) return true;
      if (attemptsGroup === "__none") return !attempt.group_name;
      return attempt.group_name === attemptsGroup;
    });
    if (!attempts.length) {
      quizAttempts.innerHTML = '<p class="text-muted">No attempts for this filter yet.</p>';
      return;
    }
    const rows = attempts
      .map((attempt) => `<tr>
        <td>${esc(attempt.learner_name)}<br><span class="text-muted">${esc(attempt.learner_email)}</span></td>
        <td>${esc(attempt.group_name || "No group")}</td>
        <td>${esc(niceDate(attempt.started_at))}</td>
        <td>${attempt.submitted_at ? esc(niceDate(attempt.submitted_at)) : "In progress"}</td>
        <td>${attempt.score_percent == null ? "—" : `${Number(attempt.score_percent)}%`}</td>
        <td>${attempt.passed == null ? "—" : attempt.passed ? "Passed" : "Not passed"}</td>
        <td><div class="lms-inline-actions">
          <button type="button" class="button button-small button-outline" data-lms-attempt-action="grant" data-account="${attempt.account_id}" data-name="${esc(attempt.learner_name)}">Grant extra attempt</button>
          <button type="button" class="button button-small button-quiet" data-lms-attempt-action="reset" data-account="${attempt.account_id}" data-name="${esc(attempt.learner_name)}">Reset attempts</button>
        </div></td>
      </tr>`)
      .join("");
    quizAttempts.innerHTML = `<div class="lms-table-wrap"><table class="lms-table">
      <thead><tr><th>Learner</th><th>Group</th><th>Started</th><th>Submitted</th><th>Score</th><th>Passed</th><th>Actions</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
  }

  if (quizNewBtn) {
    quizNewBtn.addEventListener("click", () => {
      quizSetMsg("");
      if (!currentSlug) return;
      editingQuestionId = null;
      editingQuizId = 0;
      editingQuiz = {
        quiz: {
          id: 0,
          course_slug: currentSlug,
          title: "",
          kind: "quiz",
          instructions: "",
          pass_percent: 60,
          time_limit_minutes: null,
          max_attempts: 2,
          shuffle_questions: false,
          show_result: "score",
          published: false,
          module_id: null,
          position: quizzes.length + 1,
        },
        questions: [],
      };
      renderQuizEditor();
      const titleInput = quizEditor?.querySelector("#lms-quiz-title");
      if (titleInput) titleInput.focus();
    });
  }

  if (quizReloadBtn) quizReloadBtn.addEventListener("click", () => { quizSetMsg(""); loadQuizzes(currentSlug); });
  if (quizAttemptsClose) {
    quizAttemptsClose.addEventListener("click", () => {
      attemptsQuizId = null;
      attemptsQuiz = null;
      quizAttemptsCard?.classList.add("hidden");
    });
  }
  if (quizGroupFilter) {
    quizGroupFilter.addEventListener("change", () => {
      attemptsGroup = quizGroupFilter.value;
      renderAttemptsTable();
    });
  }

  if (quizEditor) {
    quizEditor.addEventListener("change", (event) => {
      if (event.target && event.target.id === "lms-q-kind") syncQuestionKindFields();
    });

    quizEditor.addEventListener("click", async (event) => {
      const cancelBtn = event.target.closest("[data-lms-quiz-cancel-edit]");
      if (cancelBtn) {
        editingQuizId = null;
        editingQuiz = null;
        editingQuestionId = null;
        renderQuizEditor();
        return;
      }
      const qBtn = event.target.closest("[data-lms-question-action]");
      if (!qBtn || !editingQuiz?.quiz?.id) return;
      const action = qBtn.getAttribute("data-lms-question-action");
      const id = Number(qBtn.getAttribute("data-id") || 0);
      if (action === "cancel") {
        editingQuestionId = null;
        renderQuizEditor();
        return;
      }
      try {
        if (action === "edit") {
          editingQuestionId = id;
          renderQuizEditor();
          return;
        }
        if (action === "delete") {
          if (!window.confirm("Delete this question? Learner answers for it are also removed.")) return;
          const data = await postJson("delete-question", { id });
          quizSetMsg(data.message, "success");
          editingQuestionId = null;
          await reloadQuizData();
          return;
        }
        if (action === "up" || action === "down") {
          await postJson("move-question", { id, direction: action });
          await reloadQuizData();
        }
      } catch (error) {
        quizSetMsg(error.message, "error");
      }
    });

    quizEditor.addEventListener("submit", async (event) => {
      const form = event.target;
      if (!form || !currentSlug) return;
      if (form.id === "lms-quiz-form") {
        event.preventDefault();
        quizSetMsg("");
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          if (window.LmsEditor) window.LmsEditor.syncAll(form);
          const data = await postJson("save-quiz", {
            id: Number(form.querySelector('[name="id"]')?.value || 0),
            course_slug: currentSlug,
            title: form.querySelector("#lms-quiz-title")?.value || "",
            kind: form.querySelector("#lms-quiz-kind")?.value || "quiz",
            module_id: form.querySelector("#lms-quiz-module")?.value || "",
            pass_percent: form.querySelector("#lms-quiz-pass")?.value ?? "",
            max_attempts: form.querySelector("#lms-quiz-attempts")?.value ?? "",
            time_limit_minutes: form.querySelector("#lms-quiz-time")?.value ?? "",
            position: form.querySelector("#lms-quiz-position")?.value || "",
            show_result: form.querySelector("#lms-quiz-show")?.value || "score",
            instructions: form.querySelector("#lms-quiz-instructions")?.value || "",
            instructions_format: form.querySelector("#lms-quiz-instructions")?._lmsRte ? "html" : "text",
            shuffle_questions: Boolean(form.querySelector("#lms-quiz-shuffle")?.checked),
            published: Boolean(form.querySelector("#lms-quiz-published")?.checked),
          });
          quizSetMsg(data.message, "success");
          if (data.quiz?.id) editingQuizId = Number(data.quiz.id);
          await reloadQuizData();
        } catch (error) {
          quizSetMsg(error.message, "error");
        } finally {
          if (btn) btn.disabled = false;
        }
        return;
      }
      if (form.id === "lms-question-form") {
        event.preventDefault();
        if (!editingQuiz?.quiz?.id) return;
        quizSetMsg("");
        const kind = form.querySelector("#lms-q-kind")?.value || "single";
        let options = [];
        let correct = 0;
        if (kind === "truefalse") {
          correct = Number(form.querySelector("#lms-q-correct-tf")?.value || 0);
        } else if (kind === "multi") {
          const values = [1, 2, 3, 4].map((i) => (form.querySelector(`#lms-q-option-${i}`)?.value || "").trim());
          const ticked = new Set(Array.from(form.querySelectorAll("[data-quiz-multi-correct]:checked")).map((el) => Number(el.value)));
          const compact = [];
          const compactCorrect = [];
          let missingSelected = false;
          values.forEach((text, i) => {
            if (text) {
              if (ticked.has(i)) compactCorrect.push(compact.length);
              compact.push(text);
            } else if (ticked.has(i)) {
              missingSelected = true;
            }
          });
          if (missingSelected) {
            quizSetMsg("Every ticked correct answer must have option text.", "error");
            return;
          }
          if (compact.length < 2) {
            quizSetMsg("Add at least two answer choices.", "error");
            return;
          }
          if (!compactCorrect.length) {
            quizSetMsg("Tick at least one correct answer.", "error");
            return;
          }
          options = compact;
          correct = compactCorrect;
        } else {
          const values = [1, 2, 3, 4].map((i) => (form.querySelector(`#lms-q-option-${i}`)?.value || "").trim());
          const chosen = Number(form.querySelector("#lms-q-correct-single")?.value || 1) - 1;
          if (!values[chosen]) {
            quizSetMsg("Choose a correct answer from the filled options.", "error");
            return;
          }
          const compact = [];
          let compactCorrect = -1;
          values.forEach((text, i) => {
            if (text) {
              if (i === chosen) compactCorrect = compact.length;
              compact.push(text);
            }
          });
          if (compact.length < 2) {
            quizSetMsg("Add at least two answer choices.", "error");
            return;
          }
          options = compact;
          correct = compactCorrect;
        }
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          const data = await postJson("save-question", {
            id: Number(form.querySelector('[name="id"]')?.value || 0),
            assessment_id: Number(editingQuiz.quiz.id),
            kind,
            prompt: form.querySelector("#lms-q-prompt")?.value || "",
            points: form.querySelector("#lms-q-points")?.value || 1,
            options,
            correct,
          });
          quizSetMsg(data.message, "success");
          editingQuestionId = null;
          await reloadQuizData();
        } catch (error) {
          quizSetMsg(error.message, "error");
        } finally {
          if (btn) btn.disabled = false;
        }
      }
    });
  }

  if (quizList) {
    quizList.addEventListener("click", async (event) => {
      const btn = event.target.closest("[data-lms-quiz-action]");
      if (!btn || !currentSlug) return;
      const action = btn.getAttribute("data-lms-quiz-action");
      const id = Number(btn.getAttribute("data-id") || 0);
      try {
        if (action === "edit") {
          editingQuestionId = null;
          editingQuizId = id;
          await reloadQuizData();
          return;
        }
        if (action === "attempts") {
          await openAttempts(id);
          return;
        }
        if (action === "toggle") {
          const published = btn.getAttribute("data-published") !== "1";
          const data = await postJson("save-quiz", { id, published });
          quizSetMsg(data.message, "success");
          await reloadQuizData();
          return;
        }
        if (action === "up" || action === "down") {
          await postJson("move-quiz", { id, direction: action });
          await reloadQuizData();
          return;
        }
        if (action === "delete") {
          const title = btn.getAttribute("data-title") || "this quiz";
          if (!window.confirm(`Delete “${title}”? Its questions and all learner attempts will be removed.`)) return;
          const data = await postJson("delete-quiz", { id });
          quizSetMsg(data.message, "success");
          if (editingQuizId === id) {
            editingQuizId = null;
            editingQuiz = null;
            editingQuestionId = null;
            renderQuizEditor();
          }
          if (attemptsQuizId === id) {
            attemptsQuizId = null;
            attemptsQuiz = null;
            quizAttemptsCard?.classList.add("hidden");
          }
          await reloadQuizData();
        }
      } catch (error) {
        quizSetMsg(error.message, "error");
      }
    });
  }

  if (quizAttempts) {
    quizAttempts.addEventListener("click", async (event) => {
      const btn = event.target.closest("[data-lms-attempt-action]");
      if (!btn || !attemptsQuiz?.quiz?.id) return;
      const action = btn.getAttribute("data-lms-attempt-action");
      const accountId = Number(btn.getAttribute("data-account") || 0);
      const name = btn.getAttribute("data-name") || "this learner";
      try {
        if (action === "grant") {
          if (!window.confirm(`Grant one extra attempt to ${name}?`)) return;
          const data = await postJson("grant-attempt", { assessment_id: attemptsQuiz.quiz.id, account_id: accountId });
          quizSetMsg(data.message, "success");
          await reloadQuizData();
          return;
        }
        if (action === "reset") {
          if (!window.confirm(`Reset all attempts for ${name}? This removes their scores for this quiz.`)) return;
          const data = await postJson("reset-attempts", { assessment_id: attemptsQuiz.quiz.id, account_id: accountId });
          quizSetMsg(data.message, "success");
          await reloadQuizData();
        }
      } catch (error) {
        quizSetMsg(error.message, "error");
      }
    });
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
    const settingsTab = document.querySelector("#lms-subtab-settings");
    if (!canBuild()) {
      const builderTab = document.querySelector("#lms-subtab-builder");
      if (builderTab) builderTab.classList.add("hidden");
      if (settingsTab) settingsTab.classList.add("hidden");
      const quizzesTab = document.querySelector("#lms-subtab-quizzes");
      if (quizzesTab) quizzesTab.classList.add("hidden");
      settingsCard?.classList.add("hidden");
      modulesWrap?.classList.add("hidden");
      currentView = "classes";
      setView("classes", "replace");
    } else {
      currentView = "builder";
      setView("builder", "replace");
    }
    if (newCourseToggle) newCourseToggle.classList.toggle("hidden", !canBuild());
    await loadCourses();
    if (coursesPageActive()) {
      const requestedSlug = new URLSearchParams(window.location.search).get("course");
      if (requestedSlug && courses.some((course) => course.slug === requestedSlug)) {
        openCourse(requestedSlug, { view: requestedViewFromUrl(), historyMode: "replace" });
      } else if (requestedViewFromUrl() && courses.length) {
        openCourse(courses[0].slug, { view: requestedViewFromUrl(), historyMode: "replace" });
      }
    }
  }

  window.addEventListener("staff:pagechange", (event) => {
    const detail = event?.detail || {};
    if (detail.page !== "courses") return;
    if (detail.legacyView) {
      const view = normalizeView(detail.legacyView);
      if (view && courses.length) {
        const slug = courses[0].slug;
        openCourse(slug, { view, historyMode: "replace" });
      }
      return;
    }
    const requestedSlug = new URLSearchParams(window.location.search).get("course");
    if (requestedSlug && courses.some((course) => course.slug === requestedSlug)) {
      openCourse(requestedSlug, { view: requestedViewFromUrl(), historyMode: "replace" });
    } else if (coursesPageActive() && !requestedSlug && !requestedViewFromUrl()) {
      showCourseList();
    }
  });
  window.addEventListener("popstate", () => {
    if (!coursesPageActive()) return;
    const requestedSlug = new URLSearchParams(window.location.search).get("course");
    if (requestedSlug && courses.some((course) => course.slug === requestedSlug)) {
      openCourse(requestedSlug, { view: requestedViewFromUrl(), historyMode: "replace" });
    } else {
      showCourseList();
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
