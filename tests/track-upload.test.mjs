// Analytics beacons and upload storage must not let one caller consume the
// school's free allowances. These tests cover the page normalisation, the daily
// cap, and the pagination used to total a student's stored submissions.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { onRequestPost as track } from "../functions/api/track.js";
import { studentUsage } from "../functions/api/portal/upload.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  return { DB, IP_SALT: "test-salt" };
}

function post(env, body, ip = "102.89.0.1") {
  return track({
    request: new Request("https://ict.ocatech.workers.dev/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": ip },
      body: JSON.stringify(body),
    }),
    env,
  });
}

test("track stores one row per page and drops the query string", async () => {
  const env = freshEnv();
  const response = await post(env, { event: "whatsapp_click", page: "/courses/?track=web" });
  assert.equal(response.status, 200);

  const row = await env.DB.prepare("SELECT event, page, count FROM events").first();
  assert.deepEqual(row, { event: "whatsapp_click", page: "/courses/", count: 1 });

  await post(env, { event: "whatsapp_click", page: "/courses/?track=data" });
  const total = await env.DB.prepare("SELECT COALESCE(SUM(count), 0) AS total FROM events").first();
  assert.equal(total.total, 2, "the same page keeps one row with a rising count");
});

test("track ignores unknown events", async () => {
  const env = freshEnv();
  await post(env, { event: "delete_everything", page: "/" });
  const rows = await env.DB.prepare("SELECT COUNT(*) AS total FROM events").first();
  assert.equal(rows.total, 0);
});

test("track stops writing once one caller hits the daily cap", async () => {
  const env = freshEnv();
  for (let index = 0; index < 301; index += 1) {
    await post(env, { event: "apply_start", page: "/apply/" });
  }

  const events = await env.DB.prepare("SELECT COALESCE(SUM(count), 0) AS total FROM events").first();
  assert.equal(events.total, 300, "the cap drops the extra requests silently");

  const usage = await env.DB.prepare(
    "SELECT count FROM usage WHERE kind = 'track' AND ip_hash IS NOT NULL",
  ).first();
  assert.ok(usage.count >= 300);

  // A different visitor still gets their own allowance.
  await post(env, { event: "apply_start", page: "/apply/" }, "102.89.0.2");
  const after = await env.DB.prepare("SELECT COALESCE(SUM(count), 0) AS total FROM events").first();
  assert.equal(after.total, 301);
});

test("studentUsage follows R2 pagination instead of counting only page one", async () => {
  const pages = [
    {
      objects: [{ key: "submissions/OCA-2026-001/a.pdf", size: 1024 }],
      truncated: true,
      cursor: "next",
    },
    {
      objects: [
        { key: "submissions/OCA-2026-001/b.zip", size: 2048 },
        { key: "submissions/OCA-2026-001/c.png", size: 4096 },
      ],
      truncated: false,
    },
  ];
  const seen = [];
  const bucket = {
    async list({ prefix, cursor }) {
      assert.equal(prefix, "submissions/OCA-2026-001/");
      seen.push(cursor || null);
      return pages[seen.length - 1];
    },
  };

  const total = await studentUsage(bucket, "OCA-2026-001");
  assert.deepEqual(seen, [null, "next"]);
  assert.deepEqual(total, { bytes: 7168, objects: 3 });
});

test("studentUsage handles an empty prefix", async () => {
  const bucket = {
    async list() {
      return { objects: [], truncated: false };
    },
  };
  assert.deepEqual(await studentUsage(bucket, "OCA-2026-999"), { bytes: 0, objects: 0 });
});

test("student uploads stop at 4 MB and refuse archives", async () => {
  const { onRequestPost: upload } = await import("../functions/api/portal/upload.js");
  const { createSession, createSessionCookie } = await import("../functions/lib/auth.js");

  const env = freshEnv();
  env.DB.prepare(
    "INSERT INTO students (student_id, name, phone, email, password_hash, status) VALUES ('OCA-2026-001', 'Ada', '08012345678', 'ada@example.com', '', 'active')",
  ).run();
  const token = await createSession(env.DB, "OCA-2026-001");
  const cookie = createSessionCookie(token).split(";")[0];
  let puts = 0;
  env.BUCKET = {
    async list() { return { objects: [], truncated: false }; },
    async put() { puts += 1; },
  };

  const send = async (name, bytes) => {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(bytes)], { type: "application/octet-stream" }), name);
    form.append("purpose", "submissions");
    return upload({
      request: new Request("https://ict.ocatech.workers.dev/api/portal/upload", {
        method: "POST",
        headers: { Cookie: cookie },
        body: form,
      }),
      env,
    });
  };

  const archive = await send("work.zip", 10);
  assert.equal(archive.status, 400);
  assert.match((await archive.json()).message, /not permitted/);

  const tooBig = await send("work.pdf", 4 * 1024 * 1024 + 1);
  assert.equal(tooBig.status, 400);
  assert.match((await tooBig.json()).message, /4 MB/);

  const ok = await send("work.pdf", 10);
  assert.equal(ok.status, 200);
  assert.equal(puts, 1);
  const uploaded = await ok.json();
  const record = await env.DB.prepare(
    "SELECT purpose, uploader_type, student_id, original_name, content_type, size_bytes, status FROM storage_objects WHERE object_key = ?",
  ).bind(uploaded.key).first();
  assert.deepEqual(record, {
    purpose: "submissions",
    uploader_type: "student",
    student_id: "OCA-2026-001",
    original_name: "work.pdf",
    content_type: "application/pdf",
    size_bytes: 10,
    status: "active",
  });
});

test("upload removes the R2 object if D1 cannot register it", async () => {
  const { onRequestPost: upload } = await import("../functions/api/portal/upload.js");
  const { createSession, createSessionCookie } = await import("../functions/lib/auth.js");
  const env = freshEnv();
  env.DB.exec("DROP TABLE storage_objects");
  env.DB.prepare(
    "INSERT INTO students (student_id, name, phone, email, password_hash, status) VALUES ('OCA-2026-002', 'Ada', '08012345678', 'ada@example.com', '', 'active')",
  ).run();
  const token = await createSession(env.DB, "OCA-2026-002");
  let puts = 0;
  const deleted = [];
  env.BUCKET = {
    async list() { return { objects: [], truncated: false }; },
    async put() { puts += 1; },
    async delete(key) { deleted.push(key); },
  };
  const form = new FormData();
  form.append("file", new Blob(["hello"]), "project.pdf");
  form.append("purpose", "submissions");
  const response = await upload({
    request: new Request("https://ict.ocatech.workers.dev/api/portal/upload", {
      method: "POST",
      headers: { Cookie: createSessionCookie(token) },
      body: form,
    }),
    env,
  });
  assert.equal(response.status, 500);
  assert.equal(puts, 1);
  assert.equal(deleted.length, 1);
  assert.match((await response.json()).message, /Could not save/);
});
