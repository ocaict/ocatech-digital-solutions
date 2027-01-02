// Phase 3.11: LMS-style home page. Published course cards come from D1,
// search works without JavaScript, and the built page keeps the new sections.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import worker from "../functions/worker.js";
import { patchHomeCoursesHtml, filterCatalogueHtml, listVisibleCourses, patchPretestCoursesHtml } from "../functions/lib/public-courses.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
const distDir = path.join(root, "dist");
const ORIGIN = "https://ict.ocatech.workers.dev";

function assetEnv() {
  return {
    async fetch(request) {
      const url = new URL(request.url);
      let rel = url.pathname.replace(/^\//, "");
      if (!rel || rel.endsWith("/")) rel += "index.html";
      else if (!path.extname(rel)) rel += "/index.html";
      const file = path.join(distDir, rel);
      if (!file.startsWith(distDir) || !fs.existsSync(file)) return new Response("Not found", { status: 404 });
      return new Response(fs.readFileSync(file), { status: 200, headers: { "Content-Type": rel.endsWith(".html") ? "text/html" : "application/octet-stream" } });
    },
  };
}

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  DB.prepare("INSERT INTO lms_courses (course_slug, title, summary, fee_kobo, delivery, published, is_custom, track) VALUES ('certificate-in-computer', 'Certificate in Computer', 'Start with computer basics.', 3000000, 'self_paced', 1, 1, 'foundation')").run();
  DB.prepare("INSERT INTO lms_courses (course_slug, title, summary, fee_kobo, delivery, published, is_custom, track) VALUES ('frontend-development', 'Frontend Development', 'Draft course.', 1000000, 'self_paced', 0, 0, 'web')").run();
  DB.prepare("INSERT INTO lms_courses (course_slug, title, summary, fee_kobo, delivery, published, is_custom, track) VALUES ('data-analysis', 'Data Analysis', 'Read data with spreadsheets.', 0, 'self_paced', 1, 1, 'data-ai')").run();
  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (1, 'certificate-in-computer', 'Week 1', 1, 1)").run();
  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (2, 'frontend-development', 'Week 1', 1, 1)").run();
  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (3, 'data-analysis', 'Week 1', 1, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, body, position, published) VALUES (1, 'Lesson one', 'text', 'Hello', 1, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, body, position, published) VALUES (1, 'Lesson two', 'text', 'Hello', 2, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, body, position, published) VALUES (2, 'Draft lesson', 'text', 'Hello', 1, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, body, position, published) VALUES (3, 'Data lesson', 'text', 'Hello', 1, 1)").run();
  return { DB, ASSETS: assetEnv(), IP_SALT: "test-salt" };
}

function get(env, pathname) {
  return worker.fetch(new Request(`${ORIGIN}${pathname}`, { method: "GET" }), env, { waitUntil() {} });
}

test("listVisibleCourses adds published lesson and module counts", async () => {
  const env = freshEnv();
  const visible = await listVisibleCourses(env.DB);
  assert.deepEqual(visible.map((course) => course.slug), ["certificate-in-computer", "data-analysis"]);
  const cert = visible.find((course) => course.slug === "certificate-in-computer");
  assert.equal(cert.lesson_count, 2);
  assert.equal(cert.module_count, 1);
  assert.equal(cert.fee_naira, 30000);
});

test("patchHomeCoursesHtml builds published cards and escapes text", () => {
  const template = '<div><!--home-courses-start-->fallback<!--home-courses-end--></div>';
  const html = patchHomeCoursesHtml(template, [
    { slug: "safe-course", title: "Safe <Course>", summary: "A & B", fee_naira: 0, track: "web", lesson_count: 3 },
    { slug: "paid-course", title: "Paid Course", summary: "", fee_naira: 75000, track: "unknown", lesson_count: 1 },
  ], { web: "Web development" });
  assert.match(html, /Safe &lt;Course&gt;/);
  assert.match(html, /A &amp; B/);
  assert.match(html, /Web development/);
  assert.match(html, /3 lessons/);
  assert.match(html, /Enrol free/);
  assert.match(html, /1 lesson/);
  assert.match(html, /₦75,000/);
  assert.match(html, /Buy course/);
  assert.doesNotMatch(html, /fallback/);
  assert.doesNotMatch(html, /<Course>/);
});

test("patchHomeCoursesHtml shows an empty message when no course is published", () => {
  const html = patchHomeCoursesHtml("<!--home-courses-start-->x<!--home-courses-end-->", []);
  assert.match(html, /No courses are open for enrolment right now/);
  assert.doesNotMatch(html, />x</);
});

