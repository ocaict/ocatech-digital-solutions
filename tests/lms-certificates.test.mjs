// Phase 3.6: final project, project review, certificate rule, issue certificate,
// learner course page, staff report and the legacy Graduate gate.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import worker from "../functions/worker.js";
import { onRequestGet as lmsGet, onRequestPost as lmsPost } from "../functions/api/staff/lms.js";
import { onRequestPost as adminPost } from "../functions/api/portal/admin.js";
import { createAdminSession, ADMIN_COOKIE_NAME } from "../functions/lib/auth.js";
import { createAccountSession } from "../functions/lib/accounts.js";
import { getCertificateEligibility } from "../functions/lib/lms-certificates.js";
import { getCourseTree } from "../functions/lib/lms.js";
import { onRequestPost as submitLmsProject } from "../functions/api/portal/lms-project.js";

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
  DB.prepare("INSERT INTO accounts (id, email, name, password_hash, status) VALUES (3, 'chidi@example.com', 'Chidi', 'h', 'active')").run();
  DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-1', 'Ada', '08012345678', 'ada@example.com', 1)").run();
  DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-2', 'Bola', '08012345679', 'bola@example.com', 2)").run();
  DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-3', 'Chidi', '08012345680', 'chidi@example.com', 3)").run();
  DB.prepare("INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-1', 'OCA-1', ?, 'Certificate in Computer Application', 3000000, 'active')").bind(CERT).run();
  DB.prepare("INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-2', 'OCA-2', ?, 'Certificate in Computer Application', 3000000, 'active')").bind(CERT).run();
  DB.prepare("INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-3', 'OCA-3', ?, 'Frontend Development', 1000000, 'active')").bind(FRONT).run();
  DB.prepare("INSERT INTO ledger_entries (student_id, enrolment_id, kind, reference, amount_kobo) VALUES ('OCA-1', 'E-1', 'payment', 'PAY-1', 1200000)").run();
  DB.prepare("INSERT INTO ledger_entries (student_id, enrolment_id, kind, reference, amount_kobo) VALUES ('OCA-2', 'E-2', 'payment', 'PAY-2', 3000000)").run();

  DB.prepare(
    `INSERT INTO lms_courses (course_slug, delivery, sequential, certificate_rule, published, summary,
       project_title, project_instructions, project_due_date, project_published,
       require_lessons, require_project, require_exam, require_fees)
     VALUES (?, 'self_paced', 0, 'All lessons done and final project approved', 1, 'Course summary',
       'Customer record sheet', 'Build a sheet.\n\n- Use formulas\n- Share a link', '2020-01-01', 1,
       1, 1, 0, 0)`,
  ).bind(CERT).run();
  DB.prepare(
    `INSERT INTO lms_courses (course_slug, delivery, sequential, certificate_rule, published, summary, require_lessons, require_project, require_exam, require_fees)
     VALUES (?, 'self_paced', 0, 'All lessons done', 1, 'Frontend summary', 1, 0, 0, 0)`,
  ).bind(FRONT).run();

  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (1, ?, 'Week 1', 1, 1)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (2, ?, 'Hidden module', 2, 0)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (3, ?, 'Week 1', 1, 1)").bind(FRONT).run();
  DB.prepare("INSERT INTO webinar_sessions (id, title, status, scheduled_at, scheduled_end_at) VALUES (1, 'Live lesson', 'ended', '2020-01-01T10:00:00Z', '2020-01-01T11:00:00Z')").run();
  DB.prepare("INSERT INTO webinar_sessions (id, title, status, scheduled_at, scheduled_end_at) VALUES (2, 'Extra class', 'scheduled', '2099-01-01T10:00:00Z', '2099-01-01T11:00:00Z')").run();

  DB.prepare("INSERT INTO lms_lessons (id, module_id, title, kind, position, published) VALUES (1, 1, 'First lesson', 'text', 1, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (id, module_id, title, kind, position, published) VALUES (2, 1, 'Second lesson', 'text', 2, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (id, module_id, title, kind, session_id, position, published) VALUES (3, 1, 'Live class', 'live', 1, 3, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (id, module_id, title, kind, position, published) VALUES (4, 2, 'Hidden lesson', 'text', 1, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (id, module_id, title, kind, position, published) VALUES (5, 1, 'Draft lesson', 'text', 4, 0)").run();
  DB.prepare("INSERT INTO lms_lessons (id, module_id, title, kind, position, published) VALUES (6, 3, 'Frontend lesson', 'text', 1, 1)").run();

  return { DB, IP_SALT: "test-salt", BUCKET: null };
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

