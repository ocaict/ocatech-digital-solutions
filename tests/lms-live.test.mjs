// Phase 3.5 hybrid live classes: join gate, extra classes, groups, staff
// scheduling, host room, attendance, report, calendar and pages.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import worker from "../functions/worker.js";
import { onRequestGet as lmsGet, onRequestPost as lmsPost } from "../functions/api/staff/lms.js";
import { createAdminSession, ADMIN_COOKIE_NAME } from "../functions/lib/auth.js";
import { createAccountSession } from "../functions/lib/accounts.js";
import { livePermissionsPolicy } from "../functions/lib/lms-live-html.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
const CERT = "certificate-in-computer-application";
const FRONT = "frontend-development";
const ORIGIN = "https://ict.ocatech.workers.dev";

const PRIVATE_KEY = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
}).privateKey;

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  DB.prepare("INSERT INTO accounts (id, email, name, password_hash, status) VALUES (1, 'ada@example.com', 'Ada', 'h', 'active')").run();
  DB.prepare("INSERT INTO accounts (id, email, name, password_hash, status) VALUES (2, 'bola@example.com', 'Bola', 'h', 'active')").run();
  DB.prepare("INSERT INTO accounts (id, email, name, password_hash, status) VALUES (3, 'chidi@example.com', 'Chidi', 'h', 'disabled')").run();
  DB.prepare("INSERT INTO accounts (id, email, name, password_hash, status) VALUES (4, 'dayo@example.com', 'Dayo', 'h', 'active')").run();
  DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-1', 'Ada', '08012345678', 'ada@example.com', 1)").run();
  DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-2', 'Bola', '08012345679', 'bola@example.com', 2)").run();
  DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-3', 'Chidi', '08012345680', 'chidi@example.com', 3)").run();
  DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-4', 'Dayo', '08012345681', 'dayo@example.com', 4)").run();

  DB.prepare("INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-1', 'OCA-1', ?, 'Certificate in Computer Application', 3000000, 'active')").bind(CERT).run();
  DB.prepare("INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-2', 'OCA-2', ?, 'Frontend Development', 1000000, 'active')").bind(FRONT).run();
  DB.prepare("INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-3', 'OCA-3', ?, 'Certificate in Computer Application', 3000000, 'active')").bind(CERT).run();
  DB.prepare("INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-4', 'OCA-4', ?, 'Certificate in Computer Application', 3000000, 'active')").bind(CERT).run();
  DB.prepare("INSERT INTO lms_groups (id, course_slug, name, status) VALUES (1, ?, 'Morning group', 'active')").bind(CERT).run();
  DB.prepare("INSERT INTO lms_groups (id, course_slug, name, status) VALUES (2, ?, 'Evening group', 'active')").bind(CERT).run();
  DB.prepare("UPDATE enrolments SET group_id = 1 WHERE enrolment_id = 'E-1'").run();
  DB.prepare("UPDATE enrolments SET group_id = 2 WHERE enrolment_id = 'E-4'").run();

  DB.prepare("INSERT INTO lms_courses (course_slug, delivery, sequential, published) VALUES (?, 'hybrid', 0, 1)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_courses (course_slug, delivery, sequential, published) VALUES (?, 'self_paced', 0, 1)").bind(FRONT).run();
  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (1, ?, 'Week 1', 1, 1)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (2, ?, 'Week 1', 1, 1)").bind(FRONT).run();

  DB.prepare("INSERT INTO webinar_sessions (id, title, status, scheduled_at, scheduled_end_at) VALUES (1, 'Live lesson class', 'scheduled', '2099-01-01T10:00:00Z', '2099-01-01T11:00:00Z')").run();
  DB.prepare("INSERT INTO webinar_sessions (id, title, status, scheduled_at, scheduled_end_at) VALUES (2, 'Extra whole course', 'scheduled', '2099-02-01T10:00:00Z', '2099-02-01T11:00:00Z')").run();
  DB.prepare("INSERT INTO webinar_sessions (id, title, status, scheduled_at, scheduled_end_at) VALUES (3, 'Extra morning group', 'scheduled', '2099-03-01T10:00:00Z', '2099-03-01T11:00:00Z')").run();
  DB.prepare("INSERT INTO webinar_sessions (id, title, status, scheduled_at, scheduled_end_at) VALUES (4, 'Extra evening group', 'scheduled', '2099-04-01T10:00:00Z', '2099-04-01T11:00:00Z')").run();
  DB.prepare("INSERT INTO webinar_sessions (id, title, status, scheduled_at, scheduled_end_at) VALUES (5, 'Ended class', 'ended', '2020-01-01T10:00:00Z', '2020-01-01T11:00:00Z')").run();
  DB.prepare("INSERT INTO webinar_sessions (id, title, status, scheduled_at, scheduled_end_at, cancelled_at) VALUES (6, 'Cancelled class', 'scheduled', '2099-05-01T10:00:00Z', '2099-05-01T11:00:00Z', datetime('now'))").run();
  DB.prepare("INSERT INTO webinar_sessions (id, title, status, scheduled_at, scheduled_end_at) VALUES (7, 'Frontend class', 'scheduled', '2099-06-01T10:00:00Z', '2099-06-01T11:00:00Z')").run();

  DB.prepare("INSERT INTO lms_lessons (id, module_id, title, kind, position, published) VALUES (1, 1, 'First reading', 'text', 1, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (id, module_id, title, kind, session_id, position, published) VALUES (2, 1, 'Live lesson class', 'live', 1, 2, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (id, module_id, title, kind, session_id, position, published) VALUES (3, 2, 'Frontend live', 'live', 7, 1, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (id, module_id, title, kind, session_id, position, published) VALUES (4, 1, 'Ended live lesson', 'live', 5, 3, 1)").run();

  DB.prepare("INSERT INTO lms_course_sessions (id, course_slug, session_id, group_id, title) VALUES (1, ?, 2, NULL, 'Extra whole course')").bind(CERT).run();
  DB.prepare("INSERT INTO lms_course_sessions (id, course_slug, session_id, group_id, title) VALUES (2, ?, 3, 1, 'Extra morning group')").bind(CERT).run();
  DB.prepare("INSERT INTO lms_course_sessions (id, course_slug, session_id, group_id, title, published) VALUES (3, ?, 4, 2, 'Extra evening group', 0)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_course_sessions (id, course_slug, session_id, title) VALUES (4, ?, 6, 'Cancelled class')").bind(CERT).run();

  return {
    DB,
    IP_SALT: "test-salt",
    BUCKET: null,
    JAAS_PRIVATE_KEY: PRIVATE_KEY,
    JAAS_APP_ID: "vpaas-magic-cookie-test",
    JAAS_KEY_ID: "test-key-id",
    JAAS_DOMAIN: "8x8.vc",
  };
}

