// Phase 3.3 learner course player: access gate, order, progress, sequential
// lock, live block, home API and R2 keys.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import worker from "../functions/worker.js";
import { createAccountSession } from "../functions/lib/accounts.js";
import { canReadLmsKey, nextStep, youtubeVideoId } from "../functions/lib/lms.js";
import { mayRead } from "../functions/api/portal/files.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
const CERT = "certificate-in-computer-application";
const FRONT = "frontend-development";

function insertLesson(DB, { moduleId, title, kind = "text", body = "", resourceUrl = null, sessionId = null, published = 1, position = 1 }) {
  DB.prepare(
    `INSERT INTO lms_lessons (module_id, title, kind, body, resource_url, session_id, position, published)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(moduleId, title, kind, body, resourceUrl, sessionId, position, published).run();
  return DB.raw.prepare("SELECT last_insert_rowid() AS id").get().id;
}

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  DB.prepare("INSERT INTO accounts (id, email, name, password_hash, status) VALUES (1, 'ada@example.com', 'Ada', 'h', 'active')").run();
  DB.prepare("INSERT INTO accounts (id, email, name, password_hash, status) VALUES (2, 'bola@example.com', 'Bola', 'h', 'active')").run();
  DB.prepare("INSERT INTO accounts (id, email, name, password_hash, status) VALUES (3, 'chidi@example.com', 'Chidi', 'h', 'disabled')").run();
  DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-1', 'Ada', '08012345678', 'ada@example.com', 1)").run();
  DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-2', 'Bola', '08012345679', 'bola@example.com', 2)").run();

  DB.prepare(
    "INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-1', 'OCA-1', ?, 'Certificate in Computer Application', 3000000, 'active')",
  ).bind(CERT).run();
  DB.prepare(
    "INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-2', 'OCA-2', ?, 'Frontend Development', 1000000, 'active')",
  ).bind(FRONT).run();
  DB.prepare(
    "INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-W', 'OCA-1', 'graphic-design', 'Graphic Design', 1000000, 'withdrawn')",
  ).run();

  DB.prepare("INSERT INTO lms_groups (course_slug, name) VALUES (?, 'Morning group')").bind(CERT).run();
  DB.prepare("UPDATE enrolments SET group_id = 1 WHERE enrolment_id = 'E-1'").run();

  DB.prepare("INSERT INTO lms_courses (course_slug, delivery, sequential, published) VALUES (?, 'hybrid', 0, 1)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_courses (course_slug, delivery, sequential, published) VALUES (?, 'self_paced', 0, 0)").bind(FRONT).run();
  DB.prepare("INSERT INTO lms_courses (course_slug, delivery, sequential, published) VALUES ('graphic-design', 'self_paced', 0, 1)").run();

  DB.prepare("INSERT INTO lms_modules (course_slug, title, position, published) VALUES (?, 'Week 1', 1, 1)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_modules (course_slug, title, position, published) VALUES (?, 'Week 2', 2, 1)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_modules (course_slug, title, position, published) VALUES (?, 'Hidden module', 3, 0)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_modules (course_slug, title, position, published) VALUES (?, 'Week 1', 1, 1)").bind(FRONT).run();

  DB.prepare("INSERT INTO webinar_sessions (id, title, status, scheduled_at, scheduled_end_at) VALUES (1, 'Live intro', 'scheduled', '2099-01-01T10:00:00Z', '2099-01-01T11:00:00Z')").run();

  const m1 = 1;
  const m2 = 2;
  const m3 = 3;
  const mFront = 4;
  const l1 = insertLesson(DB, {
    moduleId: m1,
    title: "Lesson one",
    kind: "file",
    body: "First paragraph.\n\n- Point one\n- Point two\n\n<script>alert(1)</script>",
    resourceUrl: "lms/certificate-in-computer-application/guide.pdf",
    position: 1,
  });
  const l2 = insertLesson(DB, { moduleId: m1, title: "Lesson two", body: "Second lesson.", position: 2 });
  const l3 = insertLesson(DB, { moduleId: m2, title: "Live class one", kind: "live", sessionId: 1, position: 1 });
  const lHidden = insertLesson(DB, { moduleId: m1, title: "Draft lesson", published: 0 });
  const lHiddenModule = insertLesson(DB, { moduleId: m3, title: "Hidden lesson" });
  const lFront = insertLesson(DB, { moduleId: mFront, title: "Frontend lesson" });
  return { DB, ids: { l1, l2, l3, lHidden, lHiddenModule, lFront } };
}

async function cookieFor(DB, accountId) {
  const token = await createAccountSession(DB, accountId);
  return `__Host-ocatech_portal_session=${token}`;
}

function get(pathname, cookie = "") {
  return new Request(`https://ict.ocatech.workers.dev${pathname}`, {
    headers: cookie ? { Cookie: cookie } : {},
  });
}

function post(pathname, { cookie = "", body = "", contentType = "application/x-www-form-urlencoded", headers = {} } = {}) {
  const all = { "Content-Type": contentType, ...headers };
  if (cookie) all.Cookie = cookie;
  return new Request(`https://ict.ocatech.workers.dev${pathname}`, { method: "POST", headers: all, body });
}

async function fetchWorker(request, env) {
  return worker.fetch(request, env, { waitUntil() {} });
}

