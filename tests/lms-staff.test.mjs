// Phase 3.4 staff course builder, class groups, live attendance, reports,
// preview and LMS file upload.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import worker from "../functions/worker.js";
import { onRequestGet as lmsGet, onRequestPost as lmsPost, onRequestExport as lmsExport } from "../functions/api/staff/lms.js";
import { onRequestPost as uploadPost } from "../functions/api/portal/upload.js";
import { createAdminSession, ADMIN_COOKIE_NAME } from "../functions/lib/auth.js";
import { createAccountSession } from "../functions/lib/accounts.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
const CERT = "certificate-in-computer-application";
const FRONT = "frontend-development";
const ORIGIN = "https://ict.ocatech.workers.dev";

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  DB.prepare("INSERT INTO accounts (id, email, name, password_hash, status) VALUES (1, 'ada@example.com', 'Ada', 'h', 'active')").run();
  DB.prepare("INSERT INTO accounts (id, email, name, password_hash, status) VALUES (2, 'bola@example.com', 'Bola', 'h', 'active')").run();
  DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-1', 'Ada', '08012345678', 'ada@example.com', 1)").run();
  DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-2', 'Bola', '08012345679', 'bola@example.com', 2)").run();
  DB.prepare(
    "INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-1', 'OCA-1', ?, 'Certificate in Computer Application', 3000000, 'active')",
  ).bind(CERT).run();
  DB.prepare(
    "INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-2', 'OCA-2', ?, 'Frontend Development', 1000000, 'active')",
  ).bind(FRONT).run();
  DB.prepare(
    "INSERT INTO ledger_entries (student_id, enrolment_id, kind, reference, amount_kobo) VALUES ('OCA-1', 'E-1', 'payment', 'PAY-1', 1200000)",
  ).run();
  return { DB, IP_SALT: "test-salt", BUCKET: null };
}

async function addStaff(DB, id, name, role) {
  DB.prepare("INSERT INTO staff (staff_id, name, email, role, active) VALUES (?, ?, ?, ?, 1)")
    .bind(id, name, `${id.toLowerCase()}@ocatech.com.ng`, role)
    .run();
  const token = await createAdminSession(DB, { role, staffId: id, actor: `${name} (${role})` });
  return `${ADMIN_COOKIE_NAME}=${token}`;
}

function getRequest(action, cookie, extra = "") {
  return new Request(`${ORIGIN}/api/staff/lms?action=${action}${extra}`, {
    headers: cookie ? { Cookie: cookie } : {},
  });
}