async function addStaff(DB, id, name, role) {
  DB.prepare("INSERT INTO staff (staff_id, name, email, role, active) VALUES (?, ?, ?, ?, 1)")
    .bind(id, name, `${id.toLowerCase()}@ocatech.com.ng`, role)
    .run();
  const token = await createAdminSession(DB, { role, staffId: id, actor: `${name} (${role})` });
  return `${ADMIN_COOKIE_NAME}=${token}`;
}

async function cookieFor(DB, accountId) {
  const token = await createAccountSession(DB, accountId);
  return `__Host-ocatech_portal_session=${token}`;
}

function get(pathname, cookie = "") {
  return new Request(`${ORIGIN}${pathname}`, { headers: cookie ? { Cookie: cookie } : {} });
}

function post(pathname, { cookie = "", body = "", headers = {} } = {}) {
  const all = { "Content-Type": "application/json", ...headers };
  if (cookie) all.Cookie = cookie;
  return new Request(`${ORIGIN}${pathname}`, { method: "POST", headers: all, body });
}

async function fetchWorker(request, env) {
  return worker.fetch(request, env, { waitUntil() {} });
}

function staffGet(action, cookie, extra = "") {
  return new Request(`${ORIGIN}/api/staff/lms?action=${action}${extra}`, {
    headers: cookie ? { Cookie: cookie } : {},
  });
}