test("signed-out visitors are sent to sign in with a next link", async () => {
  const env = freshEnv();
  const course = await fetchWorker(get(`/portal/courses/${CERT}/`), env);
  assert.equal(course.status, 302);
  assert.match(course.headers.get("Location"), /\/portal\/login\/\?next=%2Fportal%2Fcourses%2F/);

  const lesson = await fetchWorker(get(`/portal/courses/${CERT}/lessons/1/`), env);
  assert.equal(lesson.status, 302);
  assert.match(lesson.headers.get("Location"), /next=/);

  const home = await fetchWorker(get("/api/portal/lms/home"), env);
  assert.equal(home.status, 401);

  const formPost = await fetchWorker(
    post(`/portal/courses/${CERT}/lessons/1/progress`, { body: "done=1", headers: { Origin: "https://ict.ocatech.workers.dev" } }),
    env,
  );
  assert.equal(formPost.status, 302);
  assert.match(formPost.headers.get("Location"), /\/portal\/login\//);

  const jsonPost = await fetchWorker(
    post(`/portal/courses/${CERT}/lessons/1/progress`, {
      body: "done=1",
      headers: { Origin: "https://ict.ocatech.workers.dev", Accept: "application/json" },
    }),
    env,
  );
  assert.equal(jsonPost.status, 401);
});

test("the access gate blocks other learners, disabled accounts, unknown and unpublished courses", async () => {
  const env = freshEnv();
  const cookieB = await cookieFor(env.DB, 2);
  const cookieC = await cookieFor(env.DB, 3);
  const cookieA = await cookieFor(env.DB, 1);

  const other = await fetchWorker(get(`/portal/courses/${CERT}/`, cookieB), env);
  assert.equal(other.status, 403);
  assert.match(await other.text(), /Not enrolled/);

  const disabled = await fetchWorker(get(`/portal/courses/${CERT}/`, cookieC), env);
  assert.equal(disabled.status, 403);
  assert.match(await disabled.text(), /Account not active/);

  const unknown = await fetchWorker(get("/portal/courses/not-a-real-course/", cookieA), env);
  assert.equal(unknown.status, 404);

  const withdrawn = await fetchWorker(get("/portal/courses/graphic-design/", cookieA), env);
  assert.equal(withdrawn.status, 403);
  assert.match(await withdrawn.text(), /Not enrolled/);

  const unpublished = await fetchWorker(get(`/portal/courses/${FRONT}/`, cookieB), env);
  assert.equal(unpublished.status, 404);
  assert.match(await unpublished.text(), /not published/);

  const hiddenLesson = await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.lHidden}/`, cookieA), env);
  assert.equal(hiddenLesson.status, 404);

  const hiddenModuleLesson = await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.lHiddenModule}/`, cookieA), env);
  assert.equal(hiddenModuleLesson.status, 404);

  // A lesson from another course cannot be opened through this course.
  const crossCourse = await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.lFront}/`, cookieA), env);
  assert.equal(crossCourse.status, 404);

  const noSlash = await fetchWorker(get(`/portal/courses/${CERT}`, cookieA), env);
  assert.equal(noSlash.status, 301);
});

test("the course page lists published modules in order, escapes text and renders without JS", async () => {
  const env = freshEnv();
  const cookieA = await cookieFor(env.DB, 1);
  const res = await fetchWorker(get(`/portal/courses/${CERT}/?tab=lessons`, cookieA), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Content-Security-Policy").includes("script-src 'self'"), true);
  assert.equal(res.headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.equal(res.headers.get("Cache-Control"), "private, no-store");

  const html = await res.text();
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.ok(html.indexOf("Week 1") < html.indexOf("Week 2"));
  assert.ok(html.indexOf("Lesson one") < html.indexOf("Lesson two"));
  assert.ok(!html.includes("Hidden module"));
  assert.ok(!html.includes("Draft lesson"));
  assert.ok(!html.includes("Hidden lesson"));
  assert.ok(!/\sstyle="/.test(html), "no inline styles");
  assert.ok(html.includes("Morning group"));
  assert.ok(html.includes("Hybrid: lessons and live classes"));
  assert.ok(html.includes("Quizzes and exams"), "the quizzes page is in the menu");
  const liveTab = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=live`, cookieA), env)).text();
  assert.ok(liveTab.includes("Add to calendar"));
  env.DB.prepare("UPDATE lms_courses SET require_fees = 1 WHERE course_slug = ?").bind(CERT).run();
  const overview = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=overview`, cookieA), env)).text();
  assert.ok(overview.includes("0 of 3 lessons done"));
  assert.ok(overview.includes("Fee status: Balance due: ₦30,000"));
});

test("lesson pages show the course outline, position, breadcrumb and account links in the top bar", async () => {
  const env = freshEnv();
  const cookieA = await cookieFor(env.DB, 1);
  const html = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l1}/`, cookieA), env)).text();
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.ok(html.includes("data-lms-player-shell"));
  assert.ok(html.includes('id="lms-outline"'));
  assert.ok(html.includes('aria-label="Course outline"'));
  assert.ok(!html.includes('class="lms-sidebar"'), "the account sidebar is not in the player");
  // Outline lists published modules and lessons only, in order.
  assert.ok(html.includes("Week 1") && html.includes("Week 2"));
  assert.ok(html.indexOf("Week 1") < html.indexOf("Week 2"));
  assert.ok(html.indexOf("Lesson one") < html.indexOf("Lesson two"));
  assert.ok(html.includes("Live class one"));
  assert.ok(!html.includes("Hidden module") && !html.includes("Draft lesson"));
  assert.ok(html.includes('aria-current="page"'));
  assert.ok(html.includes("lms-outline-item is-current"));
  assert.ok(html.includes("Lesson 1 of 3"));
  assert.ok(html.includes('aria-label="Breadcrumb"'));
  assert.ok(html.includes('href="/portal/courses/"'));
  assert.ok(html.includes("Reading"));
  // Account links moved into the top bar account menu; the Lessons drawer button is present.
  assert.ok(html.includes('aria-label="Account pages"'));
  assert.ok(html.includes("data-outline-menu"));
  assert.ok(html.includes('aria-controls="lms-outline"'));
  assert.ok(html.includes('aria-label="Lessons"'), "the outline nav has its own label");
  assert.ok(html.includes('data-outline-module'), "outline modules expose structured accordion state");
  assert.ok(html.includes('class="lms-outline-details is-current"'), "the active module is visually identified");
  assert.ok(html.includes('data-lms-next-link'), "the next slot can be updated after a save");
  assert.ok(html.includes('class="lms-lesson-action-dock"'), "lesson actions use the primary action dock");
  assert.ok(html.includes('class="lms-lesson-header-meta"'), "lesson type, duration and position share one header meta row");
  assert.ok(html.includes('data-lms-progress-btn'), "Mark done is available as the primary completion action");
  assert.ok(html.includes(`data-lesson-id="${env.ids.l2}"`), "outline rows carry the lesson id");
  assert.ok(html.includes('data-lms-save-note role="status" aria-live="polite"'), "progress saves have a live region");
  for (const label of ["Home", "My courses", "Live classes", "Quizzes and exams", "Certificates", "Profile", "Sign out"]) {
    assert.ok(html.includes(label), `top bar menu has ${label}`);
  }
  // The next button carries the next lesson title.
  assert.ok(html.includes('class="lms-nav-title">Lesson two</span>'));
  assert.ok(!/\sstyle="/.test(html), "no inline styles");
  assert.ok(!/<script>/.test(html), "no inline scripts");

  // A done lesson shows Done in the outline and keeps the current marker.
  env.DB.prepare("INSERT INTO lms_progress (account_id, lesson_id) VALUES (1, ?)").bind(env.ids.l1).run();
  const after = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l1}/`, cookieA), env)).text();
  assert.ok(after.includes('class="lms-outline-item is-current is-done"'));
  assert.ok(after.includes("data-lms-progress"));
});

test("lesson pages add section navigation, reading progress and a resource panel", async () => {
  const env = freshEnv();
  const cookieA = await cookieFor(env.DB, 1);
  env.DB.prepare(
    "UPDATE lms_lessons SET kind = 'file', body_format = 'html', body = '<h2>What you will learn</h2><p>Start here.</p><h3>Practice task</h3><p>Complete the lab.</p>' WHERE id = ?"
  ).bind(env.ids.l1).run();
  env.DB.prepare("UPDATE lms_lessons SET resource_url = 'lms/certificate-in-computer-application/guide.pdf' WHERE id = ?").bind(env.ids.l1).run();
  const html = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l1}/`, cookieA), env)).text();
  assert.ok(html.includes('data-lms-lesson-toc'));
  assert.ok(html.includes('href="#what-you-will-learn"'));
  assert.ok(html.includes('href="#practice-task"'));
  assert.ok(html.includes('id="what-you-will-learn"'));
  assert.ok(html.includes('id="practice-task"'));
  assert.ok(html.includes('data-lms-reading-progress'));
  assert.ok(html.includes('data-lms-reading-bar'));
  assert.ok(html.includes('class="lms-resource-panel"'));
  assert.ok(html.includes("Download"));
  assert.ok(!/\sstyle="/.test(html), "no inline styles");
});

