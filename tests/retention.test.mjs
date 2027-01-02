import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { onRequestGet, onRequestPost } from "../functions/api/staff/lms.js";
import { onRequestGet as fileGet } from "../functions/api/portal/files.js";
import { createAccountSession } from "../functions/lib/accounts.js";
import { createAdminSession, ADMIN_COOKIE_NAME, COOKIE_NAME } from "../functions/lib/auth.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
const ORIGIN = "https://ict.ocatech.workers.dev";
const COURSE = "certificate-in-computer-application";
const OTHER_COURSE = "frontend-development";

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  DB.prepare("INSERT INTO accounts (id, email, name, password_hash) VALUES (1, 'ada@example.com', 'Ada', 'hash')").run();
  DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-1', 'Ada Learner', '08012345678', 'ada@example.com', 1)").run();
  return { DB, BUCKET: null };
}

async function addStaff(DB, id, role) {
  DB.prepare("INSERT INTO staff (staff_id, name, email, role, active) VALUES (?, ?, ?, ?, 1)")
    .bind(id, `Staff ${id}`, `${id.toLowerCase()}@ocatech.com.ng`, role)
    .run();
  const token = await createAdminSession(DB, { role, staffId: id, actor: `Staff ${id} (${role})` });
  return `${ADMIN_COOKIE_NAME}=${token}`;
}

function getRequest(action, cookie) {
  return new Request(`${ORIGIN}/api/staff/lms?action=${action}`, {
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

async function apiGet(env, action, cookie) {
  return onRequestGet({ request: getRequest(action, cookie), env });
}

async function apiPost(env, action, cookie, body) {
  return onRequestPost({ request: postRequest(action, cookie, body), env });
}

async function addEnrolment(DB, { id, studentId = "OCA-1", course = COURSE, status = "completed", completed = "-7 months" }) {
  await DB.prepare(
    `INSERT INTO enrolments
     (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status, completed_at)
     VALUES (?, ?, ?, ?, 1000000, ?, datetime('now', ?))`,
  ).bind(id, studentId, course, course === COURSE ? "Certificate in Computer Application" : "Frontend Development", status, completed).run();
}

async function addSubmissionFile(DB, enrolmentId, key) {
  await DB.prepare(
    `INSERT INTO storage_objects
     (object_key, purpose, uploader_type, uploader_id, original_name, content_type, size_bytes, student_id, course_slug, linked_type, linked_id)
     VALUES (?, 'submissions', 'student', 'OCA-1', 'assignment.pdf', 'application/pdf', 100, 'OCA-1', ?, 'project_submission', ?)`,
  ).bind(key, COURSE, enrolmentId).run();
  await DB.prepare(
    `INSERT INTO project_submissions
     (student_id, enrolment_id, project_title, project_url, notes, status)
     VALUES ('OCA-1', ?, 'Final project', ?, 'Keep this feedback', 'approved')`,
  ).bind(enrolmentId, `/api/portal/files/${encodeURIComponent(key)}`).run();
}

test("retention review is owner-only and lists only completed enrolments due after six months", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "owner");
  const instructor = await addStaff(env.DB, "STF-2", "instructor");
  for (const [id, name, phone] of [
    ["OCA-2", "Active Learner", "08012345679"],
    ["OCA-3", "Recent Learner", "08012345670"],
    ["OCA-4", "Withdrawn Learner", "08012345671"],
  ]) {
    await env.DB.prepare("INSERT INTO students (student_id, name, phone) VALUES (?, ?, ?)").bind(id, name, phone).run();
  }
  await addEnrolment(env.DB, { id: "E-OLD" });
  await addEnrolment(env.DB, { id: "E-ACTIVE", studentId: "OCA-2", course: OTHER_COURSE, status: "active", completed: "-8 months" });
  await addEnrolment(env.DB, { id: "E-RECENT", studentId: "OCA-3", course: OTHER_COURSE, completed: "-2 months" });
  await addEnrolment(env.DB, { id: "E-WITHDRAWN", studentId: "OCA-4", course: OTHER_COURSE, status: "withdrawn", completed: "-8 months" });
  await env.DB.prepare(
    "INSERT INTO topic_progress (student_id, enrolment_id, topic_index) VALUES ('OCA-1', 'E-OLD', 1)",
  ).run();

  const response = await apiGet(env, "retention", owner);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.candidates.map((row) => row.enrolment_id), ["E-OLD"]);
  assert.equal(data.candidates[0].topic_progress_count, 1);
  assert.equal((await apiGet(env, "retention", instructor)).status, 403);
});