function staffPost(action, cookie, body) {
  return new Request(`${ORIGIN}/api/staff/lms?action=${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN, ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  });
}

async function apiGet(env, action, cookie, extra = "") {
  return lmsGet({ request: staffGet(action, cookie, extra), env });
}

async function apiPost(env, action, cookie, body) {
  return lmsPost({ request: staffPost(action, cookie, body), env });
}

test("live rooms limit display capture to hosts and allow mic and camera for JaaS", () => {
  const allowed = livePermissionsPolicy({ JAAS_DOMAIN: "8x8.vc" });
  assert.match(allowed, /camera=\(self "https:\/\/8x8\.vc"\)/);
  assert.match(allowed, /microphone=\(self "https:\/\/8x8\.vc"\)/);
  assert.match(allowed, /display-capture=\(\)/);

  const hostAllowed = livePermissionsPolicy(
    { JAAS_DOMAIN: "8x8.vc" },
    { allowDisplayCapture: true },
  );
  assert.match(hostAllowed, /display-capture=\(self "https:\/\/8x8\.vc"\)/);

  const unavailable = livePermissionsPolicy({});
  assert.match(unavailable, /camera=\(\)/);
  assert.match(unavailable, /microphone=\(\)/);

  const malformed = livePermissionsPolicy({ JAAS_DOMAIN: "8x8.vc; camera=*" });
  assert.match(malformed, /camera=\(\)/);
});

async function joinLive(env, cookie, course, session) {
  return fetchWorker(
    post("/api/portal/lms/join", {
      cookie,
      body: JSON.stringify({ course, session }),
      headers: { Origin: ORIGIN },
    }),
    env,
  );
}

test("join gate blocks signed-out, not enrolled, disabled, locked and cross-course sessions", async () => {
  const env = freshEnv();
  const ada = await cookieFor(env.DB, 1);
  const bola = await cookieFor(env.DB, 2);
  const chidi = await cookieFor(env.DB, 3);

  const anonJoin = await joinLive(env, "", CERT, 1);
  assert.equal(anonJoin.status, 401);
  assert.equal((await joinLive(env, bola, CERT, 1)).status, 403);
  assert.equal((await joinLive(env, chidi, CERT, 1)).status, 403);

  // A live lesson from another course cannot be joined through this course.
  assert.equal((await joinLive(env, ada, CERT, 7)).status, 404);
  assert.equal((await joinLive(env, ada, CERT, 999)).status, 404);

  // Cancelled, ended and scheduled sessions return their state, never a token.
  env.DB.prepare("UPDATE webinar_sessions SET status = 'live' WHERE id = 1").run();
  for (const [session, expected] of [[6, "cancelled"], [5, "ended"], [2, "scheduled"]]) {
    const res = await joinLive(env, ada, CERT, session);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.status, expected);
    assert.equal(data.token, undefined);
  }
  const endedCount = await env.DB.prepare("SELECT COUNT(*) AS n FROM webinar_attendance WHERE session_id = 5").first();
  assert.equal(endedCount.n, 0);

  // Sequential mode locks the live lesson until the earlier reading is done.
  env.DB.prepare(`UPDATE lms_courses SET sequential = 1 WHERE course_slug = ?`).bind(CERT).run();
  const lockedJoin = await joinLive(env, ada, CERT, 1);
  assert.equal(lockedJoin.status, 403);
  assert.match((await lockedJoin.json()).message, /locked/i);
  const room = await fetchWorker(get(`/portal/courses/${CERT}/live/1/`, ada), env);
  assert.equal(room.status, 200);
  assert.match(await room.text(), /This class is locked/);

  env.DB.prepare("INSERT INTO lms_progress (account_id, lesson_id) VALUES (1, 1)").run();
  const openJoin = await joinLive(env, ada, CERT, 1);
  assert.equal(openJoin.status, 200);
  const joined = await openJoin.json();
  assert.equal(joined.status, "live");
  assert.ok(joined.token);
});

test("an enrolled learner joins a live lesson with the account and attendance records once", async () => {
  const env = freshEnv();
  const ada = await cookieFor(env.DB, 1);
  env.DB.prepare("UPDATE webinar_sessions SET status = 'live' WHERE id = 1").run();

  const first = await joinLive(env, ada, CERT, 1);
  assert.equal(first.status, 200);
  const data = await first.json();
  assert.equal(data.ok, true);
  assert.equal(data.status, "live");
  assert.equal(data.name, "Ada");
  assert.ok(data.token);
  assert.equal(data.room, "mymeeting");

  // No webinar booking or payment rows are needed for a course class.
  const bookings = await env.DB.prepare("SELECT COUNT(*) AS n FROM webinar_bookings").first();
  assert.equal(bookings.n, 0);

  // Joining again does not add a second attendance row.
  const again = await joinLive(env, ada, CERT, 1);
  assert.equal(again.status, 200);
  assert.equal((await again.json()).status, "live");
  const rows = await env.DB.prepare("SELECT session_id, email, name, registration_id FROM webinar_attendance WHERE session_id = 1").all();
  assert.equal(rows.results.length, 1);
  assert.equal(rows.results[0].email, "ada@example.com");
  assert.equal(rows.results[0].name, "Ada");
  assert.ok(rows.results[0].registration_id > 0);

  // A disabled account is refused even after it learned the link.
  env.DB.prepare("UPDATE accounts SET status = 'disabled' WHERE id = 1").run();
  const disabled = await joinLive(env, ada, CERT, 1);
  assert.equal(disabled.status, 403);
});

test("extra classes are visible to the whole course or one group, and do not count in progress", async () => {
  const env = freshEnv();
  const ada = await cookieFor(env.DB, 1);
  const dayo = await cookieFor(env.DB, 4);

  // Ada (Morning group) sees the whole-course class and her group class, not the Evening draft.
  const adaCourse = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=live`, ada), env)).text();
  assert.ok(adaCourse.includes("Extra whole course"));
  assert.ok(adaCourse.includes("Extra morning group"));
  assert.ok(!adaCourse.includes("Extra evening group"));
  // The ended live lesson counts as done; extra classes do not change the lesson count.
  const adaOverview = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=overview`, ada), env)).text();
  assert.ok(adaOverview.includes("1 of 3 lessons done"));

  // Dayo (Evening group) sees the whole-course class but not the Morning group class.
  const dayoCourse = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=live`, dayo), env)).text();
  assert.ok(dayoCourse.includes("Extra whole course"));
  assert.ok(!dayoCourse.includes("Extra morning group"));
  assert.ok(!dayoCourse.includes("Extra evening group"));

  // Joining follows the same group rule.
  env.DB.prepare("UPDATE webinar_sessions SET status = 'live' WHERE id IN (2, 3, 4)").run();
  assert.equal((await joinLive(env, ada, CERT, 2)).status, 200);
  assert.equal((await joinLive(env, ada, CERT, 3)).status, 200);
  assert.equal((await joinLive(env, ada, CERT, 4)).status, 404);
  assert.equal((await joinLive(env, dayo, CERT, 3)).status, 404);

  // Extra classes do not change the lesson count or block sequential order.
  const home = await (await fetchWorker(get("/api/portal/lms/home", ada), env)).json();
  assert.deepEqual(home.courses[0].progress, { done: 1, total: 3, percent: 33 });

  // /portal/live/ lists upcoming and past classes for the learner's courses only.
  env.DB.prepare("UPDATE webinar_sessions SET status = 'ended' WHERE id = 5").run();
  const livePage = await (await fetchWorker(get("/portal/live/", ada), env)).text();
  assert.equal((livePage.match(/<h1\b/g) || []).length, 1);
  assert.ok(livePage.includes("Extra whole course"));
  assert.ok(livePage.includes("Extra morning group"));
  assert.ok(!livePage.includes("Frontend live"));
  assert.ok(livePage.includes("Ended live lesson"));
  assert.ok(!/\sstyle="/.test(livePage));
});

