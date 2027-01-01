// Phase 3.12: LMS-style catalogue and public course pages.
// Published-only access, module/lesson outline, hidden row exclusion, JSON-LD match.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import worker from "../functions/worker.js";
import { getVisibleCourse } from "../functions/lib/public-courses.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
const ORIGIN = "https://ict.ocatech.workers.dev";
const CERT = "certificate-in-computer-application";
const FRONT = "frontend-development";

function assetEnv() {
  return {
    async fetch(request) {
      const url = new URL(request.url);
      const rel = url.pathname.replace(/^\//, "") || "index.html";
      const file = path.join(root, "dist", rel);
      if (!fs.existsSync(file)) return new Response("Not found", { status: 404 });
      return new Response(fs.readFileSync(file), { status: 200, headers: { "Content-Type": "text/html" } });
    },
  };
}

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  DB.prepare("INSERT INTO lms_courses (course_slug, title, summary, fee_kobo, delivery, published, is_custom, track) VALUES (?, 'Certificate in Computer Application', 'Start with computer basics.', 3000000, 'hybrid', 1, 0, 'foundation')").bind(CERT).run();
  DB.prepare("INSERT INTO lms_courses (course_slug, title, summary, fee_kobo, delivery, published, is_custom, track) VALUES (?, 'Frontend Development', 'Draft course.', 1000000, 'self_paced', 0, 0, 'web')").bind(FRONT).run();
  DB.prepare("INSERT INTO lms_courses (course_slug, title, summary, fee_kobo, delivery, published, is_custom, track) VALUES ('free-intro', 'Free Intro', 'A free starter course.', 0, 'self_paced', 1, 1, 'web')").run();
  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (1, ?, 'Week one', 1, 1)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (2, ?, 'Hidden module', 2, 0)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (3, 'free-intro', 'Start here', 1, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, position, published) VALUES (1, 'Open a computer', 'text', 1, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, position, published) VALUES (1, 'Typing practice', 'video', 2, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, position, published) VALUES (1, 'Hidden lesson', 'text', 3, 0)").run();
  DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, position, published) VALUES (2, 'Hidden module lesson', 'text', 1, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, position, published) VALUES (3, 'Welcome lesson', 'text', 1, 1)").run();
  return { DB, ASSETS: assetEnv(), IP_SALT: "test-salt" };
}

function get(env, pathname) {
  return worker.fetch(new Request(`${ORIGIN}${pathname}`, { method: "GET" }), env, { waitUntil() {} });
}

test("getVisibleCourse returns only published modules and lessons in order", async () => {
  const env = freshEnv();
  const course = await getVisibleCourse(env.DB, CERT);
  assert.equal(course.title, "Certificate in Computer Application");
  assert.equal(course.fee_naira, 30000);
  assert.equal(course.modules.length, 1);
  assert.equal(course.modules[0].title, "Week one");
  assert.deepEqual(course.modules[0].lessons.map((lesson) => lesson.title), ["Open a computer", "Typing practice"]);
  assert.equal(course.lesson_count, 2);
  assert.equal(await getVisibleCourse(env.DB, FRONT), null);
});

test("published catalogue course page uses the LMS layout and hides hidden content", async () => {
  const env = freshEnv();
  const res = await get(env, `/courses/${CERT}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Certificate in Computer Application/);
  assert.match(html, /What you will learn/);
  assert.match(html, /Course content/);
  assert.match(html, /Week one/);
  assert.match(html, /Open a computer/);
  assert.match(html, /Typing practice/);
  assert.match(html, /Video/);
  assert.match(html, /Course content is being prepared|Final project and tools/);
  assert.match(html, /data-course-price>₦30,000</);
  assert.match(html, /Buy course/);
  assert.match(html, /Chat on WhatsApp/);
  assert.match(html, /Certificate of completion/);
  assert.match(html, /href="\/portal\/enrol\/\?course=certificate-in-computer-application"/);
  assert.doesNotMatch(html, /Hidden module/);
  assert.doesNotMatch(html, /Hidden lesson/);
  assert.doesNotMatch(html, /Hidden module lesson/);
  // Every JSON-LD block parses and includes Course, BreadcrumbList and FAQPage.
  const scripts = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  assert.deepEqual(scripts.map((item) => item["@type"]).sort(), ["BreadcrumbList", "Course", "FAQPage"]);
  const courseLd = scripts.find((item) => item["@type"] === "Course");
  assert.equal(courseLd.offers.price, 30000);
});

test("custom published course page uses the same layout and shows Free", async () => {
  const env = freshEnv();
  const res = await get(env, "/courses/free-intro/");
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Free Intro/);
  assert.match(html, /Start here/);
  assert.match(html, /Welcome lesson/);
  assert.match(html, /data-course-price>Free</);
  assert.match(html, /Enrol free/);
  assert.match(html, /Course content/);
});

test("unpublished course page still returns 404", async () => {
  const env = freshEnv();
  const res = await get(env, `/courses/${FRONT}/`);
  assert.equal(res.status, 404);
});

test("live sitemap lists only live indexable pages and includes published custom courses", async () => {
  const env = freshEnv();
  const res = await get(env, "/sitemap.xml");
  assert.equal(res.status, 200);
  assert.match(res.headers.get("Content-Type"), /application\/xml/);
  const xml = await res.text();
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
  assert.ok(locs.includes("/"));
  assert.ok(locs.includes("/courses/"));
  assert.ok(locs.includes("/tutorials/"));
  assert.ok(locs.includes(`/courses/${CERT}/`), "published catalogue course is listed");
  assert.ok(locs.includes("/courses/free-intro/"), "published custom course is listed");
  assert.ok(!locs.includes(`/courses/${FRONT}/`), "unpublished course is left out");
  assert.equal(locs.length, new Set(locs).size, "no duplicate URLs");
  assert.ok(!locs.some((route) => /^\/(portal|staff|success|payment-success|404)/.test(route)), "no noindex pages");
});

test("sitemap falls back to the static build file without a database", async () => {
  const env = { ASSETS: assetEnv(), IP_SALT: "test-salt" };
  const res = await get(env, "/sitemap.xml");
  assert.equal(res.status, 200);
  assert.match(await res.text(), /<urlset/);
});

test("catalogue track filter works on the server and JSON-LD matches visible courses", async () => {
  const env = freshEnv();
  const all = await (await get(env, "/courses/")).text();
  const scripts = [...all.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const collection = scripts.find((item) => item["@type"] === "CollectionPage");
  assert.equal(collection.mainEntity.numberOfItems, 2);
  assert.deepEqual(collection.mainEntity.itemListElement.map((item) => item.name).sort(), ["Certificate in Computer Application", "Free Intro"]);
  assert.deepEqual(
    collection.mainEntity.itemListElement.map((item) => item.url).sort(),
    ["https://ict.ocatech.workers.dev/courses/certificate-in-computer-application/", "https://ict.ocatech.workers.dev/courses/free-intro/"],
  );

  const web = await (await get(env, "/courses/?track=web")).text();
  assert.match(web, /data-course-slug="free-intro"/);
  assert.doesNotMatch(web, /data-course-slug="certificate-in-computer-application"/);

  const none = await (await get(env, "/courses/?track=design-media")).text();
  assert.match(none, /No course matches that search/);
});
