// One account for students and non-students (migration 032).
// Calls the real handlers against the real schema with a stubbed Resend sender.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { onRequestPost as register } from "../functions/api/auth/register.js";
import { onRequestPost as verifyAccount } from "../functions/api/auth/verify-account.js";
import { onRequestPost as resendVerification } from "../functions/api/auth/resend-verification.js";
import { onRequestPost as login } from "../functions/api/auth/login.js";
import { onRequestPost as forgot } from "../functions/api/auth/forgot.js";
import { onRequestPost as resetPassword } from "../functions/api/auth/reset.js";
import { onRequestPost as changePassword } from "../functions/api/portal/change-password.js";
import { onRequestPost as logout } from "../functions/api/portal/logout.js";
import { onRequestGet as portalMe } from "../functions/api/portal/me.js";
import { COOKIE_NAME, ADMIN_COOKIE_NAME, hashSecret } from "../functions/lib/auth.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  return {
    DB,
    IP_SALT: "test-salt",
    PIN_ITERATIONS: "1000",
    RESEND_API_KEY: "re_test_key",
    RESEND_FROM: "OCATECH <no-reply@ocatech.com.ng>",
  };
}

function req(urlPath, body, headers = {}) {
  return new Request(`https://example.test${urlPath}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

function cookieHeader(response) {
  return (response.headers.get("set-cookie") || "").split(";")[0];
}

async function withResend(fn) {
  const sent = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("api.resend.com/emails")) {
      sent.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ id: "test-email" }), { status: 200 });
    }
    throw new Error(`unexpected fetch: ${url}`);
  };
  try {
    await fn(sent);
  } finally {
    globalThis.fetch = original;
  }
}

function codeFromEmail(emailBody) {
  return String(emailBody.text || "")
    .split("\n")
    .map((line) => line.trim())
    .find((line) => /^\d{6}$/.test(line));
}

const MEMBER = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  phone: "",
  password: "Harbour!26",
};

async function registerAndVerify(env, who = MEMBER) {
  let code = "";
  await withResend(async (sent) => {
    const res = await register({ request: req("/api/auth/register", who), env });
    assert.equal(res.status, 200, await res.clone().text());
    assert.equal(sent.length, 1);
    code = codeFromEmail(sent[0]);
    assert.ok(code, "email contains a 6-digit code");
  });
  const verified = await verifyAccount({
    request: req("/api/auth/verify-account", { email: who.email, code }),
    env,
  });
  assert.equal(verified.status, 200, await verified.clone().text());
  return verified;
}

/* ---------------------------------------------------------------- */

test("new database includes account tables", () => {
  const env = freshEnv();
  const tables = env.DB.raw
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all()
    .map((row) => row.name);
  for (const name of ["accounts", "account_sessions", "account_tokens"]) {
    assert.ok(tables.includes(name), `missing table: ${name}`);
  }
});

test("a member can sign up, confirm the email code and open the portal", async () => {
  const env = freshEnv();
  let code = "";
  await withResend(async (sent) => {
    const res = await register({ request: req("/api/auth/register", MEMBER), env });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(sent.length, 1);
    assert.match(sent[0].text, /6-digit|code/i);
    code = codeFromEmail(sent[0]);
  });

  const account = env.DB.raw.prepare("SELECT * FROM accounts WHERE email = ?").get("ada@example.com");
  assert.ok(account, "account row created");
  assert.equal(account.email_verified_at, null, "email is not confirmed yet");

  const wrong = await verifyAccount({
    request: req("/api/auth/verify-account", { email: "ada@example.com", code: "000000" }),
    env,
  });
  assert.equal(wrong.status, 400);

  const verified = await verifyAccount({
    request: req("/api/auth/verify-account", { email: "ada@example.com", code }),
    env,
  });
  assert.equal(verified.status, 200);
  const cookie = cookieHeader(verified);
  assert.match(cookie, new RegExp(`^${COOKIE_NAME}=`));

  const verifiedRow = env.DB.raw.prepare("SELECT email_verified_at FROM accounts WHERE id = ?").get(account.id);
  assert.ok(verifiedRow.email_verified_at);

  // The code is single-use.
  const replay = await verifyAccount({
    request: req("/api/auth/verify-account", { email: "ada@example.com", code }),
    env,
  });
  assert.equal(replay.status, 400);

  const me = await portalMe({
    request: new Request("https://example.test/api/portal/me", { headers: { Cookie: cookie } }),
    env,
  });
  assert.equal(me.status, 200);
  const meBody = await me.json();
  assert.equal(meBody.ok, true);
  assert.equal(meBody.student, null);
  assert.equal(meBody.account.email, "ada@example.com");
  assert.equal(meBody.account.is_student, false);
  assert.deepEqual(meBody.webinars, []);
});

test("sign-in needs a confirmed email and accepts the password after that", async () => {
  const env = freshEnv();
  await withResend(async () => {
    await register({ request: req("/api/auth/register", MEMBER), env });
  });

  const early = await login({
    request: req("/api/auth/login", { email: MEMBER.email, password: MEMBER.password }),
    env,
  });
  assert.equal(early.status, 403);
  const earlyBody = await early.json();
  assert.equal(earlyBody.needsVerification, true);

  // Confirm with the same pending code, then sign in with the password.
  const code = await (async () => {
    // Issue a fresh code through the resend endpoint after clearing the cooldown.
    env.DB.raw.prepare("UPDATE account_tokens SET created_at = '2000-01-01T00:00:00.000Z' WHERE kind = 'verify'").run();
    let next = "";
    await withResend(async (sent) => {
      await resendVerification({ request: req("/api/auth/resend-verification", { email: MEMBER.email }), env });
      next = codeFromEmail(sent[0]);
    });
    return next;
  })();

  const verified = await verifyAccount({
    request: req("/api/auth/verify-account", { email: MEMBER.email, code }),
    env,
  });
  assert.equal(verified.status, 200);

  const ok = await login({
    request: req("/api/auth/login", { email: "ADA@Example.com", password: MEMBER.password }),
    env,
  });
  assert.equal(ok.status, 200);
  assert.ok(cookieHeader(ok));

  const wrong = await login({
    request: req("/api/auth/login", { email: MEMBER.email, password: "Wrong!Pass9" }),
    env,
  });
  assert.equal(wrong.status, 401);
});

test("sign-up hides whether the email is new and a repeat sends a sign-in code", async () => {
  const env = freshEnv();
  await registerAndVerify(env);

  // Second sign-up with the same email: clear cooldown so a code is sent.
  env.DB.raw.prepare("UPDATE account_tokens SET created_at = '2000-01-01T00:00:00.000Z' WHERE kind = 'verify'").run();
  let resentCode = "";
  await withResend(async (sent) => {
    const again = await register({
      request: req("/api/auth/register", { ...MEMBER, password: "Another!26" }),
      env,
    });
    assert.equal(again.status, 200);
    const body = await again.json();
    assert.match(body.message, /Check your email/);
    assert.equal(sent.length, 1);
    assert.match(sent[0].subject, /sign-in code/i);
    resentCode = codeFromEmail(sent[0]);
  });

  // The sign-in code works for the already-verified account.
  const signedIn = await verifyAccount({
    request: req("/api/auth/verify-account", { email: MEMBER.email, code: resentCode }),
    env,
  });
  assert.equal(signedIn.status, 200);
  assert.ok(cookieHeader(signedIn));

  // A filled honeypot pretends success and writes nothing.
  let sentCount = 0;
  await withResend(async (sent) => {
    const bot = await register({
      request: req("/api/auth/register", { ...MEMBER, email: "bot@example.com", website: "spam.example" }),
      env,
    });
    assert.equal(bot.status, 200);
    sentCount = sent.length;
  });
  assert.equal(sentCount, 0);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM accounts WHERE email = 'bot@example.com'").get().n, 0);
});

test("a verified account claims an unlinked student row and sees its courses", async () => {
  const env = freshEnv();
  env.DB.prepare(`
    INSERT INTO students (student_id, name, phone, email, status)
    VALUES ('OCA-2026-001', 'Ada Lovelace', '08165321429', 'ada@example.com', 'active')
  `).run();
  env.DB.prepare(`
    INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, status, total_fee_kobo)
    VALUES ('OCA-2026-001-WEB', 'OCA-2026-001', 'web-development', 'Web Development', 'active', 0)
  `).run();

  const verified = await registerAndVerify(env);
  const cookie = cookieHeader(verified);

  const account = env.DB.raw.prepare("SELECT id FROM accounts WHERE email = 'ada@example.com'").get();
  const student = env.DB.raw.prepare("SELECT account_id, email_verified_at FROM students WHERE student_id = 'OCA-2026-001'").get();
  assert.equal(student.account_id, account.id);
  assert.ok(student.email_verified_at);

  const me = await portalMe({
    request: new Request("https://example.test/api/portal/me", { headers: { Cookie: cookie } }),
    env,
  });
  const body = await me.json();
  assert.equal(me.status, 200);
  assert.ok(body.student, "student data is returned");
  assert.equal(body.account.is_student, true);
  assert.equal(body.student.enrolments.length, 1);
  assert.equal(body.student.enrolments[0].course_slug, "web-development");
});

test("an account whose linked student is suspended cannot sign in", async () => {
  const env = freshEnv();
  env.DB.prepare(`
    INSERT INTO students (student_id, name, phone, email, status)
    VALUES ('OCA-2026-001', 'Ada Lovelace', '08165321429', 'ada@example.com', 'active')
  `).run();
  await registerAndVerify(env);
  env.DB.prepare("UPDATE students SET status = 'suspended' WHERE student_id = 'OCA-2026-001'").run();

  const res = await login({
    request: req("/api/auth/login", { email: MEMBER.email, password: MEMBER.password }),
    env,
  });
  assert.equal(res.status, 403);
});

test("resend has a 60-second cooldown and gives the same reply for unknown emails", async () => {
  const env = freshEnv();
  await withResend(async () => {
    await register({ request: req("/api/auth/register", MEMBER), env });
  });

  let sentCount = 0;
  await withResend(async (sent) => {
    const blocked = await resendVerification({ request: req("/api/auth/resend-verification", { email: MEMBER.email }), env });
    assert.equal(blocked.status, 200);
    const blockedBody = await blocked.json();
    assert.ok(blockedBody.retryAfter > 0);
    sentCount = sent.length;

    const stranger = await resendVerification({ request: req("/api/auth/resend-verification", { email: "stranger@example.com" }), env });
    assert.equal(stranger.status, 200);
    assert.equal((await stranger.json()).message, blockedBody.message);
    assert.equal(sent.length, sentCount, "no email for the cooldown or a stranger");
  });
});

test("member password reset by email replaces the password and ends old sessions", async () => {
  const env = freshEnv();
  const verified = await registerAndVerify(env);
  const oldCookie = cookieHeader(verified);

  let resetCode = "";
  await withResend(async (sent) => {
    const res = await forgot({ request: req("/api/auth/forgot", { email: MEMBER.email }), env });
    assert.equal(res.status, 200);
    assert.equal(sent.length, 1);
    const match = sent[0].text.match(/reset code manually:\s+([A-Z0-9]{5}-[A-Z0-9]{5})/);
    assert.ok(match, "reset email contains the 10-char code");
    resetCode = match[1];
  });

  const done = await resetPassword({
    request: req("/api/auth/reset", { email: MEMBER.email, code: resetCode, password: "Mountain@9" }),
    env,
  });
  assert.equal(done.status, 200, await done.clone().text());
  assert.ok(cookieHeader(done));

  const oldMe = await portalMe({
    request: new Request("https://example.test/api/portal/me", { headers: { Cookie: oldCookie } }),
    env,
  });
  assert.equal(oldMe.status, 401, "old sessions are revoked");

  const oldLogin = await login({ request: req("/api/auth/login", { email: MEMBER.email, password: MEMBER.password }), env });
  assert.equal(oldLogin.status, 401);
  const newLogin = await login({ request: req("/api/auth/login", { email: MEMBER.email, password: "Mountain@9" }), env });
  assert.equal(newLogin.status, 200);

  const replay = await resetPassword({
    request: req("/api/auth/reset", { email: MEMBER.email, code: resetCode, password: "River$2027" }),
    env,
  });
  assert.equal(replay.status, 400, "reset code is single-use");
});

test("a member can change the password and sign out", async () => {
  const env = freshEnv();
  const verified = await registerAndVerify(env);
  const cookie = cookieHeader(verified);

  const changed = await changePassword({
    request: new Request("https://example.test/api/portal/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ currentPassword: MEMBER.password, newPassword: "Mango#2026" }),
    }),
    env,
  });
  assert.equal(changed.status, 200, await changed.clone().text());

  const newLogin = await login({ request: req("/api/auth/login", { email: MEMBER.email, password: "Mango#2026" }), env });
  assert.equal(newLogin.status, 200);

  const out = await logout({
    request: new Request("https://example.test/api/portal/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: "{}",
    }),
    env,
  });
  assert.equal(out.status, 200);
  // Only the session created by newLogin remains; the signed-out one was removed.
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM account_sessions").get().n, 1);
  const oldMe = await portalMe({
    request: new Request("https://example.test/api/portal/me", { headers: { Cookie: cookie } }),
    env,
  });
  assert.equal(oldMe.status, 401);
});

test("portal me lists webinars booked on the account email", async () => {
  const env = freshEnv();
  const verified = await registerAndVerify(env);
  const cookie = cookieHeader(verified);
  const account = env.DB.raw.prepare("SELECT id FROM accounts WHERE email = ?").get(MEMBER.email);

  env.DB.prepare(`
    INSERT INTO webinar_sessions (id, title, status, scheduled_at, is_paid, price_display)
    VALUES (1, 'Practical AI for small business', 'scheduled', '2027-01-15 18:00:00', 0, '')
  `).run();
  env.DB.prepare(`
    INSERT INTO webinar_registrations (id, email, name, token_hash, account_id, verified_at)
    VALUES (1, 'ada@example.com', 'Ada Lovelace', 'hash-1', ?, datetime('now'))
  `).bind(account.id).run();
  env.DB.prepare(`
    INSERT INTO webinar_bookings (session_id, registration_id, verified_at)
    VALUES (1, 1, datetime('now'))
  `).run();

  const me = await portalMe({
    request: new Request("https://example.test/api/portal/me", { headers: { Cookie: cookie } }),
    env,
  });
  const body = await me.json();
  assert.equal(me.status, 200);
  assert.equal(body.webinars.length, 1);
  assert.equal(body.webinars[0].title, "Practical AI for small business");
  assert.equal(body.webinars[0].status, "scheduled");
  assert.equal(body.webinars[0].paid, true);
});

test("the portal page opens for a signed-in member with no student row", async () => {
  const env = freshEnv();
  const verified = await registerAndVerify(env);
  const cookie = cookieHeader(verified);
  const worker = (await import("../functions/worker.js")).default;
  env.ASSETS = {
    async fetch() {
      return new Response("<main>portal</main>", { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
    },
  };

  const signedIn = await worker.fetch(
    new Request("https://ict.ocatech.workers.dev/portal/", { headers: { Cookie: cookie } }),
    env,
    { waitUntil() {} },
  );
  assert.equal(signedIn.status, 200);
  assert.equal(signedIn.headers.get("cache-control"), "private, no-store");

  const signedOut = await worker.fetch(
    new Request("https://ict.ocatech.workers.dev/portal/"),
    env,
    { waitUntil() {} },
  );
  assert.equal(signedOut.status, 302);
  assert.equal(new URL(signedOut.headers.get("location")).pathname, "/portal/login/");
});

test("the new account routes are wired in the worker", async () => {
  const env = freshEnv();
  const worker = (await import("../functions/worker.js")).default;
  let code = "";
  await withResend(async (sent) => {
    const res = await worker.fetch(
      new Request("https://ict.ocatech.workers.dev/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(MEMBER),
      }),
      env,
      { waitUntil() {} },
    );
    assert.equal(res.status, 200, await res.clone().text());
    code = codeFromEmail(sent[0]);
  });
  assert.ok(code);

  const verify = await worker.fetch(
    new Request("https://ict.ocatech.workers.dev/api/auth/verify-account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: MEMBER.email, code }),
    }),
    env,
    { waitUntil() {} },
  );
  assert.equal(verify.status, 200);
});

test("account sign-up and confirm emails use the Apps Script relay when it is configured", async () => {
  const env = freshEnv();
  env.APPS_SCRIPT_URL = "https://script.google.com/macros/s/test/exec";
  env.APPS_SCRIPT_SECRET = "relay-secret-123";

  const sent = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url) === env.APPS_SCRIPT_URL) {
      sent.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    throw new Error(`unexpected fetch: ${url}`);
  };
  try {
    const res = await register({ request: req("/api/auth/register", MEMBER), env });
    assert.equal(res.status, 200, await res.clone().text());
    assert.equal(sent.length, 1, "the relay is used even when a verified Resend sender is configured");
    assert.equal(sent[0].to, MEMBER.email);
    assert.match(sent[0].subject, /Confirm your OCATECH account/);
    assert.match(sent[0].text, /confirm your new OCATECH account/i);
    const code = sent[0].text
      .split("\n")
      .map((line) => line.trim())
      .find((line) => /^\d{6}$/.test(line));
    assert.ok(code, "the relay email contains the 6-digit code");

    const verified = await verifyAccount({
      request: req("/api/auth/verify-account", { email: MEMBER.email, code }),
      env,
    });
    assert.equal(verified.status, 200, await verified.clone().text());
    assert.equal((await verified.json()).ok, true);
  } finally {
    globalThis.fetch = original;
  }
});

test("staff sign in with the same login form and get the staff dashboard", async () => {
  const env = freshEnv();
  const password = "StaffDesk!8";
  await env.DB.prepare(
    "INSERT INTO staff (staff_id, name, email, role, password_hash, active) VALUES (?, ?, ?, ?, ?, 1)",
  ).bind("STF-001", "Kunle Desk", "kunle@example.com", "desk", await hashSecret(password, 1000)).run();

  const res = await login({
    request: req("/api/auth/login", { email: "kunle@example.com", password }),
    env,
  });
  assert.equal(res.status, 200, await res.clone().text());
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.staff.role, "desk");
  assert.equal(body.redirect, "/instructor/dashboard/");
  const cookie = res.headers.get("set-cookie") || "";
  assert.ok(cookie.startsWith(`${ADMIN_COOKIE_NAME}=`), "staff session cookie is set");

  const wrong = await login({
    request: req("/api/auth/login", { email: "kunle@example.com", password: "Wrong!Pass9" }),
    env,
  });
  assert.equal(wrong.status, 401);
});