test("staff schedule an in-module class or an extra class, and only owner or instructor may change it", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  const desk = await addStaff(env.DB, "STF-2", "Desk One", "desk");
  const instructor = await addStaff(env.DB, "STF-3", "Teacher One", "instructor");
  const start = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  // Desk staff cannot schedule or change a class.
  const deskSchedule = await apiPost(env, "schedule-class", desk, { course_slug: CERT, title: "Desk class", session_at: start });
  assert.equal(deskSchedule.status, 403);
  const deskHost = await apiPost(env, "host-class", desk, { session_id: 1 });
  assert.equal(deskHost.status, 403);

  // Extra class for one group.
  const extra = await apiPost(env, "schedule-class", owner, {
    course_slug: CERT,
    title: "Morning live review",
    session_at: start,
    duration_minutes: 45,
    module_id: 0,
    group_id: 1,
    published: true,
  });
  assert.equal(extra.status, 200);
  const extraData = await extra.json();
  assert.equal(extraData.ok, true);
  assert.equal(extraData.source, "extra");
  const extraRow = await env.DB.prepare("SELECT * FROM lms_course_sessions WHERE id = ?").bind(extraData.id).first();
  assert.equal(extraRow.group_id, 1);
  assert.equal(extraRow.course_slug, CERT);
  const createdAt = await env.DB.prepare("SELECT scheduled_at, scheduled_end_at FROM webinar_sessions WHERE id = ?").bind(extraData.session_id).first();
  assert.ok(createdAt.scheduled_at);

  // In-module class becomes a live lesson.
  const inModule = await apiPost(env, "schedule-class", instructor, {
    course_slug: CERT,
    title: "Week 2 live class",
    session_at: start,
    module_id: 1,
    published: true,
  });
  assert.equal(inModule.status, 200);
  const modData = await inModule.json();
  assert.equal(modData.source, "lesson");
  const lessonRow = await env.DB.prepare("SELECT kind, session_id, published FROM lms_lessons WHERE id = ?").bind(modData.id).first();
  assert.equal(lessonRow.kind, "live");
  assert.equal(lessonRow.session_id, modData.session_id);
  assert.equal(lessonRow.published, 1);

  // Bad group and bad module are refused.
  assert.equal((await apiPost(env, "schedule-class", owner, { course_slug: CERT, title: "Bad", session_at: start, module_id: 999 })).status, 400);
  assert.equal((await apiPost(env, "schedule-class", owner, { course_slug: CERT, title: "Bad", session_at: start, group_id: 999 })).status, 400);
  assert.equal((await apiPost(env, "schedule-class", owner, { course_slug: CERT, title: "Past", session_at: "2020-01-01T10:00:00Z" })).status, 400);

  // Reschedule a scheduled extra class.
  const moved = new Date(Date.now() + 9 * 24 * 60 * 60 * 1000).toISOString();
  const updated = await apiPost(env, "update-class", owner, {
    course_slug: CERT,
    source: "extra",
    id: extraData.id,
    title: "Morning live review moved",
    session_at: moved,
    duration_minutes: 60,
    group_id: "",
    published: true,
  });
  assert.equal(updated.status, 200);
  const movedRow = await env.DB.prepare("SELECT title, group_id FROM lms_course_sessions WHERE id = ?").bind(extraData.id).first();
  assert.equal(movedRow.title, "Morning live review moved");
  assert.equal(movedRow.group_id, null);

  // Reschedule is refused while the class is live.
  env.DB.prepare("UPDATE webinar_sessions SET status = 'live' WHERE id = ?").bind(extraData.session_id).run();
  const liveEdit = await apiPost(env, "update-class", owner, {
    course_slug: CERT,
    source: "extra",
    id: extraData.id,
    title: "Not allowed",
    session_at: moved,
  });
  assert.equal(liveEdit.status, 409);

  // Cancel a scheduled class; learners see the cancelled state.
  env.DB.prepare("UPDATE webinar_sessions SET status = 'scheduled' WHERE id = ?").bind(extraData.session_id).run();
  const cancel = await apiPost(env, "cancel-class", owner, { course_slug: CERT, source: "extra", id: extraData.id });
  assert.equal(cancel.status, 200);
  const cancelledJoin = await joinLive(env, await cookieFor(env.DB, 1), CERT, extraData.session_id);
  assert.equal((await cancelledJoin.json()).status, "cancelled");

  // The groups view lists lessons and extra classes with their state.
  const groups = await (await apiGet(env, "groups", owner, `&course=${CERT}`)).json();
  assert.ok(groups.modules.some((module) => module.id === 1));
  const listed = groups.liveClasses.find((item) => item.session_id === extraData.session_id);
  assert.equal(listed.source, "extra");
  assert.equal(listed.state, "cancelled");
  assert.ok(groups.liveClasses.some((item) => item.source === "lesson" && item.session_id === 1));
});

