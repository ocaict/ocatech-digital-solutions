// LMS data model (migration 034): tables, constraints, cascades and parity with schema.sql.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
const migrationSql = fs.readFileSync(path.join(root, "db", "migrations", "034-lms-core.sql"), "utf8");
const migration35Sql = fs.readFileSync(path.join(root, "db", "migrations", "035-lms-builder.sql"), "utf8");
const migration36Sql = fs.readFileSync(path.join(root, "db", "migrations", "036-lms-live-classes.sql"), "utf8");
const migration37Sql = fs.readFileSync(path.join(root, "db", "migrations", "037-lms-project-certificates.sql"), "utf8");
const migration38Sql = fs.readFileSync(path.join(root, "db", "migrations", "038-lms-custom-courses-profile.sql"), "utf8");
const migration39Sql = fs.readFileSync(path.join(root, "db", "migrations", "039-lms-quizzes.sql"), "utf8");
const migration41Sql = fs.readFileSync(path.join(root, "db", "migrations", "041-instructor-scope.sql"), "utf8");
const migration54Sql = fs.readFileSync(path.join(root, "db", "migrations", "054-lms-rich-text.sql"), "utf8");
const migration55Sql = fs.readFileSync(path.join(root, "db", "migrations", "055-lms-activity.sql"), "utf8");
const migration57Sql = fs.readFileSync(path.join(root, "db", "migrations", "057-lms-phase-d.sql"), "utf8");
const migration58Sql = fs.readFileSync(path.join(root, "db", "migrations", "058-storage-registry.sql"), "utf8");
const migration59Sql = fs.readFileSync(path.join(root, "db", "migrations", "059-retention-holds.sql"), "utf8");

const LMS_TABLES = [
  "lms_courses",
  "lms_modules",
  "lms_lessons",
  "lms_progress",
  "lms_activity",
  "lms_groups",
  "lms_course_sessions",
  "lms_assessments",
  "lms_questions",
  "lms_attempts",
  "lms_answers",
  "lms_announcements",
];

function freshDb() {
  const DB = createD1();
  DB.exec(schemaSql);
  DB.raw.exec("PRAGMA foreign_keys = ON");
  return DB;
}

function columns(db, table) {
  return db.raw.prepare(`PRAGMA table_info(${table})`).all().map((row) => row.name);
}

test("fresh schema has all LMS tables and enrolments.group_id", () => {
  const DB = freshDb();
  const tables = DB.raw
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all()
    .map((row) => row.name);
  for (const name of LMS_TABLES) assert.ok(tables.includes(name), `missing table: ${name}`);
  assert.ok(columns(DB, "enrolments").includes("group_id"));
});

test("incremental LMS and storage migrations match the fresh schema", () => {
  const migrated = createD1();
  migrated.exec(`
    CREATE TABLE accounts (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT);
    CREATE TABLE webinar_sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT);
    CREATE TABLE enrolments (
      enrolment_id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      course_slug TEXT NOT NULL
    );
  `);
  migrated.exec(migrationSql);
  migrated.exec(migration35Sql);
  migrated.exec(migration36Sql);
  migrated.exec(migration37Sql);
  migrated.exec(migration38Sql);
  migrated.exec(migration39Sql);
  migrated.exec(migration41Sql);
  migrated.exec(migration54Sql);
  migrated.exec(migration55Sql);
  migrated.exec(migration57Sql);
  migrated.exec(migration58Sql);
  migrated.exec(migration59Sql);

  const fresh = freshDb();
  for (const table of LMS_TABLES) {
    assert.deepEqual(columns(migrated, table), columns(fresh, table), `${table} columns differ`);
  }
  assert.ok(columns(migrated, "enrolments").includes("group_id"));
  assert.ok(columns(migrated, "lms_assessments").includes("position"));
  assert.ok(columns(migrated, "lms_attempts").includes("question_order_json"));
  assert.deepEqual(columns(migrated, "storage_objects"), columns(fresh, "storage_objects"));
  assert.deepEqual(columns(migrated, "retention_holds"), columns(fresh, "retention_holds"));
});