test("player CSS keeps mobile, safe-area and reduced-motion behavior", () => {
  const css = fs.readFileSync(path.join(root, "assets/css/lms.css"), "utf8");
  assert.ok(css.includes("env(safe-area-inset-top"));
  assert.ok(css.includes("scroll-margin-top: 76px"));
  assert.ok(css.includes("max-height: calc(100dvh - 180px)"));
  assert.ok(css.includes("prefers-reduced-motion"));
  assert.ok(css.includes("data-lms-action-dock") || css.includes(".lms-lesson-action-dock"));
});

test("locked lesson pages still show the outline with locked lessons as text", async () => {
  const env = freshEnv();
  env.DB.prepare("UPDATE lms_courses SET sequential = 1 WHERE course_slug = ?").bind(CERT).run();
  const cookieA = await cookieFor(env.DB, 1);
  const html = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l2}/`, cookieA), env)).text();
  assert.ok(html.includes("This lesson is locked"));
  assert.ok(html.includes('id="lms-outline"'));
  assert.ok(html.includes("lms-outline-item is-locked"));
  assert.ok(html.includes('class="lms-outline-row"'), "locked lessons are not links");
  assert.ok(html.includes("Lesson 2 of 3"));
  assert.ok(html.includes("data-outline-menu"), "the outline drawer works on locked pages too");
});

test("the outline keeps a 160 lesson page under the 60 KB HTML budget", async () => {
  const env = freshEnv();
  const cookieA = await cookieFor(env.DB, 1);
  for (let m = 0; m < 9; m += 1) {
    env.DB.prepare("INSERT INTO lms_modules (course_slug, title, position, published) VALUES (?, ?, ?, 1)").bind(CERT, `Module ${m + 4}`, m + 4).run();
  }
  const publishedModules = env.DB.raw.prepare("SELECT id FROM lms_modules WHERE course_slug = ? AND published = 1 ORDER BY position, id").all(CERT).map((row) => row.id);
  let remaining = 157;
  let n = 0;
  for (const moduleId of publishedModules) {
    for (let i = 0; remaining > 0 && i < 15; i += 1) {
      n += 1;
      insertLesson(env.DB, { moduleId, title: `Generated lesson ${n}`, body: "Text", position: 20 + i });
      remaining -= 1;
    }
    if (remaining <= 0) break;
  }
  const html = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l1}/`, cookieA), env)).text();
  assert.ok(html.includes("Lesson 1 of 160"));
  const bytes = Buffer.byteLength(html, "utf8");
  assert.ok(bytes < 60 * 1024, `lesson page is ${bytes} bytes, over the 60 KB budget`);
});

test("mark done works as a plain form post and as a JSON fetch without touching other accounts", async () => {
  const env = freshEnv();
  const cookieA = await cookieFor(env.DB, 1);
  const cookieB = await cookieFor(env.DB, 2);
  const origin = { Origin: "https://ict.ocatech.workers.dev" };

  const formSave = await fetchWorker(
    post(`/portal/courses/${CERT}/lessons/${env.ids.l1}/progress`, { cookie: cookieA, body: "done=1", headers: origin }),
    env,
  );
  assert.equal(formSave.status, 303);
  assert.equal(formSave.headers.get("Location"), `/portal/courses/${CERT}/lessons/${env.ids.l1}/?saved=done`);

  const marked = await env.DB.prepare("SELECT COUNT(*) AS n FROM lms_progress WHERE account_id = 1").first();
  assert.equal(marked.n, 1);

  const courseHtml = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=lessons`, cookieA), env)).text();
  assert.ok(courseHtml.includes("lms-pill-done"));
  const courseOverview = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=overview`, cookieA), env)).text();
  assert.ok(courseOverview.includes("1 of 3 lessons done"));

  const lessonHtml = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l1}/`, cookieA), env)).text();
  assert.equal((lessonHtml.match(/<h1\b/g) || []).length, 1);
  assert.ok(!lessonHtml.includes("<script>alert(1)</script>"));
  assert.ok(lessonHtml.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(lessonHtml.includes("<li>Point one</li>"));
  assert.ok(lessonHtml.includes(`/api/portal/files/lms/certificate-in-computer-application/guide.pdf`));
  assert.ok(!/\sstyle="/.test(lessonHtml), "no inline styles");

  // The page stays on the same lesson and shows a saved note.
  const savedView = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l1}/?saved=done`, cookieA), env)).text();
  assert.ok(savedView.includes("Lesson saved as done."));
  assert.ok(savedView.includes("Mark not done"));
  assert.ok(savedView.includes("lms-outline-item is-current is-done"));
  assert.ok(savedView.includes("data-lms-activity-url=\"/portal/courses/"));

  const jsonSave = await fetchWorker(
    post(`/portal/courses/${CERT}/lessons/${env.ids.l1}/progress`, {
      cookie: cookieA,
      body: "done=0",
      headers: { ...origin, Accept: "application/json" },
    }),
    env,
  );
  assert.equal(jsonSave.status, 200);
  const data = await jsonSave.json();
  assert.equal(data.ok, true);
  assert.equal(data.done, false);
  assert.deepEqual(data.progress, { done: 0, total: 3, percent: 0 });
  assert.equal(data.next_url, `/portal/courses/${CERT}/lessons/${env.ids.l1}/`);
  const after = await env.DB.prepare("SELECT COUNT(*) AS n FROM lms_progress").first();
  assert.equal(after.n, 0);

  // Marking done again is idempotent.
  for (let i = 0; i < 2; i += 1) {
    const again = await fetchWorker(
      post(`/portal/courses/${CERT}/lessons/${env.ids.l1}/progress`, { cookie: cookieA, body: "done=1", headers: origin }),
      env,
    );
    assert.equal(again.status, 303);
    assert.equal(again.headers.get("Location"), `/portal/courses/${CERT}/lessons/${env.ids.l1}/?saved=done`);
  }
  const once = await env.DB.prepare("SELECT COUNT(*) AS n FROM lms_progress WHERE account_id = 1").first();
  assert.equal(once.n, 1);

  // Another learner cannot write to this course; a cross-site post is refused.
  const other = await fetchWorker(
    post(`/portal/courses/${CERT}/lessons/${env.ids.l1}/progress`, { cookie: cookieB, body: "done=1", headers: origin }),
    env,
  );
  assert.equal(other.status, 403);

  const crossSite = await fetchWorker(
    post(`/portal/courses/${CERT}/lessons/${env.ids.l2}/progress`, {
      cookie: cookieA,
      body: "done=1",
      headers: { Origin: "https://example.com", Accept: "application/json" },
    }),
    env,
  );
  assert.equal(crossSite.status, 403);
  const rows = await env.DB.prepare("SELECT COUNT(*) AS n FROM lms_progress WHERE lesson_id = ?").bind(env.ids.l2).first();
  assert.equal(rows.n, 0);

  // A hidden lesson id is rejected.
  const hidden = await fetchWorker(
    post(`/portal/courses/${CERT}/lessons/${env.ids.lHidden}/progress`, {
      cookie: cookieA,
      body: "done=1",
      headers: { ...origin, Accept: "application/json" },
    }),
    env,
  );
  assert.equal(hidden.status, 404);
});