test("host room starts a class for owner or instructor, blocks a second live class, and ends it", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  const instructor = await addStaff(env.DB, "STF-3", "Teacher One", "instructor");

  const hostPage = await fetchWorker(get("/staff/live/1/", owner), env);
  assert.equal(hostPage.status, 200);
  const hostHtml = await hostPage.text();
  assert.match(hostHtml, /data-mode="host"/);
  const mediaPolicy = hostPage.headers.get("Permissions-Policy");
  assert.match(mediaPolicy, /camera=\(self "https:\/\/8x8\.vc"\)/);
  assert.match(mediaPolicy, /microphone=\(self "https:\/\/8x8\.vc"\)/);
  assert.match(mediaPolicy, /display-capture=\(self "https:\/\/8x8\.vc"\)/);
  const deskPage = await fetchWorker(
    get("/staff/live/1/", await addStaff(env.DB, "STF-2", "Desk One", "desk")),
    env,
  );
  assert.equal(deskPage.status, 403);
  const anonPage = await fetchWorker(get("/staff/live/1/"), env);
  assert.equal(anonPage.status, 302);
  assert.match(anonPage.headers.get("Location"), /\/portal\/login\/\?next=/);

  // Starting the first class marks it live and returns a moderator token.
  const hosted = await apiPost(env, "host-class", instructor, { session_id: 1 });
  assert.equal(hosted.status, 200);
  const hostData = await hosted.json();
  assert.equal(hostData.ok, true);
  assert.equal(hostData.status, "live");
  assert.ok(hostData.token);
  assert.equal(hostData.role, "moderator");
  const session1 = await env.DB.prepare("SELECT status FROM webinar_sessions WHERE id = 1").first();
  assert.equal(session1.status, "live");

  // A second class cannot start while the first is live.
  const second = await apiPost(env, "host-class", owner, { session_id: 2 });
  assert.equal(second.status, 409);
  assert.match((await second.json()).message, /Another live class/i);

  // Hosting the class that is already live just returns a new host seat.
  const rejoin = await apiPost(env, "host-class", owner, { session_id: 1 });
  assert.equal(rejoin.status, 200);
  assert.equal((await rejoin.json()).status, "live");

  // Ending it frees the room for the next class.
  const ended = await apiPost(env, "end-class", owner, { session_id: 1 });
  assert.equal(ended.status, 200);
  const afterEnd = await env.DB.prepare("SELECT status FROM webinar_sessions WHERE id = 1").first();
  assert.equal(afterEnd.status, "ended");
  const learnerPoll = await fetchWorker(
    get(`/api/portal/lms/live?course=${CERT}&session=1`, await cookieFor(env.DB, 1)),
    env,
  );
  assert.equal(learnerPoll.status, 200);
  assert.equal((await learnerPoll.json()).status, "ended");
  assert.equal((await apiPost(env, "host-class", owner, { session_id: 1 })).status, 409);

  // A cancelled class cannot start.
  assert.equal((await apiPost(env, "host-class", owner, { session_id: 6 })).status, 409);
});