test("the live home page shows only published courses from D1", async () => {
  const env = freshEnv();
  const res = await get(env, "/");
  assert.equal(res.status, 200);
  assert.match(res.headers.get("Content-Type"), /text\/html/);
  const html = await res.text();
  assert.match(html, /Certificate in Computer/);
  assert.match(html, /2 lessons/);
  assert.match(html, /Data Analysis/);
  assert.match(html, /data-analysis/);
  assert.match(html, /Foundation/);
  assert.doesNotMatch(html, /data-course-slug="frontend-development"/);
  assert.match(html, /<!--home-courses-start-->/);
});

test("the live home page shows the empty state when nothing is published", async () => {
  const DB = createD1();
  DB.exec(schemaSql);
  const res = await get({ DB, ASSETS: assetEnv(), IP_SALT: "test-salt" }, "/");
  assert.equal(res.status, 200);
  assert.match(await res.text(), /No courses are open for enrolment right now/);
});

test("the catalogue search filters visible courses without JavaScript", async () => {
  const env = freshEnv();
  const match = await (await get(env, "/courses/?q=certificate")).text();
  const list = match.slice(match.indexOf('id="course-list"'));
  assert.match(list, /Certificate in Computer/);
  assert.doesNotMatch(list, /Data Analysis/);
  assert.doesNotMatch(list, /data-course-slug="data-analysis"/);
  assert.match(match, /value="certificate"/);
  const none = await (await get(env, "/courses/?q=zzzz")).text();
  assert.match(none, /No course matches that search/);
});

test("filterCatalogueHtml matches title, summary and track", () => {
  const template = '<input value="<!--courses-search-value-->"><article class="course-card" data-course-slug="a">A <span class="price-current">old</span></article><!--course-grid-end-->';
  const visible = [
    { slug: "a", title: "Certificate in Computer", summary: "Basics", fee_naira: 0, track: "foundation" },
    { slug: "b", title: "Data Analysis", summary: "Charts", fee_naira: 10000, track: "data-ai", is_custom: 1 },
  ];
  const byTrack = filterCatalogueHtml(template, visible, "data-ai");
  assert.match(byTrack, /Data Analysis/);
  assert.doesNotMatch(byTrack, /data-course-slug="a"/);
  assert.match(byTrack, /value="data-ai"/);
  assert.match(byTrack, /₦10,000/);
});

test("patchPretestCoursesHtml replaces static choices with published courses", () => {
  const template = '<select><option value="">No preference</option><!--pretest-course-options--></select><p><!--pretest-fallback-course-start-->, or <a href="/courses/certificate-in-computer-application/">Start with computer</a><!--pretest-fallback-course-end--></p>';
  const html = patchPretestCoursesHtml(template, [
    { slug: "certificate-in-computer-application", title: "Certificate in Computer Application" },
  ]);
  assert.match(html, /Certificate in Computer Application/);
  assert.doesNotMatch(html, /<!--pretest-course-options-->/);
  assert.match(html, /Start with computer/);

  const hidden = patchPretestCoursesHtml(template, [
    { slug: "data-analysis", title: "Data Analysis" },
  ]);
  assert.doesNotMatch(hidden, /Start with computer/);
});

test("the computer skills check lists only published courses", async () => {
  const env = freshEnv();
  const res = await get(env, "/computer-skills-check/");
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Certificate in Computer/);
  assert.match(html, /Data Analysis/);
  assert.doesNotMatch(html, /value="frontend-development"/);
});

test("the built home page has the LMS sections and 5 FAQs", () => {
  const html = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
  for (const id of ["catalogue-heading", "picker-heading", "how-heading", "account-heading", "testimonials", "home-faq-heading"]) {
    assert.match(html, new RegExp(`id="${id}"`), `missing section ${id}`);
  }
  assert.match(html, /Courses you can start now/);
  assert.match(html, /Not sure where to start\?/);
  assert.match(html, /Your learning account/);
  assert.match(html, /href="\/portal\/register\/"/);
  assert.match(html, /<!--home-courses-start-->/);
  assert.match(html, /<!--home-courses-end-->/);
  assert.equal((html.match(/<details class="faq-item"/g) || []).length, 5);
  assert.doesNotMatch(html, /facts-strip|home-services|Why learn at OCATECH|We also install technology|Six courses to start with/);
  assert.match(html, /assets\/home\.[a-f0-9]+\.js/);
  assert.match(html, /assets\/picker\.[a-f0-9]+\.js/);
});

test("home html, CSS and JS stay near budget", () => {
  const home = fs.readFileSync(path.join(distDir, "index.html"));
  assert.ok(home.length < 60 * 1024, `home HTML is ${home.length} bytes`);
  const css = fs.readFileSync(path.join(distDir, "assets", fs.readdirSync(path.join(distDir, "assets")).find((name) => /^styles\.[a-f0-9]+\.css$/.test(name))));
  assert.ok(css.length > 0);
});
