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
import { canReadLmsKey } from "../functions/lib/lms.js";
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
  assert.ok(html.includes("Quizzes and exams"));
  const quizzes = await (await fetchWorker(get("/portal/quizzes/", cookieA), env)).text();
  assert.ok(quizzes.includes("Nothing yet"));
  const liveTab = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=live`, cookieA), env)).text();
  assert.ok(liveTab.includes("Add to calendar"));
  env.DB.prepare("UPDATE lms_courses SET require_fees = 1 WHERE course_slug = ?").bind(CERT).run();
  const overview = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=overview`, cookieA), env)).text();
  assert.ok(overview.includes("0 of 3 lessons done"));
  assert.ok(overview.includes("Fee status: Balance due: ₦30,000"));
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
  assert.equal(formSave.headers.get("Location"), `/portal/courses/${CERT}/lessons/${env.ids.l2}/`);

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
