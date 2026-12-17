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

test("topic progress is loaded and saved through the student account, not localStorage", () => {
  assert.match(dashboard, /enrolment\.topic_progress/);
  assert.match(dashboard, /\/api\/portal\/topic-progress/);
  assert.match(dashboard, /enrolment_id: enrolmentId, topic_index/);
  assert.doesNotMatch(dashboard, /ocatech_progress_/);
  assert.doesNotMatch(dashboard, /localStorage\.setItem\(syllabusSelection\.key/);
});