test("class calendar files point to the course room, and public and invalid links stay guarded", async () => {
  const env = freshEnv();

  const classCal = await fetchWorker(
    new Request(`${ORIGIN}/api/webinar/calendar.ics?id=1&class=1&slug=${CERT}`),
    env,
  );
  assert.equal(classCal.status, 200);
  const ics = await classCal.text();
  const unfolded = ics.replace(/\r\n /g, "");
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.ok(unfolded.includes(`${ORIGIN}/portal/courses/${CERT}/live/1/`));
  assert.ok(!ics.includes("Verify your email with a 6-digit code"));

  // Wrong course slug for a class session is refused.
  const wrongCourse = await fetchWorker(
    new Request(`${ORIGIN}/api/webinar/calendar.ics?id=1&class=1&slug=${FRONT}`),
    env,
  );
  assert.equal(wrongCourse.status, 404);
  const missingTitle = await fetchWorker(
    new Request(`${ORIGIN}/api/webinar/calendar.ics?id=1&class=1`),
    env,
  );
  assert.equal(missingTitle.status, 404);

  // Public mode keeps the webinar instructions.
  const publicCal = await fetchWorker(
    new Request(`${ORIGIN}/api/webinar/calendar.ics?id=1`),
    env,
  );
  assert.equal(publicCal.status, 200);
  assert.match(await publicCal.text(), /Verify your email with a 6-digit code/);
});

