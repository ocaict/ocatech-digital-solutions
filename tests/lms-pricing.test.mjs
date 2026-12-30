// Phase 3.8: free and paid courses, self-enrolment, public visibility,
// page retirement and YouTube-only tutorials.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import worker from "../functions/worker.js";
import { onRequestPost as lmsPost } from "../functions/api/staff/lms.js";
import { onRequestPost as payInitPost } from "../functions/api/pay/init.js";
import { createAdminSession, ADMIN_COOKIE_NAME } from "../functions/lib/auth.js";
import { createAccountSession } from "../functions/lib/accounts.js";
import { getFeeStatus } from "../functions/lib/lms.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
const distDir = path.join(root, "dist");
const CERT = "certificate-in-computer-application";
const FRONT = "frontend-development";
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

async function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  DB.prepare("INSERT INTO accounts (id, email, name, phone, password_hash, status) VALUES (1, 'ada@example.com', 'Ada', '08012345678', 'h', 'active')").run();
  DB.prepare("INSERT INTO accounts (id, email, name, phone, password_hash, status) VALUES (2, 'bola@example.com', 'Bola', NULL, 'h', 'active')").run();
  DB.prepare("INSERT INTO staff (staff_id, name, email, role, active) VALUES ('STF-1', 'Owner', 'owner@ocatech.com.ng', 'owner', 1)").run();
  DB.prepare("INSERT INTO staff (staff_id, name, email, role, active) VALUES ('STF-2', 'Teacher', 'teacher@ocatech.com.ng', 'instructor', 1)").run();
  DB.prepare("INSERT INTO lms_courses (course_slug, title, fee_kobo, delivery, published, is_custom) VALUES (?, 'Certificate in Computer Application', 3000000, 'self_paced', 1, 0)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_courses (course_slug, title, fee_kobo, delivery, published, is_custom) VALUES (?, 'Frontend Development', 1000000, 'self_paced', 0, 0)").bind(FRONT).run();
  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (1, ?, 'Week 1', 1, 1)").bind(CERT).run();
  DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (2, ?, 'Week 1', 1, 1)").bind(FRONT).run();
  DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, body, position, published) VALUES (1, 'Lesson one', 'text', 'Hello', 1, 1)").run();
  DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, body, position, published) VALUES (2, 'Frontend lesson', 'text', 'Hello', 1, 1)").run();
  return { DB, IP_SALT: "test-salt", ASSETS: assetEnv() };
}

async function staffCookie(DB, id) {
  const member = await DB.prepare("SELECT staff_id, name, role FROM staff WHERE staff_id = ?").bind(id).first();
  const token = await createAdminSession(DB, { role: member.role, staffId: member.staff_id, actor: `${member.name} (${member.role})` });
  return `${ADMIN_COOKIE_NAME}=${token}`;
}

async function learnerCookie(DB, accountId) {
  const token = await createAccountSession(DB, accountId);
  return `__Host-ocatech_portal_session=${token}`;
}