test("activity route saves last viewed, time spent and video position for open lessons only", async () => {
  const env = freshEnv();
  const cookieA = await cookieFor(env.DB, 1);
  const cookieB = await cookieFor(env.DB, 2);
  const origin = { Origin: "https://ict.ocatech.workers.dev", Accept: "application/json" };
  const url = `/portal/courses/${CERT}/lessons/${env.ids.l1}/activity`;

  const signedOut = await fetchWorker(post(url, { body: "{}", headers: origin }), env);
  assert.equal(signedOut.status, 401);

  const crossSite = await fetchWorker(
    post(url, {
      cookie: cookieA,
      body: JSON.stringify({ seconds: 10 }),
      contentType: "application/json",
      headers: { Origin: "https://example.com", Accept: "application/json" },
    }),
    env,
  );
  assert.equal(crossSite.status, 403);

  const first = await fetchWorker(
    post(url, {
      cookie: cookieA,
      body: JSON.stringify({ seconds: 30, mediaPercent: 40 }),
      contentType: "application/json",
      headers: origin,
    }),
    env,
  );
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), { ok: true });
  let row = await env.DB.prepare("SELECT * FROM lms_activity WHERE account_id = 1 AND lesson_id = ?").bind(env.ids.l1).first();
  assert.equal(row.seconds_spent, 30);
  assert.equal(row.media_percent, 40);
  assert.ok(row.last_viewed_at);

  // A second ping adds time, keeps the highest video position and accepts form data too.
  const second = await fetchWorker(post(url, { cookie: cookieA, body: "seconds=20&mediaPercent=80", headers: origin }), env);
  assert.equal(second.status, 200);
  row = await env.DB.prepare("SELECT * FROM lms_activity WHERE account_id = 1 AND lesson_id = ?").bind(env.ids.l1).first();
  assert.equal(row.seconds_spent, 50);
  assert.equal(row.media_percent, 80);

  const lower = await fetchWorker(
    post(url, { cookie: cookieA, body: JSON.stringify({ seconds: 0, mediaPercent: 20 }), contentType: "application/json", headers: origin }),
    env,
  );
  assert.equal(lower.status, 200);
  row = await env.DB.prepare("SELECT media_percent FROM lms_activity WHERE account_id = 1 AND lesson_id = ?").bind(env.ids.l1).first();
  assert.equal(row.media_percent, 80);

  // Whole numbers only, within range.
  for (const bad of [{ seconds: -1 }, { seconds: 301 }, { seconds: 1.5 }, { seconds: "abc" }, { seconds: 1, mediaPercent: 101 }, { seconds: 1, mediaPercent: -2 }]) {
    const res = await fetchWorker(
      post(url, { cookie: cookieA, body: JSON.stringify(bad), contentType: "application/json", headers: origin }),
      env,
    );
    assert.equal(res.status, 400, `rejects ${JSON.stringify(bad)}`);
  }

  // Another learner, a hidden lesson and a locked lesson are refused.
  const other = await fetchWorker(post(url, { cookie: cookieB, body: "{}", headers: origin }), env);
  assert.equal(other.status, 403);
  const hidden = await fetchWorker(post(`/portal/courses/${CERT}/lessons/${env.ids.lHidden}/activity`, { cookie: cookieA, body: "{}", headers: origin }), env);
  assert.equal(hidden.status, 404);
  env.DB.prepare("UPDATE lms_courses SET sequential = 1 WHERE course_slug = ?").bind(CERT).run();
  const locked = await fetchWorker(post(`/portal/courses/${CERT}/lessons/${env.ids.l2}/activity`, { cookie: cookieA, body: "{}", headers: origin }), env);
  assert.equal(locked.status, 403);

  // The table holds activity columns only: no names, contacts or answers.
  const columns = env.DB.raw.prepare("PRAGMA table_info(lms_activity)").all().map((col) => col.name);
  assert.deepEqual(columns, ["account_id", "lesson_id", "last_viewed_at", "seconds_spent", "media_percent"]);
  const rows = await env.DB.prepare("SELECT COUNT(*) AS n FROM lms_activity WHERE account_id = 1").first();
  assert.equal(rows.n, 1);
});