test("owner hold blocks cleanup until cleared and keeps a release record", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "owner");
  await addEnrolment(env.DB, { id: "E-OLD" });
  await env.DB.prepare(
    "INSERT INTO topic_progress (student_id, enrolment_id, topic_index) VALUES ('OCA-1', 'E-OLD', 1)",
  ).run();

  const held = await apiPost(env, "retention-hold", owner, {
    enrolment_id: "E-OLD", hold: true, reason: "Project appeal",
  });
  assert.equal(held.status, 200);
  const denied = await apiPost(env, "retention-cleanup", owner, { enrolment_id: "E-OLD" });
  assert.equal(denied.status, 409);

  const released = await apiPost(env, "retention-hold", owner, { enrolment_id: "E-OLD", hold: false });
  assert.equal(released.status, 200);
  const history = await env.DB.prepare(
    "SELECT reason, released_by, released_at FROM retention_holds WHERE enrolment_id = 'E-OLD'",
  ).first();
  assert.equal(history.reason, "Project appeal");
  assert.ok(history.released_by);
  assert.ok(history.released_at);

  const desk = await addStaff(env.DB, "STF-3", "desk");
  const forbidden = await apiPost(env, "retention-cleanup", desk, { enrolment_id: "E-OLD" });
  assert.equal(forbidden.status, 403);
  const cleaned = await apiPost(env, "retention-cleanup", owner, { enrolment_id: "E-OLD" });
  assert.equal(cleaned.status, 200);
  assert.equal((await cleaned.json()).topic_ticks_deleted, 1);
});

test("approved cleanup removes assignment file and progress ticks but preserves shared materials and notes", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "owner");
  await addEnrolment(env.DB, { id: "E-OLD" });
  const key = "submissions/OCA-1/assignment.pdf";
  await addSubmissionFile(env.DB, "E-OLD", key);
  await env.DB.prepare(
    "INSERT INTO topic_progress (student_id, enrolment_id, topic_index) VALUES ('OCA-1', 'E-OLD', 1)",
  ).run();
  const moduleId = (await env.DB.prepare(
    "INSERT INTO lms_modules (course_slug, title) VALUES (?, 'Course progress')",
  ).bind(COURSE).run()).meta.last_row_id;
  const lessonId = (await env.DB.prepare(
    "INSERT INTO lms_lessons (module_id, title) VALUES (?, 'Lesson')",
  ).bind(moduleId).run()).meta.last_row_id;
  await env.DB.prepare("INSERT INTO lms_progress (account_id, lesson_id) VALUES (1, ?)").bind(lessonId).run();
  await env.DB.prepare("INSERT INTO lms_activity (account_id, lesson_id, seconds_spent) VALUES (1, ?, 120)").bind(lessonId).run();
  await env.DB.prepare("INSERT INTO lms_notes (account_id, lesson_id, note) VALUES (1, ?, 'Keep my note')").bind(lessonId).run();
  await env.DB.prepare(
    `INSERT INTO storage_objects
     (object_key, purpose, uploader_type, uploader_id, original_name, content_type, size_bytes, course_slug)
     VALUES ('lms/${COURSE}/lesson.pdf', 'lms', 'admin', 'STF-1', 'Lesson.pdf', 'application/pdf', 100, ?)`,
  ).bind(COURSE).run();

  const deleted = [];
  env.BUCKET = { async delete(objectKey) { deleted.push(objectKey); } };
  const response = await apiPost(env, "retention-cleanup", owner, { enrolment_id: "E-OLD" });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.deleted_files, 1);
  assert.equal(result.topic_ticks_deleted, 1);
  assert.equal(result.lms_ticks_deleted, 1);
  assert.deepEqual(deleted, [key]);

  const submission = await env.DB.prepare(
    "SELECT project_url, notes, status FROM project_submissions WHERE enrolment_id = 'E-OLD'",
  ).first();
  assert.equal(submission.project_url, "");
  assert.equal(submission.notes, "Keep this feedback");
  assert.equal(submission.status, "approved");
  assert.equal(await env.DB.prepare("SELECT 1 FROM storage_objects WHERE object_key = ?").bind(key).first(), null);
  assert.equal(await env.DB.prepare("SELECT 1 FROM storage_objects WHERE object_key = ?").bind(`lms/${COURSE}/lesson.pdf`).first() !== null, true);
  assert.equal(await env.DB.prepare("SELECT 1 FROM topic_progress WHERE enrolment_id = 'E-OLD'").first(), null);
  assert.equal(await env.DB.prepare("SELECT 1 FROM lms_progress WHERE account_id = 1 AND lesson_id = ?").bind(lessonId).first(), null);
  assert.ok(await env.DB.prepare("SELECT 1 FROM lms_activity WHERE account_id = 1 AND lesson_id = ?").bind(lessonId).first());
  assert.ok(await env.DB.prepare("SELECT 1 FROM lms_notes WHERE account_id = 1 AND lesson_id = ?").bind(lessonId).first());
  const refreshed = await (await apiGet(env, "retention", owner)).json();
  assert.equal(refreshed.candidates.length, 0);
});

