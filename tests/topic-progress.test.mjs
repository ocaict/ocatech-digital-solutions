// Course topic ticks are stored in D1 per student and per enrolment.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { onRequestGet as portalMe } from "../functions/api/portal/me.js";
import { onRequestPost as saveTopic } from "../functions/api/portal/topic-progress.js";
import { config } from "../functions/generated/chat-facts.mjs";
import { createSession, createSessionCookie } from "../functions/lib/auth.js";
import worker from "../functions/worker.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  DB.prepare(
    "INSERT INTO students (student_id, name, phone, email, password_hash, status) VALUES ('OCA-2026-001', 'Ada', '08012345678', 'ada@example.com', '', 'active')",
  ).run();
  DB.prepare(
    "INSERT INTO students (student_id, name, phone, email, password_hash, status) VALUES ('OCA-2026-002', 'Bola', '08012345679', 'bola@example.com', '', 'active')",
  ).run();
  DB.prepare(
    "INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo) VALUES ('OCA-2026-001-DIG', 'OCA-2026-001', 'digital-marketing', 'Digital Marketing', 10000000)",
  ).run();
  DB.prepare(
    "INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo) VALUES ('OCA-2026-002-GRA', 'OCA-2026-002', 'graphic-design', 'Graphic Design', 6000000)",
  ).run();
  return { DB, IP_SALT: "test-salt" };
}

function request(cookie, body, headers = {}) {
  return new Request("https://ict.ocatech.workers.dev/api/portal/topic-progress", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie, ...headers },
    body: JSON.stringify(body),
  });
}

test("a student can tick, read back and untick a topic", async () => {
  const env = freshEnv();
  const token = await createSession(env.DB, "OCA-2026-001");
  const cookie = createSessionCookie(token).split(";")[0];

  const tick = await saveTopic({
    request: request(cookie, { enrolment_id: "OCA-2026-001-DIG", topic_index: 1, completed: true }),
    env,
  });
  assert.equal(tick.status, 200);

  const me = await portalMe({
    request: new Request("https://ict.ocatech.workers.dev/api/portal/me", { headers: { Cookie: cookie } }),
    env,
  });
  const data = await me.json();
  assert.deepEqual(data.student.enrolments[0].topic_progress, { 1: true });

  const untick = await saveTopic({
    request: request(cookie, { enrolment_id: "OCA-2026-001-DIG", topic_index: 1, completed: false }),
    env,
  });
  assert.equal(untick.status, 200);
  const rows = await env.DB.prepare("SELECT COUNT(*) AS total FROM topic_progress").first();
  assert.equal(rows.total, 0);
});

test("module courses accept module topic ticks and return module data", async () => {
  const env = freshEnv();
  env.DB.prepare(
    "INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo) VALUES ('OCA-2026-001-CER', 'OCA-2026-001', 'certificate-in-computer-application', 'Certificate in Computer Application', 3000000)",
  ).run();
  const token = await createSession(env.DB, "OCA-2026-001");
  const cookie = createSessionCookie(token).split(";")[0];
  const cert = config.courseCatalog["certificate-in-computer-application"];
  const topicCount = cert.modules.reduce((total, item) => total + item.topics.length, 0);
  assert.ok(topicCount > cert.outcomes.length, "certificate module topics should exceed flat outcomes");

  const tick = await saveTopic({
    request: request(cookie, { enrolment_id: "OCA-2026-001-CER", topic_index: topicCount - 1, completed: true }),
    env,
  });
  assert.equal(tick.status, 200);

  const tooFar = await saveTopic({
    request: request(cookie, { enrolment_id: "OCA-2026-001-CER", topic_index: topicCount, completed: true }),
    env,
  });
  assert.equal(tooFar.status, 400);

  const me = await portalMe({
    request: new Request("https://ict.ocatech.workers.dev/api/portal/me", { headers: { Cookie: cookie } }),
    env,
  });
  const data = await me.json();
  const enrolment = data.student.enrolments.find((item) => item.enrolment_id === "OCA-2026-001-CER");
  assert.equal(enrolment.modules.length, cert.modules.length);
  assert.deepEqual(enrolment.topic_progress, { [topicCount - 1]: true });
});

test("topic ticks are refused without a session, for another student, or out of range", async () => {
  const env = freshEnv();
  const token = await createSession(env.DB, "OCA-2026-001");
  const cookie = createSessionCookie(token).split(";")[0];

  const signedOut = await saveTopic({
    request: new Request("https://ict.ocatech.workers.dev/api/portal/topic-progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enrolment_id: "OCA-2026-001-DIG", topic_index: 0, completed: true }),
    }),
    env,
  });
  assert.equal(signedOut.status, 401);

  const otherStudent = await saveTopic({
    request: request(cookie, { enrolment_id: "OCA-2026-002-GRA", topic_index: 0, completed: true }),
    env,
  });
  assert.equal(otherStudent.status, 404);

  const outOfRange = await saveTopic({
    request: request(cookie, { enrolment_id: "OCA-2026-001-DIG", topic_index: 999, completed: true }),
    env,
  });
  assert.equal(outOfRange.status, 400);

  const rows = await env.DB.prepare("SELECT COUNT(*) AS total FROM topic_progress").first();
  assert.equal(rows.total, 0);
});

test("the worker routes topic progress and refuses a cross-site post", async () => {
  const env = freshEnv();
  const token = await createSession(env.DB, "OCA-2026-001");
  const cookie = createSessionCookie(token).split(";")[0];

  const sameOrigin = await worker.fetch(
    request(
      cookie,
      { enrolment_id: "OCA-2026-001-DIG", topic_index: 0, completed: true },
      { Origin: "https://ict.ocatech.workers.dev" },
    ),
    env,
    { waitUntil() {} },
  );
  assert.equal(sameOrigin.status, 200);

  const crossSite = await worker.fetch(
    request(
      cookie,
      { enrolment_id: "OCA-2026-001-DIG", topic_index: 1, completed: true },
      { Origin: "https://example.com" },
    ),
    env,
    { waitUntil() {} },
  );
  assert.equal(crossSite.status, 403);
});
