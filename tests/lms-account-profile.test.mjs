// Phase 3.6b learner account pages and profile settings smoke test.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import worker from "../functions/worker.js";
import { createAccountSession } from "../functions/lib/accounts.js";
import { hashSecret, verifySecret } from "../functions/lib/auth.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
const ORIGIN = "https://ict.ocatech.workers.dev";
const COOKIE = "__Host-ocatech_portal_session";

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  return { DB, RESEND_API_KEY: "test-key", RESEND_FROM: "OCATECH <no-reply@ocatech.com.ng>", PIN_ITERATIONS: "1000" };
}

function get(pathname, cookie = "") {
  return new Request(`${ORIGIN}${pathname}`, { headers: cookie ? { Cookie: cookie } : {} });
}

function postForm(pathname, cookie, fields) {
  return new Request(`${ORIGIN}${pathname}`, {
    method: "POST",
    headers: {
      Cookie: cookie,
      Origin: ORIGIN,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(fields).toString(),
  });
}

async function fetchWorker(request, env) {
  return worker.fetch(request, env, { waitUntil() {} });
}

test("account pages render and profile details, password and email change work", async (t) => {
  const env = freshEnv();
  const DB = env.DB;
  const oldHash = await hashSecret("OldPass123!", 1000);
  DB.prepare(
    "INSERT INTO accounts (id, email, name, phone, password_hash, status, email_verified_at) VALUES (1, 'ada@example.com', 'Ada One', '08012345678', ?, 'active', datetime('now'))",
  ).bind(oldHash).run();
  DB.prepare(
    "INSERT INTO students (student_id, name, phone, email, account_id) VALUES ('OCA-1', 'Ada One', '08012345678', 'ada@example.com', 1)",
  ).run();
  const token = await createAccountSession(DB, 1);
  const cookie = `${COOKIE}=${token}`;

  for (const page of ["/portal/", "/portal/courses/", "/portal/quizzes/", "/portal/certificates/", "/portal/profile/"]) {
    const res = await fetchWorker(get(page, cookie), env);
    assert.equal(res.status, 200, page);
    const html = await res.text();
    assert.match(html, /My learning/);
    assert.match(html, /Profile/);
  }

  // Update name and phone.
  let res = await fetchWorker(
    postForm("/portal/profile/", cookie, { action: "details", name: "Ada Updated", phone: "08161234567" }),
    env,
  );
  assert.equal(res.status, 303);
  assert.match(res.headers.get("location"), /saved=details/);
  let account = await DB.prepare("SELECT name, phone FROM accounts WHERE id = 1").first();
  assert.equal(account.name, "Ada Updated");
  assert.equal(account.phone, "08161234567");
  const student = await DB.prepare("SELECT name, phone FROM students WHERE student_id = 'OCA-1'").first();
  assert.equal(student.name, "Ada Updated");
  assert.equal(student.phone, "08161234567");

  // Wrong current password is refused; right one changes the hash and keeps this session.
  res = await fetchWorker(
    postForm("/portal/profile/", cookie, {
      action: "password",
      current_password: "WrongPass123!",
      new_password: "NewPass123!",
      confirm_password: "NewPass123!",
    }),
    env,
  );
  assert.match(res.headers.get("location"), /error=current_password_wrong/);

  res = await fetchWorker(
    postForm("/portal/profile/", cookie, {
      action: "password",
      current_password: "OldPass123!",
      new_password: "NewPass123!",
      confirm_password: "NewPass123!",
    }),
    env,
  );
  assert.equal(res.status, 303);
  assert.match(res.headers.get("location"), /saved=password/);
  const row = await DB.prepare("SELECT password_hash FROM accounts WHERE id = 1").first();
  const check = await verifySecret("NewPass123!", row.password_hash, { iterations: 1000 });
  assert.equal(check.ok, true);
  const home = await fetchWorker(get("/portal/", cookie), env);
  assert.equal(home.status, 200, "current session stays valid");

  // Email change: code goes to the new address, notice goes to the old one.
  const sent = [];
  const realFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("api.resend.com")) {
      sent.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ id: "email_1" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return realFetch(url, init);
  };

  res = await fetchWorker(
    postForm("/portal/profile/", cookie, {
      action: "email-request",
      current_password: "NewPass123!",
      new_email: "ada.new@example.com",
    }),
    env,
  );
  assert.match(res.headers.get("location"), /sent=email_sent/);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to[0], "ada.new@example.com");
  const code = String(sent[0].text).match(/\b(\d{6})\b/)?.[1];
  assert.ok(code, "email contains a 6-digit code");
  account = await DB.prepare("SELECT pending_email FROM accounts WHERE id = 1").first();
  assert.equal(account.pending_email, "ada.new@example.com");

  res = await fetchWorker(postForm("/portal/profile/", cookie, { action: "email-confirm", code }), env);
  assert.match(res.headers.get("location"), /saved=email/);
  account = await DB.prepare("SELECT email, pending_email FROM accounts WHERE id = 1").first();
  assert.equal(account.email, "ada.new@example.com");
  assert.equal(account.pending_email, null);
  assert.equal(sent.length, 2);
  assert.equal(sent[1].to[0], "ada@example.com", "old address gets a security notice");
});