async function staffApiGet(env, action, cookie, extra = "") {
  const request = new Request(`${ORIGIN}/api/staff/lms?action=${action}${extra}`, {
    headers: cookie ? { Cookie: cookie } : {},
  });
  return lmsGet({ request, env });
}

async function staffApiPost(env, action, cookie, body) {
  const request = new Request(`${ORIGIN}/api/staff/lms?action=${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN, ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  });
  return lmsPost({ request, env });
}

async function adminPostAction(env, token, action, body) {
  const request = new Request(`${ORIGIN}/api/portal/admin?action=${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: `${ADMIN_COOKIE_NAME}=${token}` },
    body: JSON.stringify(body),
  });
  const response = await adminPost({ request, env });
  return { status: response.status, body: await response.json() };
}

async function fetchWorker(request, env) {
  return worker.fetch(request, env, { waitUntil() {} });
}

function get(pathname, cookie = "") {
  return new Request(`${ORIGIN}${pathname}`, { headers: cookie ? { Cookie: cookie } : {} });
}

function post(pathname, { cookie = "", body = "", headers = {} } = {}) {
  const all = { "Content-Type": "application/json", ...headers };
  if (cookie) all.Cookie = cookie;
  return new Request(`${ORIGIN}${pathname}`, { method: "POST", headers: all, body });
}

function completeAdaLessons(DB, accountId = 1) {
  DB.prepare("INSERT INTO lms_progress (account_id, lesson_id) VALUES (?, 1)").bind(accountId).run();
  DB.prepare("INSERT INTO lms_progress (account_id, lesson_id) VALUES (?, 2)").bind(accountId).run();
  // Lesson 3 is a live lesson whose session has ended, so it counts as done.
}

function insertProject(DB, { enrolmentId = "E-1", studentId = "OCA-1", title = "Customer sheet", url = "https://example.com/project", status = "pending" } = {}) {
  DB.prepare(
    `INSERT INTO project_submissions (student_id, enrolment_id, project_title, project_url, notes, status, submitted_at)
     VALUES (?, ?, ?, ?, 'My notes', ?, datetime('now'))
     ON CONFLICT(enrolment_id) DO UPDATE SET
       project_title = excluded.project_title,
       project_url = excluded.project_url,
       notes = excluded.notes,
       status = excluded.status,
       submitted_at = datetime('now')`,
  ).bind(studentId, enrolmentId, title, url, status).run();
}

test("no-JavaScript project form accepts and links only the learner's registered upload", async () => {
  const env = freshEnv();
  const cookie = await cookieFor(env.DB, 1);
  const key = "submissions/OCA-1/final-project.pdf";
  await env.DB.prepare(
    `INSERT INTO storage_objects
     (object_key, purpose, uploader_type, uploader_id, original_name, content_type, size_bytes, student_id)
     VALUES (?, 'submissions', 'student', 'OCA-1', 'final-project.pdf', 'application/pdf', 10, 'OCA-1')`,
  ).bind(key).run();

  const form = new FormData();
  form.set("project_title", "Customer record sheet");
  form.set("project_url", `/api/portal/files/${encodeURIComponent(key)}`);
  form.set("enrolment_id", "E-1");
  const response = await submitLmsProject({
    request: new Request(`${ORIGIN}/portal/courses/${CERT}/project`, {
      method: "POST",
      headers: { Cookie: cookie, Origin: ORIGIN },
      body: form,
    }),
    env,
    params: { slug: CERT },
  });
  assert.equal(response.status, 303);
  assert.match(response.headers.get("location"), /saved=project_saved/);

  const project = await env.DB.prepare(
    "SELECT project_url FROM project_submissions WHERE enrolment_id = 'E-1'",
  ).first();
  assert.equal(project.project_url, `/api/portal/files/${encodeURIComponent(key)}`);
  const stored = await env.DB.prepare(
    "SELECT linked_type, linked_id FROM storage_objects WHERE object_key = ?",
  ).bind(key).first();
  assert.deepEqual(stored, { linked_type: "project_submission", linked_id: "E-1" });
});

