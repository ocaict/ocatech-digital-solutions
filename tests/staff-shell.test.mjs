import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const adminHtml = fs.readFileSync(path.join(root, "dist", "staff", "index.html"), "utf8");
const adminJs = fs.readFileSync(path.join(root, "assets", "js", "portal-admin.js"), "utf8");
const styles = [
  fs.readFileSync(path.join(root, "assets", "css", "styles.css"), "utf8"),
  fs.readFileSync(path.join(root, "assets", "css", "lms.css"), "utf8"),
].join("\n");

test("staff page uses the account shell with a sidebar and no public site header", () => {
  assert.match(adminHtml, /data-lms-account/);
  assert.match(adminHtml, /class="lms-topbar staff-topbar"/);
  assert.match(adminHtml, /id="lms-sidebar"/);
  assert.match(adminHtml, /data-account-menu/);
  assert.match(adminHtml, /id="admin-dashboard-section"/);
  assert.doesNotMatch(adminHtml, /class="site-header"/);
  assert.doesNotMatch(adminHtml, /class="admin-tabs"/);
});

test("sidebar links are real links and every menu item has a page", () => {
  for (const name of ["overview", "students", "courses", "files", "attendance", "projects", "enquiries", "staff", "retention", "ai", "email"]) {
    assert.match(adminHtml, new RegExp(`href="/staff/\\?page=${name}#admin-page-${name}" data-admin-page-link="${name}"`));
  }
  assert.match(adminHtml, /<a class="hidden" href="\/staff\/\?page=staff#admin-page-staff" data-admin-page-link="staff">/);
  assert.match(adminHtml, /<a class="hidden" href="\/staff\/\?page=ai#admin-page-ai" data-admin-page-link="ai">/);
});

test("students and staff pages have tab links that work as URLs", () => {
  assert.match(adminHtml, /data-admin-tabs="students"/);
  assert.match(adminHtml, /href="\/staff\/\?page=students&amp;tab=students" data-admin-subtab="students"/);
  assert.match(adminHtml, /href="\/staff\/\?page=students&amp;tab=walkin" data-admin-subtab="walkin"/);
  assert.match(adminHtml, /id="admin-subpanel-students"/);
  assert.match(adminHtml, /id="admin-subpanel-walkin"/);
  assert.match(adminHtml, /data-admin-tabs="staff"/);
  for (const name of ["accounts", "invites", "audit"]) {
    assert.match(adminHtml, new RegExp(`href="/staff/\\?page=staff&amp;tab=${name}" data-admin-subtab="${name}"`));
  }
});

test("role menus match the plan and keep legacy tab URLs working", () => {
  assert.match(adminJs, /owner: \["overview", "students", "courses", "files", "attendance", "projects", "enquiries", "staff", "retention", "ai", "email"\]/);
  assert.match(adminJs, /desk: \["overview", "students", "courses", "attendance", "projects", "enquiries"\]/);
  assert.match(adminJs, /instructor: \["overview", "courses", "files", "attendance", "projects"\]/);
  assert.match(adminJs, /ROLE_HOME = \{ owner: "overview", desk: "overview", instructor: "courses" \}/);
  assert.match(adminJs, /classes: \{ page: "courses", tab: "classes" \}/);
  assert.match(adminJs, /live: \{ page: "courses", tab: "classes" \}/);
  assert.match(adminJs, /params\.get\("page"\)/);
  assert.match(adminJs, /data-admin-page-link/);
  assert.match(adminJs, /data-admin-subtab/);
  assert.match(adminHtml, /id="admin-page-retention"[^>]*data-admin-page="retention"/);
  assert.match(adminHtml, /id="retention-hold-reason"/);
  assert.match(adminHtml, /id="retention-body"/);
});

test("course workspace tabs, lesson drawer and settings cards are built", () => {
  for (const id of ["lms-subtab-builder", "lms-subtab-settings", "lms-subtab-classes", "lms-subtab-quizzes", "lms-subtab-reports"]) {
    assert.match(adminHtml, new RegExp(`id="${id}"`));
  }
  assert.match(adminHtml, /id="lms-list-view"/);
  assert.match(adminHtml, /id="lms-back-to-list"[^>]*class="lms-back-link"[^>]*>[^<]*<svg[^>]*>.*?<\/svg>All courses<\/a>/s);
  assert.doesNotMatch(adminHtml, /id="lms-course-select"/);
  assert.match(adminHtml, /class="lms-tabs" role="tablist"/);
  for (const count of ["builder", "classes", "quizzes"]) {
    assert.match(adminHtml, new RegExp(`data-lms-tab-count="${count}"`));
  }
  assert.ok(adminHtml.indexOf("id=\"lms-subtab-quizzes\"") < adminHtml.indexOf("id=\"lms-subtab-reports\""));
  assert.ok(adminHtml.indexOf("id=\"lms-subtab-reports\"") < adminHtml.indexOf("id=\"lms-subtab-settings\""));
  assert.match(adminHtml, /id="lms-view-settings"[^>]*data-lms-panel="settings"/);
  assert.match(adminHtml, /id="lms-lesson-drawer"[^>]*lms-drawer/);
  assert.match(adminHtml, /id="lms-publish-checklist"/);
  assert.match(adminHtml, /id="lms-settings-dirty"/);
  assert.match(adminHtml, /id="lms-group-toggle"[^>]*aria-expanded="false"/);
  assert.match(adminHtml, /id="lms-class-toggle"[^>]*aria-expanded="false"/);
});

