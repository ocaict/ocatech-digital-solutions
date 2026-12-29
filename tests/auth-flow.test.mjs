// End-to-end auth flow against the real schema.
//
// These tests call the actual request handlers with a real SQLite database and a
// stubbed environment, so query text, bindings and column names are all verified.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { onRequestPost as login } from "../functions/api/auth/login.js";
import { onRequestPost as activate } from "../functions/api/auth/activate.js";
import { onRequestPost as forgot } from "../functions/api/auth/forgot.js";
import { onRequestPost as resetPassword } from "../functions/api/auth/reset.js";
import { onRequestPost as changePassword } from "../functions/api/portal/change-password.js";
import { onRequestPost as logout } from "../functions/api/portal/logout.js";
import { onRequestGet as portalMe } from "../functions/api/portal/me.js";
import { createAccountSession } from "../functions/lib/accounts.js";
import {
  ADMIN_COOKIE_NAME,
  COOKIE_NAME,
  createAdminSession,
  createSession,
  createSessionCookie,
} from "../functions/lib/auth.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  return {
    DB,
    IP_SALT: "test-salt",
    PIN_ITERATIONS: "1000", // keep the suite fast; production uses the default
  };
}

function makeRequest(body, headers = {}) {
  return new Request("https://example.test/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

function cookieFrom(response) {
  return response.headers.get("set-cookie") || "";
}

function sessionToken(response) {
  const match = cookieFrom(response).match(/=([^;]+)/);
  return match ? match[1] : null;
}

function enrol(env, { id = "OCA-2026-001", email = "ada@example.com", phone = "08165321429" } = {}) {
  env.DB.prepare(`
    INSERT INTO students (student_id, name, phone, email, password_hash, status)
    VALUES (?, 'Ada Lovelace', ?, ?, '', 'active')
  `).bind(id, phone, email).run();
  return id;
}

async function issueCode(env, studentId, kind = "activate") {
  const { issueAuthToken } = await import("../functions/lib/auth.js");
  return issueAuthToken(env.DB, studentId, kind, 60_000);
}

/* ---------------------------------------------------------------- */

test("the real schema loads cleanly", () => {
  const env = freshEnv();
  const tables = env.DB.raw
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all()
    .map((row) => row.name);

  for (const expected of [
    "students", "auth_tokens", "portal_sessions", "ledger_entries",
    "admin_audit", "counters", "usage",
  ]) {
    assert.ok(tables.includes(expected), `missing table: ${expected}`);
  }
});

test("an unactivated account cannot sign in with any password", async () => {
  const env = freshEnv();
  enrol(env);
  const response = await login({
    request: makeRequest({ email: "ada@example.com", password: "Harbour!26" }),
    env,
  });
  assert.equal(response.status, 401);
  const body = await response.json();
  assert.equal(body.ok, false);
  assert.equal(cookieFrom(response), "");
});

test("activation sets a password, verifies the email and signs in", async () => {
  const env = freshEnv();
  enrol(env);
  const { code } = await issueCode(env, "OCA-2026-001");

  const response = await activate({
    request: makeRequest({ email: "ada@example.com", code, password: "Harbour!26" }),
    env,
  });
  assert.equal(response.status, 200, await response.clone().text());

  const body = await response.json();
  assert.equal(body.ok, true);
  assert.ok(sessionToken(response), "a session cookie must be set");

  const row = env.DB.raw
    .prepare("SELECT password_hash, email_verified_at, email_verified_by FROM students WHERE student_id = 'OCA-2026-001'")
    .get();
  assert.ok(row.password_hash.startsWith("pbkdf2-sha256$"));
  assert.ok(row.email_verified_at);
  assert.equal(row.email_verified_by, "desk");
});

test("the activation code can only be used once", async () => {
  const env = freshEnv();
  enrol(env);
  const { code } = await issueCode(env, "OCA-2026-001");

  const first = await activate({
    request: makeRequest({ email: "ada@example.com", code, password: "Harbour!26" }),
    env,
  });
  assert.equal(first.status, 200);

  const second = await activate({
    request: makeRequest({ email: "ada@example.com", code, password: "Mango#2026" }),
    env,
  });
  assert.equal(second.status, 400);
});

test("a code issued for one student does not activate another", async () => {
  const env = freshEnv();
  enrol(env, { id: "OCA-2026-001", email: "ada@example.com", phone: "08165321429" });
  enrol(env, { id: "OCA-2026-002", email: "grace@example.com", phone: "08165321430" });
  const { code } = await issueCode(env, "OCA-2026-001");

  const response = await activate({
    request: makeRequest({ email: "grace@example.com", code, password: "Harbour!26" }),
    env,
  });
  assert.equal(response.status, 400);
});

test("a weak password is refused at activation", async () => {
  const env = freshEnv();
  enrol(env);
  const { code } = await issueCode(env, "OCA-2026-001");

  const response = await activate({
    request: makeRequest({ email: "ada@example.com", code, password: "short" }),
    env,
  });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.match(body.message, /at least 8 characters/);
});

test("sign-in succeeds after activation and rejects the wrong password", async () => {
  const env = freshEnv();
  enrol(env);
  const { code } = await issueCode(env, "OCA-2026-001");
  await activate({
    request: makeRequest({ email: "ada@example.com", code, password: "Harbour!26" }),
    env,
  });

  const good = await login({
    request: makeRequest({ email: "ADA@Example.com", password: "Harbour!26" }),
    env,
  });
  assert.equal(good.status, 200);
  assert.ok(sessionToken(good));

  const bad = await login({
    request: makeRequest({ email: "ada@example.com", password: "wrong passphrase" }),
    env,
  });
  assert.equal(bad.status, 401);
});

test("an unknown email and a wrong password are indistinguishable", async () => {
  const env = freshEnv();
  enrol(env);
  const { code } = await issueCode(env, "OCA-2026-001");
  await activate({
    request: makeRequest({ email: "ada@example.com", code, password: "Harbour!26" }),
    env,
  });

  const unknown = await login({
    request: makeRequest({ email: "nobody@example.com", password: "Harbour!26" }),
    env,
  });
  const wrong = await login({
    request: makeRequest({ email: "ada@example.com", password: "Harbour!26s" }),
    env,
  });

  assert.equal(unknown.status, wrong.status);
  assert.deepEqual(await unknown.json(), await wrong.json());
});

test("a suspended account cannot sign in even with the right password", async () => {
  const env = freshEnv();
  enrol(env);
  const { code } = await issueCode(env, "OCA-2026-001");
  await activate({
    request: makeRequest({ email: "ada@example.com", code, password: "Harbour!26" }),
    env,
  });

  env.DB.prepare("UPDATE students SET status = 'suspended' WHERE student_id = ?")
    .bind("OCA-2026-001").run();

  const response = await login({
    request: makeRequest({ email: "ada@example.com", password: "Harbour!26" }),
    env,
  });
  assert.equal(response.status, 403);
});

test("repeated failures lock the account", async () => {
  const env = freshEnv();
  enrol(env);
  const { code } = await issueCode(env, "OCA-2026-001");
  await activate({
    request: makeRequest({ email: "ada@example.com", code, password: "Harbour!26" }),
    env,
  });

  for (let i = 0; i < 5; i += 1) {
    await login({
      request: makeRequest({ email: "ada@example.com", password: `wrong-${i}` }),
      env,
    });
  }

  const locked = await login({
    request: makeRequest({ email: "ada@example.com", password: "Harbour!26" }),
    env,
  });
  assert.equal(locked.status, 429);
});

test("a reset code replaces the password and ends old sessions", async () => {
  const env = freshEnv();
  enrol(env);
  const { code } = await issueCode(env, "OCA-2026-001");
  const first = await activate({
    request: makeRequest({ email: "ada@example.com", code, password: "Harbour!26" }),
    env,
  });
  const oldToken = sessionToken(first);
  assert.ok(oldToken);

  const { code: resetCode } = await issueCode(env, "OCA-2026-001", "reset");
  const reset = await activate({
    request: makeRequest({ email: "ada@example.com", code: resetCode, password: "Mango#2026" }),
    env,
  });
  assert.equal(reset.status, 200);

  const oldSession = env.DB.raw
    .prepare("SELECT COUNT(*) AS n FROM portal_sessions WHERE token = ?")
    .get(oldToken);
  assert.equal(oldSession.n, 0, "old sessions must be revoked");

  const oldPassword = await login({
    request: makeRequest({ email: "ada@example.com", password: "Harbour!26" }),
    env,
  });
  assert.equal(oldPassword.status, 401);

  const newPassword = await login({
    request: makeRequest({ email: "ada@example.com", password: "Mango#2026" }),
    env,
  });
  assert.equal(newPassword.status, 200);
});

test("an unverified account keeps its activation code after a failed attempt", async () => {
  const env = freshEnv();
  enrol(env);
  const { code } = await issueCode(env, "OCA-2026-001");

  const wrongCode = await activate({
    request: makeRequest({ email: "ada@example.com", code: "ZZZZZ-ZZZZZ", password: "Harbour!26" }),
    env,
  });
  assert.equal(wrongCode.status, 400);

  const real = await activate({
    request: makeRequest({ email: "ada@example.com", code, password: "Harbour!26" }),
    env,
  });
  assert.equal(real.status, 200);
});

/* ---------------------------------------------------------------- */
/* Changing a password, including the legacy PIN migration           */
/* ---------------------------------------------------------------- */

async function signedInRequest(env, studentId, body) {
  const token = await createSession(env.DB, studentId);
  const cookie = createSessionCookie(token).split(";")[0];
  return {
    token,
    request: new Request("https://example.test/api/portal/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify(body),
    }),
  };
}

test("a signed-in student can change their password and keeps their own session", async () => {
  const env = freshEnv();
  enrol(env);
  const { code } = await issueCode(env, "OCA-2026-001");
  await activate({
    request: makeRequest({ email: "ada@example.com", code, password: "Harbour!26" }),
    env,
  });

  const { token, request } = await signedInRequest(env, "OCA-2026-001", {
    currentPassword: "Harbour!26",
    newPassword: "Mango#2026",
  });

  const response = await changePassword({ request, env });
  assert.equal(response.status, 200, await response.clone().text());

  const own = env.DB.raw
    .prepare("SELECT COUNT(*) AS n FROM portal_sessions WHERE student_id = ?")
    .get("OCA-2026-001");
  assert.equal(own.n, 1, "the current session survives");

  const loginNew = await login({
    request: makeRequest({ email: "ada@example.com", password: "Mango#2026" }),
    env,
  });
  assert.equal(loginNew.status, 200);
  assert.ok(token);
});

test("an account with no password cannot change one", async () => {
  const env = freshEnv();
  enrol(env); // created at the desk but never activated

  const { request } = await signedInRequest(env, "OCA-2026-001", {
    currentPassword: "Harbour!26",
    newPassword: "Mango#2026",
  });

  const response = await changePassword({ request, env });
  assert.equal(response.status, 400);
});

test("changing a password requires the current one", async () => {
  const env = freshEnv();
  enrol(env);
  const { code } = await issueCode(env, "OCA-2026-001");
  await activate({
    request: makeRequest({ email: "ada@example.com", code, password: "Harbour!26" }),
    env,
  });

  const { request } = await signedInRequest(env, "OCA-2026-001", {
    currentPassword: "not the password",
    newPassword: "Mango#2026",
  });

  const response = await changePassword({ request, env });
  assert.equal(response.status, 400);
});

test("changing a password without a session is refused", async () => {
  const env = freshEnv();
  const request = new Request("https://example.test/api/portal/change-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ currentPassword: "x", newPassword: "Mango#2026" }),
  });
  const response = await changePassword({ request, env });
  assert.equal(response.status, 401);
});