test("resume target uses the last viewed open lesson and falls back when it is locked", async () => {
  const env = freshEnv();
  const cookieA = await cookieFor(env.DB, 1);
  env.DB.prepare("INSERT INTO lms_activity (account_id, lesson_id, last_viewed_at) VALUES (1, ?, '2027-01-01 09:00:00')").bind(env.ids.l1).run();
  env.DB.prepare("INSERT INTO lms_activity (account_id, lesson_id, last_viewed_at) VALUES (1, ?, '2027-01-01 10:00:00')").bind(env.ids.l2).run();

  const overview = await (await fetchWorker(get(`/portal/courses/${CERT}/`, cookieA), env)).text();
  assert.ok(
    overview.includes(`href="/portal/courses/${CERT}/lessons/${env.ids.l2}/"`),
    "Continue learning points at the last viewed lesson",
  );
  const home = await (await fetchWorker(get("/api/portal/lms/home", cookieA), env)).json();
  assert.equal(home.courses[0].continue_url, `/portal/courses/${CERT}/lessons/${env.ids.l2}/`);

  // In a sequential course a locked last-viewed lesson is skipped.
  env.DB.prepare("UPDATE lms_courses SET sequential = 1 WHERE course_slug = ?").bind(CERT).run();
  const sequentialOverview = await (await fetchWorker(get(`/portal/courses/${CERT}/`, cookieA), env)).text();
  assert.ok(
    sequentialOverview.includes(`href="/portal/courses/${CERT}/lessons/${env.ids.l1}/"`),
    "locked last-viewed lesson falls back to the first open lesson",
  );
  const sequentialHome = await (await fetchWorker(get("/api/portal/lms/home", cookieA), env)).json();
  assert.equal(sequentialHome.courses[0].continue_url, `/portal/courses/${CERT}/lessons/${env.ids.l1}/`);
});

test("video lessons render a click-to-load YouTube player and only those pages allow the frame", async () => {
  const env = freshEnv();
  const cookieA = await cookieFor(env.DB, 1);
  const videoId = insertLesson(env.DB, {
    moduleId: 1,
    title: "Watch the intro",
    kind: "video",
    resourceUrl: "https://youtu.be/dQw4w9WgXcQ",
    position: 9,
  });
  env.DB.prepare("UPDATE lms_lessons SET duration_minutes = 10 WHERE id = ?").bind(videoId).run();

  const res = await fetchWorker(get(`/portal/courses/${CERT}/lessons/${videoId}/`, cookieA), env);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("Content-Security-Policy"), /frame-src https:\/\/www\.youtube-nocookie\.com/);
  const html = await res.text();
  assert.ok(html.includes("data-lms-video"));
  assert.ok(html.includes('data-video-id="dQw4w9WgXcQ"'));
  assert.ok(html.includes('data-video-seconds="600"'));
  assert.ok(html.includes("data-lms-video-play"));
  assert.ok(html.includes("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"));
  assert.ok(html.includes("<noscript>"));
  assert.ok(html.includes("https://www.youtube.com/watch?v=dQw4w9WgXcQ"));
  assert.ok(html.includes("Play video: Watch the intro"));
  assert.ok(!html.includes("<iframe"), "the YouTube frame loads only after the learner taps play");
  assert.ok(!/\sstyle="/.test(html), "no inline styles");

  // Reading lessons keep the strict frame CSP.
  const textRes = await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l1}/`, cookieA), env);
  assert.ok(textRes.headers.get("Content-Security-Policy").includes("frame-src 'none'"));

  // A saved non-YouTube video link still opens in a new tab, with no player.
  const outside = insertLesson(env.DB, {
    moduleId: 1,
    title: "Outside clip",
    kind: "video",
    resourceUrl: "https://example.com/clip.mp4",
    position: 10,
  });
  const outsideHtml = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${outside}/`, cookieA), env)).text();
  assert.ok(outsideHtml.includes("Open video"));
  assert.ok(outsideHtml.includes('https://example.com/clip.mp4'));
  assert.ok(!outsideHtml.includes("data-lms-video"));

  // The embed id comes from common YouTube link forms only.
  for (const link of [
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
    "https://www.youtube.com/live/dQw4w9WgXcQ",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    "dQw4w9WgXcQ",
  ]) {
    assert.equal(youtubeVideoId(link), "dQw4w9WgXcQ", link);
  }
  for (const bad of ["", "https://example.com/watch?v=dQw4w9WgXcQ", "javascript:alert(1)", "https://youtu.be/short", "not a link"]) {
    assert.equal(youtubeVideoId(bad), "", bad);
  }
});

test("nextStep follows lessons, then the module quiz, then the next module lesson", () => {
  const tree = {
    modules: [
      { id: 10, title: "M1", lessons: [{ id: 1, module_id: 10, title: "L1" }, { id: 2, module_id: 10, title: "L2" }] },
      { id: 20, title: "M2", lessons: [{ id: 3, module_id: 20, title: "L3" }] },
    ],
    lessons: [
      { id: 1, module_id: 10, title: "L1" },
      { id: 2, module_id: 10, title: "L2" },
      { id: 3, module_id: 20, title: "L3" },
    ],
  };
  const open = new Map([
    [1, { locked: false, complete: false }],
    [2, { locked: false, complete: false }],
    [3, { locked: false, complete: false }],
  ]);
  const quizzes = [
    { id: 7, module_id: 10, title: "Module 1 quiz", kind: "quiz", locked: false },
    { id: 8, module_id: null, title: "Final exam", kind: "exam", locked: false },
  ];
  const base = "/portal/courses/demo";
  assert.deepEqual(nextStep(tree, { lessonId: 1 }, open, quizzes, { base }), { url: `${base}/lessons/2/`, title: "L2", kind: "lesson" });
  assert.deepEqual(nextStep(tree, { lessonId: 2 }, open, quizzes, { base }), { url: `${base}/quizzes/7/`, title: "Module 1 quiz", kind: "quiz" });
  assert.deepEqual(nextStep(tree, { quizId: 7 }, open, quizzes, { base }), { url: `${base}/lessons/3/`, title: "L3", kind: "lesson" });

  // A locked quiz stays out of the path; the next open lesson still wins.
  const lockedQuiz = quizzes.map((quiz) => (quiz.id === 7 ? { ...quiz, locked: true } : quiz));
  assert.deepEqual(nextStep(tree, { lessonId: 2 }, open, lockedQuiz, { base }), { url: `${base}/lessons/3/`, title: "L3", kind: "lesson" });

  // When the next module is locked, a quiz has no next step.
  const lockedNext = new Map(open);
  lockedNext.set(3, { locked: true, complete: false });
  assert.equal(nextStep(tree, { quizId: 7 }, lockedNext, quizzes, { base }), null);

  // A course-wide exam has no next step.
  assert.equal(nextStep(tree, { quizId: 8 }, open, quizzes, { base }), null);
});