function staffPost(env, cookie, action, body) {
  return lmsPost({
    request: new Request(`${ORIGIN}/api/staff/lms?action=${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: ORIGIN, Cookie: cookie },
      body: JSON.stringify(body),
    }),
    env,
  });
}

function fetchWorker(env, pathname, { method = "GET", cookie = "", body = "", headers = {} } = {}) {
  return worker.fetch(new Request(`${ORIGIN}${pathname}`, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: method === "GET" ? undefined : body,
  }), env, { waitUntil() {} });
}

test("builder creates free and paid courses and refuses bad paid prices", async () => {
  const env = await freshEnv();
  const owner = await staffCookie(env.DB, "STF-1");

  const free = await staffPost(env, owner, "create-course", { title: "Free Intro", pricing: "free", fee: "9000" });
  assert.equal(free.status, 200);
  const freeBody = await free.json();
  assert.equal(freeBody.course.fee, 0);

  const missing = await staffPost(env, owner, "create-course", { title: "Paid Missing", pricing: "paid", fee: "" });
  assert.equal(missing.status, 400);
  const decimal = await staffPost(env, owner, "create-course", { title: "Paid Decimal", pricing: "paid", fee: "30000.50" });
  assert.equal(decimal.status, 400);
  const negative = await staffPost(env, owner, "create-course", { title: "Paid Negative", pricing: "paid", fee: "-5" });
  assert.equal(negative.status, 400);

  const paid = await staffPost(env, owner, "create-course", { title: "Paid Course", pricing: "paid", fee: "30000" });
  assert.equal(paid.status, 200);
  assert.equal((await paid.json()).course.fee, 30000);

  // Saving the price does not change an existing enrolment fee.
  env.DB.prepare("INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-1', 'Ada', '08012345678', 'ada@example.com', 1)").run();
  env.DB.prepare("INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status) VALUES ('E-OLD', 'OCA-1', ?, 'Certificate in Computer Application', 3000000, 'active')").bind(CERT).run();
  const saved = await staffPost(env, owner, "save-course", { course_slug: CERT, pricing: "free", published: true });
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).course.fee, 0);
  const row = await env.DB.prepare("SELECT total_fee_kobo FROM enrolments WHERE enrolment_id = 'E-OLD'").first();
  assert.equal(row.total_fee_kobo, 3000000);
});

test("free enrolment creates one enrolment with no ledger row and needs sign-in", async () => {
  const env = await freshEnv();
  await env.DB.prepare("UPDATE lms_courses SET fee_kobo = 0 WHERE course_slug = ?").bind(CERT).run();

  const signedOut = await fetchWorker(env, `/portal/enrol/?course=${CERT}`);
  assert.equal(signedOut.status, 302);
  assert.match(signedOut.headers.get("Location"), /\/portal\/login\/\?next=/);

  const ada = await learnerCookie(env.DB, 1);
  const form = new URLSearchParams({ course: CERT });
  const first = await fetchWorker(env, `/portal/enrol/?course=${CERT}`, {
    method: "POST",
    cookie: ada,
    headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGIN },
    body: form.toString(),
  });
  assert.equal(first.status, 303);
  assert.equal(first.headers.get("Location"), `/portal/courses/${CERT}/`);

  const second = await fetchWorker(env, `/portal/enrol/?course=${CERT}`, {
    method: "POST",
    cookie: ada,
    headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGIN },
    body: form.toString(),
  });
  assert.equal(second.status, 303);

  const enrolments = await env.DB.prepare("SELECT total_fee_kobo, status FROM enrolments WHERE student_id = 'OCA-2026-001'").all();
  assert.equal(enrolments.results.length, 1);
  assert.equal(enrolments.results[0].total_fee_kobo, 0);
  assert.equal(enrolments.results[0].status, "active");
  const ledger = await env.DB.prepare("SELECT COUNT(*) AS n FROM ledger_entries").first();
  assert.equal(ledger.n, 0);

  const fee = await getFeeStatus(env.DB, { enrolment_id: "unused", total_fee_kobo: 0 });
  assert.equal(fee.label, "Free course");
});

test("paid enrolment charges the course price once with no plan options", async () => {
  const env = await freshEnv();
  env.PAYSTACK_SECRET_KEY = "sk_test_example";
  const origFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ status: true, data: { authorization_url: "https://checkout.paystack.com/full" } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    const ada = await learnerCookie(env.DB, 1);
    const res = await fetchWorker(env, `/portal/enrol/?course=${CERT}`, {
      method: "POST",
      cookie: ada,
      headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGIN },
      body: new URLSearchParams({ course: CERT }).toString(),
    });
    assert.equal(res.status, 303);
    assert.equal(res.headers.get("Location"), "https://checkout.paystack.com/full");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://api.paystack.co/transaction/initialize");
    assert.equal(calls[0].body.amount, 3000000);
    assert.equal(calls[0].body.metadata.plan, "full");

    const intent = await env.DB.prepare("SELECT plan, amount_paid, balance_due, status FROM payments").first();
    assert.equal(intent.plan, "full");
    assert.equal(intent.amount_paid, 30000);
    assert.equal(intent.balance_due, 0);
    assert.equal(intent.status, "pending");

    const half = await payInitPost({
      request: new Request(`${ORIGIN}/api/pay/init`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({
          name: "Ada", phone: "08012345678", email: "ada@example.com",
          course: "digital-marketing", plan: "half", consent: true,
        }),
      }),
      env,
    });
    assert.equal(half.status, 400);
    assert.match((await half.json()).message, /full course price/i);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("public catalogue shows only published courses with lessons and merges custom courses", async () => {
  const env = await freshEnv();
  env.DB.prepare("UPDATE lms_courses SET fee_kobo = 0 WHERE course_slug = ?").bind(CERT).run();
  env.DB.prepare(
    "INSERT INTO lms_courses (course_slug, title, summary, fee_kobo, delivery, published, is_custom) VALUES ('new-course', 'New Course', 'Fresh course', 2000000, 'self_paced', 1, 1)",
  ).run();
  env.DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (3, 'new-course', 'Start', 1, 1)").run();
  env.DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, body, position, published) VALUES (3, 'First', 'text', 'Hi', 1, 1)").run();

  const index = await fetchWorker(env, "/courses/");
  assert.equal(index.status, 200);
  const html = await index.text();
  assert.match(html, /<link rel="stylesheet" href="\/assets\/styles\.[a-f0-9]+\.css">/, "catalogue page loads the site stylesheet");
  assert.match(html, /<header class="site-header">/, "catalogue page includes the site header");
  assert.ok(html.includes(`data-course-slug="${CERT}"`), "published catalogue course shows");
  assert.ok(html.includes('data-course-slug="new-course"'), "published custom course shows");
  assert.ok(!html.includes(`data-course-slug="${FRONT}"`), "draft catalogue course is hidden");

  const freeCourse = await fetchWorker(env, `/courses/${CERT}/`);
  assert.equal(freeCourse.status, 200);
  const courseHtml = await freeCourse.text();
  assert.match(courseHtml, /Enrol free/);
  assert.match(courseHtml, /data-course-price>Free</);

  const hidden = await fetchWorker(env, `/courses/${FRONT}/`);
  assert.equal(hidden.status, 404);

  const custom = await fetchWorker(env, "/courses/new-course/");
  assert.equal(custom.status, 200);
  const customHtml = await custom.text();
  assert.match(customHtml, /Buy course/);
  assert.match(customHtml, /₦20,000/);
});

test("fees and prospectus pages are retired; tutorials show only YouTube videos", async () => {
  assert.ok(!fs.existsSync(path.join(distDir, "fees")));
  assert.ok(!fs.existsSync(path.join(distDir, "prospectus")));
  const sitemap = fs.readFileSync(path.join(distDir, "sitemap.xml"), "utf8");
  assert.ok(!sitemap.includes("/fees/"));
  assert.ok(!sitemap.includes("/prospectus/"));
  const redirects = fs.readFileSync(path.join(root, "_redirects"), "utf8");
  assert.match(redirects, /^\/fees\/ \/courses\/ 301$/m);
  assert.match(redirects, /^\/prospectus\/ \/courses\/ 301$/m);

  const tutorialData = JSON.parse(fs.readFileSync(path.join(root, "data", "tutorials.json"), "utf8"));
  const youtube = tutorialData.tutorials.filter((t) => /^[A-Za-z0-9_-]{11}$/.test(String(t.youtubeId || "")));
  const tutorialDirs = fs.existsSync(path.join(distDir, "tutorials"))
    ? fs.readdirSync(path.join(distDir, "tutorials"), { withFileTypes: true }).filter((d) => d.isDirectory()).length
    : 0;
  assert.equal(tutorialDirs, youtube.length);
});
