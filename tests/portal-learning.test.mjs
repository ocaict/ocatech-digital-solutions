// The portal learning view must follow the selected enrolment, not the primary
// course on the student row. These are source-level guards: the dashboard is a
// browser IIFE, and the build renders the picker server-side.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dashboard = fs.readFileSync(path.join(root, "assets", "js", "portal-dashboard.js"), "utf8");
const build = fs.readFileSync(path.join(root, "tools", "build.mjs"), "utf8");

test("the dashboard renders a course picker for the learning path", () => {
  assert.match(build, /id="learning-path-card"/);
  assert.match(build, /id="learning-course-select"/);
  assert.match(dashboard, /learning-course-select/);
  assert.match(dashboard, /renderLearningPath/);
});

test("software and topics follow the selected enrolment, not the primary course", () => {
  assert.match(dashboard, /renderSoftwareToolkit\(selected\.course_slug\)/);
  assert.match(dashboard, /renderSyllabus\(selected\)/);
  assert.doesNotMatch(dashboard, /renderSoftwareToolkit\(data\.student\.course_slug\)/);
  assert.doesNotMatch(dashboard, /renderSyllabus\(data\.student\)/);
});

test("topic progress is stored per enrolment, not per student", () => {
  assert.match(dashboard, /ocatech_progress_\$\{enrolment\.enrolment_id/);
  assert.doesNotMatch(dashboard, /ocatech_progress_\$\{s\.student_id\}/);
  assert.match(dashboard, /localStorage\.setItem\(syllabusSelection\.key/);
});
