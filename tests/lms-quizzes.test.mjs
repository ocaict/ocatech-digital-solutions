// Phase 3.7: quizzes and exams. Staff builder, question editor, learner
// attempts without JS, server grading, timer, exam limits, extra attempts,
// reset, certificate rule and course report pass rate.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import worker from "../functions/worker.js";
import { onRequestGet as lmsGet, onRequestPost as lmsPost } from "../functions/api/staff/lms.js";
import { createAdminSession, ADMIN_COOKIE_NAME } from "../functions/lib/auth.js";
import { createAccountSession } from "../functions/lib/accounts.js";
import { getCertificateEligibility } from "../functions/lib/lms-certificates.js";
import { getCourseTree } from "../functions/lib/lms.js";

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
  DB.prepare("INSERT INTO accounts (id, email, name, password_hash, status) VALUES (3, 'chidi@example.com', 'Chidi', 'h', 'disabled')").run();
  DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-1', 'Ada', '08012345678', 'ada@example.com', 1)").run();
  DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-2', 'Bola', '08012345679', 'bola@example.com', 2)").run();
  DB.prepare("INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-1', 'OCA-1', ?, 'Certificate in Computer Application', 3000000, 'active')").bind(CERT).run();
  DB.prepare("INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-2', 'OCA-2', ?, 'Frontend Development', 1000000, 'active')").bind(FRONT).run();
  DB.prepare("INSERT INTO lms_groups (id, course_slug, name) VALUES (1, ?, 'Morning group')").bind(CERT).run();
  DB.prepare("UPDATE enrolments SET group_id = 1 WHERE enrolment_id = 'E-1'").run();
  DB.prepare("INSERT INTO lms_courses (course_slug, delivery, sequential, published) VALUES (?, 'self_paced', 0, 1)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_courses (course_slug, delivery, sequential, published) VALUES (?, 'self_paced', 0, 0)").bind(FRONT).run();
  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (1, ?, 'Week 1', 1, 1)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (2, ?, 'Week 2', 2, 1)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (3, ?, 'Hidden module', 3, 0)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_lessons (id, module_id, title, kind, position, published) VALUES (1, 1, 'First lesson', 'text', 1, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (id, module_id, title, kind, position, published) VALUES (2, 1, 'Second lesson', 'text', 2, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (id, module_id, title, kind, position, published) VALUES (3, 2, 'Third lesson', 'text', 1, 1)").run();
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

async function fetchWorker(request, env) {
  return worker.fetch(request, env, { waitUntil() {} });
}

function get(pathname, cookie = "") {
  return new Request(`${ORIGIN}${pathname}`, { headers: cookie ? { Cookie: cookie } : {} });
}

function formPost(pathname, cookie, fields) {
  return new Request(`${ORIGIN}${pathname}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Origin: ORIGIN,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: new URLSearchParams(fields).toString(),
  });
}

function locationPath(res) {
  const raw = res.headers.get("Location") || "";
  const url = new URL(raw, ORIGIN);
  return `${url.pathname}${url.search}`;
}

async function createQuizViaApi(env, staffCookie, { title, kind = "quiz", pass_percent = 60, max_attempts = 1, time_limit_minutes = "", shuffle_questions = false, show_result = "score", published = true, module_id = "", questions = [] }) {
  const created = await staffApiPost(env, "save-quiz", staffCookie, {
    course_slug: CERT,
    title,
    kind,
    pass_percent,
    max_attempts,
    time_limit_minutes,
    shuffle_questions,
    show_result,
    module_id,
    published: false,
  });
  const createdBody = await created.json();
  assert.equal(created.status, 200, JSON.stringify(createdBody));
  const id = Number(createdBody.quiz.id);
  const questionIds = [];
  for (const question of questions) {
    const saved = await staffApiPost(env, "save-question", staffCookie, { assessment_id: id, ...question });
    const savedBody = await saved.json();
    assert.equal(saved.status, 200, JSON.stringify(savedBody));
    questionIds.push(Number(savedBody.question.id));
  }
  if (published) {
    const pub = await staffApiPost(env, "save-quiz", staffCookie, { id, published: true });
    assert.equal(pub.status, 200, JSON.stringify(await pub.clone().json()));
  }
  return { id, questionIds };
}

const TWO_QUESTIONS = [
  { kind: "single", prompt: "Which key opens the Start menu?", options: ["Tab", "Windows key", "Shift", "Esc"], correct: 1, points: 1 },
  { kind: "truefalse", prompt: "A folder can hold files.", correct: 0, points: 1 },
];

test("staff build a quiz, edit questions, publish, reorder and preview; desk staff cannot build", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  const desk = await addStaff(env.DB, "STF-D", "Desk One", "desk");

  const denied = await staffApiPost(env, "save-quiz", desk, { course_slug: CERT, title: "Desk quiz" });
  assert.equal(denied.status, 403);

  const draft = await staffApiPost(env, "save-quiz", owner, {
    course_slug: CERT,
    title: "Starter quiz",
    kind: "quiz",
    pass_percent: 60,
    max_attempts: 2,
    position: 1,
    show_result: "score_and_answers",
    published: false,
  });
  const draftBody = await draft.json();
  assert.equal(draft.status, 200, JSON.stringify(draftBody));
  const quizId = Number(draftBody.quiz.id);

  const publishEmpty = await staffApiPost(env, "save-quiz", owner, { id: quizId, published: true });
  assert.equal(publishEmpty.status, 400);
  assert.match((await publishEmpty.json()).message, /at least one question/i);

  const badQuestion = await staffApiPost(env, "save-question", owner, {
    assessment_id: quizId,
    kind: "single",
    prompt: "Too few options",
    options: ["Only one"],
    correct: 0,
  });
  assert.equal(badQuestion.status, 400);

  const badTrueFalse = await staffApiPost(env, "save-question", owner, {
    assessment_id: quizId,
    kind: "truefalse",
    prompt: "Bad answer index",
    correct: 2,
  });
  assert.equal(badTrueFalse.status, 400);

  const q1 = await staffApiPost(env, "save-question", owner, { assessment_id: quizId, ...TWO_QUESTIONS[0] });
  assert.equal(q1.status, 200, JSON.stringify(await q1.clone().json()));
  const q2 = await staffApiPost(env, "save-question", owner, { assessment_id: quizId, ...TWO_QUESTIONS[1] });
  assert.equal(q2.status, 200, JSON.stringify(await q2.clone().json()));
  const q2Id = Number((await q2.json()).question.id);

  const detail = await (await staffApiGet(env, "quiz", owner, `&id=${quizId}`)).json();
  assert.equal(detail.questions.length, 2);
  assert.deepEqual(detail.questions[0].options, ["Tab", "Windows key", "Shift", "Esc"]);
  assert.equal(detail.questions[0].correct, 1);
  assert.deepEqual(detail.questions[1].options, ["True", "False"]);
  assert.equal(detail.questions[1].correct, 0);

  const published = await staffApiPost(env, "save-quiz", owner, { id: quizId, published: true });
  assert.equal(published.status, 200);
  assert.equal((await published.json()).quiz.published, true);

  const list = await (await staffApiGet(env, "quizzes", owner, `&course=${CERT}`)).json();
  assert.equal(list.assessments.length, 1);
  assert.equal(list.assessments[0].question_count, 2);
  assert.equal(list.assessments[0].published, true);

  // Reorder two quizzes.
  const second = await staffApiPost(env, "save-quiz", owner, {
    course_slug: CERT,
    title: "Second quiz",
    kind: "quiz",
    position: 2,
    published: false,
  });
  const secondId = Number((await second.json()).quiz.id);
  await staffApiPost(env, "save-question", owner, { assessment_id: secondId, ...TWO_QUESTIONS[0] });
  const moved = await staffApiPost(env, "move-quiz", owner, { id: secondId, direction: "up" });
  assert.equal(moved.status, 200);
  const reordered = await (await staffApiGet(env, "quizzes", owner, `&course=${CERT}`)).json();
  assert.equal(reordered.assessments[0].id, secondId);
  assert.equal(reordered.assessments[1].id, quizId);

  const moveQuestion = await staffApiPost(env, "move-question", owner, { id: q2Id, direction: "up" });
  assert.equal(moveQuestion.status, 200);
  const afterMove = await (await staffApiGet(env, "quiz", owner, `&id=${quizId}`)).json();
  assert.equal(afterMove.questions[0].id, q2Id);

  // Preview as learner needs a staff session and never sends the answer key.
  const preview = await fetchWorker(get(`/staff/preview/${CERT}/quizzes/${quizId}/`, owner), env);
  assert.equal(preview.status, 200);
  const previewHtml = await preview.text();
  assert.ok(previewHtml.includes("Starter quiz"));
  assert.ok(previewHtml.includes("Preview"));
  assert.ok(!previewHtml.includes("correct_json"));
  assert.ok(!previewHtml.includes("Correct answer:"));

  const deleteQ = await staffApiPost(env, "delete-question", owner, { id: q2Id });
  assert.equal(deleteQ.status, 200);
  const afterDelete = await (await staffApiGet(env, "quiz", owner, `&id=${quizId}`)).json();
  assert.equal(afterDelete.questions.length, 1);

  const deleteQuiz = await staffApiPost(env, "delete-quiz", owner, { id: secondId });
  assert.equal(deleteQuiz.status, 200);
  const afterQuizDelete = await (await staffApiGet(env, "quizzes", owner, `&course=${CERT}`)).json();
  assert.equal(afterQuizDelete.assessments.length, 1);

  const auditRows = env.DB.raw.prepare("SELECT action FROM admin_audit WHERE action LIKE 'lms-%quiz%' OR action LIKE 'lms-%question%'").all();
  assert.ok(auditRows.some((row) => row.action === "lms-save-quiz"));
  assert.ok(auditRows.some((row) => row.action === "lms-save-question"));
});

test("a learner takes a quiz with plain form posts, sees answers only when allowed and no key is sent early", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  const cookieA = await cookieFor(env.DB, 1);
  const cookieB = await cookieFor(env.DB, 2);

  const quiz = await createQuizViaApi(env, owner, {
    title: "Starter quiz",
    show_result: "score_and_answers",
    questions: TWO_QUESTIONS,
  });
  const quizUrl = `/portal/courses/${CERT}/quizzes/${quiz.id}/`;

  const signedOut = await fetchWorker(get(quizUrl), env);
  assert.equal(signedOut.status, 302);
  assert.match(signedOut.headers.get("Location"), /\/portal\/login\/\?next=/);

  const other = await fetchWorker(get(quizUrl, cookieB), env);
  assert.equal(other.status, 403);
  assert.match(await other.text(), /Not enrolled/);

  const draft = await createQuizViaApi(env, owner, {
    title: "Draft quiz",
    published: false,
    questions: TWO_QUESTIONS,
  });
  const draftPage = await fetchWorker(get(`/portal/courses/${CERT}/quizzes/${draft.id}/`, cookieA), env);
  assert.equal(draftPage.status, 404);
  assert.match(await draftPage.text(), /Quiz not found/);

  const landing = await fetchWorker(get(quizUrl, cookieA), env);
  assert.equal(landing.status, 200);
  const landingHtml = await landing.text();
  assert.ok(landingHtml.includes("Starter quiz"));
  assert.ok(landingHtml.includes("Start quiz"));
  assert.ok(landingHtml.includes("Quizzes and exams"));
  assert.ok(!landingHtml.includes("correct_json"));
  assert.ok(!landingHtml.includes("Correct answer:"));

  const start = await fetchWorker(formPost(quizUrl, cookieA, { action: "start" }), env);
  assert.equal(start.status, 303);
  const attemptUrl = locationPath(start);
  assert.match(attemptUrl, /\/attempt\/\d+\/$/);

  const page1 = await fetchWorker(get(attemptUrl, cookieA), env);
  assert.equal(page1.status, 200);
  const page1Html = await page1.text();
  assert.ok(page1Html.includes("Question 1 of 2"));
  assert.ok(page1Html.includes("Which key opens the Start menu?"));
  assert.ok(page1Html.includes("Question 2") === false);
  assert.ok(!page1Html.includes("correct_json"));
  assert.ok(!page1Html.includes("Correct answer:"));

  const next = await fetchWorker(formPost(attemptUrl, cookieA, {
    question_id: String(quiz.questionIds[0]),
    index: "0",
    choice: "1",
    go: "next",
  }), env);
  assert.equal(next.status, 303);
  assert.equal(locationPath(next), `${attemptUrl}?q=1`);

  const page2 = await fetchWorker(get(`${attemptUrl}?q=1`, cookieA), env);
  assert.equal(page2.status, 200);
  const page2Html = await page2.text();
  assert.ok(page2Html.includes("Question 2 of 2"));
  assert.ok(page2Html.includes("A folder can hold files."));

  const submit = await fetchWorker(formPost(attemptUrl, cookieA, {
    question_id: String(quiz.questionIds[1]),
    index: "1",
    choice: "0",
    go: "submit",
  }), env);
  assert.equal(submit.status, 303);
  assert.equal(locationPath(submit), attemptUrl);

  const result = await fetchWorker(get(attemptUrl, cookieA), env);
  assert.equal(result.status, 200);
  const resultHtml = await result.text();
  assert.ok(resultHtml.includes("100%"));
  assert.ok(resultHtml.includes("2 of 2 points"));
  assert.ok(resultHtml.includes("Correct answer:"));
  assert.ok(resultHtml.includes("Retake quiz"));
  assert.ok(resultHtml.includes("Practice quiz. This does not block your certificate."));

  const accountQuizzes = await fetchWorker(get("/portal/quizzes/", cookieA), env);
  assert.equal(accountQuizzes.status, 200);
  const accountHtml = await accountQuizzes.text();
  assert.ok(accountHtml.includes("Quizzes and exams"));
  assert.ok(accountHtml.includes("Starter quiz"));
  assert.ok(accountHtml.includes("Best score: 100%"));
});

test("module lock, timer expiry, saved answer grading and score-only results work on the server", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner One", "owner");
  const cookieA = await cookieFor(env.DB, 1);
  env.DB.prepare("UPDATE lms_courses SET sequential = 1 WHERE course_slug = ?").bind(CERT).run();

  const quiz = await createQuizViaApi(env, owner, {
    title: "Timed module quiz",
    module_id: 1,
    time_limit_minutes: 1,
    show_result: "score",
    shuffle_questions: true,
    questions: TWO_QUESTIONS,
  });
  const quizUrl = `/portal/courses/${CERT}/quizzes/${quiz.id}/`;

  const lockedLanding = await fetchWorker(get(quizUrl, cookieA), env);
  assert.equal(lockedLanding.status, 200);
  assert.match(await lockedLanding.text(), /Finish the lessons in this module first/);

  const lockedStart = await fetchWorker(formPost(quizUrl, cookieA, { action: "start" }), env);
  assert.equal(lockedStart.status, 303);
  assert.equal(locationPath(lockedStart), `${quizUrl}?error=locked`);
  assert.equal(Number(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM lms_attempts WHERE assessment_id = ?").get(quiz.id).n), 0);

  // Finish module 1 lessons.
  env.DB.prepare("INSERT INTO lms_progress (account_id, lesson_id) VALUES (1, 1)").run();
  env.DB.prepare("INSERT INTO lms_progress (account_id, lesson_id) VALUES (1, 2)").run();

  const start = await fetchWorker(formPost(quizUrl, cookieA, { action: "start" }), env);
  assert.equal(start.status, 303);
  const attemptUrl = locationPath(start);
  assert.match(attemptUrl, /\/attempt\/\d+\/$/);
  const attemptId = Number(attemptUrl.match(/attempt\/(\d+)\//)[1]);

  const questionPage = await fetchWorker(get(attemptUrl, cookieA), env);
  assert.equal(questionPage.status, 200);
  const questionHtml = await questionPage.text();
  assert.ok(questionHtml.includes("Time left:"));
  assert.ok(questionHtml.includes("data-quiz-timer"));
  assert.match(questionHtml, /Question [12] of 2/);

  // Answer whichever question is first correctly (single choice correct index 1,
  // true/false correct index 0).
  const firstQuestionId = Number(questionHtml.match(/name="question_id" value="(\d+)"/)[1]);
  const firstChoice = firstQuestionId === quiz.questionIds[0] ? "1" : "0";
  const next = await fetchWorker(formPost(attemptUrl, cookieA, {
    question_id: String(firstQuestionId),
    index: "0",
    choice: firstChoice,
    go: "next",
  }), env);
  assert.equal(next.status, 303);
  assert.equal(locationPath(next), `${attemptUrl}?q=1`);

  // Pretend the time ran out after saving the first answer.
  env.DB.prepare("UPDATE lms_attempts SET expires_at = datetime('now', '-2 minutes') WHERE id = ?").bind(attemptId).run();
  const expired = await fetchWorker(get(attemptUrl, cookieA), env);
  assert.equal(expired.status, 200);
  const expiredHtml = await expired.text();
  assert.ok(expiredHtml.includes("Attempt result"));
  assert.ok(expiredHtml.includes("50%"));
  assert.ok(expiredHtml.includes("1 of 2 points"));
  assert.ok(!expiredHtml.includes("Correct answer:"), "score-only result hides the answer key");

  const row = env.DB.raw.prepare("SELECT status, score_percent, passed FROM lms_attempts WHERE id = ?").get(attemptId);
  assert.equal(row.status, "submitted");
  assert.equal(row.score_percent, 50);
  assert.equal(row.passed, 0);
});

test("exam attempt limit, extra attempt, reset, certificate rule and report pass rate", async () => {
  const env = freshEnv();
  const DB = env.DB;
  const owner = await addStaff(DB, "STF-1", "Owner One", "owner");
  const cookieA = await cookieFor(DB, 1);
  DB.prepare("UPDATE lms_courses SET require_exam = 1, require_lessons = 0, require_project = 0, require_fees = 0, certificate_rule = 'Pass the exam' WHERE course_slug = ?").bind(CERT).run();

  const exam = await createQuizViaApi(env, owner, {
    title: "Final exam",
    kind: "exam",
    max_attempts: 1,
    pass_percent: 60,
    show_result: "score",
    questions: TWO_QUESTIONS,
  });
  const examUrl = `/portal/courses/${CERT}/quizzes/${exam.id}/`;

  const settings = DB.raw.prepare("SELECT * FROM lms_courses WHERE course_slug = ?").get(CERT);
  const enrolment = DB.raw.prepare("SELECT * FROM enrolments WHERE enrolment_id = 'E-1'").get();
  const tree = await getCourseTree(DB, CERT);
  let eligibility = await getCertificateEligibility(DB, { enrolment, settings, tree });
  assert.equal(eligibility.eligible, false);
  let examCheck = eligibility.checks.find((check) => check.key === "exam");
  assert.equal(examCheck.required, true);
  assert.equal(examCheck.ok, false);
  assert.equal(examCheck.detail, "0 of 1 passed");
  assert.ok(eligibility.missing.includes("Exam passed: 0 of 1 passed"));

  const landing = await fetchWorker(get(examUrl, cookieA), env);
  assert.equal(landing.status, 200);
  assert.ok((await landing.text()).includes("Start exam"));

  // Attempt 1: both answers wrong.
  const start1 = await fetchWorker(formPost(examUrl, cookieA, { action: "start" }), env);
  assert.equal(start1.status, 303);
  const attempt1Url = locationPath(start1);
  await fetchWorker(formPost(attempt1Url, cookieA, { question_id: String(exam.questionIds[0]), index: "0", choice: "0", go: "next" }), env);
  const submit1 = await fetchWorker(formPost(attempt1Url, cookieA, { question_id: String(exam.questionIds[1]), index: "1", choice: "1", go: "submit" }), env);
  assert.equal(submit1.status, 303);
  const result1 = await fetchWorker(get(attempt1Url, cookieA), env);
  const result1Html = await result1.text();
  assert.ok(result1Html.includes("0%"));
  assert.ok(result1Html.includes("Not passed"));

  const exhausted = await fetchWorker(get(examUrl, cookieA), env);
  const exhaustedHtml = await exhausted.text();
  assert.ok(exhaustedHtml.includes("No attempts left. Ask your instructor for an extra attempt."));
  assert.ok(exhaustedHtml.includes("1 of 1 used. Attempts left: 0."));
  assert.ok(!exhaustedHtml.includes("Start new attempt"));

  const blocked = await fetchWorker(formPost(examUrl, cookieA, { action: "start" }), env);
  assert.equal(blocked.status, 303);
  assert.equal(locationPath(blocked), `${examUrl}?error=no_attempts`);
  const blockedPage = await fetchWorker(get(`${examUrl}?error=no_attempts`, cookieA), env);
  assert.match(await blockedPage.text(), /No attempts left. Ask your instructor for an extra attempt/);

  // Staff grant one extra attempt.
  const granted = await staffApiPost(env, "grant-attempt", owner, { assessment_id: exam.id, account_id: 1 });
  assert.equal(granted.status, 200, JSON.stringify(await granted.clone().json()));
  const afterGrant = await fetchWorker(get(examUrl, cookieA), env);
  assert.ok((await afterGrant.text()).includes("Attempts left: 1."));

  // Attempt 2: both answers right.
  const start2 = await fetchWorker(formPost(examUrl, cookieA, { action: "start" }), env);
  assert.equal(start2.status, 303);
  const attempt2Url = locationPath(start2);
  await fetchWorker(formPost(attempt2Url, cookieA, { question_id: String(exam.questionIds[0]), index: "0", choice: "1", go: "next" }), env);
  await fetchWorker(formPost(attempt2Url, cookieA, { question_id: String(exam.questionIds[1]), index: "1", choice: "0", go: "submit" }), env);
  const result2 = await fetchWorker(get(attempt2Url, cookieA), env);
  const result2Html = await result2.text();
  assert.ok(result2Html.includes("100%"));
  assert.ok(result2Html.includes("Passed"));

  eligibility = await getCertificateEligibility(DB, { enrolment, settings, tree });
  examCheck = eligibility.checks.find((check) => check.key === "exam");
  assert.equal(examCheck.ok, true);
  assert.equal(examCheck.detail, "Passed");
  assert.equal(eligibility.eligible, true);

  // Staff detail lists both attempts with group and learner, and grants/resets are audited.
  const detail = await (await staffApiGet(env, "quiz", owner, `&id=${exam.id}`)).json();
  assert.equal(detail.attempts.length, 2);
  assert.equal(detail.attempts[0].learner_name, "Ada");
  assert.equal(detail.attempts[0].group_name, "Morning group");
  assert.equal(detail.attempts[0].score_percent, 100);
  assert.equal(detail.attempts[0].passed, true);
  assert.equal(detail.attempts[1].score_percent, 0);
  assert.equal(detail.attempts[1].passed, false);
  assert.ok(detail.groups.some((group) => group.name === "Morning group"));

  const reportBody = await (await staffApiGet(env, "report", owner, `&course=${CERT}`)).json();
  const report = reportBody.report;
  assert.equal(report.quizzes.total, 1);
  assert.equal(report.quizzes.published, 1);
  assert.equal(report.quizzes.attempts, 2);
  assert.equal(report.quizzes.passed, 1);
  assert.equal(report.quizzes.pass_rate, 50);
  assert.equal(report.quiz_pass_rate, 50);

  // Reset attempts removes both tries and the exam can start again.
  const reset = await staffApiPost(env, "reset-attempts", owner, { assessment_id: exam.id, account_id: 1 });
  assert.equal(reset.status, 200, JSON.stringify(await reset.clone().json()));
  assert.equal(Number(DB.raw.prepare("SELECT COUNT(*) AS n FROM lms_attempts WHERE assessment_id = ? AND account_id = 1").get(exam.id).n), 0);
  assert.equal(Number(DB.raw.prepare("SELECT COUNT(*) AS n FROM lms_answers WHERE attempt_id IN (?, ?)").get(Number(attempt1Url.match(/attempt\/(\d+)\//)[1]), Number(attempt2Url.match(/attempt\/(\d+)\//)[1])).n), 0);

  const afterReset = await fetchWorker(get(examUrl, cookieA), env);
  assert.ok((await afterReset.text()).includes("Start exam"));

  const auditRows = DB.raw.prepare("SELECT action FROM admin_audit ORDER BY id ASC").all().map((row) => row.action);
  assert.ok(auditRows.includes("lms-grant-attempt"));
  assert.ok(auditRows.includes("lms-reset-attempts"));
  assert.ok(auditRows.includes("lms-save-quiz"));
});

test("LMS multi-answer questions render checkboxes and grade exact-set matches", async () => {
  const env = freshEnv();
  const owner = await addStaff(env.DB, "STF-1", "Owner", "owner");
  const cookieA = await cookieFor(env.DB, 1);

  const saved = await staffApiPost(env, "save-quiz", owner, {
    course_slug: CERT,
    title: "Web stack multi-check",
    kind: "quiz",
    pass_percent: 100,
    show_result: "score_and_answers",
    published: false,
  });
  assert.equal(saved.status, 200);
  const quizId = (await saved.json()).quiz.id;

  const qRes = await staffApiPost(env, "save-question", owner, {
    assessment_id: quizId,
    kind: "multi",
    prompt: "Which two run in the browser?",
    points: 2,
    options: ["HTML", "CSS", "USB", "SQL"],
    correct: [0, 1],
  });
  assert.equal(qRes.status, 200, JSON.stringify(await qRes.clone().json()));
  const qId = (await qRes.json()).question.id;

  const pubRes = await staffApiPost(env, "save-quiz", owner, { id: quizId, published: true });
  assert.equal(pubRes.status, 200);

  const quizUrl = `/portal/courses/${CERT}/quizzes/${quizId}/`;
  // Attempt 1: partial answer (only 0) -> 0%.
  const start1 = await fetchWorker(formPost(quizUrl, cookieA, { action: "start" }), env);
  assert.equal(start1.status, 303);
  const attempt1Url = locationPath(start1);
  const page1 = await (await fetchWorker(get(attempt1Url, cookieA), env)).text();
  assert.match(page1, /type="checkbox"[^>]*name="choice"/);
  assert.match(page1, /Choose all answers that apply/);

  const submitPartial = await fetchWorker(formPost(attempt1Url, cookieA, { question_id: String(qId), index: "0", choice: "0", go: "submit" }), env);
  assert.equal(submitPartial.status, 303);
  const res1Html = await (await fetchWorker(get(attempt1Url, cookieA), env)).text();
  assert.ok(res1Html.includes("0%"));
  assert.ok(!res1Html.includes("Passed"));

  // Attempt 2: exact set [0, 1] using multi-value FormData -> 100% Passed.
  const start2 = await fetchWorker(formPost(quizUrl, cookieA, { action: "start" }), env);
  assert.equal(start2.status, 303);
  const attempt2Url = locationPath(start2);
  const multiForm = new FormData();
  multiForm.set("question_id", String(qId));
  multiForm.set("index", "0");
  multiForm.append("choice", "0");
  multiForm.append("choice", "1");
  multiForm.set("go", "submit");
  const submitExact = await fetchWorker(new Request(`${ORIGIN}${attempt2Url}`, {
    method: "POST",
    headers: { Cookie: cookieA, Origin: ORIGIN },
    body: multiForm,
  }), env);
  assert.equal(submitExact.status, 303);
  const res2Html = await (await fetchWorker(get(attempt2Url, cookieA), env)).text();
  assert.ok(res2Html.includes("100%"));
  assert.ok(res2Html.includes("HTML, CSS"));
});