test("module quizzes join the outline and the Next flow, and the result page offers the next lesson", async () => {
  const env = freshEnv();
  const cookieA = await cookieFor(env.DB, 1);
  const origin = { Origin: "https://ict.ocatech.workers.dev" };
  env.DB.prepare(
    "INSERT INTO lms_assessments (id, course_slug, module_id, title, kind, published, position) VALUES (5, ?, 1, 'Week 1 quiz', 'quiz', 1, 1)",
  ).bind(CERT).run();
  env.DB.prepare(
    "INSERT INTO lms_questions (assessment_id, prompt, options_json, correct_json, kind, points, position) VALUES (5, 'Pick A', '[\"A\",\"B\"]', '0', 'single', 1, 1)",
  ).run();
  const questionId = env.DB.raw.prepare("SELECT id FROM lms_questions WHERE assessment_id = 5").get().id;

  // Lesson two is the last lesson in Week 1; Next goes to the module quiz.
  const lessonHtml = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l2}/`, cookieA), env)).text();
  assert.ok(lessonHtml.includes(`data-lms-next-link href="/portal/courses/${CERT}/quizzes/5/"`));
  assert.ok(lessonHtml.includes("Week 1 quiz"));
  assert.ok(lessonHtml.includes('data-quiz-id="5"'));
  assert.ok(lessonHtml.includes(`href="/portal/courses/${CERT}/quizzes/5/"`));
  assert.ok(lessonHtml.includes("Not started"));

  // Marking the last lesson done reports the quiz as the next item.
  const save = await fetchWorker(
    post(`/portal/courses/${CERT}/lessons/${env.ids.l2}/progress`, {
      cookie: cookieA,
      body: "done=1",
      headers: { ...origin, Accept: "application/json" },
    }),
    env,
  );
  const saved = await save.json();
  assert.equal(saved.next_url, `/portal/courses/${CERT}/quizzes/5/`);
  assert.equal(saved.next_title, "Week 1 quiz");

  // Start and submit the quiz to reach the result page.
  const quizUrl = `/portal/courses/${CERT}/quizzes/5/`;
  const start = await fetchWorker(post(quizUrl, { cookie: cookieA, body: "action=start", headers: origin }), env);
  assert.equal(start.status, 303);
  const attemptUrl = new URL(start.headers.get("Location"), "https://ict.ocatech.workers.dev").pathname;
  const submit = await fetchWorker(
    post(attemptUrl, { cookie: cookieA, body: `question_id=${questionId}&index=0&choice=0&go=submit`, headers: origin }),
    env,
  );
  assert.equal(submit.status, 303);
  const resultHtml = await (await fetchWorker(get(attemptUrl, cookieA), env)).text();
  assert.ok(resultHtml.includes("Next lesson"));
  assert.ok(resultHtml.includes(`href="/portal/courses/${CERT}/lessons/${env.ids.l3}/"`));
  assert.ok(resultHtml.includes("Live class one"));

  // The outline shows the quiz state after the attempt.
  const afterHtml = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l1}/`, cookieA), env)).text();
  assert.ok(afterHtml.includes("Passed"));

  // In a sequential course a locked quiz row is text, not a link.
  env.DB.prepare("UPDATE lms_courses SET sequential = 1 WHERE course_slug = ?").bind(CERT).run();
  const lockedHtml = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l1}/`, cookieA), env)).text();
  assert.ok(lockedHtml.includes('<li class="lms-outline-item is-locked" data-quiz-id="5">'));
  assert.ok(!lockedHtml.includes(`href="/portal/courses/${CERT}/quizzes/5/"`));
});

test("private lesson notes save as a plain form and show only to that learner", async () => {
  const env = freshEnv();
  const cookieA = await cookieFor(env.DB, 1);
  const cookieB = await cookieFor(env.DB, 2);
  env.DB.prepare(
    "INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-3', 'OCA-2', ?, 'Certificate in Computer Application', 3000000, 'active')",
  ).bind(CERT).run();
  const origin = { Origin: "https://ict.ocatech.workers.dev" };
  const noteUrl = `/portal/courses/${CERT}/lessons/${env.ids.l1}/note`;

  const signedOut = await fetchWorker(post(noteUrl, { body: "note=Hi", headers: origin }), env);
  assert.equal(signedOut.status, 302);
  assert.match(signedOut.headers.get("Location"), /\/portal\/login\//);

  const crossSite = await fetchWorker(
    post(noteUrl, { cookie: cookieA, body: "note=Hi", headers: { Origin: "https://example.com" } }),
    env,
  );
  assert.equal(crossSite.status, 403);

  const save = await fetchWorker(
    post(noteUrl, { cookie: cookieA, body: "note=Remember+to+revise+lists", headers: origin }),
    env,
  );
  assert.equal(save.status, 303);
  assert.equal(save.headers.get("Location"), `/portal/courses/${CERT}/lessons/${env.ids.l1}/?saved=note`);

  const page = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l1}/?saved=note`, cookieA), env)).text();
  assert.ok(page.includes("Note saved."));
  assert.ok(page.includes('<h2 class="portal-card-heading">My notes</h2>'));
  assert.ok(page.includes(`action="/portal/courses/${CERT}/lessons/${env.ids.l1}/note"`));
  assert.ok(page.includes(">Remember to revise lists</textarea>"));
  assert.ok(page.includes("Only you can see this note."));
  assert.ok(page.includes('data-notes-menu'));
  assert.ok(page.includes('id="lms-notes-drawer"'));
  assert.ok(page.includes('aria-modal="true"'));
  assert.ok(page.includes('data-lms-notes-fallback'));
  assert.ok(page.includes('data-lms-notes-form'));
  assert.ok(!/\sstyle="/.test(page), "no inline styles");
  assert.ok(!/<script>/.test(page), "no inline scripts");

  // Another learner in the same course does not see the note.
  const other = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l1}/`, cookieB), env)).text();
  assert.ok(other.includes("My notes"));
  assert.ok(!other.includes("Remember to revise lists"));

  // JSON save replaces the note and escapes HTML on the page.
  const update = await fetchWorker(
    post(noteUrl, {
      cookie: cookieA,
      body: JSON.stringify({ note: "<b>Watch</b> the video" }),
      contentType: "application/json",
      headers: { ...origin, Accept: "application/json" },
    }),
    env,
  );
  assert.equal(update.status, 200);
  assert.equal((await update.json()).note, "<b>Watch</b> the video");
  const escaped = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l1}/`, cookieA), env)).text();
  assert.ok(escaped.includes("&lt;b&gt;Watch&lt;/b&gt; the video"));
  assert.ok(!escaped.includes("<b>Watch</b> the video"));

  // Clear the box and save to remove the note.
  const clear = await fetchWorker(post(noteUrl, { cookie: cookieA, body: "note=", headers: origin }), env);
  assert.equal(clear.status, 303);
  assert.match(clear.headers.get("Location"), /\?saved=note_cleared$/);
  const cleared = await env.DB.prepare("SELECT COUNT(*) AS n FROM lms_notes WHERE account_id = 1").first();
  assert.equal(cleared.n, 0);
  const clearedPage = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l1}/?saved=note_cleared`, cookieA), env)).text();
  assert.ok(clearedPage.includes("Note cleared."));

  // Too long, hidden and locked lessons are refused.
  const tooLong = await fetchWorker(
    post(noteUrl, {
      cookie: cookieA,
      body: `note=${"a".repeat(2001)}`,
      headers: { ...origin, Accept: "application/json" },
    }),
    env,
  );
  assert.equal(tooLong.status, 400);
  const hidden = await fetchWorker(post(`/portal/courses/${CERT}/lessons/${env.ids.lHidden}/note`, { cookie: cookieA, body: "note=x", headers: origin }), env);
  assert.equal(hidden.status, 404);
  env.DB.prepare("UPDATE lms_courses SET sequential = 1 WHERE course_slug = ?").bind(CERT).run();
  const locked = await fetchWorker(post(`/portal/courses/${CERT}/lessons/${env.ids.l2}/note`, { cookie: cookieA, body: "note=x", headers: origin }), env);
  assert.equal(locked.status, 403);
  const lockedPage = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l2}/`, cookieA), env)).text();
  assert.ok(!lockedPage.includes("data-lms-notes"), "no note form on a locked lesson");

  // The table holds the note only: no names or contact details.
  const columns = env.DB.raw.prepare("PRAGMA table_info(lms_notes)").all().map((col) => col.name);
  assert.deepEqual(columns, ["account_id", "lesson_id", "note", "updated_at"]);
});