test("course settings validate project and certificate flags and return them to the builder", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");

  const exam = await staffApiPost(env, "save-course", owner, {
    course_slug: CERT,
    delivery: "self_paced",
    published: true,
    require_exam: true,
  });
  assert.equal(exam.status, 200);
  assert.equal((await exam.json()).course.require_exam, true);

  const projectMissing = await staffApiPost(env, "save-course", owner, {
    course_slug: CERT,
    delivery: "self_paced",
    published: true,
    require_project: true,
  });
  assert.equal(projectMissing.status, 400);
  assert.match((await projectMissing.json()).message, /project title/i);

  const hiddenMissing = await staffApiPost(env, "save-course", owner, {
    course_slug: CERT,
    delivery: "self_paced",
    published: true,
    project_published: true,
  });
  assert.equal(hiddenMissing.status, 400);

  const badDate = await staffApiPost(env, "save-course", owner, {
    course_slug: CERT,
    delivery: "self_paced",
    published: true,
    project_title: "Final website",
    project_due_date: "tomorrow",
  });
  assert.equal(badDate.status, 400);
  assert.match((await badDate.json()).message, /due date/i);

  const saved = await staffApiPost(env, "save-course", owner, {
    course_slug: CERT,
    delivery: "hybrid",
    certificate_rule: "All lessons done and final project approved",
    summary: "Summary",
    published: true,
    project_title: "Final website",
    project_instructions: "Build a site.\n\n- Use HTML",
    project_due_date: "2026-12-31",
    project_published: true,
    require_lessons: true,
    require_project: true,
    require_fees: true,
  });
  assert.equal(saved.status, 200, JSON.stringify(await saved.clone().json()));
  const savedBody = await saved.json();
  assert.equal(savedBody.course.project_title, "Final website");
  assert.equal(savedBody.course.require_lessons, true);
  assert.equal(savedBody.course.require_project, true);
  assert.equal(savedBody.course.require_fees, true);
  assert.equal(savedBody.course.require_exam, false);

  const builder = await (await staffApiGet(env, "course", owner, `&course=${CERT}`)).json();
  assert.equal(builder.course.project_title, "Final website");
  assert.equal(builder.course.project_instructions.includes("Use HTML"), true);
  assert.equal(builder.course.project_due_date, "2026-12-31");
  assert.equal(builder.course.project_published, true);
  assert.equal(builder.course.require_project, true);
  assert.equal(builder.course.require_fees, true);
  assert.equal(builder.course.require_lessons, true);
});