test("attendance, report and pages work for extra classes and the room page", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  const ada = await cookieFor(env.DB, 1);

  // Attendance for an extra class (not a lesson) lists course learners and online joins.
  env.DB.prepare("INSERT INTO webinar_attendance (session_id, email, name) VALUES (2, 'ada@example.com', 'Ada')").run();
  const attendance = await (await apiGet(env, "attendance", owner, `&course=${CERT}&session=2`)).json();
  assert.equal(attendance.session.title, "Extra whole course");
  assert.equal(attendance.learners[0].joined_online, true);
  const saved = await apiPost(env, "mark-attendance", owner, {
    course_slug: CERT,
    session_id: 2,
    records: [{ enrolment_id: "E-1", status: "present" }],
  });
  assert.equal(saved.status, 200);

  // A session from another course cannot be marked through this course.
  const wrong = await apiPost(env, "mark-attendance", owner, {
    course_slug: CERT,
    session_id: 7,
    records: [{ enrolment_id: "E-1", status: "present" }],
  });
  assert.equal(wrong.status, 404);

  // Report next class includes extra classes (the earliest upcoming one is lesson 1).
  env.DB.prepare("UPDATE webinar_sessions SET status = 'ended' WHERE id IN (1, 5)").run();
  const report = (await (await apiGet(env, "report", owner, `&course=${CERT}`)).json()).report;
  assert.equal(report.next_class.title, "Extra whole course");
  assert.equal(report.next_class.session_id, 2);

  // Signed-out live list and room page redirect to sign in with a next link.
  for (const pathname of ["/portal/live/", `/portal/courses/${CERT}/live/2/`]) {
    const anon = await fetchWorker(get(pathname), env);
    assert.equal(anon.status, 302);
    assert.match(anon.headers.get("Location"), /\/portal\/login\/\?next=/);
  }

  // Room page for a scheduled class shows date, check button and the Jitsi room shell.
  const scheduled = await fetchWorker(get(`/portal/courses/${CERT}/live/2/`, ada), env);
  assert.equal(scheduled.status, 200);
  const scheduledHtml = await scheduled.text();
  assert.equal((scheduledHtml.match(/<h1\b/g) || []).length, 1);
  assert.equal(scheduledHtml.includes("data-lms-live"), true);
  assert.equal(scheduledHtml.includes("data-live-check"), true);
  assert.equal(scheduledHtml.includes("every 20 seconds"), true);
  assert.ok(scheduledHtml.includes("external_api.js"));
  assert.ok(scheduled.headers.get("Content-Security-Policy").includes("https://8x8.vc"));
  assert.match(scheduled.headers.get("Permissions-Policy"), /camera=\(self "https:\/\/8x8\.vc"\)/);
  assert.match(scheduled.headers.get("Permissions-Policy"), /microphone=\(self "https:\/\/8x8\.vc"\)/);
  assert.match(scheduled.headers.get("Permissions-Policy"), /display-capture=\(\)/);
  assert.ok(!/\sstyle="/.test(scheduledHtml));

  // Live class cannot be opened through another course or by a learner not in the group.
  const wrongCourse = await fetchWorker(get(`/portal/courses/${FRONT}/live/3/`, await cookieFor(env.DB, 2)), env);
  assert.equal(wrongCourse.status, 404);
  const otherGroup = await fetchWorker(get(`/portal/courses/${CERT}/live/3/`, await cookieFor(env.DB, 4)), env);
  assert.equal(otherGroup.status, 404);

  // State poll returns the class state for an enrolled learner and 401 signed out.
  const anonPoll = await fetchWorker(get(`/api/portal/lms/live?course=${CERT}&session=2`), env);
  assert.equal(anonPoll.status, 401);
  const poll = await fetchWorker(get(`/api/portal/lms/live?course=${CERT}&session=2`, ada), env);
  assert.equal(poll.status, 200);
  const pollData = await poll.json();
  assert.equal(pollData.status, "scheduled");
  assert.equal(pollData.title, "Extra whole course");
});