test("defaults and CHECK constraints hold", () => {
  const DB = freshDb();
  DB.raw.prepare("INSERT INTO lms_courses (course_slug) VALUES ('frontend-development')").run();
  const course = DB.raw.prepare("SELECT delivery, sequential, published FROM lms_courses WHERE course_slug = 'frontend-development'").get();
  assert.equal(course.delivery, "self_paced");
  assert.equal(course.sequential, 0);
  assert.equal(course.published, 0);

  assert.throws(() => {
    DB.raw.prepare("INSERT INTO lms_courses (course_slug, delivery) VALUES ('bad', 'blended')").run();
  }, /CHECK/);

  DB.raw.prepare("INSERT INTO lms_modules (course_slug, title) VALUES ('frontend-development', 'HTML basics')").run();
  const moduleId = DB.raw.prepare("SELECT id FROM lms_modules").get().id;
  DB.raw.prepare("INSERT INTO lms_lessons (module_id, title) VALUES (?, 'First page')").run(moduleId);
  const lesson = DB.raw.prepare("SELECT kind FROM lms_lessons").get();
  assert.equal(lesson.kind, "text");
  assert.throws(() => {
    DB.raw.prepare("INSERT INTO lms_lessons (module_id, title, kind) VALUES (?, 'Bad', 'podcast')").run(moduleId);
  }, /CHECK/);

  DB.raw.prepare("INSERT INTO lms_assessments (course_slug, title) VALUES ('frontend-development', 'HTML quiz')").run();
  const assessment = DB.raw.prepare("SELECT kind, pass_percent, max_attempts, show_result FROM lms_assessments").get();
  assert.equal(assessment.kind, "quiz");
  assert.equal(assessment.pass_percent, 60);
  assert.equal(assessment.max_attempts, 2);
  assert.equal(assessment.show_result, "score");
  assert.throws(() => {
    DB.raw.prepare("INSERT INTO lms_assessments (course_slug, title, kind) VALUES ('frontend-development', 'Bad', 'survey')").run();
  }, /CHECK/);

  DB.raw.prepare("INSERT INTO lms_groups (course_slug, name) VALUES ('frontend-development', 'Morning batch')").run();
  assert.throws(() => {
    DB.raw.prepare("INSERT INTO lms_groups (course_slug, name, status) VALUES ('frontend-development', 'Bad', 'paused')").run();
  }, /CHECK/);
});

test("deleting a parent row cleans up children and progress", () => {
  const DB = freshDb();
  DB.raw.prepare("INSERT INTO accounts (email, name, password_hash) VALUES ('ada@example.com', 'Ada', 'hash')").run();
  const accountId = DB.raw.prepare("SELECT id FROM accounts").get().id;
  DB.raw.prepare("INSERT INTO lms_modules (course_slug, title) VALUES ('frontend-development', 'Module 1')").run();
  const moduleId = DB.raw.prepare("SELECT id FROM lms_modules").get().id;
  DB.raw.prepare("INSERT INTO lms_lessons (module_id, title) VALUES (?, 'Lesson 1')").run(moduleId);
  const lessonId = DB.raw.prepare("SELECT id FROM lms_lessons").get().id;
  DB.raw.prepare("INSERT INTO lms_progress (account_id, lesson_id) VALUES (?, ?)").run(accountId, lessonId);
  DB.raw.prepare("INSERT INTO lms_activity (account_id, lesson_id, seconds_spent) VALUES (?, ?, 45)").run(accountId, lessonId);
  assert.throws(() => {
    DB.raw.prepare("INSERT INTO lms_progress (account_id, lesson_id) VALUES (?, ?)").run(accountId, lessonId);
  }, /PRIMARY KEY|UNIQUE/);
  assert.throws(() => {
    DB.raw.prepare("INSERT INTO lms_activity (account_id, lesson_id) VALUES (?, ?)").run(accountId, lessonId);
  }, /PRIMARY KEY|UNIQUE/);

  DB.raw.prepare("INSERT INTO lms_assessments (course_slug, module_id, title) VALUES ('frontend-development', ?, 'Module exam')").run(moduleId);
  const assessmentId = DB.raw.prepare("SELECT id FROM lms_assessments").get().id;
  DB.raw.prepare("INSERT INTO lms_questions (assessment_id, prompt, correct_json) VALUES (?, 'Pick A', '\"a\"')").run(assessmentId);
  const questionId = DB.raw.prepare("SELECT id FROM lms_questions").get().id;
  DB.raw.prepare("INSERT INTO lms_attempts (assessment_id, account_id) VALUES (?, ?)").run(assessmentId, accountId);
  const attemptId = DB.raw.prepare("SELECT id FROM lms_attempts").get().id;
  DB.raw.prepare("INSERT INTO lms_answers (attempt_id, question_id, response_json, correct) VALUES (?, ?, '\"a\"', 1)").run(attemptId, questionId);

  // Account delete removes progress, attempts and answers.
  DB.raw.prepare("DELETE FROM accounts WHERE id = ?").run(accountId);
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM lms_progress").get().n, 0);
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM lms_activity").get().n, 0);
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM lms_attempts").get().n, 0);
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM lms_answers").get().n, 0);

  // Module delete removes lessons and clears the assessment's module link.
  DB.raw.prepare("DELETE FROM lms_modules WHERE id = ?").run(moduleId);
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM lms_lessons").get().n, 0);
  assert.equal(DB.raw.prepare("SELECT module_id FROM lms_assessments WHERE id = ?").get(assessmentId).module_id, null);

  // Assessment delete removes questions.
  DB.raw.prepare("DELETE FROM lms_assessments WHERE id = ?").run(assessmentId);
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM lms_questions").get().n, 0);
});