test("eligibility checks lessons, project and fees; ignores live attendance and extra classes", async () => {
  const env = freshEnv();
  const DB = env.DB;

  // Extra classes are not lessons and never change lesson progress.
  DB.prepare("INSERT INTO lms_course_sessions (id, course_slug, session_id, title) VALUES (1, ?, 2, 'Extra class')").bind(CERT).run();
  const tree = await getCourseTree(DB, CERT);
  assert.equal(tree.lessons.length, 3, "hidden and draft lessons are excluded");

  const enrolment = await DB.prepare("SELECT * FROM enrolments WHERE enrolment_id = 'E-1'").first();
  const settings = await DB.prepare("SELECT * FROM lms_courses WHERE course_slug = ?").bind(CERT).first();

  let state = await getCertificateEligibility(DB, { enrolment, settings, tree });
  assert.equal(state.eligible, false);
  assert.deepEqual(state.lessons, { done: 1, total: 3 }, "the ended live lesson counts as done");
  assert.ok(state.missing.some((item) => item.includes("All lessons done")));
  assert.ok(state.missing.some((item) => item.includes("Final project approved")));

  completeAdaLessons(DB);
  state = await getCertificateEligibility(DB, { enrolment, settings, tree });
  assert.deepEqual(state.lessons, { done: 3, total: 3 });
  assert.equal(state.checks.find((check) => check.key === "lessons").ok, true);
  assert.equal(state.eligible, false, "project is still missing");

  insertProject(DB, { status: "pending" });
  state = await getCertificateEligibility(DB, { enrolment, settings, tree });
  assert.equal(state.eligible, false, "pending project is not approved");

  DB.prepare("UPDATE project_submissions SET status = 'approved' WHERE enrolment_id = 'E-1'").run();
  state = await getCertificateEligibility(DB, { enrolment, settings, tree });
  assert.equal(state.eligible, true, "live attendance is not required");
  const attendanceCount = await DB.prepare("SELECT COUNT(*) AS n FROM webinar_attendance").first();
  assert.equal(attendanceCount.n, 0);

  // Fees required: Ada has a balance, Bola is paid in full, a no-fee enrolment passes.
  DB.prepare("UPDATE lms_courses SET require_fees = 1 WHERE course_slug = ?").bind(CERT).run();
  state = await getCertificateEligibility(DB, { enrolment, settings: await DB.prepare("SELECT * FROM lms_courses WHERE course_slug = ?").bind(CERT).first(), tree });
  assert.equal(state.eligible, false);
  assert.ok(state.missing.some((item) => item.includes("Fees paid in full")));

  completeAdaLessons(DB, 2);
  insertProject(DB, { enrolmentId: "E-2", studentId: "OCA-2", status: "approved" });
  const bola = await DB.prepare("SELECT * FROM enrolments WHERE enrolment_id = 'E-2'").first();
  state = await getCertificateEligibility(DB, { enrolment: bola, settings: await DB.prepare("SELECT * FROM lms_courses WHERE course_slug = ?").bind(CERT).first(), tree });
  assert.equal(state.eligible, true, "fees paid in full passes");

  // No fee on record counts as paid.
  DB.prepare("UPDATE enrolments SET total_fee_kobo = 0 WHERE enrolment_id = 'E-3'").run();
  DB.prepare("UPDATE lms_courses SET require_fees = 1 WHERE course_slug = ?").bind(FRONT).run();
  DB.prepare("INSERT INTO lms_progress (account_id, lesson_id) VALUES (3, 6)").run();
  const chidi = await DB.prepare("SELECT * FROM enrolments WHERE enrolment_id = 'E-3'").first();
  const frontSettings = await DB.prepare("SELECT * FROM lms_courses WHERE course_slug = ?").bind(FRONT).first();
  const frontTree = await getCourseTree(DB, FRONT);
  state = await getCertificateEligibility(DB, { enrolment: chidi, settings: frontSettings, tree: frontTree });
  assert.equal(state.eligible, true);
  assert.equal(state.checks.find((check) => check.key === "fees").ok, true);
});