function postRequest(action, cookie, body) {
  return new Request(`${ORIGIN}/api/staff/lms?action=${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN, ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  });
}

async function apiGet(env, action, cookie, extra = "") {
  return lmsGet({ request: getRequest(action, cookie, extra), env });
}

async function apiPost(env, action, cookie, body) {
  return lmsPost({ request: postRequest(action, cookie, body), env });
}

async function buildPublishedCourse(env, cookie) {
  const mod = await (await apiPost(env, "add-module", cookie, { course_slug: CERT, title: "Week 1" })).json();
  await apiPost(env, "update-module", cookie, { id: mod.module.id, title: "Week 1", published: true });
  const lesson = await (await apiPost(env, "add-lesson", cookie, {
    module_id: mod.module.id,
    title: "Lesson one",
    kind: "text",
    body: "First lesson body.",
    published: true,
  })).json();
  const saved = await (await apiPost(env, "save-course", cookie, {
    course_slug: CERT,
    delivery: "hybrid",
    sequential: false,
    summary: "A short summary.",
    published: true,
  })).json();
  return { mod, lesson, saved };
}

function fetchWorker(request, env) {
  return worker.fetch(request, env, { waitUntil() {} });
}

test("staff LMS API requires sign-in and limits the builder to owner and instructor", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  const desk = await addStaff(env.DB, "STF-2", "Desk One", "desk");
  const instructor = await addStaff(env.DB, "STF-3", "Teacher One", "instructor");

  const anon = await apiGet(env, "courses", "");
  assert.equal(anon.status, 401);

  const ownerList = await apiGet(env, "courses", owner);
  assert.equal(ownerList.status, 200);
  const list = await ownerList.json();
  assert.ok(list.courses.some((course) => course.slug === CERT));
  assert.equal(list.role, "owner");

  const deskBuilder = await apiGet(env, "course", desk, `&course=${CERT}`);
  assert.equal(deskBuilder.status, 403);
  const deskSave = await apiPost(env, "save-course", desk, { course_slug: CERT, published: false });
  assert.equal(deskSave.status, 403);

  const instructorBuilder = await apiGet(env, "course", instructor, `&course=${CERT}`);
  assert.equal(instructorBuilder.status, 200);

  // Cross-site writes are refused.
  const crossSite = await lmsPost({
    request: new Request(`${ORIGIN}/api/staff/lms?action=add-module`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://evil.example", Cookie: owner },
      body: JSON.stringify({ course_slug: CERT, title: "Bad" }),
    }),
    env,
  });
  assert.equal(crossSite.status, 403);
});

test("publishing a course needs a published module and lesson, and learners see it through the worker", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");

  const early = await apiPost(env, "save-course", owner, { course_slug: CERT, published: true });
  assert.equal(early.status, 400);
  assert.match((await early.json()).message, /Publish a module and at least one lesson/i);

  const mod = await (await apiPost(env, "add-module", owner, { course_slug: CERT, title: "Week 1" })).json();
  assert.equal(mod.ok, true);
  assert.equal(mod.module.published, false);

  // A draft lesson inside a draft module still does not unlock the course.
  const draftLesson = await (await apiPost(env, "add-lesson", owner, {
    module_id: mod.module.id,
    title: "Draft lesson",
    kind: "text",
    body: "Draft body.",
    published: false,
  })).json();
  assert.equal(draftLesson.ok, true);
  const stillBlocked = await apiPost(env, "save-course", owner, { course_slug: CERT, published: true });
  assert.equal(stillBlocked.status, 400);

  await apiPost(env, "update-module", owner, { id: mod.module.id, published: true });
  await apiPost(env, "update-lesson", owner, { id: draftLesson.lesson.id, published: true });
  const published = await apiPost(env, "save-course", owner, {
    course_slug: CERT,
    delivery: "hybrid",
    sequential: false,
    summary: "Short summary.",
    published: true,
  });
  assert.equal(published.status, 200);
  assert.equal((await published.json()).course.published, true);

  const learnerCookie = `__Host-ocatech_portal_session=${await createAccountSession(env.DB, 1)}`;
  const page = await fetchWorker(new Request(`${ORIGIN}/portal/courses/${CERT}/?tab=lessons`, { headers: { Cookie: learnerCookie } }), env);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /Draft lesson/);
  const overview = await (await fetchWorker(new Request(`${ORIGIN}/portal/courses/${CERT}/?tab=overview`, { headers: { Cookie: learnerCookie } }), env)).text();
  assert.match(overview, /Short summary|Hybrid: lessons and live classes/);

  // A published course with no published lesson is hidden again from learners.
  await apiPost(env, "update-lesson", owner, { id: draftLesson.lesson.id, published: false });
  const hidden = await fetchWorker(new Request(`${ORIGIN}/portal/courses/${CERT}/`, { headers: { Cookie: learnerCookie } }), env);
  assert.equal(hidden.status, 404);
});

test("modules and lessons can be renamed, reordered and deleted safely", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");

  const m1 = (await (await apiPost(env, "add-module", owner, { course_slug: CERT, title: "First" })).json()).module;
  const m2 = (await (await apiPost(env, "add-module", owner, { course_slug: CERT, title: "Second" })).json()).module;
  await apiPost(env, "move-module", owner, { id: m2.id, direction: "up" });
  const builder1 = await (await apiGet(env, "course", owner, `&course=${CERT}`)).json();
  assert.equal(builder1.modules[0].title, "Second");
  assert.equal(builder1.modules[1].title, "First");

  await apiPost(env, "update-module", owner, { id: m1.id, title: "Renamed first", published: true });
  const l1 = (await (await apiPost(env, "add-lesson", owner, { module_id: m1.id, title: "Alpha", kind: "text", body: "A", published: true })).json()).lesson;
  const l2 = (await (await apiPost(env, "add-lesson", owner, { module_id: m1.id, title: "Beta", kind: "text", body: "B", published: true })).json()).lesson;
  await apiPost(env, "move-lesson", owner, { id: l2.id, direction: "up" });
  const builder2 = await (await apiGet(env, "course", owner, `&course=${CERT}`)).json();
  const renamed = builder2.modules.find((module) => module.id === m1.id);
  assert.equal(renamed.title, "Renamed first");
  assert.equal(renamed.lessons[0].title, "Beta");

  // Deleting a module that still has lessons is refused.
  const blockedDelete = await apiPost(env, "delete-module", owner, { id: m1.id });
  assert.equal(blockedDelete.status, 409);

  await apiPost(env, "delete-lesson", owner, { id: l1.id });
  const builder3 = await (await apiGet(env, "course", owner, `&course=${CERT}`)).json();
  assert.equal(builder3.lessons.filter((lesson) => lesson.module_id === m1.id).length, 1);

  // Audit trail records the builder actions under the staff name.
  const audit = await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action LIKE 'lms-%'").first();
  assert.ok(audit.n >= 5);
});

test("module and lesson order can be saved in one request, and stale lists are refused", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");

  const m1 = (await (await apiPost(env, "add-module", owner, { course_slug: CERT, title: "One" })).json()).module;
  const m2 = (await (await apiPost(env, "add-module", owner, { course_slug: CERT, title: "Two" })).json()).module;
  const m3 = (await (await apiPost(env, "add-module", owner, { course_slug: CERT, title: "Three" })).json()).module;

  const saved = await apiPost(env, "reorder-modules", owner, { course_slug: CERT, ids: [m3.id, m1.id, m2.id] });
  assert.equal(saved.status, 200);
  const builder1 = await (await apiGet(env, "course", owner, `&course=${CERT}`)).json();
  assert.deepEqual(builder1.modules.slice(0, 3).map((module) => module.title), ["Three", "One", "Two"]);

  // A list that misses, repeats or invents a module is refused.
  assert.equal((await apiPost(env, "reorder-modules", owner, { course_slug: CERT, ids: [m3.id, m1.id] })).status, 400);
  assert.equal((await apiPost(env, "reorder-modules", owner, { course_slug: CERT, ids: [m3.id, m1.id, m1.id] })).status, 400);
  assert.equal((await apiPost(env, "reorder-modules", owner, { course_slug: CERT, ids: [m3.id, m1.id, 99999] })).status, 400);

  const l1 = (await (await apiPost(env, "add-lesson", owner, { module_id: m1.id, title: "Alpha", kind: "text", body: "A" })).json()).lesson;
  const l2 = (await (await apiPost(env, "add-lesson", owner, { module_id: m1.id, title: "Beta", kind: "text", body: "B" })).json()).lesson;
  const l3 = (await (await apiPost(env, "add-lesson", owner, { module_id: m1.id, title: "Gamma", kind: "text", body: "C" })).json()).lesson;

  const savedLessons = await apiPost(env, "reorder-lessons", owner, { module_id: m1.id, ids: [l3.id, l1.id, l2.id] });
  assert.equal(savedLessons.status, 200);
  const builder2 = await (await apiGet(env, "course", owner, `&course=${CERT}`)).json();
  const moduleOne = builder2.modules.find((module) => module.id === m1.id);
  assert.deepEqual(moduleOne.lessons.map((lesson) => lesson.title), ["Gamma", "Alpha", "Beta"]);

  assert.equal((await apiPost(env, "reorder-lessons", owner, { module_id: m1.id, ids: [l3.id] })).status, 400);
  assert.equal((await apiPost(env, "reorder-lessons", owner, { module_id: 99999, ids: [l1.id] })).status, 404);

  const audit = await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action IN ('lms-reorder-modules', 'lms-reorder-lessons')").first();
  assert.ok(audit.n >= 2);
});

test("a live lesson can pick a scheduled class or schedule a new one in the same form", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  const mod = (await (await apiPost(env, "add-module", owner, { course_slug: CERT, title: "Live week" })).json()).module;

  env.DB.prepare("INSERT INTO webinar_sessions (id, title, status, scheduled_at, scheduled_end_at) VALUES (10, 'Existing class', 'scheduled', '2099-02-01T10:00:00Z', '2099-02-01T11:00:00Z')").run();
  const picked = await (await apiPost(env, "add-lesson", owner, {
    module_id: mod.id,
    title: "Join the live class",
    kind: "live",
    session_id: 10,
    published: true,
  })).json();
  assert.equal(picked.ok, true);
  assert.equal(picked.lesson.session_id, 10);
  assert.equal(picked.lesson.live_state, "scheduled");

  const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const created = await (await apiPost(env, "add-lesson", owner, {
    module_id: mod.id,
    title: "New live class",
    kind: "live",
    session_at: future,
    duration_minutes: 45,
    published: true,
  })).json();
  assert.equal(created.ok, true);
  assert.ok(created.lesson.session_id > 10);
  const session = await env.DB.prepare("SELECT title, status, scheduled_at FROM webinar_sessions WHERE id = ?")
    .bind(created.lesson.session_id)
    .first();
  assert.equal(session.title, "New live class");
  assert.equal(session.status, "scheduled");
  assert.ok(session.scheduled_at);

  const missing = await apiPost(env, "add-lesson", owner, {
    module_id: mod.id,
    title: "No class set",
    kind: "live",
    published: true,
  });
  assert.equal(missing.status, 400);

  const badLink = await apiPost(env, "add-lesson", owner, {
    module_id: mod.id,
    title: "Bad link",
    kind: "link",
    resource_url: "javascript:alert(1)",
    published: true,
  });
  assert.equal(badLink.status, 400);
});

test("groups and learner assignment work in one action for the course", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  const desk = await addStaff(env.DB, "STF-2", "Desk One", "desk");

  env.DB.prepare("INSERT INTO staff (staff_id, name, email, role, active) VALUES ('STF-3', 'Teacher One', 'teacher@ocatech.com.ng', 'instructor', 1)").run();

  // Desk staff may create groups even though they cannot build courses.
  const created = await apiPost(env, "save-group", desk, {
    course_slug: CERT,
    name: "Morning group",
    start_date: "2027-01-05",
    schedule: "Mondays 9am",
    instructor_staff_id: "STF-3",
    mode: "In person",
    capacity: 20,
    status: "active",
  });
  assert.equal(created.status, 200);
  const groupId = (await created.json()).group.id;

  const assigned = await apiPost(env, "assign-group", desk, { group_id: groupId, enrolment_ids: ["E-1"] });
  assert.equal(assigned.status, 200);
  const row = await env.DB.prepare("SELECT group_id FROM enrolments WHERE enrolment_id = 'E-1'").first();
  assert.equal(row.group_id, groupId);

  // A learner from another course cannot join this group.
  const wrongCourse = await apiPost(env, "assign-group", desk, { group_id: groupId, enrolment_ids: ["E-2"] });
  assert.equal(wrongCourse.status, 400);

  const view = await (await apiGet(env, "groups", desk, `&course=${CERT}`)).json();
  assert.equal(view.groups.length, 1);
  assert.equal(view.groups[0].instructor_name, "Teacher One");
  assert.equal(view.groups[0].member_count, 1);
  assert.equal(view.learners.find((learner) => learner.enrolment_id === "E-1").group_name, "Morning group");

  // Saving with nobody ticked takes the learner out again.
  const removed = await apiPost(env, "assign-group", desk, { group_id: groupId, enrolment_ids: [] });
  assert.equal(removed.status, 200);
  const cleared = await env.DB.prepare("SELECT group_id FROM enrolments WHERE enrolment_id = 'E-1'").first();
  assert.equal(cleared.group_id, null);
});

test("live class attendance shows online joins and saves manual marks into attendance", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  const mod = (await (await apiPost(env, "add-module", owner, { course_slug: CERT, title: "Week 1" })).json()).module;
  env.DB.prepare("INSERT INTO webinar_sessions (id, title, status, scheduled_at, scheduled_end_at) VALUES (5, 'Live intro', 'scheduled', '2099-03-02T09:00:00Z', '2099-03-02T10:00:00Z')").run();
  await apiPost(env, "add-lesson", owner, { module_id: mod.id, title: "Live intro", kind: "live", session_id: 5, published: true });
  env.DB.prepare("INSERT INTO webinar_attendance (session_id, email, name) VALUES (5, 'ada@example.com', 'Ada')").run();

  const before = await (await apiGet(env, "attendance", owner, `&course=${CERT}&session=5`)).json();
  assert.equal(before.session.date, "2099-03-02");
  assert.equal(before.learners[0].attendance_status, "unrecorded");
  assert.equal(before.learners[0].joined_online, true);
  assert.equal(before.online[0].email, "ada@example.com");

  const saved = await apiPost(env, "mark-attendance", owner, {
    course_slug: CERT,
    session_id: 5,
    records: [{ enrolment_id: "E-1", status: "present" }, { enrolment_id: "E-2", status: "present" }],
  });
  assert.equal(saved.status, 200);
  const stored = await env.DB.prepare("SELECT status FROM attendance WHERE enrolment_id = 'E-1' AND date = '2099-03-02'").first();
  assert.equal(stored.status, "present");
  // E-2 belongs to another course, so it is skipped.
  const other = await env.DB.prepare("SELECT COUNT(*) AS n FROM attendance WHERE enrolment_id = 'E-2'").first();
  assert.equal(other.n, 0);

  const after = await (await apiGet(env, "attendance", owner, `&course=${CERT}&session=5`)).json();
  assert.equal(after.learners[0].attendance_status, "present");

  // Saving again updates the row instead of failing on the unique key.
  const updated = await apiPost(env, "mark-attendance", owner, {
    course_slug: CERT,
    session_id: 5,
    records: [{ enrolment_id: "E-1", status: "absent" }],
  });
  assert.equal(updated.status, 200);
  const changed = await env.DB.prepare("SELECT status FROM attendance WHERE enrolment_id = 'E-1' AND date = '2099-03-02'").first();
  assert.equal(changed.status, "absent");
});

test("course report and CSV export show enrolments, fees and the next class", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  await buildPublishedCourse(env, owner);
  env.DB.prepare("INSERT INTO webinar_sessions (id, title, status, scheduled_at, scheduled_end_at) VALUES (7, 'Live week 1', 'scheduled', '2099-04-01T10:00:00Z', '2099-04-01T11:00:00Z')").run();
  const mod = await env.DB.prepare("SELECT id FROM lms_modules WHERE course_slug = ?").bind(CERT).first();
  await apiPost(env, "add-lesson", owner, { module_id: mod.id, title: "Live week 1", kind: "live", session_id: 7, published: true });

  const report = (await (await apiGet(env, "report", owner, `&course=${CERT}`)).json()).report;
  assert.equal(report.enrolled, 1);
  assert.equal(report.active, 1);
  assert.equal(report.completed, 0);
  assert.equal(report.fees.billed, 30000);
  assert.equal(report.fees.paid, 12000);
  assert.equal(report.fees.due, 18000);
  assert.equal(report.quiz_pass_rate, null);
  assert.equal(report.next_class.title, "Live week 1");
  assert.equal(report.lessons.published, 2);

  const csvRes = await lmsExport({ request: new Request(`${ORIGIN}/api/staff/lms/export?course=${CERT}`, { headers: { Cookie: owner } }), env });
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.headers.get("Content-Type"), /text\/csv/);
  assert.match(csvRes.headers.get("Content-Disposition"), /ocatech-.*report\.csv/);
  const csvText = await csvRes.text();
  assert.match(csvText, /"Ada"/);
  assert.match(csvText, /"18000"/);
  const anonCsv = await lmsExport({ request: new Request(`${ORIGIN}/api/staff/lms/export?course=${CERT}`), env });
  assert.equal(anonCsv.status, 401);
});

test("course report shows learning activity per learner and per lesson as an estimate", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  const { lesson, mod } = await buildPublishedCourse(env, owner);

  let report = (await (await apiGet(env, "report", owner, `&course=${CERT}`)).json()).report;
  assert.deepEqual(report.activity.learners, []);
  assert.deepEqual(report.activity.lessons, []);
  assert.equal(report.activity.total_seconds, 0);

  const lessonId = lesson.lesson.id;
  env.DB.prepare(
    "INSERT INTO lms_activity (account_id, lesson_id, last_viewed_at, seconds_spent, media_percent) VALUES (1, ?, '2027-01-02 09:00:00', 125, 0)",
  ).bind(lessonId).run();
  env.DB.prepare(
    "INSERT INTO lms_activity (account_id, lesson_id, last_viewed_at, seconds_spent, media_percent) VALUES (2, ?, '2027-01-02 10:00:00', 240, 0)",
  ).bind(lessonId).run();

  report = (await (await apiGet(env, "report", owner, `&course=${CERT}`)).json()).report;
  assert.equal(report.activity.total_seconds, 365);
  assert.equal(report.activity.learners.length, 2);
  const ada = report.activity.learners.find((row) => row.name === "Ada");
  const bola = report.activity.learners.find((row) => row.name === "Bola");
  assert.equal(ada.lessons_viewed, 1);
  assert.equal(ada.seconds_spent, 125);
  assert.equal(ada.last_viewed_at, "2027-01-02 09:00:00");
  assert.equal(bola.seconds_spent, 240);
  assert.equal(report.activity.lessons.length, 1);
  assert.equal(report.activity.lessons[0].lesson_id, lessonId);
  assert.equal(report.activity.lessons[0].title, "Lesson one");
  assert.equal(report.activity.lessons[0].module_title, mod.module.title);
  assert.equal(report.activity.lessons[0].learners, 2);
  assert.equal(report.activity.lessons[0].seconds_spent, 365);

  // Draft lessons and other courses stay out of the report.
  env.DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, body, position, published) VALUES (?, 'Draft lesson', 'text', 'x', 2, 0)").bind(mod.module.id).run();
  const draftId = env.DB.raw.prepare("SELECT MAX(id) AS id FROM lms_lessons").get().id;
  env.DB.prepare("INSERT INTO lms_activity (account_id, lesson_id, seconds_spent) VALUES (1, ?, 999)").bind(draftId).run();
  report = (await (await apiGet(env, "report", owner, `&course=${CERT}`)).json()).report;
  assert.equal(report.activity.total_seconds, 365);
  assert.equal(report.activity.lessons.length, 1);
});

test("video lessons accept YouTube links only and store the canonical link", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  const mod = await (await apiPost(env, "add-module", owner, { course_slug: CERT, title: "Week 1" })).json();

  const bad = await apiPost(env, "add-lesson", owner, {
    module_id: mod.module.id,
    title: "Clip",
    kind: "video",
    resource_url: "https://example.com/clip.mp4",
    published: true,
  });
  assert.equal(bad.status, 400);
  assert.match((await bad.json()).message, /YouTube link/);

  const good = await apiPost(env, "add-lesson", owner, {
    module_id: mod.module.id,
    title: "Clip",
    kind: "video",
    resource_url: "https://youtu.be/dQw4w9WgXcQ",
    published: true,
  });
  assert.equal(good.status, 200);
  const lesson = (await good.json()).lesson;
  assert.equal(lesson.resource_url, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");

  // Updating a link lesson to video also needs a YouTube link.
  const link = await apiPost(env, "add-lesson", owner, {
    module_id: mod.module.id,
    title: "Resource",
    kind: "link",
    resource_url: "https://example.com/guide",
    published: true,
  });
  assert.equal(link.status, 200);
  const linkLesson = (await link.json()).lesson;
  const update = await apiPost(env, "update-lesson", owner, {
    id: linkLesson.id,
    title: "Resource",
    kind: "video",
    resource_url: "https://example.com/guide",
    published: true,
  });
  assert.equal(update.status, 400);
});

test("staff preview shows published content to staff only and hides the mark-done form", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  await buildPublishedCourse(env, owner);
  const mod = await env.DB.prepare("SELECT id FROM lms_modules WHERE course_slug = ?").bind(CERT).first();
  const draft = (await (await apiPost(env, "add-lesson", owner, { module_id: mod.id, title: "Hidden draft", kind: "text", body: "Secret", published: false })).json()).lesson;
  env.DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, published) VALUES (?, 'Draft only', 'text', 0)").bind(mod.id).run();

  const anon = await fetchWorker(new Request(`${ORIGIN}/staff/preview/${CERT}/`), env);
  assert.equal(anon.status, 302);
  assert.match(anon.headers.get("Location"), /\/portal\/login\/\?next=/);

  const course = await fetchWorker(new Request(`${ORIGIN}/staff/preview/${CERT}/?tab=lessons`, { headers: { Cookie: owner } }), env);
  assert.equal(course.status, 200);
  const html = await course.text();
  assert.match(html, /Preview: this is what learners see/);
  assert.match(html, /Lesson one/);
  assert.ok(!html.includes("Hidden draft"));
  assert.ok(!html.includes("Draft only"));
  assert.ok(!/\sstyle="/.test(html));

  const lesson = await fetchWorker(new Request(`${ORIGIN}/staff/preview/${CERT}/lessons/${draft.id}/`, { headers: { Cookie: owner } }), env);
  assert.equal(lesson.status, 404);

  const lessonRow = await env.DB.prepare("SELECT id FROM lms_lessons WHERE title = 'Lesson one' AND module_id = ?").bind(mod.id).first();
  const lessonPage = await fetchWorker(new Request(`${ORIGIN}/staff/preview/${CERT}/lessons/${lessonRow.id}/`, { headers: { Cookie: owner } }), env);
  assert.equal(lessonPage.status, 200);
  const lessonHtml = await lessonPage.text();
  assert.match(lessonHtml, /Preview: learners can mark this lesson done/);
  assert.ok(!lessonHtml.includes('data-lms-progress-form'));

  const unknown = await fetchWorker(new Request(`${ORIGIN}/staff/preview/not-a-course/`, { headers: { Cookie: owner } }), env);
  assert.equal(unknown.status, 404);
});

test("LMS lesson file uploads go under lms/<course>/ for owner and instructor only", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  const desk = await addStaff(env.DB, "STF-2", "Desk One", "desk");
  const stored = [];
  env.BUCKET = {
    async put(key, stream, options) {
      stored.push({ key, options });
      return {};
    },
  };

  async function upload(cookie, fields) {
    const form = new FormData();
    form.append("file", new File(["hello"], "notes.pdf", { type: "application/pdf" }));
    for (const [name, value] of Object.entries(fields)) form.append(name, value);
    const request = new Request(`${ORIGIN}/api/portal/upload`, {
      method: "POST",
      headers: { Cookie: cookie, Origin: ORIGIN },
      body: form,
    });
    return uploadPost({ request, env });
  }

  const ok = await upload(owner, { purpose: "lms", course: CERT });
  assert.equal(ok.status, 200);
  const data = await ok.json();
  assert.match(data.key, new RegExp(`^lms/${CERT}/`));
  assert.equal(stored[0].options.httpMetadata.contentType, "application/pdf");
  const moduleResponse = await apiPost(env, "add-module", owner, { course_slug: CERT, title: "Files" });
  assert.equal(moduleResponse.status, 200);
  const module = (await moduleResponse.json()).module;
  const lessonResponse = await apiPost(env, "add-lesson", owner, {
    module_id: module.id,
    title: "Download the notes",
    kind: "file",
    resource_url: data.key,
  });
  assert.equal(lessonResponse.status, 200);
  const lesson = (await lessonResponse.json()).lesson;
  const linked = await env.DB.prepare(
    "SELECT linked_type, linked_id FROM storage_objects WHERE object_key = ?",
  ).bind(data.key).first();
  assert.deepEqual(linked, { linked_type: "lms_lesson", linked_id: String(lesson.id) });

  const titleUpdate = await apiPost(env, "update-lesson", owner, { id: lesson.id, title: "Updated notes" });
  assert.equal(titleUpdate.status, 200);
  const stillLinked = await env.DB.prepare(
    "SELECT linked_type, linked_id FROM storage_objects WHERE object_key = ?",
  ).bind(data.key).first();
  assert.deepEqual(stillLinked, { linked_type: "lms_lesson", linked_id: String(lesson.id) });

  const replace = await apiPost(env, "update-lesson", owner, {
    id: lesson.id,
    kind: "link",
    resource_url: "https://example.com/notes",
  });
  assert.equal(replace.status, 200);
  const unlinked = await env.DB.prepare(
    "SELECT linked_type, linked_id FROM storage_objects WHERE object_key = ?",
  ).bind(data.key).first();
  assert.deepEqual(unlinked, { linked_type: null, linked_id: null });

  const reattach = await apiPost(env, "update-lesson", owner, {
    id: lesson.id,
    kind: "file",
    resource_url: data.key,
  });
  assert.equal(reattach.status, 200);
  const deleteLesson = await apiPost(env, "delete-lesson", owner, { id: lesson.id });
  assert.equal(deleteLesson.status, 200);
  const afterDelete = await env.DB.prepare(
    "SELECT linked_type, linked_id FROM storage_objects WHERE object_key = ?",
  ).bind(data.key).first();
  assert.deepEqual(afterDelete, { linked_type: null, linked_id: null });

  const deskUpload = await upload(desk, { purpose: "lms", course: CERT });
  assert.equal(deskUpload.status, 403);

  const badCourse = await upload(owner, { purpose: "lms", course: "not-a-course" });
  assert.equal(badCourse.status, 400);
});

test("staff file search scopes instructors to course files and hides learner uploads", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  const instructor = await addStaff(env.DB, "STF-2", "Instructor One", "instructor");
  const desk = await addStaff(env.DB, "STF-3", "Desk One", "desk");
  const rows = [
    ["lms/certificate-in-computer-application/guide.pdf", "lms", CERT, "Computer guide.pdf"],
    ["lms/frontend-development/html.pdf", "lms", FRONT, "HTML notes.pdf"],
    ["submissions/OCA-1/project.pdf", "submissions", null, "Project work.pdf"],
  ];
  for (const [key, purpose, course, name] of rows) {
    await env.DB.prepare(
      `INSERT INTO storage_objects
       (object_key, purpose, uploader_type, uploader_id, original_name, content_type, size_bytes, student_id, course_slug)
       VALUES (?, ?, 'admin', 'STF-1', ?, 'application/pdf', 100, NULL, ?)`,
    ).bind(key, purpose, name, course).run();
  }
  await env.DB.prepare(
    "INSERT INTO lms_courses (course_slug, title, is_custom, created_by_staff_id) VALUES ('custom-owned', 'Instructor Course', 1, 'STF-2'), ('custom-other', 'Other Course', 1, 'STF-1')",
  ).run();
  for (const [slug, name] of [["custom-owned", "Own course.pdf"], ["custom-other", "Other course.pdf"]]) {
    await env.DB.prepare(
      `INSERT INTO storage_objects
       (object_key, purpose, uploader_type, uploader_id, original_name, content_type, size_bytes, course_slug)
       VALUES (?, 'lms', 'admin', 'STF-1', ?, 'application/pdf', 100, ?)`,
    ).bind(`lms/${slug}/file.pdf`, name, slug).run();
  }
  await env.DB.prepare(
    "UPDATE storage_objects SET status = 'delete_pending' WHERE object_key = 'lms/custom-other/file.pdf'",
  ).run();

  const ownerRes = await apiGet(env, "files", owner);
  assert.equal(ownerRes.status, 200);
  const ownerData = await ownerRes.json();
  assert.equal(ownerData.files.length, 5);

  const invalidStatus = await apiGet(env, "files", owner, "&status=removed");
  assert.equal(invalidStatus.status, 400);
  const pendingOnly = await apiGet(env, "files", owner, "&status=delete_pending");
  assert.equal((await pendingOnly.json()).files.length, 1);

  const instructorRes = await apiGet(env, "files", instructor, "&q=html");
  assert.equal(instructorRes.status, 200);
  const instructorData = await instructorRes.json();
  assert.equal(instructorData.files.length, 1);
  assert.equal(instructorData.files[0].purpose, "lms");
  assert.equal(instructorData.files[0].course_title, "Frontend Development");
  const instructorAll = await (await apiGet(env, "files", instructor)).json();
  assert.equal(instructorAll.files.length, 3);
  assert.ok(instructorAll.files.some((file) => file.course_slug === "custom-owned"));
  assert.ok(!instructorAll.files.some((file) => file.course_slug === "custom-other"));

  const deskRes = await apiGet(env, "files", desk);
  assert.equal(deskRes.status, 403);
});

test("staff file deletion refuses linked files and owner can retry pending cleanup", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  const instructor = await addStaff(env.DB, "STF-2", "Instructor One", "instructor");
  const desk = await addStaff(env.DB, "STF-3", "Desk One", "desk");
  const linkedKey = `lms/${CERT}/linked.pdf`;
  const availableKey = `lms/${CERT}/available.pdf`;
  const pendingKey = `lms/${CERT}/pending.pdf`;
  for (const [key, name] of [
    [linkedKey, "linked.pdf"],
    [availableKey, "available.pdf"],
    [pendingKey, "pending.pdf"],
  ]) {
    await env.DB.prepare(
      `INSERT INTO storage_objects
       (object_key, purpose, uploader_type, uploader_id, original_name, content_type, size_bytes, course_slug)
       VALUES (?, 'lms', 'admin', 'STF-1', ?, 'application/pdf', 100, ?)`,
    ).bind(key, name, CERT).run();
  }
  const moduleId = (await env.DB.prepare(
    "INSERT INTO lms_modules (course_slug, title) VALUES (?, 'Files')",
  ).bind(CERT).run()).meta.last_row_id;
  await env.DB.prepare(
    "INSERT INTO lms_lessons (module_id, title, kind, resource_url) VALUES (?, 'Linked file', 'file', ?)",
  ).bind(moduleId, linkedKey).run();

  let failPending = true;
  const deleted = [];
  env.BUCKET = {
    async delete(key) {
      if (key === pendingKey && failPending) throw new Error("temporary R2 failure");
      deleted.push(key);
    },
  };
  const remove = (cookie, key) => apiPost(env, "delete-file", cookie, { object_key: key });
  const linked = await remove(instructor, linkedKey);
  assert.equal(linked.status, 409);

  const activeProjectUrl = `/api/portal/files/${encodeURIComponent(availableKey)}`;
  await env.DB.prepare(
    "INSERT INTO project_submissions (student_id, project_title, project_url) VALUES ('OCA-1', 'Project', ?)",
  ).bind(activeProjectUrl).run();
  const projectLinkedActive = await remove(instructor, availableKey);
  assert.equal(projectLinkedActive.status, 409);
  await env.DB.prepare("DELETE FROM project_submissions WHERE project_url = ?").bind(activeProjectUrl).run();

  const removed = await remove(instructor, availableKey);
  assert.equal(removed.status, 200);
  assert.ok(deleted.includes(availableKey));
  assert.equal(await env.DB.prepare("SELECT 1 FROM storage_objects WHERE object_key = ?").bind(availableKey).first(), null);

  const failed = await remove(instructor, pendingKey);
  assert.equal(failed.status, 502);
  const pending = await env.DB.prepare("SELECT status FROM storage_objects WHERE object_key = ?").bind(pendingKey).first();
  assert.equal(pending.status, "delete_pending");

  const forbiddenRetry = await apiPost(env, "retry-file-deletion", instructor, { object_key: pendingKey });
  assert.equal(forbiddenRetry.status, 403);
  const forbiddenDesk = await remove(desk, availableKey);
  assert.equal(forbiddenDesk.status, 403);

  failPending = false;
  await env.DB.prepare(
    "INSERT INTO lms_lessons (module_id, title, kind, resource_url) VALUES (?, 'Pending linked file', 'file', ?)",
  ).bind(moduleId, pendingKey).run();
  const lessonLinked = await apiPost(env, "retry-file-deletion", owner, { object_key: pendingKey });
  assert.equal(lessonLinked.status, 409);
  await env.DB.prepare("DELETE FROM lms_lessons WHERE resource_url = ?").bind(pendingKey).run();

  const projectUrl = `/api/portal/files/${encodeURIComponent(pendingKey)}`;
  await env.DB.prepare(
    "INSERT INTO project_submissions (student_id, project_title, project_url) VALUES ('OCA-1', 'Project', ?)",
  ).bind(projectUrl).run();
  const projectLinked = await apiPost(env, "retry-file-deletion", owner, { object_key: pendingKey });
  assert.equal(projectLinked.status, 409);
  await env.DB.prepare("DELETE FROM project_submissions WHERE project_url = ?").bind(projectUrl).run();

  const retried = await apiPost(env, "retry-file-deletion", owner, { object_key: pendingKey });
  assert.equal(retried.status, 200);
  assert.ok(deleted.includes(pendingKey));
  assert.equal(await env.DB.prepare("SELECT 1 FROM storage_objects WHERE object_key = ?").bind(pendingKey).first(), null);
});

test("staff file inventory caps large result sets at 100 entries", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  for (let index = 0; index < 101; index += 1) {
    const key = `lms/${CERT}/file-${String(index).padStart(3, "0")}.pdf`;
    await env.DB.prepare(
      `INSERT INTO storage_objects
       (object_key, purpose, uploader_type, uploader_id, original_name, content_type, size_bytes, course_slug)
       VALUES (?, 'lms', 'admin', 'STF-1', ?, 'application/pdf', 100, ?)`,
    ).bind(key, `File ${index}.pdf`, CERT).run();
  }
  const response = await apiGet(env, "files", owner);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.files.length, 100);
  assert.equal(data.has_more, true);
});

test("Staff LMS builder saves drip dates, project rubric, and announcements", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");

  const saveCourseRes = await apiPost(env, "save-course", owner, {
    course_slug: CERT,
    title: "Certificate in Computer Application",
    pricing: "free",
    delivery: "hybrid",
    project_title: "Final workbook",
    project_rubric: "Formulas work\nCharts labelled",
    project_published: true,
  });
  assert.equal(saveCourseRes.status, 200);

  const modAdded = await (await apiPost(env, "add-module", owner, { course_slug: CERT, title: "Week 1" })).json();
  const modId = modAdded.module.id;
  const builderBefore = await (await apiGet(env, "course", owner, `&course=${CERT}`)).json();
  assert.deepEqual(builderBefore.course.project_rubric, ["Formulas work", "Charts labelled"]);

  const modRes = await apiPost(env, "update-module", owner, {
    id: modId,
    title: builderBefore.modules[0].title,
    published: true,
    unlock_at: "2027-06-01",
    unlock_after_days: "3",
  });
  assert.equal(modRes.status, 200);

  const annRes = await apiPost(env, "add-announcement", owner, {
    course_slug: CERT,
    title: "Lab closed Friday",
    body: "Join online at 10am instead.",
  });
  assert.equal(annRes.status, 200);
  const annId = (await annRes.json()).announcement.id;

  const builderAfter = await (await apiGet(env, "course", owner, `&course=${CERT}`)).json();
  assert.equal(builderAfter.modules[0].unlock_at, "2027-06-01");
  assert.equal(builderAfter.modules[0].unlock_after_days, 3);
  assert.equal(builderAfter.announcements.length, 1);
  assert.equal(builderAfter.announcements[0].title, "Lab closed Friday");

  const delRes = await apiPost(env, "delete-announcement", owner, { id: annId });
  assert.equal(delRes.status, 200);
  const builderFinal = await (await apiGet(env, "course", owner, `&course=${CERT}`)).json();
  assert.equal(builderFinal.announcements.length, 0);
});