test("course builder script uses the lesson drawer and readiness checks", () => {
  const staffLmsJs = fs.readFileSync(path.join(root, "assets", "js", "staff-lms.js"), "utf8");
  assert.match(staffLmsJs, /function openLessonDrawer/);
  assert.match(staffLmsJs, /function syncLessonKindFields/);
  assert.match(staffLmsJs, /function renderPublishChecklist/);
  assert.match(staffLmsJs, /function setSettingsDirty/);
  assert.match(staffLmsJs, /function showCourseList/);
  assert.match(staffLmsJs, /function prefetchTabCounts/);
  assert.match(staffLmsJs, /data-lms-tab-count/);
  assert.match(staffLmsJs, /listView\.classList\.add\("hidden"\)/);
  assert.doesNotMatch(staffLmsJs, /lms-course-select/);
  assert.match(staffLmsJs, /data-kind-group/);
  assert.match(staffLmsJs, /data-module-drag/);
  assert.match(staffLmsJs, /data-lesson-drag/);
  assert.match(staffLmsJs, /reorder-modules/);
  assert.match(staffLmsJs, /reorder-lessons/);
});

test("curriculum summary strip and module accordion are built", () => {
  const staffLmsJs = fs.readFileSync(path.join(root, "assets", "js", "staff-lms.js"), "utf8");
  assert.match(adminHtml, /id="lms-curriculum-summary"/);
  for (const key of ["modules", "lessons", "minutes", "published"]) {
    assert.match(adminHtml, new RegExp(`data-lms-stat="${key}"`));
  }
  assert.match(staffLmsJs, /function renderCurriculumSummary/);
  assert.match(staffLmsJs, /data-module-toggle/);
  assert.match(staffLmsJs, /data-module-body/);
  assert.match(staffLmsJs, /aria-controls="\$\{bodyId\}"/);
  assert.match(staffLmsJs, /const collapsedModules = new Set\(\)/);
  assert.match(staffLmsJs, /class="lms-menu"/);
  assert.match(staffLmsJs, /data-module-edit>Edit module</);
  assert.match(staffLmsJs, /data-module-delete>Delete module</);
  assert.match(staffLmsJs, /class="lms-module-number">Module \$\{index \+ 1\}/);
  for (const selector of [".lms-curriculum-summary", ".lms-module-toggle", ".lms-menu-list", ".lms-overflow-btn"]) {
    assert.ok(styles.includes(selector), `missing style ${selector}`);
  }
});

test("lesson rows are flat with icons, quiet actions and an add-lesson row", () => {
  const staffLmsJs = fs.readFileSync(path.join(root, "assets", "js", "staff-lms.js"), "utf8");
  assert.match(staffLmsJs, /const KIND_ICONS = \{/);
  assert.match(staffLmsJs, /class="lms-lesson-icon"/);
  assert.match(staffLmsJs, /lms-badge is-draft">Draft</);
  assert.doesNotMatch(staffLmsJs, /lms-pill lms-pill-done">Published</);
  assert.match(staffLmsJs, /data-lesson-move="up">Move up</);
  assert.match(staffLmsJs, /data-lesson-move="down">Move down</);
  assert.match(staffLmsJs, /data-lesson-delete>Delete lesson</);
  assert.match(staffLmsJs, /class="lms-add-lesson" data-lesson-add="\$\{module\.id\}"/);
  for (const selector of [".lms-builder-lesson", ".lms-lesson-icon", ".lms-lesson-actions", ".lms-add-lesson", ".lms-lesson-empty"]) {
    assert.ok(styles.includes(selector), `missing style ${selector}`);
  }
  assert.match(styles, /@media \(hover: hover\) and \(pointer: fine\)/);
});

test("phase 4 adds sticky tabs, menu keyboard support and a live region", () => {
  const staffLmsJs = fs.readFileSync(path.join(root, "assets", "js", "staff-lms.js"), "utf8");
  assert.match(adminHtml, /class="lms-tabs-bar hidden"/);
  assert.ok(adminHtml.indexOf("lms-workspace-card") < adminHtml.indexOf("class=\"lms-tabs-bar hidden\""));
  assert.match(adminHtml, /id="lms-live"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(adminHtml, /aria-orientation="horizontal"/);
  for (const view of ["builder", "classes", "quizzes", "reports", "settings"]) {
    assert.match(adminHtml, new RegExp(`id="lms-view-${view}"[^>]*role="tabpanel"[^>]*aria-labelledby="lms-subtab-${view}"`));
  }
  assert.match(staffLmsJs, /function announce\(text\)/);
  assert.match(staffLmsJs, /closeOpenMenu/);
  assert.match(staffLmsJs, /\.lms-menu\[open\]/);
  assert.match(staffLmsJs, /addEventListener\("pointerdown"/);
  assert.match(staffLmsJs, /ArrowRight/);
  assert.match(staffLmsJs, /announce\(data\.message\)/);
  assert.match(staffLmsJs, /pendingBuilderFocus/);
  assert.match(styles, /\.lms-tabs-bar \{[^}]*position: sticky[^}]*top: 64px/s);
  assert.match(styles, /\.lms-module-card \{[^}]*scroll-margin-top/s);
});

test("staff layout fixes are in the stylesheet", () => {
  assert.match(styles, /\.admin-metrics-grid \{[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/s);
  assert.match(styles, /\.admin-metrics-grid \.metric-val \{[^}]*overflow-wrap: anywhere/s);
  assert.match(styles, /\.staff-main #admin-dashboard-section/);
  assert.match(styles, /\.admin-page-tabs/);
  assert.doesNotMatch(styles, /\.admin-tabs \{/);
});