test("project review roles, audit, feedback escape and resubmission work", async () => {
  const env = freshEnv();
  const DB = env.DB;
  const owner = await addStaff(DB, "STF-1", "Owner One", "owner");
  const instructor = await addStaff(DB, "STF-2", "Instructor Two", "instructor");
  const desk = await addStaff(DB, "STF-3", "Desk Three", "desk");
  const ada = await cookieFor(DB, 1);
  insertProject(DB, { status: "pending" });

  const noFeedback = await staffApiPost(env, "review-project", instructor, {
    course_slug: CERT,
    enrolment_id: "E-1",
    status: "revision_requested",
    feedback: "",
  });
  assert.equal(noFeedback.status, 400);
  assert.match((await noFeedback.json()).message, /feedback/i);

  const deskTry = await staffApiPost(env, "review-project", desk, {
    course_slug: CERT,
    enrolment_id: "E-1",
    status: "approved",
    feedback: "Looks good",
  });
  assert.equal(deskTry.status, 403);

  const wrongCourse = await staffApiPost(env, "review-project", owner, {
    course_slug: FRONT,
    enrolment_id: "E-1",
    status: "approved",
    feedback: "Wrong course",
  });
  assert.equal(wrongCourse.status, 404);

  const review = await staffApiPost(env, "review-project", instructor, {
    course_slug: CERT,
    enrolment_id: "E-1",
    status: "revision_requested",
    feedback: "<script>alert(1)</script> Fix the totals.",
  });
  assert.equal(review.status, 200);
  const reviewBody = await review.json();
  assert.equal(reviewBody.status, "revision_requested");
  let row = await DB.prepare("SELECT status, trainer_feedback, reviewed_at FROM project_submissions WHERE enrolment_id = 'E-1'").first();
  assert.equal(row.status, "revision_requested");
  assert.match(row.trainer_feedback, /Fix the totals/);
  assert.ok(row.reviewed_at);

  const auditReview = await DB.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action = 'lms-review-project'").first();
  assert.equal(auditReview.n, 1);

  const page = await fetchWorker(get(`/portal/courses/${CERT}/?tab=project`, ada), env);
  const html = await page.text();
  assert.ok(html.includes("Final project"));
  assert.ok(html.includes("Customer record sheet"));
  assert.ok(html.includes("Use formulas"));
  assert.ok(html.includes("Due date: 1 January 2020"));
  assert.ok(html.includes("Needs work"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.ok(html.includes(`action="/portal/courses/${CERT}/project"`));
  assert.ok(!/\sstyle="/.test(html), "no inline styles");
  const certHtml = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=certificate`, ada), env)).text();
  assert.ok(certHtml.includes("All lessons done"));
  assert.ok(certHtml.includes("Final project approved"));
  assert.ok(certHtml.includes("Not yet"), "rule items show the learner is not ready");

  const approved = await staffApiPost(env, "review-project", owner, {
    course_slug: CERT,
    enrolment_id: "E-1",
    status: "approved",
    feedback: "Looks good",
  });
  assert.equal(approved.status, 200);
  row = await DB.prepare("SELECT status, trainer_feedback FROM project_submissions WHERE enrolment_id = 'E-1'").first();
  assert.equal(row.status, "approved");
  assert.equal(row.trainer_feedback, "Looks good");

  const approvedPage = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=project`, ada), env)).text();
  assert.ok(approvedPage.includes("Approved"));
  assert.ok(approvedPage.includes("Looks good"));
  assert.ok(approvedPage.includes("Update project"));

  // Resubmitting resets an approved project to pending with one row.
  const resubmit = await fetchWorker(
    post("/api/portal/submit-project", {
      cookie: ada,
      body: JSON.stringify({
        enrolment_id: "E-1",
        project_title: "Updated project",
        project_url: "https://example.com/updated",
        notes: "Fresh link",
      }),
    }),
    env,
  );
  assert.equal(resubmit.status, 200, JSON.stringify(await resubmit.clone().json()));
  const after = await DB.prepare("SELECT project_title, status FROM project_submissions WHERE enrolment_id = 'E-1'").all();
  assert.equal(after.results.length, 1);
  assert.equal(after.results[0].project_title, "Updated project");
  assert.equal(after.results[0].status, "pending");

  // Staff preview renders the project and rule without a learner submit link.
  const preview = await fetchWorker(get(`/staff/preview/${CERT}/?tab=project`, owner), env);
  assert.equal(preview.status, 200);
  const previewHtml = await preview.text();
  assert.ok(previewHtml.includes("Final project"));
  assert.ok(previewHtml.includes("Customer record sheet"));
  const previewCert = await (await fetchWorker(get(`/staff/preview/${CERT}/?tab=certificate`, owner), env)).text();
  assert.ok(previewCert.includes("Readiness is checked on each learner's account."));
  assert.ok(!previewHtml.includes(`/portal/?course=${CERT}`));

  // A hidden project says so quietly.
  DB.prepare("UPDATE lms_courses SET project_published = 0 WHERE course_slug = ?").bind(CERT).run();
  const hiddenPage = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=project`, ada), env)).text();
  assert.ok(hiddenPage.includes("No final project is posted for this course yet."));
  assert.ok(!hiddenPage.includes("Customer record sheet"));
});

test("certificate issue is role-gated, rule-gated, idempotent and verifies", async () => {
  const env = freshEnv();
  const DB = env.DB;
  const owner = await addStaff(DB, "STF-1", "Owner One", "owner");
  const instructor = await addStaff(DB, "STF-2", "Instructor Two", "instructor");
  const desk = await addStaff(DB, "STF-3", "Desk Three", "desk");
  const ada = await cookieFor(DB, 1);
  completeAdaLessons(DB);
  insertProject(DB, { status: "approved" });

  const instructorTry = await staffApiPost(env, "issue-certificate", instructor, {
    course_slug: CERT,
    enrolment_id: "E-1",
  });
  assert.equal(instructorTry.status, 403);

  const crossCourse = await staffApiPost(env, "issue-certificate", desk, {
    course_slug: FRONT,
    enrolment_id: "E-1",
  });
  assert.equal(crossCourse.status, 404);

  const issued = await staffApiPost(env, "issue-certificate", desk, {
    course_slug: CERT,
    enrolment_id: "E-1",
  });
  assert.equal(issued.status, 200, JSON.stringify(await issued.clone().json()));
  const issuedBody = await issued.json();
  assert.equal(issuedBody.certificate.code, "E-1");
  assert.equal(issuedBody.certificate.course, "Certificate in Computer Application");
  assert.equal(issuedBody.already, false);

  const enrolment = await DB.prepare("SELECT status, completed_at FROM enrolments WHERE enrolment_id = 'E-1'").first();
  assert.equal(enrolment.status, "completed");
  assert.ok(enrolment.completed_at);
  const student = await DB.prepare("SELECT status FROM students WHERE student_id = 'OCA-1'").first();
  assert.equal(student.status, "completed");
  const certRow = await DB.prepare("SELECT code, name, course, enrolment_id, revoked FROM certificates WHERE code = 'E-1'").first();
  assert.equal(certRow.name, "Ada");
  assert.equal(certRow.enrolment_id, "E-1");
  assert.equal(certRow.revoked, 0);

  const audit = await DB.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE action = 'lms-issue-certificate'").first();
  assert.equal(audit.n, 1);

  const again = await staffApiPost(env, "issue-certificate", owner, {
    course_slug: CERT,
    enrolment_id: "E-1",
  });
  assert.equal(again.status, 200);
  const againBody = await again.json();
  assert.equal(againBody.already, true);
  assert.equal(againBody.certificate.code, "E-1");
  const certCount = await DB.prepare("SELECT COUNT(*) AS n FROM certificates WHERE enrolment_id = 'E-1'").first();
  assert.equal(certCount.n, 1);

  const verify = await fetchWorker(
    post("/api/verify", { body: JSON.stringify({ code: "E-1" }) }),
    env,
  );
  assert.equal(verify.status, 200);
  const verifyBody = await verify.json();
  assert.equal(verifyBody.ok, true);
  assert.equal(verifyBody.name, "Ada");
  assert.equal(verifyBody.course, "Certificate in Computer Application");

  // Not eligible learner: clear missing list and no certificate row.
  const notReady = await staffApiPost(env, "issue-certificate", desk, {
    course_slug: CERT,
    enrolment_id: "E-2",
  });
  assert.equal(notReady.status, 400);
  const notReadyBody = await notReady.json();
  assert.match(notReadyBody.message, /Not ready/);
  assert.ok(Array.isArray(notReadyBody.missing));
  assert.ok(notReadyBody.missing.length > 0);
  const none = await DB.prepare("SELECT COUNT(*) AS n FROM certificates WHERE enrolment_id = 'E-2'").first();
  assert.equal(none.n, 0);

  // Learner page shows the issued code and link; no submit button any more.
  const html = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=certificate`, ada), env)).text();
  assert.ok(html.includes("Certificate code: <strong>E-1</strong>"));
  assert.ok(html.includes("/verify/?code=E-1"));
  const projectHtml = await (await fetchWorker(get(`/portal/courses/${CERT}/?tab=project`, ada), env)).text();
  assert.ok(projectHtml.includes("This course is not active, so the project form is closed."));

  // Report carries readiness and project rows.
  const reportRes = await staffApiGet(env, "report", owner, `&course=${CERT}`);
  assert.equal(reportRes.status, 200);
  const { report } = await reportRes.json();
  const adaRow = report.certificate_readiness.find((row) => row.enrolment_id === "E-1");
  const bolaRow = report.certificate_readiness.find((row) => row.enrolment_id === "E-2");
  assert.equal(adaRow.eligible, true);
  assert.equal(adaRow.certificate_code, "E-1");
  assert.equal(bolaRow.eligible, false);
  assert.ok(bolaRow.missing.length > 0);
  assert.equal(report.rule.require_project, true);
  assert.equal(report.project.title, "Customer record sheet");
  assert.equal(report.projects.length, 1);
  assert.equal(report.projects[0].enrolment_id, "E-1");
  assert.equal(report.projects[0].status, "approved");

  // A withdrawn course cannot be issued and leaves the active report list.
  DB.prepare("UPDATE enrolments SET status = 'withdrawn' WHERE enrolment_id = 'E-2'").run();
  const withdrawn = await staffApiPost(env, "issue-certificate", desk, {
    course_slug: CERT,
    enrolment_id: "E-2",
  });
  assert.equal(withdrawn.status, 400);
  assert.match((await withdrawn.json()).message, /withdrawn/i);
  const afterWithdraw = await (await staffApiGet(env, "report", owner, `&course=${CERT}`)).json();
  assert.equal(afterWithdraw.report.certificate_readiness.some((row) => row.enrolment_id === "E-2"), false);
});