test("cleaning an old enrolment preserves unlinked uploads from the same course", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "owner");
  await addEnrolment(env.DB, { id: "E-OLD" });
  const unlinkedKey = "submissions/OCA-1/unlinked.pdf";
  await env.DB.prepare(
    `INSERT INTO storage_objects
     (object_key, purpose, uploader_type, uploader_id, original_name, content_type, size_bytes, student_id, course_slug)
     VALUES (?, 'submissions', 'student', 'OCA-1', 'unlinked.pdf', 'application/pdf', 100, 'OCA-1', ?)`,
  ).bind(unlinkedKey, COURSE).run();
  await env.DB.prepare(
    "INSERT INTO topic_progress (student_id, enrolment_id, topic_index) VALUES ('OCA-1', 'E-OLD', 1)",
  ).run();

  const preview = await (await apiGet(env, "retention", owner)).json();
  assert.equal(preview.candidates[0].assignment_file_count, 0);
  assert.equal(preview.candidates[0].lms_progress_count, 0);

  const deleted = [];
  env.BUCKET = { async delete(key) { deleted.push(key); } };
  const result = await (await apiPost(env, "retention-cleanup", owner, { enrolment_id: "E-OLD" })).json();
  assert.equal(result.deleted_files, 0);
  assert.equal(result.topic_ticks_deleted, 1);
  assert.equal(result.lms_ticks_deleted, 0);
  assert.deepEqual(deleted, []);
  assert.equal(await env.DB.prepare(
    "SELECT status FROM storage_objects WHERE object_key = ?",
  ).bind(unlinkedKey).first().then((row) => row.status), "active");
});

test("failed R2 cleanup leaves progress for retry; legacy submitted files are also discoverable", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "owner");
  await addEnrolment(env.DB, { id: "E-OLD" });
  const key = "submissions/OCA-1/legacy.pdf";
  await env.DB.prepare(
    `INSERT INTO project_submissions
     (student_id, enrolment_id, project_title, project_url, status)
     VALUES ('OCA-1', 'E-OLD', 'Legacy work', ?, 'pending')`,
  ).bind(`/api/portal/files/${encodeURIComponent(key)}`).run();
  await env.DB.prepare(
    "INSERT INTO topic_progress (student_id, enrolment_id, topic_index) VALUES ('OCA-1', 'E-OLD', 1)",
  ).run();
  const preview = await (await apiGet(env, "retention", owner)).json();
  assert.equal(preview.candidates[0].assignment_file_count, 1);

  let failDelete = true;
  env.BUCKET = {
    async delete(objectKey) {
      if (failDelete) throw new Error("temporary R2 failure");
      assert.equal(objectKey, key);
    },
  };
  const failed = await (await apiPost(env, "retention-cleanup", owner, { enrolment_id: "E-OLD" })).json();
  assert.match(failed.message, /could not be fully removed/);
  assert.equal(await env.DB.prepare("SELECT 1 FROM topic_progress WHERE enrolment_id = 'E-OLD'").first() !== null, true);
  const pending = await env.DB.prepare(
    "SELECT status, original_name FROM storage_objects WHERE object_key = ?",
  ).bind(key).first();
  assert.equal(pending.status, "delete_pending");
  assert.equal(pending.original_name, "Legacy assignment file");
  const project = await env.DB.prepare(
    "SELECT project_url FROM project_submissions WHERE enrolment_id = 'E-OLD'",
  ).first();
  assert.equal(project.project_url, "");
  const accountToken = await createAccountSession(env.DB, 1);
  const learnerDownload = await fileGet({
    request: new Request(`${ORIGIN}/api/portal/files/${encodeURIComponent(key)}`, {
      headers: { Cookie: `${COOKIE_NAME}=${accountToken}` },
    }),
    env,
  });
  assert.equal(learnerDownload.status, 404);
  const stillDue = await (await apiGet(env, "retention", owner)).json();
  assert.equal(stillDue.candidates[0].assignment_file_count, 1);

  failDelete = false;
  const retried = await (await apiPost(env, "retention-cleanup", owner, { enrolment_id: "E-OLD" })).json();
  assert.equal(retried.deleted_files, 1);
  assert.equal(retried.topic_ticks_deleted, 1);
  assert.equal(await env.DB.prepare("SELECT 1 FROM project_submissions WHERE enrolment_id = 'E-OLD' AND project_url != ''").first(), null);
});