/* ---------------------------------------------------------------- */

test("the retired PIN endpoint is no longer routed", async () => {
  const env = freshEnv();
  const request = new Request("https://example.test/api/portal/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "08165321429", pin: "4821" }),
  });

  const worker = (await import("../functions/worker.js")).default;
  const response = await worker.fetch(request, env, { waitUntil() {} });
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("set-cookie"), null);
});

test("self-service forgot and reset never enumerate emails, issue a single-use code, and rate-limit repeats", async () => {
  const env = freshEnv();
  env.RESEND_API_KEY = "re_test_key";
  env.RESEND_FROM = "OCATECH <no-reply@ocatech.com.ng>";
  enrol(env);
  const { code: actCode } = await issueCode(env, "OCA-2026-001");
  await activate({
    request: makeRequest({ email: "ada@example.com", code: actCode, password: "Harbour!26" }),
    env,
  });

  const sent = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("api.resend.com/emails")) {
      sent.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ id: "reset-email" }), { status: 200 });
    }
    throw new Error(`unexpected fetch: ${url}`);
  };

  try {
    // Unknown email and registered email return identical HTTP 200 wording.
    const unknownRes = await forgot({
      request: makeRequest({ email: "stranger@example.com" }),
      env,
    });
    const realRes = await forgot({
      request: makeRequest({ email: "ada@example.com" }),
      env,
    });
    assert.equal(unknownRes.status, 200);
    assert.equal(realRes.status, 200);
    assert.equal((await unknownRes.json()).message, (await realRes.json()).message);
    assert.equal(sent.length, 1, "only the registered student gets a reset email");

    const codeMatch = sent[0].text.match(/reset code manually:\s+([A-Z0-9]{5}-[A-Z0-9]{5})/);
    assert.ok(codeMatch, "reset email contains the 10-char code");
    const resetCode = codeMatch[1];

    // Complete password reset using /api/auth/reset.
    const complete = await resetPassword({
      request: makeRequest({ email: "ada@example.com", code: resetCode, password: "Mountain@9" }),
      env,
    });
    assert.equal(complete.status, 200);

    // Old password fails; new password signs in.
    const oldLogin = await login({
      request: makeRequest({ email: "ada@example.com", password: "Harbour!26" }),
      env,
    });
    const newLogin = await login({
      request: makeRequest({ email: "ada@example.com", password: "Mountain@9" }),
      env,
    });
    assert.equal(oldLogin.status, 401);
    assert.equal(newLogin.status, 200);

    // Code is single-use.
    const replay = await resetPassword({
      request: makeRequest({ email: "ada@example.com", code: resetCode, password: "River$2027" }),
      env,
    });
    assert.equal(replay.status, 400);

    // Per-email limit (3 requests/hour) throttles extra sends while still returning 200 without leaking existence.
    for (let i = 0; i < 4; i += 1) {
      const r = await forgot({
        request: makeRequest({ email: "ada@example.com" }),
        env,
      });
      assert.equal(r.status, 200);
    }
    assert.equal(sent.length, 3, "email reset limit caps sends at 3 per hour");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("the student dashboard page requires a session and sends visitors to sign in", async () => {
  const env = freshEnv();
  const studentId = enrol(env);
  const { default: worker } = await import("../functions/worker.js");

  env.ASSETS = {
    async fetch() {
      return new Response("<main>dashboard</main>", {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    },
  };

  const pageRequest = (headers = {}) =>
    new Request("https://ict.ocatech.workers.dev/portal/", { headers });

  const signedOut = await worker.fetch(pageRequest(), env, { waitUntil() {} });
  assert.equal(signedOut.status, 302);
  assert.equal(new URL(signedOut.headers.get("location")).pathname, "/portal/login/");
  assert.equal(signedOut.headers.get("cache-control"), "no-store");

  env.DB.prepare("INSERT INTO accounts (id, email, name, password_hash, status) VALUES (1, 'ada@example.com', 'Ada Lovelace', 'h', 'active')").run();
  env.DB.prepare("UPDATE students SET account_id = 1 WHERE student_id = ?").bind(studentId).run();
  const token = await createAccountSession(env.DB, 1);
  const cookie = `${COOKIE_NAME}=${token}`;
  const signedIn = await worker.fetch(pageRequest({ Cookie: cookie }), env, { waitUntil() {} });
  assert.equal(signedIn.status, 200);
  assert.match(await signedIn.text(), /My learning/);
  assert.equal(signedIn.headers.get("cache-control"), "private, no-store");

  const adminToken = await createAdminSession(env.DB);
  const admin = await worker.fetch(
    pageRequest({ Cookie: `${ADMIN_COOKIE_NAME}=${adminToken}` }),
    env,
    { waitUntil() {} },
  );
  assert.equal(admin.status, 302);
  assert.equal(new URL(admin.headers.get("location")).pathname, "/staff/");
});

test("a cookie reused after logout is refused with 401", async () => {
  const env = freshEnv();
  const studentId = enrol(env);
  const token = await createSession(env.DB, studentId);

  const out = await logout({
    request: new Request("https://example.test/api/portal/logout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `${COOKIE_NAME}=${token}`,
      },
      body: "{}",
    }),
    env,
  });
  assert.equal(out.status, 200);

  const reused = await portalMe({
    request: new Request("https://example.test/api/portal/me", {
      headers: { Cookie: `${COOKIE_NAME}=${token}` },
    }),
    env,
  });
  assert.equal(reused.status, 401);
});

test("signing out deletes the hashed session row and clears the cookie", async () => {
  const env = freshEnv();
  const studentId = enrol(env);
  const token = await createSession(env.DB, studentId);
  assert.equal(
    env.DB.raw.prepare("SELECT COUNT(*) AS n FROM portal_sessions").get().n,
    1,
  );

  const res = await logout({
    request: new Request("https://example.test/api/portal/logout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `${COOKIE_NAME}=${token}`,
      },
      body: "{}",
    }),
    env,
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("Set-Cookie") || "", /Max-Age=0/);
  assert.equal(
    env.DB.raw.prepare("SELECT COUNT(*) AS n FROM portal_sessions").get().n,
    0,
    "the session row must be deleted by its stored hash",
  );
});