test("legacy admin Graduate is gated by the LMS rule and legacy courses still graduate", async () => {
  const env = freshEnv();
  const DB = env.DB;
  const token = await createAdminSession(DB);
  const chidi = await cookieFor(DB, 3);

  const blocked = await adminPostAction(env, token, "graduate", {
    student_id: "OCA-3",
    enrolment_id: "E-3",
  });
  assert.equal(blocked.status, 400);
  assert.match(blocked.body.message, /Not ready for a certificate/);
  assert.ok(blocked.body.missing.some((item) => item.includes("All lessons done")));
  let enrolment = await DB.prepare("SELECT status FROM enrolments WHERE enrolment_id = 'E-3'").first();
  assert.equal(enrolment.status, "active");
  let certCount = await DB.prepare("SELECT COUNT(*) AS n FROM certificates WHERE enrolment_id = 'E-3'").first();
  assert.equal(certCount.n, 0);

  // Complete the lesson: the gate opens and the same code is reused on repeat.
  DB.prepare("INSERT INTO lms_progress (account_id, lesson_id) VALUES (3, 6)").run();
  const ok = await adminPostAction(env, token, "graduate", {
    student_id: "OCA-3",
    enrolment_id: "E-3",
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.certificate.code, "E-3");
  enrolment = await DB.prepare("SELECT status FROM enrolments WHERE enrolment_id = 'E-3'").first();
  assert.equal(enrolment.status, "completed");

  // Existing certificate still returns after the rule changes.
  DB.prepare("UPDATE lms_courses SET require_project = 1 WHERE course_slug = ?").bind(FRONT).run();
  const again = await adminPostAction(env, token, "graduate", {
    student_id: "OCA-3",
    enrolment_id: "E-3",
  });
  assert.equal(again.status, 200, JSON.stringify(again.body));
  assert.equal(again.body.certificate.code, "E-3");

  // The learner page for Chidi now shows the certificate code.
  const page = await (await fetchWorker(get(`/portal/courses/${FRONT}/?tab=certificate`, chidi), env)).text();
  assert.ok(page.includes("Certificate code: <strong>E-3</strong>"));

  // A legacy course with no LMS course row keeps the old Graduate flow.
  DB.prepare("INSERT INTO accounts (id, email, name, password_hash, status) VALUES (4, 'dayo@example.com', 'Dayo', 'h', 'active')").run();
  DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-4', 'Dayo', '08012345681', 'dayo@example.com', 4)").run();
  DB.prepare("INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-4', 'OCA-4', 'digital-marketing', 'Digital Marketing', 1000000, 'active')").run();
  const legacy = await adminPostAction(env, token, "graduate", {
    student_id: "OCA-4",
    enrolment_id: "E-4",
  });
  assert.equal(legacy.status, 200, JSON.stringify(legacy.body));
  assert.equal(legacy.body.certificate.code, "E-4");
  certCount = await DB.prepare("SELECT COUNT(*) AS n FROM certificates WHERE enrolment_id = 'E-4'").first();
  assert.equal(certCount.n, 1);
});

test("a course with no rule ticked shows a quiet certificate message", async () => {
  const env = freshEnv();
  const DB = env.DB;
  const owner = await addStaff(DB, "STF-1", "Owner One", "owner");
  const ada = await cookieFor(DB, 1);
  DB.prepare("UPDATE lms_courses SET require_lessons = 0, require_project = 0, require_fees = 0, require_exam = 0 WHERE course_slug = ?").bind(CERT).run();
  const page = await fetchWorker(get(`/portal/courses/${CERT}/?tab=certificate`, ada), env);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes("No certificate requirements are set for this course yet."));
  const preview = await fetchWorker(get(`/staff/preview/${CERT}/?tab=certificate`, owner), env);
  assert.equal(preview.status, 200);
  assert.ok((await preview.text()).includes("No certificate requirements are set for this course yet."));
});