test("outline search is hidden without JavaScript and the full outline stays", async () => {
  const env = freshEnv();
  const cookieA = await cookieFor(env.DB, 1);
  const html = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l1}/`, cookieA), env)).text();
  assert.ok(html.includes("data-outline-search hidden"), "the search box needs JavaScript");
  assert.ok(html.includes('<label class="sr-only" for="lms-outline-search-input">Search lessons</label>'));
  assert.ok(html.includes("data-outline-search-input"));
  assert.ok(html.includes('role="status" aria-live="polite" data-outline-search-status'));
  // Without JavaScript every lesson is still in the outline.
  assert.ok(html.includes("Lesson one") && html.includes("Lesson two") && html.includes("Live class one"));
});

test("sequential courses lock later lessons until earlier work is done", async () => {
  const env = freshEnv();
  env.DB.prepare("UPDATE lms_courses SET sequential = 1 WHERE course_slug = ?").bind(CERT).run();
  const cookieA = await cookieFor(env.DB, 1);
  const origin = { Origin: "https://ict.ocatech.workers.dev" };

  const lockedPage = await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l2}/`, cookieA), env);
  assert.equal(lockedPage.status, 200);
  const lockedHtml = await lockedPage.text();
  assert.ok(lockedHtml.includes("This lesson is locked"));
  assert.ok(!lockedHtml.includes("data-lms-progress-form"));

  const blockedPost = await fetchWorker(
    post(`/portal/courses/${CERT}/lessons/${env.ids.l2}/progress`, {
      cookie: cookieA,
      body: "done=1",
      headers: { ...origin, Accept: "application/json" },
    }),
    env,
  );
  assert.equal(blockedPost.status, 403);

  await fetchWorker(
    post(`/portal/courses/${CERT}/lessons/${env.ids.l1}/progress`, { cookie: cookieA, body: "done=1", headers: origin }),
    env,
  );
  const openPage = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l2}/`, cookieA), env)).text();
  assert.ok(openPage.includes("data-lms-progress-form"));
  assert.ok(openPage.includes("Previous"));
  // The live lesson after it is still locked, so no Next link is shown yet.
  assert.ok(openPage.includes("Back to course"));

  // The live lesson still waits while lesson two is open.
  const liveLocked = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l3}/`, cookieA), env)).text();
  assert.ok(liveLocked.includes("This lesson is locked"));

  await fetchWorker(
    post(`/portal/courses/${CERT}/lessons/${env.ids.l2}/progress`, { cookie: cookieA, body: "done=1", headers: origin }),
    env,
  );
  // The live lesson opens once the earlier two are done; it counts as done after the class ends.
  const liveOpen = await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l3}/`, cookieA), env);
  assert.equal(liveOpen.status, 200);
  assert.ok(!(await liveOpen.text()).includes("This lesson is locked"));

  const beforeEnd = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=overview`, cookieA), env)).text();
  assert.ok(beforeEnd.includes("2 of 3 lessons done"));

  env.DB.prepare("UPDATE webinar_sessions SET status = 'ended' WHERE id = 1").run();
  const afterEnd = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=overview`, cookieA), env)).text();
  assert.ok(afterEnd.includes("3 of 3 lessons done"));
});

test("live lessons show join, calendar or ended state from the session", async () => {
  const env = freshEnv();
  const cookieA = await cookieFor(env.DB, 1);

  const scheduled = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l3}/`, cookieA), env)).text();
  assert.ok(scheduled.includes("Add to calendar"));
  assert.ok(scheduled.includes(`/api/webinar/calendar.ics?id=1`));
  assert.ok(scheduled.includes("Live classes count as done after the class ends."));
  assert.ok(!scheduled.includes("data-lms-progress-form"));

  env.DB.prepare("UPDATE webinar_sessions SET status = 'live' WHERE id = 1").run();
  const live = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=live`, cookieA), env)).text();
  assert.ok(live.includes("Join class"));
  assert.ok(live.includes(`/portal/courses/${CERT}/live/1/`));
  assert.ok(!live.includes("/webinar/join/"));

  env.DB.prepare("UPDATE webinar_sessions SET status = 'ended' WHERE id = 1").run();
  const ended = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l3}/`, cookieA), env)).text();
  assert.ok(ended.includes("This class has ended."));
});

test("home API lists only the caller's courses with progress, fee status and next live class", async () => {
  const env = freshEnv();
  const cookieA = await cookieFor(env.DB, 1);
  const cookieB = await cookieFor(env.DB, 2);

  const res = await fetchWorker(get("/api/portal/lms/home", cookieA), env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.courses.length, 1);
  const course = data.courses[0];
  assert.equal(course.slug, CERT);
  assert.equal(course.title, "Certificate in Computer Application");
  assert.equal(course.delivery_label, "Hybrid: lessons and live classes");
  assert.equal(course.group_name, "Morning group");
  assert.deepEqual(course.progress, { done: 0, total: 3, percent: 0 });
  assert.equal(course.continue_url, `/portal/courses/${CERT}/lessons/${env.ids.l1}/`);
  assert.equal(course.fee.label, "Balance due: ₦30,000");
  assert.ok(data.nextLiveClass);
  assert.equal(data.nextLiveClass.title, "Live class one");
  assert.equal(data.nextLiveClass.state, "scheduled");
  assert.equal(data.nextLiveClass.calendarUrl, `/api/webinar/calendar.ics?id=1&class=1&slug=${CERT}`);
  assert.equal(data.nextLiveClass.room_url, `/portal/courses/${CERT}/live/1/`);

  // A payment in the ledger clears the fee label.
  env.DB.prepare(
    "INSERT INTO ledger_entries (student_id, enrolment_id, kind, reference, amount_kobo) VALUES ('OCA-1', 'E-1', 'payment', 'PAY-1', 3000000)",
  ).run();
  const paid = await (await fetchWorker(get("/api/portal/lms/home", cookieA), env)).json();
  assert.equal(paid.courses[0].fee.label, "Paid in full");

  // Bola sees only her own enrolment (the unpublished frontend course), never Ada's.
  const other = await (await fetchWorker(get("/api/portal/lms/home", cookieB), env)).json();
  assert.equal(other.courses.length, 1);
  assert.equal(other.courses[0].slug, FRONT);
  assert.equal(other.courses[0].published, false);
  assert.equal(other.courses[0].course_url, null);
});

test("R2 lms keys are readable only through an open lesson in an enrolled course", async () => {
  const env = freshEnv();
  const key = "lms/certificate-in-computer-application/guide.pdf";
  const accountA = { id: 1, status: "active" };
  const accountB = { id: 2, status: "active" };

  assert.equal(mayRead({ key, student: null, staff: false }), false);
  assert.equal(mayRead({ key, student: null, staff: false, lmsAllowed: true }), true);
  assert.equal(mayRead({ key, student: null, staff: true }), true);

  assert.equal(await canReadLmsKey(env.DB, accountA, key), true);
  assert.equal(await canReadLmsKey(env.DB, accountB, key), false);
  assert.equal(await canReadLmsKey(env.DB, accountA, "materials/cert/guide.pdf"), false);

  // Locked by sequential mode until the earlier lesson is done.
  env.DB.prepare("UPDATE lms_modules SET published = 1 WHERE id = 1").run();
  env.DB.prepare("UPDATE lms_courses SET sequential = 1 WHERE course_slug = ?").bind(CERT).run();
  const l2Key = "lms/certificate-in-computer-application/second.pdf";
  env.DB.prepare("UPDATE lms_lessons SET kind = 'file', resource_url = ? WHERE id = ?").bind(l2Key, env.ids.l2).run();
  assert.equal(await canReadLmsKey(env.DB, accountA, l2Key), false);
  env.DB.prepare("INSERT INTO lms_progress (account_id, lesson_id) VALUES (1, ?)").bind(env.ids.l1).run();
  assert.equal(await canReadLmsKey(env.DB, accountA, l2Key), true);

  // A hidden lesson hides its key.
  env.DB.prepare("UPDATE lms_lessons SET published = 0 WHERE id = ?").bind(env.ids.l2).run();
  assert.equal(await canReadLmsKey(env.DB, accountA, l2Key), false);
});

test("Module drip schedules, course announcements, and project rubric render for learners", async () => {
  const env = freshEnv();
  const cookieA = await cookieFor(env.DB, 1);
  env.DB.prepare("UPDATE lms_modules SET published = 1 WHERE id IN (1, 2)").run();

  // Future unlock_at locks module 2 lessons.
  env.DB.prepare("UPDATE lms_modules SET unlock_at = '2099-05-01' WHERE id = 2").run();
  const courseRes = await fetchWorker(get(`/portal/courses/${CERT}/?tab=lessons`, cookieA), env);
  assert.equal(courseRes.status, 200);
  const courseHtml = await courseRes.text();
  assert.match(courseHtml, /Unlocks on 1 May 2099/);
  const lockedLesson = await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l3}/`, cookieA), env);
  assert.equal(lockedLesson.status, 200);
  assert.match(await lockedLesson.text(), /Unlocks on 1 May 2099/);

  // Relative unlock_after_days locks while enrolment is recent, then opens when backdated.
  env.DB.prepare("UPDATE lms_modules SET unlock_at = NULL, unlock_after_days = 7 WHERE id = 2").run();
  env.DB.prepare("UPDATE enrolments SET enrolled_at = datetime('now') WHERE enrolment_id = 'E-1'").run();
  const dayLockedHtml = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=lessons`, cookieA), env)).text();
  assert.match(dayLockedHtml, /Unlocks on /);

  env.DB.prepare("UPDATE enrolments SET enrolled_at = datetime('now', '-10 days') WHERE enrolment_id = 'E-1'").run();
  const dayOpenHtml = await (await fetchWorker(get(`/portal/courses/${CERT}/lessons/${env.ids.l3}/`, cookieA), env)).text();
  assert.doesNotMatch(dayOpenHtml, /This lesson is not open yet/);

  // Announcements: global + matching group visible; other group hidden.
  env.DB.prepare("INSERT INTO lms_groups (id, course_slug, name, status) VALUES (2, ?, 'Evening group', 'active')").bind(CERT).run();
  env.DB.prepare("INSERT INTO lms_announcements (course_slug, group_id, title, body, author_name) VALUES (?, NULL, 'All hands', 'Bring your laptop.', 'Owner')").bind(CERT).run();
  env.DB.prepare("INSERT INTO lms_announcements (course_slug, group_id, title, body, author_name) VALUES (?, 1, 'Morning update', 'Start at 9am.', 'Owner')").bind(CERT).run();
  env.DB.prepare("INSERT INTO lms_announcements (course_slug, group_id, title, body, author_name) VALUES (?, 2, 'Evening only', 'Do not show to Morning.', 'Owner')").bind(CERT).run();

  const annHtml = await (await fetchWorker(get(`/portal/courses/${CERT}/`, cookieA), env)).text();
  assert.ok(annHtml.includes("All hands"));
  assert.ok(annHtml.includes("Morning update"));
  assert.ok(!annHtml.includes("Evening only"));

  // Project rubric checklist renders on Project tab.
  env.DB.prepare(
    "UPDATE lms_courses SET project_title = 'Portfolio site', project_instructions = 'Build one page.', project_rubric_json = ?, project_published = 1 WHERE course_slug = ?",
  ).bind(JSON.stringify(["Clean HTML structure", "Readable on mobile"]), CERT).run();
  const projectHtml = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=project`, cookieA), env)).text();
  assert.ok(projectHtml.includes("Grading criteria"));
  assert.ok(projectHtml.includes("Clean HTML structure"));
  assert.ok(projectHtml.includes("Readable on mobile"));
});
