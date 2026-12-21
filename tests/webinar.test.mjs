import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { onRequestGet as publicStatusGet } from "../functions/api/webinar/status.js";
import { onRequestPost as registerPost } from "../functions/api/webinar/register.js";
import { onRequestPost as joinPost } from "../functions/api/webinar/join.js";
import { onRequestPost as startPost } from "../functions/api/instructor/class/start.js";
import { onRequestPost as endPost } from "../functions/api/instructor/class/end.js";
import { onRequestGet as staffStatusGet } from "../functions/api/instructor/class/status.js";
import { onRequestGet as attendanceGet } from "../functions/api/instructor/class/attendance.js";
import { onRequestGet as pastSessionsGet } from "../functions/api/instructor/class/past-sessions.js";
import { onRequestPost as revokePost } from "../functions/api/webinar/revoke.js";
import { onRequestPost as schedulePost } from "../functions/api/instructor/class/schedule.js";
import { onRequestPost as publicSessionPost } from "../functions/api/instructor/class/public-session.js";
import { onRequestGet as calendarGet } from "../functions/api/webinar/calendar.ics.js";
import { onRequestGet as confirmGet } from "../functions/api/webinar/confirm.js";
import { onRequestGet as unsubscribeGet, onRequestPost as unsubscribePost } from "../functions/api/webinar/unsubscribe.js";
import { onRequestGet as exportGet } from "../functions/api/instructor/class/export.js";
import { onRequestPost as remindPost } from "../functions/api/instructor/class/remind.js";
import { onRequestPost as adminPost } from "../functions/api/portal/admin.js";
import { onRequestPost as markPaidPost } from "../functions/api/instructor/class/mark-paid.js";
import { onRequestPost as payInitPost } from "../functions/api/webinar/pay/init.js";
import { onRequestPost as payClaimPost } from "../functions/api/webinar/pay/claim.js";
import { onRequestPost as bookPost } from "../functions/api/webinar/book.js";
import { onRequestPost as waitlistPost } from "../functions/api/webinar/waitlist.js";
import { onRequestPost as cancelPost } from "../functions/api/instructor/class/cancel.js";
import { onRequestGet as payVerifyGet } from "../functions/api/webinar/pay/verify.js";
import worker from "../functions/worker.js";
import { ADMIN_COOKIE_NAME } from "../functions/lib/auth.js";
import { DEFAULT_HOST_EMAIL, WEBINAR_COOKIE_NAME, autoEndStaleSessions, signWebinarAction } from "../functions/lib/webinar.js";
import { sendWebinarReminders } from "../functions/lib/webinar-reminders.js";
import { sendNudgeEmails, sendSessionSummaries } from "../functions/lib/webinar-followups.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");

const HOST_EMAIL = "ocatechskill@gmail.com";
const HOST_PASSWORD = "MangoLamp!8";

const PRIVATE_KEY = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
}).privateKey;

function freshEnv(overrides = {}) {
  const DB = createD1();
  DB.exec(schemaSql);
  return {
    DB,
    IP_SALT: "test-salt",
    ADMIN_PASSWORD: "owner-secret-password",
    APPS_SCRIPT_URL: "https://script.google.com/macros/s/test/exec",
    APPS_SCRIPT_SECRET: "relay-secret-123",
    JAAS_PRIVATE_KEY: PRIVATE_KEY,
    JAAS_APP_ID: "vpaas-magic-cookie-test",
    JAAS_KEY_ID: "test-key-id",
    JAAS_DOMAIN: "8x8.vc",
    WEBINAR_HOST_EMAIL: HOST_EMAIL,
    ...overrides,
  };
}

function makeRequest(pathname, { method = "POST", body, cookie } = {}) {
  const headers = { Origin: "https://ict.ocatech.workers.dev" };
  if (body) headers["Content-Type"] = "application/json";
  if (cookie) headers.Cookie = cookie;
  return new Request(`https://ict.ocatech.workers.dev${pathname}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
}

function cookieFrom(response) {
  const raw = response.headers.get("Set-Cookie") || "";
  const match = raw.match(new RegExp(`${ADMIN_COOKIE_NAME}=([^;]+)`));
  return match ? `${ADMIN_COOKIE_NAME}=${match[1]}` : "";
}

function jwtPayload(token) {
  return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
}

function jwtHeader(token) {
  return JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString("utf8"));
}

async function login(env, body) {
  const res = await adminPost({
    request: makeRequest("/api/portal/admin?action=login", { body }),
    env,
  });
  return { res, cookie: cookieFrom(res) };
}

async function captureEmail(fn) {
  const original = globalThis.fetch;
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url: String(url), init });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    const result = await fn();
    return { result, sent };
  } finally {
    globalThis.fetch = original;
  }
}

function otpFromEmail(entry) {
  const payload = JSON.parse(entry.init.body);
  const match = String(payload.text).match(/\b(\d{6})\b/);
  return match ? match[1] : "";
}

async function verifyCodeCookie(env, email, code) {
  const res = await worker.fetch(
    makeRequest("/api/webinar/verify-code", { body: { email, code } }),
    env,
    {},
  );
  const raw = res.headers.get("Set-Cookie") || "";
  const match = raw.match(new RegExp(`${WEBINAR_COOKIE_NAME}=([^;]+)`));
  return match ? `${WEBINAR_COOKIE_NAME}=${match[1]}` : "";
}

async function signActionPath(env, email, action) {
  const signature = await signWebinarAction(env, email, action);
  return `/api/webinar/${action}?e=${encodeURIComponent(email)}&s=${encodeURIComponent(signature)}`;
}

async function register(env, name = "Ada Obi", email = "ada@example.com", { reminders = false } = {}) {
  const { result, sent } = await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { name, email, reminders: Boolean(reminders) } }),
      env,
    }),
  );
  const code = sent[0] ? otpFromEmail(sent[0]) : "";
  const cookie = code ? await verifyCodeCookie(env, email.trim().toLowerCase(), code) : "";
  return { res: result, code, cookie };
}

test("the default host email is the owner account", () => {
  assert.equal(DEFAULT_HOST_EMAIL, HOST_EMAIL);
});

test("registration stores only hashes and emails only the 6-digit verification code", async () => {
  const env = freshEnv();

  const { result, sent } = await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { name: "Ada Obi", email: "Ada@Example.com" } }),
      env,
    }),
  );

  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.ok, true);
  assert.equal(data.emailSent, true);
  assert.equal("token" in data, false, "the response must never expose the join token");

  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, env.APPS_SCRIPT_URL);
  const payload = JSON.parse(sent[0].init.body);
  assert.equal(payload.to, "ada@example.com");

  const code = otpFromEmail(sent[0]);
  assert.ok(code, "the email must contain the 6-digit verification code");
  assert.match(payload.text, /expires in 15 minutes/i);
  assert.doesNotMatch(payload.text, /\/webinar\/join\/\?t=/);
  assert.doesNotMatch(payload.text, /calendar\.ics/);
  assert.doesNotMatch(payload.text, /unsubscribe/i);
  assert.doesNotMatch(payload.htmlBody, /Verify your email to join/);
  assert.doesNotMatch(payload.htmlBody, /Join the webinar/);
  assert.doesNotMatch(payload.htmlBody, /Next session:/);
  assert.doesNotMatch(payload.htmlBody, /calendar/i);
  assert.doesNotMatch(payload.htmlBody, /unsubscribe/i);

  const row = await env.DB.prepare(
    "SELECT email, name, token_hash, otp_hash FROM webinar_registrations WHERE email = ?",
  )
    .bind("ada@example.com")
    .first();
  assert.equal(row.name, "Ada Obi");
  assert.notEqual(row.otp_hash, code, "only the hash is stored");
  assert.match(row.token_hash, /^[a-f0-9]{64}$/);
  assert.match(row.otp_hash, /^[a-f0-9]{64}$/);

  // The public status never includes personal data.
  const statusRes = await publicStatusGet({ request: makeRequest("/api/webinar/status", { method: "GET" }), env });
  const status = await statusRes.json();
  assert.equal(status.ok, true);
  assert.equal(status.status, "scheduled");
  assert.equal("email" in status, false);
  assert.equal("registrations" in status, false);
});

test("a visitor joins only when live, and a new session can start after one ends", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);

  // The host schedules the next webinar, then a visitor registers and books a seat.
  const when = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const scheduled = await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { title: "Excel basics", scheduledAt: when.toISOString(), durationMinutes: 60 },
      cookie: hostLogin.cookie,
    }),
    env,
  });
  assert.equal(scheduled.status, 200);
  const scheduledData = await scheduled.json();

  const { cookie: visitorCookie } = await register(env, "Ada Obi", "ada@example.com");

  // Before the host starts, the join page shows a notice, not a meeting token.
  const early = await joinPost({
    request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }),
    env,
  });
  const earlyData = await early.json();
  assert.equal(earlyData.ok, true);
  assert.equal(earlyData.status, "scheduled");
  assert.equal(earlyData.hasScheduledSession, true, "the join page can tell a session is scheduled");
  assert.equal("token" in earlyData, false);

  // Host status says this account can host.
  const statusRes = await staffStatusGet({
    request: makeRequest("/api/instructor/class/status", { method: "GET", cookie: hostLogin.cookie }),
    env,
  });
  const status = await statusRes.json();
  assert.equal(status.isHost, true);
  assert.equal(status.status, "scheduled");
  assert.equal(status.registrationCount, 1);

  // Start the webinar on any day.
  const started = await startPost({
    request: makeRequest("/api/instructor/class/start", { body: {}, cookie: hostLogin.cookie }),
    env,
  });
  assert.equal(started.status, 200);
  const startData = await started.json();
  assert.equal(startData.ok, true);
  assert.equal(startData.status, "live");
  assert.equal(startData.sessionId, scheduledData.sessionId, "starting promotes the scheduled webinar");
  assert.ok(startData.token);
  const hostClaims = jwtPayload(startData.token);
  assert.equal(hostClaims.context.user.role, "moderator");
  assert.equal(hostClaims.context.user.moderator, true);
  assert.equal(jwtHeader(startData.token).kid, "test-key-id", "8x8 rejects a JWT without a kid");
  assert.equal(hostClaims.aud, "jitsi", "8x8 requires aud=jitsi");
  assert.equal(hostClaims.iss, "chat", "8x8 requires iss=chat");
  assert.equal(hostClaims.sub, "vpaas-magic-cookie-test");
  assert.equal(typeof hostClaims.context.features, "object", "8x8 requires a features object");
  assert.equal(hostClaims.context.features.recording, false);
  assert.equal(hostClaims.context.user.email, HOST_EMAIL);
  assert.equal(hostClaims.room, "*", "the room claim scopes the app, per 8x8's reference payload");
  assert.equal(startData.room, "mymeeting", "the iframe still opens the configured room");
  assert.ok(startData.joinUrl.endsWith("/webinar/"));

  const publicLive = await publicStatusGet({ request: makeRequest("/api/webinar/status", { method: "GET" }), env });
  assert.equal((await publicLive.json()).status, "live");

  // The verified visitor now returns a participant seat.
  const joinRes = await joinPost({
    request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }),
    env,
  });
  assert.equal(joinRes.status, 200);
  const joinData = await joinRes.json();
  assert.equal(joinData.status, "live");
  assert.ok(joinData.token);
  const visitorClaims = jwtPayload(joinData.token);
  assert.equal(visitorClaims.context.user.role, "participant");
  assert.equal(visitorClaims.context.user.moderator, false);
  assert.equal(jwtHeader(joinData.token).kid, "test-key-id");
  assert.equal(visitorClaims.context.user.email, "ada@example.com");

  const attendance = await env.DB.prepare("SELECT email FROM webinar_attendance WHERE session_id = ?")
    .bind(startData.sessionId)
    .all();
  assert.equal(attendance.results.length, 1);
  assert.equal(attendance.results[0].email, "ada@example.com");

  // Staff can see the registration and the session attendance.
  const listRes = await attendanceGet({
    request: makeRequest("/api/instructor/class/attendance", { method: "GET", cookie: hostLogin.cookie }),
    env,
  });
  const list = await listRes.json();
  assert.equal(list.registrations.length, 1);
  assert.equal(list.attendance.length, 1);

  // A second join in the same session does not duplicate attendance.
  await joinPost({ request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }), env });
  const after = await env.DB.prepare("SELECT COUNT(*) AS total FROM webinar_attendance WHERE session_id = ?")
    .bind(startData.sessionId)
    .first();
  assert.equal(Number(after.total), 1);

  // End the webinar.
  const ended = await endPost({
    request: makeRequest("/api/instructor/class/end", { body: {}, cookie: hostLogin.cookie }),
    env,
  });
  assert.equal(ended.status, 200);
  assert.equal((await ended.json()).status, "ended");

  const afterEnd = await joinPost({
    request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }),
    env,
  });
  const afterEndData = await afterEnd.json();
  assert.equal(afterEndData.status, "ended");
  assert.equal("token" in afterEndData, false);

  // Starting again creates a fresh session instead of reopening the old one.
  const restarted = await startPost({
    request: makeRequest("/api/instructor/class/start", { body: {}, cookie: hostLogin.cookie }),
    env,
  });
  const restartData = await restarted.json();
  assert.equal(restartData.status, "live");
  assert.ok(restartData.sessionId > startData.sessionId);
});

test("revoked or unknown sessions are refused", async () => {
  const env = freshEnv();

  const { cookie: visitorCookie } = await register(env, "Ada Obi", "ada@example.com");

  await env.DB.prepare("UPDATE webinar_registrations SET revoked_at = datetime('now') WHERE email = ?")
    .bind("ada@example.com")
    .run();

  const revoked = await joinPost({
    request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }),
    env,
  });
  assert.equal(revoked.status, 400);

  const unknown = await joinPost({
    request: makeRequest("/api/webinar/join", { body: { token: "not-a-real-token" } }),
    env,
  });
  assert.equal(unknown.status, 400);
});

test("registration fails cleanly when email delivery is not configured", async () => {
  const env = freshEnv({ APPS_SCRIPT_URL: "", APPS_SCRIPT_SECRET: "", RESEND_API_KEY: "" });

  const res = await registerPost({
    request: makeRequest("/api/webinar/register", { body: { name: "Ada Obi", email: "ada@example.com" } }),
    env,
  });
  assert.equal(res.status, 503);
  const data = await res.json();
  assert.equal(data.ok, false);
  assert.match(data.message, /WhatsApp/i);

  const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM webinar_registrations").first();
  assert.equal(Number(count.total), 0, "no orphan registration is stored");
});

test("a different staff email cannot host the webinar", async () => {
  const env = freshEnv();
  const sharedLogin = await login(env, { password: env.ADMIN_PASSWORD });

  await adminPost({
    request: makeRequest("/api/portal/admin?action=create-staff", {
      body: { name: "Desk Person", email: "desk@ocatech.com.ng", role: "desk", password: HOST_PASSWORD },
      cookie: sharedLogin.cookie,
    }),
    env,
  });

  const deskLogin = await login(env, { email: "desk@ocatech.com.ng", password: HOST_PASSWORD });
  const res = await startPost({
    request: makeRequest("/api/instructor/class/start", { body: {}, cookie: deskLogin.cookie }),
    env,
  });
  assert.equal(res.status, 403);

  const statusRes = await staffStatusGet({
    request: makeRequest("/api/instructor/class/status", { method: "GET", cookie: deskLogin.cookie }),
    env,
  });
  const status = await statusRes.json();
  assert.equal(status.isHost, false);
});

test("a form post with JavaScript off gets a readable page, not JSON", async () => {
  const env = freshEnv();
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });

  try {
    const form = new URLSearchParams({ name: "Ada Obi", email: "ada@example.com" });
    const res = await registerPost({
      request: new Request("https://ict.ocatech.workers.dev/api/webinar/register", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
      }),
      env,
    });

    assert.equal(res.status, 200);
    assert.match(res.headers.get("Content-Type") || "", /text\/html/);
    const html = await res.text();
    assert.match(html, /Enter your 6-digit code/);
    assert.match(html, /\/api\/webinar\/verify-code/);
    assert.match(html, /ada@example\.com/);
    assert.match(html, /\/webinar\/#register/);

    const bad = await registerPost({
      request: new Request("https://ict.ocatech.workers.dev/api/webinar/register", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ name: "Ada Obi", email: "not-an-email" }).toString(),
      }),
      env,
    });
    assert.equal(bad.status, 400);
    assert.match(await bad.text(), /valid email address/);
  } finally {
    globalThis.fetch = original;
  }
});

test("a failed resend keeps the visitor's previous verified session working", async () => {
  const env = freshEnv();

  const { cookie: oldCookie } = await register(env, "Ada Obi", "ada@example.com");
  assert.ok(oldCookie);
  await env.DB.prepare("UPDATE webinar_registrations SET otp_sent_at = datetime('now', '-2 minutes') WHERE email = ?")
    .bind("ada@example.com")
    .run();

  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response("relay down", { status: 500 });
  try {
    const retry = await registerPost({
      request: makeRequest("/api/webinar/register", { body: { name: "Ada Obi", email: "ada@example.com" } }),
      env,
    });
    assert.equal(retry.status, 502);
  } finally {
    globalThis.fetch = original;
  }

  const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM webinar_registrations").first();
  assert.equal(Number(count.total), 1);

  const oldSession = await joinPost({
    request: makeRequest("/api/webinar/join", { body: {}, cookie: oldCookie }),
    env,
  });
  const oldData = await oldSession.json();
  assert.equal(oldData.ok, true);
  assert.equal(oldData.status, "scheduled");
});

test("without the 8x8 Key ID the room is refused, with a message naming it", async () => {
  const env = freshEnv({ JAAS_KEY_ID: "" });

  const sharedLogin = await login(env, { password: env.ADMIN_PASSWORD });
  await adminPost({
    request: makeRequest("/api/portal/admin?action=create-staff", {
      body: { name: "Chigozie Oluegwu", email: HOST_EMAIL, role: "owner", password: HOST_PASSWORD },
      cookie: sharedLogin.cookie,
    }),
    env,
  });
  const hostLogin = await login(env, { email: HOST_EMAIL, password: HOST_PASSWORD });

  const res = await startPost({
    request: makeRequest("/api/instructor/class/start", { body: {}, cookie: hostLogin.cookie }),
    env,
  });
  assert.equal(res.status, 503);
  const data = await res.json();
  assert.match(data.message, /JAAS_KEY_ID/);

  // Nothing was marked live, and the public page does not advertise a room.
  const publicStatus = await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  });
  const publicData = await publicStatus.json();
  assert.equal(publicData.configured, false);
  assert.equal(publicData.status, "scheduled");
});

async function hostLoginFor(env) {
  const sharedLogin = await login(env, { password: env.ADMIN_PASSWORD });
  await adminPost({
    request: makeRequest("/api/portal/admin?action=create-staff", {
      body: { name: "Chigozie Oluegwu", email: HOST_EMAIL, role: "owner", password: HOST_PASSWORD },
      cookie: sharedLogin.cookie,
    }),
    env,
  });
  return login(env, { email: HOST_EMAIL, password: HOST_PASSWORD });
}

async function deskLoginFor(env, ownerCookie) {
  const email = "desk@ocatech.com.ng";
  const created = await adminPost({
    request: makeRequest("/api/portal/admin?action=create-staff", {
      body: { name: "Desk Person", email, role: "desk", password: HOST_PASSWORD },
      cookie: ownerCookie,
    }),
    env,
  });
  assert.equal(created.status, 200);
  return login(env, { email, password: HOST_PASSWORD });
}

test("the host can revoke a registration access, and only then is it refused", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);

  const { cookie: visitorCookie } = await register(env, "Ada Obi", "ada@example.com");

  // Still valid before revoking.
  const before = await joinPost({ request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }), env });
  assert.equal((await before.json()).status, "scheduled");

  // A non-host staff member cannot revoke.
  const deskLogin = await deskLoginFor(env, hostLogin.cookie);
  const denied = await revokePost({
    request: makeRequest("/api/webinar/revoke", { body: { email: "ada@example.com" }, cookie: deskLogin.cookie }),
    env,
  });
  assert.equal(denied.status, 403);

  const revoked = await revokePost({
    request: makeRequest("/api/webinar/revoke", { body: { email: "ada@example.com" }, cookie: hostLogin.cookie }),
    env,
  });
  assert.equal(revoked.status, 200);
  assert.equal((await revoked.json()).ok, true);

  const after = await joinPost({ request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }), env });
  assert.equal(after.status, 400);

  // Revoking twice returns a clear not-found, not a silent success.
  const again = await revokePost({
    request: makeRequest("/api/webinar/revoke", { body: { email: "ada@example.com" }, cookie: hostLogin.cookie }),
    env,
  });
  assert.equal(again.status, 404);
});

test("past sessions list ended sessions with their join counts", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);

  // No ended session yet.
  const empty = await pastSessionsGet({
    request: makeRequest("/api/instructor/class/past-sessions", { method: "GET", cookie: hostLogin.cookie }),
    env,
  });
  assert.equal(empty.status, 200);
  assert.deepEqual((await empty.json()).pastSessions, []);

  // Start the webinar, register a visitor for it, join, end.
  const started = await startPost({
    request: makeRequest("/api/instructor/class/start", { body: { title: "Excel formulas" }, cookie: hostLogin.cookie }),
    env,
  });
  const startData = await started.json();
  const { cookie: visitorCookie } = await register(env, "Ada Obi", "ada@example.com");
  await joinPost({ request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }), env });
  await endPost({
    request: makeRequest("/api/instructor/class/end", { body: {}, cookie: hostLogin.cookie }),
    env,
  });

  const listed = await pastSessionsGet({
    request: makeRequest("/api/instructor/class/past-sessions", { method: "GET", cookie: hostLogin.cookie }),
    env,
  });
  const data = await listed.json();
  assert.equal(data.pastSessions.length, 1);
  assert.equal(data.pastSessions[0].id, startData.sessionId);
  assert.equal(data.pastSessions[0].title, "Excel formulas");
  assert.equal(data.pastSessions[0].attendanceCount, 1);
});

test("the host can schedule the next session and visitors can add it to a calendar", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);

  const start = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  start.setUTCSeconds(0, 0);

  const saved = await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { scheduledAt: start.toISOString(), durationMinutes: 60, title: "Excel formulas" },
      cookie: hostLogin.cookie,
    }),
    env,
  });
  assert.equal(saved.status, 200);
  const savedData = await saved.json();
  assert.equal(savedData.ok, true);
  assert.ok(savedData.scheduledAt);
  assert.ok(savedData.scheduledEndAt);
  assert.equal(savedData.title, "Excel formulas");

  // The public status reveals the time, never personal data.
  const publicData = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  })).json();
  assert.equal(publicData.status, "scheduled");
  assert.equal(publicData.hasScheduledSession, true);
  assert.equal(publicData.scheduledAt, savedData.scheduledAt);
  assert.equal(publicData.title, "Excel formulas");
  assert.equal("email" in publicData, false);

  // Staff see the same schedule.
  const staffData = await (await staffStatusGet({
    request: makeRequest("/api/instructor/class/status", { method: "GET", cookie: hostLogin.cookie }),
    env,
  })).json();
  assert.equal(staffData.scheduledAt, savedData.scheduledAt);
  assert.equal(staffData.scheduledEndAt, savedData.scheduledEndAt);

  // The calendar download is a real .ics file.
  const calendar = await calendarGet({
    request: makeRequest("/api/webinar/calendar.ics", { method: "GET" }),
    env,
  });
  assert.equal(calendar.status, 200);
  assert.match(calendar.headers.get("Content-Type") || "", /text\/calendar/);
  const ics = await calendar.text();
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /BEGIN:VEVENT/);
  assert.match(ics, /DTSTART:/);
  assert.match(ics, /SUMMARY:Excel formulas/);

  // A non-host staff member cannot change the schedule.
  const deskLogin = await deskLoginFor(env, hostLogin.cookie);
  const denied = await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { scheduledAt: start.toISOString() },
      cookie: deskLogin.cookie,
    }),
    env,
  });
  assert.equal(denied.status, 403);

  // An empty time clears the schedule.
  const cleared = await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", { body: { scheduledAt: "" }, cookie: hostLogin.cookie }),
    env,
  });
  assert.equal(cleared.status, 200);
  const after = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  })).json();
  assert.equal(after.hasScheduledSession, false);
  assert.equal(after.scheduledAt, null);
  assert.equal(after.title, "");
});

test("public status hides stale payment and capacity when no webinar is scheduled", async () => {
  const env = freshEnv();
  await env.DB.prepare(
    `INSERT INTO webinar_sessions
       (title, status, host_email, max_registrants, is_paid, price_cents, currency, price_display)
     VALUES ('Old paid class', 'scheduled', NULL, 10, 1, 0, 'NGN', '₦0')`,
  ).run();

  const status = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  })).json();

  assert.equal(status.ok, true);
  assert.equal(status.status, "scheduled");
  assert.equal(status.hasScheduledSession, false);
  assert.equal(status.scheduledAt, null);
  assert.equal(status.title, "");
  assert.equal(status.maxRegistrants, 0);
  assert.equal(status.spotsRemaining, null);
  assert.equal(status.isFull, false);
  assert.equal(status.isPaid, false);
  assert.equal(status.priceCents, 0);
  assert.equal(status.priceDisplay, "");
  assert.equal(status.paymentRequired, false);
});

test("only confirmed people get the 1-hour reminder, and only once", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);

  const when = new Date(Date.now() + 30 * 60 * 1000);
  const saved = await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { scheduledAt: when.toISOString(), durationMinutes: 60, title: "Excel formulas" },
      cookie: hostLogin.cookie,
    }),
    env,
  });
  assert.equal(saved.status, 200);

  // The visitor books a verified seat. Unsubscribing turns reminders off.
  await register(env, "Ada Obi", "ada@example.com");
  const unsubPath = await signActionPath(env, "ada@example.com", "unsubscribe");
  const unsubscribed = await unsubscribePost({
    request: new Request(`https://ict.ocatech.workers.dev${unsubPath}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    }),
    env,
  });
  assert.equal(unsubscribed.status, 200);

  // Unsubscribed people are skipped, and the round is retried after they opt back in.
  const beforeConfirm = await captureEmail(() => sendWebinarReminders(env));
  assert.equal(beforeConfirm.result.ok, true);
  assert.equal(beforeConfirm.result.sent, 0, "unsubscribed emails are skipped");
  assert.equal(beforeConfirm.result.rounds.length, 1);
  const stillUnsent = await env.DB.prepare(
    "SELECT reminder_1h_sent FROM webinar_sessions ORDER BY id DESC LIMIT 1",
  ).first();
  assert.equal(Number(stillUnsent.reminder_1h_sent), 0, "the round is retried after opt-in");

  // Register again with reminders on: the old code stays valid as a fresh OTP is pending.
  await env.DB.prepare("UPDATE webinar_registrations SET otp_sent_at = datetime('now', '-2 minutes') WHERE email = ?")
    .bind("ada@example.com")
    .run();
  await register(env, "Ada Obi", "ada@example.com", { reminders: true });

  const first = await captureEmail(() => sendWebinarReminders(env));
  assert.equal(first.result.sent, 1);
  assert.equal(first.sent.length, 1);
  const payload = JSON.parse(first.sent[0].init.body);
  assert.equal(payload.to, "ada@example.com");
  assert.match(payload.text, /starts in about an hour/);
  assert.match(payload.text, /\/webinar\//);
  assert.match(payload.headers["List-Unsubscribe"], /\/api\/webinar\/unsubscribe/);
  assert.equal(payload.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");

  const row = await env.DB.prepare(
    "SELECT reminder_1h_sent FROM webinar_sessions ORDER BY id DESC LIMIT 1",
  ).first();
  assert.equal(Number(row.reminder_1h_sent), 1, "the reminder round is recorded");

  const second = await captureEmail(() => sendWebinarReminders(env));
  assert.equal(second.sent.length, 0, "no duplicate reminder on the next tick");
});

test("an unsubscribe link stops reminders but keeps the join link working", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);

  const invite = await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { name: "Ada Obi", email: "ada@example.com" } }),
      env,
    }),
  );
  const confirmPath = await signActionPath(env, "ada@example.com", "confirm");
  await confirmGet({ request: makeRequest(confirmPath, { method: "GET" }), env });

  const unsubPath = await signActionPath(env, "ada@example.com", "unsubscribe");
  assert.ok(unsubPath);

  // A link preview or mail scanner uses GET. That must only ask, not act.
  const preview = await unsubscribeGet({ request: makeRequest(unsubPath, { method: "GET" }), env });
  assert.equal(preview.status, 200);
  assert.match(await preview.text(), /Stop webinar reminders/);
  const untouched = await env.DB.prepare(
    "SELECT unsubscribed_at FROM webinar_registrations WHERE email = ?",
  )
    .bind("ada@example.com")
    .first();
  assert.equal(untouched.unsubscribed_at, null, "opening the page does not unsubscribe");

  // Mail clients POST one-click without an Origin header; the signature is the credential.
  const oneClick = new Request(`https://ict.ocatech.workers.dev${unsubPath}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "List-Unsubscribe=One-Click",
  });
  const unsubscribed = await unsubscribePost({ request: oneClick, env });
  assert.equal(unsubscribed.status, 200);

  await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { scheduledAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(), durationMinutes: 60 },
      cookie: hostLogin.cookie,
    }),
    env,
  });

  const quiet = await captureEmail(() => sendWebinarReminders(env));
  assert.equal(quiet.result.sent, 0, "unsubscribed people are skipped");

  const row = await env.DB.prepare(
    "SELECT token_hash, unsubscribed_at FROM webinar_registrations WHERE email = ?",
  )
    .bind("ada@example.com")
    .first();
  assert.ok(row.unsubscribed_at, "the unsubscribe is recorded");
  assert.ok(row.token_hash, "the personal join link is kept");

  const bad = await unsubscribeGet({
    request: makeRequest("/api/webinar/unsubscribe?e=ada@example.com&s=not-a-signature", { method: "GET" }),
    env,
  });
  assert.equal(bad.status, 400, "a forged signature is refused");
});

test("the host can remind people now, with a short cooldown", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);

  await startPost({ request: makeRequest("/api/instructor/class/start", { body: {}, cookie: hostLogin.cookie }), env });
  await register(env, "Ada Obi", "ada@example.com");
  const confirmPath = await signActionPath(env, "ada@example.com", "confirm");
  await confirmGet({ request: makeRequest(confirmPath, { method: "GET" }), env });

  const first = await captureEmail(() =>
    remindPost({ request: makeRequest("/api/instructor/class/remind", { body: {}, cookie: hostLogin.cookie }), env }),
  );
  assert.equal(first.result.status, 200);
  assert.equal((await first.result.clone().json()).sent, 1);
  assert.match(JSON.parse(first.sent[0].init.body).text, /is live now/);

  const again = await remindPost({
    request: makeRequest("/api/instructor/class/remind", { body: {}, cookie: hostLogin.cookie }),
    env,
  });
  assert.equal(again.status, 429, "the button cannot spam the list");
});

test("the host can remind one specific confirmed person without blocking the list", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);

  await startPost({ request: makeRequest("/api/instructor/class/start", { body: {}, cookie: hostLogin.cookie }), env });

  for (const [name, email] of [["Ada Obi", "ada@example.com"], ["Bola Eze", "bola@example.com"]]) {
    await register(env, name, email);
  }
  // Chi registered but never entered the code, so the seat is not verified.
  await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { name: "Chi Uno", email: "chi@example.com" } }),
      env,
    }),
  );
  for (const email of ["ada@example.com", "bola@example.com"]) {
    const confirmPath = await signActionPath(env, email, "confirm");
    await confirmGet({ request: makeRequest(confirmPath, { method: "GET" }), env });
  }

  const targeted = await captureEmail(() =>
    remindPost({
      request: makeRequest("/api/instructor/class/remind", {
        body: { email: "ada@example.com", note: "Join now" },
        cookie: hostLogin.cookie,
      }),
      env,
    }),
  );
  assert.equal(targeted.result.status, 200);
  const data = await targeted.result.clone().json();
  assert.equal(data.sent, 1);
  assert.equal(data.email, "ada@example.com");
  assert.equal(targeted.sent.length, 1);
  assert.equal(JSON.parse(targeted.sent[0].init.body).to, "ada@example.com");
  assert.match(JSON.parse(targeted.sent[0].init.body).text, /Join now/);

  const unconfirmed = await remindPost({
    request: makeRequest("/api/instructor/class/remind", { body: { email: "chi@example.com" }, cookie: hostLogin.cookie }),
    env,
  });
  assert.equal(unconfirmed.status, 400);

  const missing = await remindPost({
    request: makeRequest("/api/instructor/class/remind", { body: { email: "nobody@example.com" }, cookie: hostLogin.cookie }),
    env,
  });
  assert.equal(missing.status, 404);

  const broadcast = await captureEmail(() =>
    remindPost({ request: makeRequest("/api/instructor/class/remind", { body: {}, cookie: hostLogin.cookie }), env }),
  );
  assert.equal(broadcast.result.status, 200);
  assert.equal((await broadcast.result.clone().json()).sent, 2, "the group reminder still goes out");
});

test("CSV exports are staff only", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);

  const invite = await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { name: "Ada Obi", email: "ada@example.com" } }),
      env,
    }),
  );
  const confirmPath = await signActionPath(env, "ada@example.com", "confirm");
  await confirmGet({ request: makeRequest(confirmPath, { method: "GET" }), env });

  const anonymous = await exportGet({ request: makeRequest("/api/instructor/class/export", { method: "GET" }), env });
  assert.equal(anonymous.status, 401);

  const registrations = await exportGet({
    request: makeRequest("/api/instructor/class/export?type=registrations", { method: "GET", cookie: hostLogin.cookie }),
    env,
  });
  assert.equal(registrations.status, 200);
  assert.match(registrations.headers.get("Content-Type"), /text\/csv/);
  const csv = await registrations.text();
  assert.match(csv, /"ada@example\.com"/);
  assert.match(csv, /confirmed/);
});

test("a silent live session is ended by the cleanup tick", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);

  const started = await startPost({
    request: makeRequest("/api/instructor/class/start", { body: {}, cookie: hostLogin.cookie }),
    env,
  });
  const startData = await started.json();
  assert.equal(startData.status, "live");

  await env.DB.prepare(
    "UPDATE webinar_sessions SET last_activity_at = datetime('now', '-20 minutes') WHERE id = ?",
  )
    .bind(startData.sessionId)
    .run();

  const ended = await autoEndStaleSessions(env.DB);
  assert.equal(ended.status, "ended");
});

test("an unconfirmed registration gets one nudge a day later, never twice", async () => {
  const env = freshEnv();

  await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { name: "Ada Obi", email: "ada@example.com" } }),
      env,
    }),
  );

  // Fresh registrations are left alone for a day.
  const early = await captureEmail(() => sendNudgeEmails(env));
  assert.equal(early.result.sent, 0, "a brand-new registration is not nudged");
  assert.equal(early.sent.length, 0);

  await env.DB.prepare(
    "UPDATE webinar_registrations SET created_at = datetime('now', '-2 days') WHERE email = ?",
  )
    .bind("ada@example.com")
    .run();

  const first = await captureEmail(() => sendNudgeEmails(env));
  assert.equal(first.result.sent, 1);
  assert.equal(first.sent.length, 1);
  const payload = JSON.parse(first.sent[0].init.body);
  assert.equal(payload.to, "ada@example.com");
  assert.match(payload.text, /\/api\/webinar\/confirm/);
  assert.match(payload.text, /only nudge you will get/);

  const row = await env.DB.prepare(
    "SELECT nudge_sent_at FROM webinar_registrations WHERE email = ?",
  )
    .bind("ada@example.com")
    .first();
  assert.ok(row.nudge_sent_at, "the nudge is recorded");

  const second = await captureEmail(() => sendNudgeEmails(env));
  assert.equal(second.result.sent, 0, "the nudge is not repeated");
});

test("a confirmed or unsubscribed person is never nudged", async () => {
  const env = freshEnv();

  const invite = await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { name: "Ada Obi", email: "ada@example.com" } }),
      env,
    }),
  );
  await confirmGet({
    request: makeRequest(await signActionPath(env, "ada@example.com", "confirm"), { method: "GET" }),
    env,
  });

  await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { name: "Bola Eze", email: "bola@example.com" } }),
      env,
    }),
  );
  await unsubscribePost({
    request: new Request(`https://ict.ocatech.workers.dev${await signActionPath(env, "bola@example.com", "unsubscribe")}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    }),
    env,
  });

  await env.DB.prepare("UPDATE webinar_registrations SET created_at = datetime('now', '-2 days')").run();

  const run = await captureEmail(() => sendNudgeEmails(env));
  assert.equal(run.result.sent, 0);
  assert.equal(run.sent.length, 0);
});

test("the host gets one session summary after a class ends", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);

  const started = await startPost({
    request: makeRequest("/api/instructor/class/start", { body: {}, cookie: hostLogin.cookie }),
    env,
  });
  const startData = await started.json();

  const { cookie: visitorCookie } = await register(env, "Ada Obi", "ada@example.com");

  await joinPost({ request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }), env });
  await endPost({
    request: makeRequest("/api/instructor/class/end", { body: {}, cookie: hostLogin.cookie }),
    env,
  });

  // A class that just ended is still settling.
  const tooSoon = await captureEmail(() => sendSessionSummaries(env));
  assert.equal(tooSoon.result.sent, 0);

  await env.DB.prepare(
    "UPDATE webinar_sessions SET started_at = datetime('now', '-40 minutes'), ended_at = datetime('now', '-10 minutes') WHERE id = ?",
  )
    .bind(startData.sessionId)
    .run();

  // The visitor booked before the class ran, as they would in real life.
  await env.DB.prepare(
    "UPDATE webinar_registrations SET created_at = datetime('now', '-45 minutes') WHERE email = ?",
  )
    .bind("ada@example.com")
    .run();
  await env.DB.prepare(
    `UPDATE webinar_bookings SET created_at = datetime('now', '-45 minutes')
     WHERE registration_id = (SELECT id FROM webinar_registrations WHERE email = ?)`,
  )
    .bind("ada@example.com")
    .run();

  const first = await captureEmail(() => sendSessionSummaries(env));
  assert.equal(first.result.sent, 1, "one summary goes to the host");
  const payload = JSON.parse(first.sent[0].init.body);
  assert.equal(payload.to, HOST_EMAIL);
  assert.match(payload.text, /Registered: 1/);
  assert.match(payload.text, /Joined: 1/);
  assert.match(payload.text, /Turnout: 100%/);
  assert.match(payload.text, /instructor\/dashboard/);
  assert.match(payload.text, /type=attendance&session=/);

  const row = await env.DB.prepare(
    "SELECT summary_sent_at FROM webinar_sessions WHERE id = ?",
  )
    .bind(startData.sessionId)
    .first();
  assert.ok(row.summary_sent_at, "the summary is recorded");

  const second = await captureEmail(() => sendSessionSummaries(env));
  assert.equal(second.result.sent, 0, "the summary is not repeated");
});

test("one daily relay budget is shared and marked full", async () => {
  const env = freshEnv();
  const { recordRelaySends, relayRemaining, relayUsedToday } = await import("../functions/lib/relay-budget.js");

  assert.equal(await relayUsedToday(env.DB), 0);
  await recordRelaySends(env.DB, 88);
  assert.equal(await relayUsedToday(env.DB), 88);
  assert.equal(await relayRemaining(env.DB), 2);

  const busy = await captureEmail(() => sendNudgeEmails(env));
  assert.equal(busy.result.reason, "budget", "nudges leave room for reminders and stop when full");
});

test("a class that ended long ago never emails a stale summary", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);

  const started = await startPost({
    request: makeRequest("/api/instructor/class/start", { body: {}, cookie: hostLogin.cookie }),
    env,
  });
  const startData = await started.json();
  await endPost({
    request: makeRequest("/api/instructor/class/end", { body: {}, cookie: hostLogin.cookie }),
    env,
  });

  await env.DB.prepare(
    "UPDATE webinar_sessions SET started_at = datetime('now', '-2 days'), ended_at = datetime('now', '-2 days') WHERE id = ?",
  )
    .bind(startData.sessionId)
    .run();

  const run = await captureEmail(() => sendSessionSummaries(env));
  assert.equal(run.result.sent, 0);
  assert.equal(run.result.reason, "too-old");
  assert.equal(run.sent.length, 0, "nothing is emailed");

  const row = await env.DB.prepare(
    "SELECT summary_sent_at FROM webinar_sessions WHERE id = ?",
  )
    .bind(startData.sessionId)
    .first();
  assert.ok(row.summary_sent_at, "the old session is marked so the queue moves on");
});

test("worker routes /api/webinar/revoke and scheduled cron does not auto-email confirmed registrants", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);

  // Schedule a session outside reminder windows (+3 days). Cron must not blast confirmed registrants.
  const futureStart = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
  await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { title: "Excel Clinic", scheduledAt: futureStart, durationMinutes: 60 },
      cookie: hostLogin.cookie,
    }),
    env,
  });

  await register(env, "Ada Obi", "ada@example.com");
  await confirmGet({
    request: new Request(`https://ict.ocatech.workers.dev${await signActionPath(env, "ada@example.com", "confirm")}`),
    env,
  });

  const waits = [];
  const cronRun = await captureEmail(async () => {
    await worker.scheduled({}, env, { waitUntil: (promise) => waits.push(promise) });
    await Promise.all(waits);
  });
  assert.equal(cronRun.sent.length, 0, "cron must not send unprompted emails outside explicit reminder windows");

  // Manual reminder button sends to the confirmed registrant.
  const manualRun = await captureEmail(() =>
    remindPost({
      request: makeRequest("/api/instructor/class/remind", { body: {}, cookie: hostLogin.cookie }),
      env,
    }),
  );
  assert.equal(manualRun.result.status, 200);
  const manualData = await manualRun.result.json();
  assert.equal(manualData.sent, 1);
  assert.equal(manualRun.sent.length, 1);

  // Worker routes /api/webinar/revoke end-to-end.
  const revokeRes = await worker.fetch(
    makeRequest("/api/webinar/revoke", { body: { email: "ada@example.com" }, cookie: hostLogin.cookie }),
    env,
    {},
  );
  assert.equal(revokeRes.status, 200);
  const revokeData = await revokeRes.json();
  assert.equal(revokeData.ok, true);
});

test("max_registrants fills the room and the next person waitlists until a seat frees", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);
  const futureStart = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();

  const schedRes = await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { title: "Limited Class", scheduledAt: futureStart, durationMinutes: 60, maxRegistrants: 1 },
      cookie: hostLogin.cookie,
    }),
    env,
  });
  assert.equal(schedRes.status, 200);
  const schedData = await schedRes.json();
  assert.equal(schedData.maxRegistrants, 1);

  const staffStatusRes = await staffStatusGet({
    request: makeRequest("/api/instructor/class/status", { method: "GET", cookie: hostLogin.cookie }),
    env,
  });
  const staffStatus = await staffStatusRes.json();
  assert.equal(staffStatus.maxRegistrants, 1);

  const first = await register(env, "Ada Obi", "ada@example.com");
  assert.equal(first.res.status, 200);

  const full = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  })).json();
  assert.equal(full.spotsRemaining, 0);
  assert.equal(full.isFull, true);

  // Capacity (1) is reached, but registration stays open so the next person
  // can verify and join the waitlist instead of hitting a dead end.
  const second = await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { name: "Bola Eze", email: "bola@example.com" } }),
      env,
    }),
  );
  assert.equal(second.result.status, 200);
  assert.equal(second.sent.length, 1);
  const bolaCode = second.sent[0] ? otpFromEmail(second.sent[0]) : "";
  const bolaCookie = bolaCode ? await verifyCodeCookie(env, "bola@example.com", bolaCode) : "";
  assert.ok(bolaCookie, "a full webinar still verifies the email");

  // Verifying could not take a seat (the room is full), so the waitlist is
  // the only route — and it works.
  const waitlistRes = await waitlistPost({
    request: makeRequest("/api/webinar/waitlist", { body: {}, cookie: bolaCookie }),
    env,
  });
  assert.equal(waitlistRes.status, 200);
  const waitlistData = await waitlistRes.json();
  assert.equal(waitlistData.waitlisted, true);
  assert.equal(waitlistData.booked, false);
  assert.equal(waitlistData.position, 1);

  const staffWait = await staffStatusGet({
    request: makeRequest("/api/instructor/class/status", { method: "GET", cookie: hostLogin.cookie }),
    env,
  });
  const staffWaitData = await staffWait.json();
  assert.equal(staffWaitData.waitlistedCount, 1);
  assert.equal(staffWaitData.registrationCount, 1, "a waitlist place is not a seat");

  // A second code within 60 seconds is refused.
  const tooSoon = await registerPost({
    request: makeRequest("/api/webinar/register", { body: { name: "Ada Obi", email: "ada@example.com" } }),
    env,
  });
  assert.equal(tooSoon.status, 429);

  // Existing active registrant can resend after the cooldown.
  await env.DB.prepare("UPDATE webinar_registrations SET otp_sent_at = datetime('now', '-2 minutes') WHERE email = ?")
    .bind("ada@example.com")
    .run();
  const resend = await register(env, "Ada Obi", "ada@example.com");
  assert.equal(resend.res.status, 200);

  // Revoking Ada frees the seat, and the waitlist promotion moves Bola into
  // it automatically — no second registration needed.
  const revokeRes = await revokePost({
    request: makeRequest("/api/webinar/revoke", { body: { email: "ada@example.com" }, cookie: hostLogin.cookie }),
    env,
  });
  assert.equal(revokeRes.status, 200);
  const revokeData = await revokeRes.json();
  assert.equal(revokeData.promotedEmail, "bola@example.com");

  const bolaSeat = await env.DB.prepare(
    `SELECT b.verified_at, b.waitlisted_at FROM webinar_bookings b
     JOIN webinar_registrations r ON r.id = b.registration_id
     WHERE r.email = ?`,
  )
    .bind("bola@example.com")
    .first();
  assert.ok(bolaSeat?.verified_at, "the promoted waitlisted person holds a verified seat");
  assert.equal(bolaSeat?.waitlisted_at, null, "promotion lifts the waitlist place");
});

test("registration includes scheduled date/calendar links, tracks relay budget, and supports reminder opt-in + email-only recovery", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);
  const { relayUsedToday, RELAY_DAILY_CAP, recordRelaySends } = await import("../functions/lib/relay-budget.js");

  const futureStart = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
  await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { title: "AI Tools Clinic", scheduledAt: futureStart, durationMinutes: 60, maxRegistrants: 2 },
      cookie: hostLogin.cookie,
    }),
    env,
  });

  const beforeStatus = await (await publicStatusGet({ request: makeRequest("/api/webinar/status", { method: "GET" }), env })).json();
  assert.equal(beforeStatus.maxRegistrants, 2);
  assert.equal(beforeStatus.spotsRemaining, 2);
  assert.equal(beforeStatus.isFull, false);

  // Honeypot returns ok without saving or sending email.
  const botRes = await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { name: "Bot", email: "bot@example.com", website: "http://spam" } }),
      env,
    }),
  );
  assert.equal(botRes.result.status, 200);
  assert.equal(botRes.sent.length, 0);
  assert.equal(await relayUsedToday(env.DB), 0);

  // Opt-in checkbox confirms reminders upfront while verification email keeps only the 6-digit code section.
  const reg = await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", {
        body: { name: "Ngozi Okafor", email: "ngozi@example.com", reminders: true },
      }),
      env,
    }),
  );
  assert.equal(reg.result.status, 200);
  const regData = await reg.result.json();
  assert.equal(regData.confirmed, true);
  assert.ok(regData.scheduledAt);
  const emailPayload = JSON.parse(reg.sent[0].init.body);
  assert.match(emailPayload.text, /\b\d{6}\b/);
  assert.doesNotMatch(emailPayload.text, /calendar\.ics/);
  assert.doesNotMatch(emailPayload.htmlBody, /Next session:/);
  assert.doesNotMatch(emailPayload.htmlBody, /Join the webinar/);
  assert.equal(await relayUsedToday(env.DB), 1);

  const rowAfterReg = await env.DB.prepare("SELECT name, confirmed_at FROM webinar_registrations WHERE email = ?")
    .bind("ngozi@example.com")
    .first();
  assert.ok(rowAfterReg.confirmed_at);
  const ngoziCode = otpFromEmail(reg.sent[0]);
  assert.ok(await verifyCodeCookie(env, "ngozi@example.com", ngoziCode), "the opt-in attendee enters the code");

  // Returning registrant recovers OTP code with email only (empty name), preserving name & confirmed state.
  await env.DB.prepare("UPDATE webinar_registrations SET otp_sent_at = datetime('now', '-2 minutes') WHERE email = ?")
    .bind("ngozi@example.com")
    .run();
  const recovery = await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { name: "", email: "ngozi@example.com" } }),
      env,
    }),
  );
  assert.equal(recovery.result.status, 200);
  const recEmail = JSON.parse(recovery.sent[0].init.body);
  assert.match(recEmail.text, /\b\d{6}\b/);
  const rowAfterRec = await env.DB.prepare("SELECT name FROM webinar_registrations WHERE email = ?")
    .bind("ngozi@example.com")
    .first();
  assert.equal(rowAfterRec.name, "Ngozi Okafor");
  assert.equal(await relayUsedToday(env.DB), 2);

  // Email-only registration works without supplying a name, deriving a clean display name.
  const emailOnly = await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { email: "chidi.eze@example.com" } }),
      env,
    }),
  );
  assert.equal(emailOnly.result.status, 200);
  const derivedRow = await env.DB.prepare("SELECT name FROM webinar_registrations WHERE email = ?")
    .bind("chidi.eze@example.com")
    .first();
  assert.equal(derivedRow.name, "Chidi Eze");
  const chidiCode = emailOnly.sent[0] ? otpFromEmail(emailOnly.sent[0]) : "";
  assert.ok(await verifyCodeCookie(env, "chidi.eze@example.com", chidiCode), "the second attendee verifies their code");

  // Public status reflects 0 spots remaining when capacity (2) is filled (ngozi + chidi.eze), with no personal fields exposed.
  const fullStatus = await (await publicStatusGet({ request: makeRequest("/api/webinar/status", { method: "GET" }), env })).json();
  assert.equal(fullStatus.spotsRemaining, 0);
  assert.equal(fullStatus.isFull, true);
  assert.equal("email" in fullStatus, false);

  // When relay budget is exhausted, code resends fail cleanly without writing dead tokens.
  await env.DB.prepare("UPDATE webinar_registrations SET otp_sent_at = datetime('now', '-2 minutes') WHERE email = ?")
    .bind("ngozi@example.com")
    .run();
  await recordRelaySends(env.DB, RELAY_DAILY_CAP);
  const capped = await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { email: "ngozi@example.com" } }),
      env,
    }),
  );
  assert.equal(capped.result.status, 503);
  assert.equal(capped.sent.length, 0);
});

test("6-digit OTP verification sets 90-day HttpOnly cookie, locks brute-force attempts, and respects revoke/logout", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);
  const { WEBINAR_COOKIE_NAME } = await import("../functions/lib/webinar.js");

  // Start a live webinar so verification books a verified seat for it.
  await startPost({
    request: makeRequest("/api/instructor/class/start", { body: { title: "Cookie Room" }, cookie: hostLogin.cookie }),
    env,
  });

  const reg = await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { email: "femi.ade@example.com" } }),
      env,
    }),
  );
  assert.equal(reg.result.status, 200);
  const regPayload = JSON.parse(reg.sent[0].init.body);
  const codeMatch = String(regPayload.text).match(/\b(\d{6})\b/);
  assert.ok(codeMatch, "email must include a 6-digit verification code");
  const code = codeMatch[1];

  // Five wrong guesses invalidate the code cleanly.
  const wrongCode = code === "000000" ? "999999" : "000000";
  for (let i = 0; i < 5; i++) {
    const attemptRes = await worker.fetch(
      makeRequest("/api/webinar/verify-code", { body: { email: "femi.ade@example.com", code: wrongCode } }),
      env,
      {},
    );
    assert.equal(attemptRes.status, 400);
  }

  // Right code is now cleared after lockout -> request fresh code.
  const afterLockout = await worker.fetch(
    makeRequest("/api/webinar/verify-code", { body: { email: "femi.ade@example.com", code } }),
    env,
    {},
  );
  assert.equal(afterLockout.status, 400);

  await env.DB.prepare("UPDATE webinar_registrations SET otp_sent_at = datetime('now', '-2 minutes') WHERE email = ?")
    .bind("femi.ade@example.com")
    .run();
  const reg2 = await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { email: "femi.ade@example.com" } }),
      env,
    }),
  );
  const freshCode = String(JSON.parse(reg2.sent[0].init.body).text).match(/\b(\d{6})\b/)[1];

  const verifiedRes = await worker.fetch(
    makeRequest("/api/webinar/verify-code", { body: { email: "femi.ade@example.com", code: freshCode } }),
    env,
    {},
  );
  assert.equal(verifiedRes.status, 200);
  const verifiedData = await verifiedRes.json();
  assert.equal(verifiedData.verified, true);
  assert.equal(verifiedData.email, "femi.ade@example.com");

  const setCookieHeader = verifiedRes.headers.get("Set-Cookie") || "";
  assert.match(setCookieHeader, new RegExp(`${WEBINAR_COOKIE_NAME}=`));
  assert.match(setCookieHeader, /HttpOnly/);
  assert.match(setCookieHeader, /SameSite=Lax/);
  assert.match(setCookieHeader, /Secure/);
  const cookiePair = setCookieHeader.split(";")[0];

  // Public status recognizes the verified cookie.
  const authedStatus = await (await worker.fetch(
    makeRequest("/api/webinar/status", { method: "GET", cookie: cookiePair }),
    env,
    {},
  )).json();
  assert.equal(authedStatus.verified, true);
  assert.equal(authedStatus.signedInEmail, "femi.ade@example.com");

  // Join the live webinar using ONLY the browser cookie (no ?t= token needed).
  const joinRes = await worker.fetch(
    makeRequest("/api/webinar/join", { body: {}, cookie: cookiePair }),
    env,
    {},
  );
  assert.equal(joinRes.status, 200);
  const joinData = await joinRes.json();
  assert.equal(joinData.status, "live");
  assert.ok(joinData.token);
  assert.equal(joinData.name, "Femi Ade");

  // Revoking via dashboard invalidates the persistent cookie immediately.
  await worker.fetch(
    makeRequest("/api/webinar/revoke", { body: { email: "femi.ade@example.com" }, cookie: hostLogin.cookie }),
    env,
    {},
  );
  const revokedJoin = await worker.fetch(
    makeRequest("/api/webinar/join", { body: {}, cookie: cookiePair }),
    env,
    {},
  );
  assert.equal(revokedJoin.status, 400);

  // Logout clears the cookie.
  const logoutRes = await worker.fetch(
    makeRequest("/api/webinar/logout", { body: {} }),
    env,
    {},
  );
  assert.equal(logoutRes.status, 200);
  assert.match(logoutRes.headers.get("Set-Cookie") || "", /Max-Age=0/);
});

test("instructor dashboard status/attendance report confirmed counts and daily email quota cleanly", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);
  const { RELAY_DAILY_CAP, recordRelaySends } = await import("../functions/lib/relay-budget.js");

  const futureStart = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
  await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { title: "Quota Check", scheduledAt: futureStart, durationMinutes: 60 },
      cookie: hostLogin.cookie,
    }),
    env,
  });

  await register(env, "One Person", "one@example.com", { reminders: true });
  await register(env, "Two Person", "two@example.com");
  // Two opts out of reminder emails.
  const unsubPath = await signActionPath(env, "two@example.com", "unsubscribe");
  await unsubscribePost({
    request: new Request(`https://ict.ocatech.workers.dev${unsubPath}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    }),
    env,
  });

  const statusData = await (await staffStatusGet({
    request: makeRequest("/api/instructor/class/status", { method: "GET", cookie: hostLogin.cookie }),
    env,
  })).json();
  assert.equal(statusData.registrationCount, 2);
  assert.equal(statusData.confirmedCount, 1);
  assert.equal(statusData.relayDailyCap, RELAY_DAILY_CAP);
  assert.equal(statusData.relayRemaining, RELAY_DAILY_CAP - 2);

  const attData = await (await attendanceGet({
    request: makeRequest("/api/instructor/class/attendance", { method: "GET", cookie: hostLogin.cookie }),
    env,
  })).json();
  const oneRow = attData.registrations.find((r) => r.email === "one@example.com");
  const twoRow = attData.registrations.find((r) => r.email === "two@example.com");
  assert.ok(oneRow.confirmed_at);
  assert.ok(twoRow.unsubscribed_at, "two unsubscribed from reminders");

  // Exhaust remaining relay quota and verify manual remind surfaces budget error without setting cooldown.
  await recordRelaySends(env.DB, RELAY_DAILY_CAP);
  const cappedRemind = await remindPost({
    request: makeRequest("/api/instructor/class/remind", { body: {}, cookie: hostLogin.cookie }),
    env,
  });
  assert.equal(cappedRemind.status, 429);
  const cappedData = await cappedRemind.json();
  assert.match(cappedData.message, /Daily email limit/);
});

test("ended session clears stale scheduledAt, status reports roomReady, and revoke/restore stays consistent", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);

  // Schedule, start, then end -> scheduledAt must not linger in status and Clear schedule must still clear DB.
  const futureStart = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
  await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { title: "Stale Check", scheduledAt: futureStart, durationMinutes: 60 },
      cookie: hostLogin.cookie,
    }),
    env,
  });
  await startPost({
    request: makeRequest("/api/instructor/class/start", { body: {}, cookie: hostLogin.cookie }),
    env,
  });
  await endPost({
    request: makeRequest("/api/instructor/class/end", { body: {}, cookie: hostLogin.cookie }),
    env,
  });

  const endedStatus = await (await staffStatusGet({
    request: makeRequest("/api/instructor/class/status", { method: "GET", cookie: hostLogin.cookie }),
    env,
  })).json();
  assert.equal(endedStatus.status, "ended");
  assert.equal(endedStatus.scheduledAt, null);
  assert.equal(endedStatus.roomReady, true);

  await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", { body: { scheduledAt: "" }, cookie: hostLogin.cookie }),
    env,
  });
  const latestRow = await env.DB.prepare("SELECT scheduled_at FROM webinar_sessions ORDER BY id DESC LIMIT 1").first();
  assert.equal(latestRow.scheduled_at, null);

  // Missing JAAS key surfaces roomReady: false and roomMissing.
  const unconfiguredEnv = freshEnv({ JAAS_PRIVATE_KEY: "" });
  const unconfiguredHost = await hostLoginFor(unconfiguredEnv);
  const missingStatus = await (await staffStatusGet({
    request: makeRequest("/api/instructor/class/status", { method: "GET", cookie: unconfiguredHost.cookie }),
    env: unconfiguredEnv,
  })).json();
  assert.equal(missingStatus.roomReady, false);
  assert.ok(missingStatus.roomMissing.includes("JAAS_PRIVATE_KEY"));

  // Schedule the next webinar, register with reminders on, revoke, then restore.
  const nextStart = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { title: "Restore Check", scheduledAt: nextStart, durationMinutes: 60 },
      cookie: hostLogin.cookie,
    }),
    env,
  });
  await register(env, "Restore Person", "restore@example.com", { reminders: true });
  await revokePost({
    request: makeRequest("/api/webinar/revoke", { body: { email: "restore@example.com" }, cookie: hostLogin.cookie }),
    env,
  });

  const attRevoked = await (await attendanceGet({
    request: makeRequest("/api/instructor/class/attendance", { method: "GET", cookie: hostLogin.cookie }),
    env,
  })).json();
  assert.equal(attRevoked.registrations.length, 0);
  assert.equal(attRevoked.revokedRegistrations.length, 1);
  assert.equal(attRevoked.totals.revoked, 1);

  const restored = await revokePost({
    request: makeRequest("/api/webinar/revoke", { body: { email: "restore@example.com", restore: true }, cookie: hostLogin.cookie }),
    env,
  });
  assert.equal(restored.status, 200);
  const attRestored = await (await attendanceGet({
    request: makeRequest("/api/instructor/class/attendance", { method: "GET", cookie: hostLogin.cookie }),
    env,
  })).json();
  assert.equal(attRestored.registrations.length, 1);
  assert.equal(attRestored.revokedRegistrations.length, 0);
  assert.equal(attRestored.totals.confirmed, 1);
});

test("host can add/pre-confirm walk-in registrants, send reminder notes, and read past session settings", async () => {
  const env = freshEnv();
  const hostLogin = await hostLoginFor(env);
  const deskLogin = await deskLoginFor(env, hostLogin.cookie);

  // A non-host staff member cannot add registrants.
  const denied = await worker.fetch(
    makeRequest("/api/instructor/class/registrant", {
      body: { email: "walkin@example.com" },
      cookie: deskLogin.cookie,
    }),
    env,
    {},
  );
  assert.equal(denied.status, 403);

  // Invalid email returns 400.
  const invalid = await worker.fetch(
    makeRequest("/api/instructor/class/registrant", {
      body: { email: "not-an-email" },
      cookie: hostLogin.cookie,
    }),
    env,
    {},
  );
  assert.equal(invalid.status, 400);

  const futureStart = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { title: "Excel Bootcamp", scheduledAt: futureStart, durationMinutes: 75, maxRegistrants: 50 },
      cookie: hostLogin.cookie,
    }),
    env,
  });

  // Host adds walk-in without spending email relay quota, marked confirmed immediately.
  const added = await captureEmail(() =>
    worker.fetch(
      makeRequest("/api/instructor/class/registrant", {
        body: { email: "walkin@example.com", name: "Chidi Eze" },
        cookie: hostLogin.cookie,
      }),
      env,
      {},
    ),
  );
  assert.equal(added.result.status, 200);
  assert.equal(added.sent.length, 0);

  const row = await env.DB.prepare("SELECT name, confirmed_at, revoked_at FROM webinar_registrations WHERE email = ?")
    .bind("walkin@example.com")
    .first();
  assert.equal(row.name, "Chidi Eze");
  assert.ok(row.confirmed_at);
  assert.equal(row.revoked_at, null);

  // Manual remind passes the escaped custom note in plain-text & HTML.
  const reminded = await captureEmail(() =>
    remindPost({
      request: makeRequest("/api/instructor/class/remind", {
        body: { note: "Bring <practice> workbook & headset" },
        cookie: hostLogin.cookie,
      }),
      env,
    }),
  );
  assert.equal(reminded.result.status, 200);
  assert.equal(reminded.sent.length, 1);
  const payload = JSON.parse(reminded.sent[0].init.body);
  assert.match(payload.text, /Note from instructor: Bring <practice> workbook & headset/);
  assert.match(payload.htmlBody, /Bring &lt;practice&gt; workbook &amp; headset/);

  // Start and end session, then confirm past-sessions returns max_registrants and scheduled bounds.
  await startPost({
    request: makeRequest("/api/instructor/class/start", { body: {}, cookie: hostLogin.cookie }),
    env,
  });
  await endPost({
    request: makeRequest("/api/instructor/class/end", { body: {}, cookie: hostLogin.cookie }),
    env,
  });

  const pastData = await (await pastSessionsGet({
    request: makeRequest("/api/instructor/class/past-sessions", { method: "GET", cookie: hostLogin.cookie }),
    env,
  })).json();
  assert.equal(pastData.pastSessions.length, 1);
  assert.equal(pastData.pastSessions[0].title, "Excel Bootcamp");
  assert.equal(pastData.pastSessions[0].max_registrants, 50);
  assert.ok(pastData.pastSessions[0].scheduled_at);
  assert.ok(pastData.pastSessions[0].scheduled_end_at);
});

test("a paid webinar blocks unpaid seats until the host confirms payment", async () => {
  const env = freshEnv();
  const host = await hostLoginFor(env);
  const future = new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString();

  const scheduled = await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { title: "Paid Excel class", scheduledAt: future, durationMinutes: 60, isPaid: true, priceCents: 200000 },
      cookie: host.cookie,
    }),
    env,
  });
  assert.equal(scheduled.status, 200);

  const session = await env.DB.prepare(
    "SELECT id, is_paid, price_cents, price_display FROM webinar_sessions ORDER BY id DESC LIMIT 1",
  ).first();
  assert.equal(session.is_paid, 1);
  assert.equal(session.price_cents, 200000);
  assert.equal(session.price_display, "₦2,000");

  const publicStatus = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  })).json();
  assert.equal(publicStatus.isPaid, true);
  assert.equal(publicStatus.priceCents, 200000);
  assert.equal(publicStatus.priceDisplay, "₦2,000");

  const { cookie: visitorCookie } = await register(env, "Ada Obi", "ada@example.com");
  const registration = await env.DB.prepare(
    "SELECT id FROM webinar_registrations WHERE email = ?",
  ).bind("ada@example.com").first();
  const booking = await env.DB.prepare(
    "SELECT id, session_id, is_paid, verified_at FROM webinar_bookings WHERE registration_id = ?",
  ).bind(registration.id).first();
  assert.equal(booking.session_id, session.id);
  assert.equal(booking.is_paid, 0);
  assert.ok(booking.verified_at, "the email code verified the seat");

  const verifiedStatus = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET", cookie: visitorCookie }),
    env,
  })).json();
  assert.equal(verifiedStatus.paymentRequired, true);

  const staff = await (await staffStatusGet({
    request: makeRequest("/api/instructor/class/status", { method: "GET", cookie: host.cookie }),
    env,
  })).json();
  assert.equal(staff.isPaid, true);
  assert.equal(staff.paidCount, 0);
  assert.equal(staff.unpaidCount, 1);

  const lists = await (await attendanceGet({
    request: makeRequest("/api/instructor/class/attendance", { method: "GET", cookie: host.cookie }),
    env,
  })).json();
  assert.equal(lists.session.isPaid, true);
  assert.equal(lists.session.priceDisplay, "₦2,000");
  assert.equal(lists.registrations[0].is_paid, 0);
  assert.equal(lists.totals.unpaid, 1);

  // Unpaid registrant cannot join a paid webinar.
  const denied = await joinPost({
    request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }),
    env,
  });
  assert.equal(denied.status, 403);
  const deniedData = await denied.json();
  assert.equal(deniedData.status, "payment_required");
  assert.match(deniedData.message, /₦2,000/);
  assert.equal("token" in deniedData, false);

  // Unpaid registrants never block the host from starting the paid webinar.
  const started = await startPost({
    request: makeRequest("/api/instructor/class/start", { body: {}, cookie: host.cookie }),
    env,
  });
  assert.equal(started.status, 200);
  assert.equal((await started.json()).status, "live");

  // The host can still mark the transfer as paid, and the attendee gets a confirmation email.
  const markedEmail = await captureEmail(() => markPaidPost({
    request: makeRequest("/api/instructor/class/mark-paid", {
      body: { registrationId: registration.id, paymentMethod: "transfer" },
      cookie: host.cookie,
    }),
    env,
  }));
  const marked = markedEmail.result;
  assert.equal(marked.status, 200);
  assert.equal(markedEmail.sent.length, 1, "a paid seat sends one confirmation email");
  assert.equal(JSON.parse(markedEmail.sent[0].init.body).to, "ada@example.com");

  const deskCreated = await adminPost({
    request: makeRequest("/api/portal/admin?action=create-staff", {
      body: { name: "Desk Person", email: "desk@ocatech.com.ng", role: "desk", password: HOST_PASSWORD },
      cookie: host.cookie,
    }),
    env,
  });
  assert.equal(deskCreated.status, 200);
  const desk = await login(env, { email: "desk@ocatech.com.ng", password: HOST_PASSWORD });
  assert.ok(desk.cookie);
  const forbidden = await markPaidPost({
    request: makeRequest("/api/instructor/class/mark-paid", {
      body: { registrationId: registration.id },
      cookie: desk.cookie,
    }),
    env,
  });
  assert.equal(forbidden.status, 403);

  const missingId = await markPaidPost({
    request: makeRequest("/api/instructor/class/mark-paid", { body: {}, cookie: host.cookie }),
    env,
  });
  assert.equal(missingId.status, 400);

  const already = await markPaidPost({
    request: makeRequest("/api/instructor/class/mark-paid", {
      body: { registrationId: registration.id, paymentMethod: "transfer" },
      cookie: host.cookie,
    }),
    env,
  });
  assert.equal(already.status, 200);
  assert.equal((await already.json()).alreadyPaid, true);

  const paidRow = await env.DB.prepare(
    "SELECT is_paid, payment_method, paid_at, verified_at, session_id FROM webinar_bookings WHERE registration_id = ?",
  ).bind(registration.id).first();
  assert.equal(paidRow.is_paid, 1);
  assert.equal(paidRow.payment_method, "transfer");
  assert.ok(paidRow.paid_at);
  assert.ok(paidRow.verified_at);
  assert.equal(paidRow.session_id, session.id);

  const payments = await env.DB.prepare(
    "SELECT amount_cents, currency, status, booking_id FROM webinar_payments WHERE registration_id = ?",
  ).bind(registration.id).all();
  assert.equal(payments.results.length, 1);
  assert.equal(payments.results[0].amount_cents, 200000);
  assert.equal(payments.results[0].status, "completed");
  assert.equal(payments.results[0].booking_id, booking.id);

  const again = await markPaidPost({
    request: makeRequest("/api/instructor/class/mark-paid", {
      body: { registrationId: registration.id },
      cookie: host.cookie,
    }),
    env,
  });
  assert.equal(again.status, 200);
  assert.equal((await again.json()).alreadyPaid, true);
  const paymentCount = await env.DB.prepare("SELECT COUNT(*) AS n FROM webinar_payments").first();
  assert.equal(paymentCount.n, 1, "marking twice must not duplicate the audit row");

  const allowed = await joinPost({
    request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }),
    env,
  });
  assert.equal(allowed.status, 200);
  const allowedData = await allowed.json();
  assert.equal(allowedData.status, "live");
  assert.ok(allowedData.token);

  const paidStatus = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET", cookie: visitorCookie }),
    env,
  })).json();
  assert.equal(paidStatus.paymentRequired, false);
});

test("free webinars still work and a new paid session has its own unpaid booking", async () => {
  const env = freshEnv();
  const host = await hostLoginFor(env);

  const freeFuture = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
  const free = await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { scheduledAt: freeFuture, isPaid: false, priceCents: 0 },
      cookie: host.cookie,
    }),
    env,
  });
  assert.equal(free.status, 200);
  const freeData = await free.json();
  const freeStatus = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  })).json();
  assert.equal(freeStatus.isPaid, false);

  // A visitor registers and books a seat for the free webinar.
  const { cookie: visitorCookie } = await register(env, "Ada Obi", "ada@example.com");
  const freeJoin = await joinPost({
    request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }),
    env,
  });
  assert.equal(freeJoin.status, 200);
  assert.equal((await freeJoin.json()).status, "scheduled");

  const registration = await env.DB.prepare(
    "SELECT id FROM webinar_registrations WHERE email = ?",
  ).bind("ada@example.com").first();
  const marked = await captureEmail(() => markPaidPost({
    request: makeRequest("/api/instructor/class/mark-paid", {
      body: { registrationId: registration.id },
      cookie: host.cookie,
    }),
    env,
  }));
  assert.equal(marked.result.status, 200);

  // A second future webinar can exist at the same time. It starts sooner and is
  // paid, so it becomes the current webinar.
  const paidFuture = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
  const paid = await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { scheduledAt: paidFuture, isPaid: true, priceCents: 50000, createNew: true },
      cookie: host.cookie,
    }),
    env,
  });
  assert.equal(paid.status, 200);
  const paidData = await paid.json();
  assert.ok(paidData.sessionId > freeData.sessionId, "a new scheduled webinar gets its own row");

  // The earlier payment stays on the free webinar booking and never carries over.
  const freeBooking = await env.DB.prepare(
    "SELECT is_paid FROM webinar_bookings WHERE registration_id = ? AND session_id = ?",
  )
    .bind(registration.id, freeData.sessionId)
    .first();
  assert.equal(freeBooking.is_paid, 1);

  // The visitor has no booking for the paid webinar yet.
  const notBooked = await joinPost({
    request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }),
    env,
  });
  assert.equal(notBooked.status, 403);
  assert.equal((await notBooked.json()).status, "not_booked");

  // The verified visitor books the paid webinar, then must pay for that seat.
  const booked = await bookPost({
    request: makeRequest("/api/webinar/book", { body: {}, cookie: visitorCookie }),
    env,
  });
  assert.equal(booked.status, 200);
  assert.equal((await booked.json()).sessionId, paidData.sessionId);

  const paidJoin = await joinPost({
    request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }),
    env,
  });
  assert.equal(paidJoin.status, 403);
  assert.equal((await paidJoin.json()).status, "payment_required");
});

test("paid webinars reject a zero price and the host can show or hide bank transfer details", async () => {
  const env = freshEnv();
  const host = await hostLoginFor(env);
  const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const freePrice = await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { scheduledAt: future, isPaid: true, priceCents: 0 },
      cookie: host.cookie,
    }),
    env,
  });
  assert.equal(freePrice.status, 400);
  assert.match((await freePrice.json()).message, /greater than zero/i);

  const priced = await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { scheduledAt: future, isPaid: true, priceCents: 150000 },
      cookie: host.cookie,
    }),
    env,
  });
  assert.equal(priced.status, 200);

  // A desk staff account is not the host and cannot change payment details.
  const deskCreated = await adminPost({
    request: makeRequest("/api/portal/admin?action=create-staff", {
      body: { name: "Desk Person", email: "desk@example.com", role: "desk", password: HOST_PASSWORD },
      cookie: host.cookie,
    }),
    env,
  });
  assert.equal(deskCreated.status, 200);
  const desk = await login(env, { email: "desk@example.com", password: HOST_PASSWORD });
  const blocked = await worker.fetch(
    makeRequest("/api/instructor/class/payment-settings", {
      body: { enabled: true, bankName: "Test Bank", accountName: "OCATECH", accountNumber: "0123456789" },
      cookie: desk.cookie,
    }),
    env,
    {},
  );
  assert.equal(blocked.status, 403);

  const missing = await worker.fetch(
    makeRequest("/api/instructor/class/payment-settings", {
      body: { enabled: true, bankName: "Test Bank" },
      cookie: host.cookie,
    }),
    env,
    {},
  );
  assert.equal(missing.status, 400);

  const saved = await worker.fetch(
    makeRequest("/api/instructor/class/payment-settings", {
      body: {
        enabled: true,
        bankName: "Test Bank",
        accountName: "OCATECH Digital Solutions",
        accountNumber: "0123456789",
        instructions: "Use your email as reference",
      },
      cookie: host.cookie,
    }),
    env,
    {},
  );
  assert.equal(saved.status, 200);
  const savedData = await saved.json();
  assert.equal(savedData.manualPayment.enabled, true);
  assert.equal(savedData.manualPayment.accountNumber, "0123456789");

  const shown = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  })).json();
  assert.equal(shown.manualPayment.available, true);
  assert.equal(shown.manualPayment.bankName, "Test Bank");
  assert.equal(shown.manualPayment.accountName, "OCATECH Digital Solutions");
  assert.equal(shown.manualPayment.accountNumber, "0123456789");
  assert.equal(shown.manualPayment.instructions, "Use your email as reference");

  const hidden = await worker.fetch(
    makeRequest("/api/instructor/class/payment-settings", {
      body: {
        enabled: false,
        bankName: "Test Bank",
        accountName: "OCATECH Digital Solutions",
        accountNumber: "0123456789",
      },
      cookie: host.cookie,
    }),
    env,
    {},
  );
  assert.equal(hidden.status, 200);
  const afterHide = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  })).json();
  assert.equal(afterHide.manualPayment.available, false);
  assert.equal(afterHide.manualPayment.accountNumber, "");
});

test("Paystack verification links the paid seat to the session and closes ended sessions", async () => {
  const env = freshEnv({ PAYSTACK_SECRET_KEY: "sk_test_webinar" });
  const host = await hostLoginFor(env);
  const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { scheduledAt: future, isPaid: true, priceCents: 200000 },
      cookie: host.cookie,
    }),
    env,
  });
  const session = await env.DB.prepare("SELECT id FROM webinar_sessions ORDER BY id DESC LIMIT 1").first();
  const { cookie: visitorCookie } = await register(env, "Ada Obi", "ada@example.com");
  const registration = await env.DB.prepare(
    "SELECT id FROM webinar_registrations WHERE email = ?",
  ).bind("ada@example.com").first();

  const booking = await env.DB.prepare(
    "SELECT id FROM webinar_bookings WHERE registration_id = ? AND session_id = ?",
  ).bind(registration.id, session.id).first();
  // An older pending payment row has no booking link yet.
  await env.DB.prepare(
    `INSERT INTO webinar_payments (registration_id, amount_cents, currency, status, payment_method, reference)
     VALUES (?, 200000, 'NGN', 'pending', 'paystack', 'WEB-TEST-1')`,
  ).bind(registration.id).run();

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    status: true,
    data: {
      status: "success",
      amount: 200000,
      currency: "NGN",
      paid_at: new Date().toISOString(),
      metadata: { webinar_session_id: session.id },
    },
  }), { status: 200, headers: { "Content-Type": "application/json" } });
  try {
    const verified = await payVerifyGet({
      request: new Request("https://ict.ocatech.workers.dev/api/webinar/pay/verify?reference=WEB-TEST-1", { method: "GET" }),
      env,
    });
    assert.equal(verified.status, 303);
    assert.equal(verified.headers.get("Location"), "/webinar/?paid=1");

    const paidRow = await env.DB.prepare(
      "SELECT is_paid, payment_method, session_id, verified_at FROM webinar_bookings WHERE id = ?",
    ).bind(booking.id).first();
    assert.equal(paidRow.is_paid, 1);
    assert.equal(paidRow.payment_method, "paystack");
    assert.equal(paidRow.session_id, session.id);
    assert.ok(paidRow.verified_at);

    const payment = await env.DB.prepare(
      "SELECT status, booking_id FROM webinar_payments WHERE reference = 'WEB-TEST-1'",
    ).first();
    assert.equal(payment.status, "completed");
    assert.equal(payment.booking_id, booking.id, "the payment is linked to the booking it paid for");

    // A second return after the webhook already completed the payment still succeeds.
    const again = await payVerifyGet({
      request: new Request("https://ict.ocatech.workers.dev/api/webinar/pay/verify?reference=WEB-TEST-1", { method: "GET" }),
      env,
    });
    assert.equal(again.status, 303);
    assert.equal(again.headers.get("Location"), "/webinar/?paid=1");
  } finally {
    globalThis.fetch = originalFetch;
  }

  await env.DB.prepare("UPDATE webinar_sessions SET status = 'ended' WHERE id = ?").bind(session.id).run();
  const closed = await payInitPost({
    request: makeRequest("/api/webinar/pay/init", {
      body: { email: "ada@example.com" },
      cookie: visitorCookie,
    }),
    env,
  });
  assert.equal(closed.status, 400);
  assert.match((await closed.json()).message, /ended/i);
});

test("a bank transfer claim shows payment under review until the host confirms it", async () => {
  const env = freshEnv();
  const host = await hostLoginFor(env);
  const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { title: "Paid bank class", scheduledAt: future, durationMinutes: 60, isPaid: true, priceCents: 200000 },
      cookie: host.cookie,
    }),
    env,
  });
  const settings = await worker.fetch(
    makeRequest("/api/instructor/class/payment-settings", {
      body: { enabled: true, bankName: "Test Bank", accountName: "OCATECH", accountNumber: "0123456789" },
      cookie: host.cookie,
    }),
    env,
    {},
  );
  assert.equal(settings.status, 200);

  const { cookie: visitorCookie } = await register(env, "Ada Obi", "ada@example.com");
  const registration = await env.DB.prepare(
    "SELECT id FROM webinar_registrations WHERE email = ?",
  ).bind("ada@example.com").first();

  const before = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET", cookie: visitorCookie }),
    env,
  })).json();
  assert.equal(before.paymentStatus, "unpaid");
  assert.equal(before.paymentRequired, true);

  const claim = await payClaimPost({
    request: makeRequest("/api/webinar/pay/claim", { body: {}, cookie: visitorCookie }),
    env,
  });
  assert.equal(claim.status, 200);
  assert.equal((await claim.json()).paymentStatus, "under_review");

  // The claim does not unlock the room.
  const denied = await joinPost({
    request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }),
    env,
  });
  assert.equal(denied.status, 403);

  const review = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET", cookie: visitorCookie }),
    env,
  })).json();
  assert.equal(review.paymentStatus, "under_review");
  assert.equal(review.paymentUnderReview, true);
  assert.equal(review.paymentRequired, true);

  // Claiming twice does not create a second pending payment.
  await payClaimPost({
    request: makeRequest("/api/webinar/pay/claim", { body: {}, cookie: visitorCookie }),
    env,
  });

  const confirmed = await captureEmail(() => markPaidPost({
    request: makeRequest("/api/instructor/class/mark-paid", {
      body: { registrationId: registration.id, paymentMethod: "transfer" },
      cookie: host.cookie,
    }),
    env,
  }));
  assert.equal(confirmed.result.status, 200);
  assert.equal(confirmed.sent.length, 1);

  const paid = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET", cookie: visitorCookie }),
    env,
  })).json();
  assert.equal(paid.paymentStatus, "paid");
  assert.equal(paid.paymentRequired, false);

  const payments = await env.DB.prepare(
    "SELECT status FROM webinar_payments WHERE registration_id = ?",
  ).bind(registration.id).all();
  assert.equal(payments.results.length, 1, "the pending claim is completed, not duplicated");
  assert.equal(payments.results[0].status, "completed");
});

test("unverified registrations do not fill capacity", async () => {
  const env = freshEnv();
  const host = await hostLoginFor(env);
  const future = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();

  await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { title: "Limited free class", scheduledAt: future, durationMinutes: 60, maxRegistrants: 1 },
      cookie: host.cookie,
    }),
    env,
  });

  const first = await captureEmail(() => registerPost({
    request: makeRequest("/api/webinar/register", { body: { name: "Ada Obi", email: "ada@example.com" } }),
    env,
  }));
  assert.equal(first.result.status, 200);

  const open = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  })).json();
  assert.equal(open.spotsRemaining, 1, "an unverified email holds no seat");
  assert.equal(open.isFull, false);

  const second = await register(env, "Bola Eze", "bola@example.com");
  assert.equal(second.res.status, 200);

  const full = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  })).json();
  assert.equal(full.spotsRemaining, 0);
  assert.equal(full.isFull, true);
});

test("each webinar keeps its own bookings, capacity and reminder list", async () => {
  const env = freshEnv();
  const host = await hostLoginFor(env);

  // Webinar B is further away. Bola books it first.
  const startB = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  const b = await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { title: "Webinar B", scheduledAt: startB.toISOString(), durationMinutes: 60 },
      cookie: host.cookie,
    }),
    env,
  });
  assert.equal(b.status, 200);
  const bData = await b.json();
  const { cookie: bolaCookie } = await register(env, "Bola Eze", "bola@example.com", { reminders: true });

  // Webinar A starts sooner and has one seat. It becomes the current webinar.
  const startA = new Date(Date.now() + 30 * 60 * 1000);
  const a = await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: {
        title: "Webinar A",
        scheduledAt: startA.toISOString(),
        durationMinutes: 60,
        maxRegistrants: 1,
        createNew: true,
      },
      cookie: host.cookie,
    }),
    env,
  });
  assert.equal(a.status, 200);
  const aData = await a.json();
  assert.notEqual(aData.sessionId, bData.sessionId);

  const { cookie: adaCookie } = await register(env, "Ada Obi", "ada@example.com", { reminders: true });

  // Staff counts cover the current webinar only.
  const staff = await (await staffStatusGet({
    request: makeRequest("/api/instructor/class/status", { method: "GET", cookie: host.cookie }),
    env,
  })).json();
  assert.equal(staff.status, "scheduled");
  assert.equal(staff.title, "Webinar A");
  assert.equal(staff.registrationCount, 1);
  assert.equal(staff.identityCount, 2);
  assert.equal(staff.scheduledSessions.length, 2, "both future webinars are listed");

  // Webinar A is full, but registration stays open (the waitlist route) even
  // though Webinar B has room. Chi registers; the room stays full for seats.
  const third = await captureEmail(() =>
    registerPost({
      request: makeRequest("/api/webinar/register", { body: { name: "Chi Uno", email: "chi@example.com" } }),
      env,
    }),
  );
  assert.equal(third.result.status, 200);
  const aFull = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  })).json();
  assert.equal(aFull.isFull, true, "an unverified sign-up never takes a seat");
  assert.equal(aFull.spotsRemaining, 0);

  // The 1-hour reminder for Webinar A goes only to people booked for Webinar A.
  const remind = await captureEmail(() => sendWebinarReminders(env));
  assert.equal(remind.result.sent, 1);
  assert.equal(JSON.parse(remind.sent[0].init.body).to, "ada@example.com");

  // Booking the same seat again through the worker route is safe and idempotent.
  const again = await worker.fetch(
    makeRequest("/api/webinar/book", { body: {}, cookie: adaCookie }),
    env,
    {},
  );
  assert.equal(again.status, 200);
  assert.equal((await again.json()).alreadyBooked, true);

  // Bola is booked for B only, so joining the current webinar A asks Bola to register.
  const bolaJoin = await joinPost({
    request: makeRequest("/api/webinar/join", { body: {}, cookie: bolaCookie }),
    env,
  });
  assert.equal(bolaJoin.status, 403);
  assert.equal((await bolaJoin.json()).status, "not_booked");
});

test("host can choose which scheduled webinar the public page shows", async () => {
  const env = freshEnv();
  const host = await hostLoginFor(env);

  const sooner = new Date(Date.now() + 30 * 60 * 1000);
  const later = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
  const freeRes = await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { title: "Free Webinar A", scheduledAt: sooner.toISOString(), durationMinutes: 60 },
      cookie: host.cookie,
    }),
    env,
  });
  const freeData = await freeRes.json();
  assert.equal(freeRes.status, 200);
  const paidRes = await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: {
        title: "Paid Webinar B",
        scheduledAt: later.toISOString(),
        durationMinutes: 60,
        isPaid: true,
        priceCents: 250000,
        createNew: true,
      },
      cookie: host.cookie,
    }),
    env,
  });
  const paidData = await paidRes.json();
  assert.equal(paidRes.status, 200);

  // Automatic order shows the earliest scheduled webinar.
  const before = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  })).json();
  assert.equal(before.title, "Free Webinar A");

  // Only the host can change the choice.
  const anon = await publicSessionPost({
    request: makeRequest("/api/instructor/class/public-session", { body: { sessionId: paidData.sessionId } }),
    env,
  });
  assert.equal(anon.status, 401);

  // Pick the later paid webinar for the public page.
  const pick = await publicSessionPost({
    request: makeRequest("/api/instructor/class/public-session", {
      body: { sessionId: paidData.sessionId },
      cookie: host.cookie,
    }),
    env,
  });
  assert.equal(pick.status, 200);
  assert.equal((await pick.json()).publicSessionId, paidData.sessionId);

  const picked = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  })).json();
  assert.equal(picked.title, "Paid Webinar B");
  assert.equal(picked.isPaid, true);
  assert.equal(picked.priceCents, 250000);

  // Staff view and attendance follow the selected webinar.
  const staff = await (await staffStatusGet({
    request: makeRequest("/api/instructor/class/status", { method: "GET", cookie: host.cookie }),
    env,
  })).json();
  assert.equal(staff.title, "Paid Webinar B");
  assert.equal(staff.publicSessionId, paidData.sessionId);

  // A verified visitor books the selected paid webinar.
  const { cookie: buyerCookie } = await register(env, "Buyer Ada", "buyer@example.com");
  const book = await bookPost({
    request: makeRequest("/api/webinar/book", { body: {}, cookie: buyerCookie }),
    env,
  });
  const bookData = await book.json();
  assert.equal(book.status, 200);
  assert.equal(bookData.sessionId, paidData.sessionId);

  const attendance = await (await attendanceGet({
    request: makeRequest("/api/instructor/class/attendance", { method: "GET", cookie: host.cookie }),
    env,
  })).json();
  assert.equal(attendance.session.id, paidData.sessionId);
  assert.equal(attendance.registrations.length, 1);
  assert.equal(attendance.registrations[0].email, "buyer@example.com");

  // Back to automatic order.
  const auto = await publicSessionPost({
    request: makeRequest("/api/instructor/class/public-session", {
      body: { sessionId: 0 },
      cookie: host.cookie,
    }),
    env,
  });
  assert.equal(auto.status, 200);
  assert.equal((await auto.json()).publicSessionId, null);
  const after = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  })).json();
  assert.equal(after.title, "Free Webinar A");
});

test("a cancelled session stops bookings, joins and reminders, and start makes a fresh room", async () => {
  const env = freshEnv();
  const host = await hostLoginFor(env);
  const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { title: "Doomed Class", scheduledAt: future, durationMinutes: 60 },
      cookie: host.cookie,
    }),
    env,
  });

  const { cookie: visitorCookie } = await register(env, "Ada Obi", "ada@example.com");

  // The host cancels the scheduled session.
  const cancelled = await cancelPost({
    request: makeRequest("/api/instructor/class/cancel", { body: {}, cookie: host.cookie }),
    env,
  });
  assert.equal(cancelled.status, 200);
  const cancelledData = await cancelled.json();
  assert.equal(cancelledData.ok, true);
  assert.equal(cancelledData.status, "cancelled");

  // Public status reports the cancellation with the session title.
  const publicStatus = await (await publicStatusGet({
    request: makeRequest("/api/webinar/status", { method: "GET" }),
    env,
  })).json();
  assert.equal(publicStatus.status, "cancelled");
  assert.equal(publicStatus.title, "Doomed Class");
  assert.ok(publicStatus.cancelledAt);
  assert.equal(publicStatus.hasScheduledSession, false);

  // Joining says it was cancelled, not that the room is closed.
  const join = await joinPost({
    request: makeRequest("/api/webinar/join", { body: {}, cookie: visitorCookie }),
    env,
  });
  const joinData = await join.json();
  assert.equal(joinData.status, "cancelled");
  assert.match(joinData.note, /cancelled/i);

  // Booking and waitlisting a cancelled session are both refused.
  const book = await bookPost({
    request: makeRequest("/api/webinar/book", { body: {}, cookie: visitorCookie }),
    env,
  });
  assert.equal(book.status, 400);
  const waitlist = await waitlistPost({
    request: makeRequest("/api/webinar/waitlist", { body: {}, cookie: visitorCookie }),
    env,
  });
  assert.equal(waitlist.status, 400);

  // Reminders never fire for a cancelled session.
  const remind = await captureEmail(() => sendWebinarReminders(env));
  assert.equal(remind.result.sent, 0);

  // Cancelling twice is refused with a clear message.
  const again = await cancelPost({
    request: makeRequest("/api/instructor/class/cancel", { body: {}, cookie: host.cookie }),
    env,
  });
  assert.equal(again.status, 409, "already cancelled");
  assert.match((await again.json()).message, /already cancelled/i);

  const started = await startPost({
    request: makeRequest("/api/instructor/class/start", { body: { title: "Doomed Class" }, cookie: host.cookie }),
    env,
  });
  assert.equal(started.status, 200);
  const startedData = await started.json();
  assert.equal(startedData.status, "live");
  const liveRow = await env.DB.prepare(
    "SELECT id, status, cancelled_at FROM webinar_sessions WHERE status = 'live' ORDER BY id DESC LIMIT 1",
  ).first();
  assert.ok(liveRow, "a fresh session was started, not the cancelled one");
  assert.equal(liveRow.cancelled_at, null);

  // Only the host may cancel, and a live session must be ended, not cancelled.
  const desk = await login(env, { email: "desk@ocatech.com.ng", password: HOST_PASSWORD });
  assert.ok(!desk.cookie || desk.cookie);
  const staffOnly = await adminPost({
    request: makeRequest("/api/portal/admin?action=create-staff", {
      body: { name: "Desk Person", email: "desk@ocatech.com.ng", role: "desk", password: HOST_PASSWORD },
      cookie: host.cookie,
    }),
    env,
  });
  assert.equal(staffOnly.status, 200);
  const deskLogin = await login(env, { email: "desk@ocatech.com.ng", password: HOST_PASSWORD });
  const forbidden = await cancelPost({
    request: makeRequest("/api/instructor/class/cancel", { body: {}, cookie: deskLogin.cookie }),
    env,
  });
  assert.equal(forbidden.status, 403);
  const liveCancel = await cancelPost({
    request: makeRequest("/api/instructor/class/cancel", { body: {}, cookie: host.cookie }),
    env,
  });
  assert.equal(liveCancel.status, 409, "a live session is ended, not cancelled");
});

test("a refund frees the paid seat and promotes the next waitlisted person", async () => {
  const env = freshEnv();
  const host = await hostLoginFor(env);
  const future = new Date(Date.now() + 30 * 60 * 60 * 1000).toISOString();

  await schedulePost({
    request: makeRequest("/api/instructor/class/schedule", {
      body: { title: "Paid Limited", scheduledAt: future, durationMinutes: 60, isPaid: true, priceCents: 150000, maxRegistrants: 1 },
      cookie: host.cookie,
    }),
    env,
  });

  const session = await env.DB.prepare(
    "SELECT id FROM webinar_sessions WHERE status = 'scheduled' ORDER BY id DESC LIMIT 1",
  ).first();

  // Ada takes and pays for the only seat.
  const { cookie: adaCookie } = await register(env, "Ada Obi", "ada@example.com");
  const adaReg = await env.DB.prepare("SELECT id FROM webinar_registrations WHERE email = ?").bind("ada@example.com").first();
  const marked = await captureEmail(() => markPaidPost({
    request: makeRequest("/api/instructor/class/mark-paid", {
      body: { registrationId: adaReg.id, paymentMethod: "transfer" },
      cookie: host.cookie,
    }),
    env,
  }));
  assert.equal(marked.result.status, 200);

  // Bola registers and verifies. In a paid session verification never takes
  // a seat (payment does), so Bola holds a verified-but-unpaid reservation.
  const bolaReg = await captureEmail(() => registerPost({
    request: makeRequest("/api/webinar/register", { body: { name: "Bola Eze", email: "bola@example.com" } }),
    env,
  }));
  assert.equal(bolaReg.result.status, 200);
  const bolaCode = bolaReg.sent[0] ? otpFromEmail(bolaReg.sent[0]) : "";
  const bolaCookie = bolaCode ? await verifyCodeCookie(env, "bola@example.com", bolaCode) : "";
  assert.ok(bolaCookie);

  // Paying for the full room is refused, and the reservation moves to the
  // waitlist instead of overselling the seat.
  const payInit = await payInitPost({
    request: makeRequest("/api/webinar/pay/init", { body: { email: "bola@example.com" }, cookie: bolaCookie }),
    env,
  });
  assert.equal(payInit.status, 409);
  const payData = await payInit.json();
  assert.equal(payData.status, "full");

  const bolaWaitRow = await env.DB.prepare(
    `SELECT b.verified_at, b.waitlisted_at FROM webinar_bookings b
     JOIN webinar_registrations r ON r.id = b.registration_id
     WHERE r.email = ?`,
  )
    .bind("bola@example.com")
    .first();
  assert.ok(bolaWaitRow.verified_at, "the reservation stays verified");
  assert.ok(bolaWaitRow.waitlisted_at, "and moves to the waitlist");

  const staffWait = await staffStatusGet({
    request: makeRequest("/api/instructor/class/status", { method: "GET", cookie: host.cookie }),
    env,
  });
  const staffWaitData = await staffWait.json();
  assert.equal(staffWaitData.waitlistedCount, 1);
  assert.equal(staffWaitData.paidCount, 1);

  // The host refunds Ada; the freed seat goes to Bola automatically.
  const refund = await captureEmail(() => (async () => {
    const { onRequestPost: refundPost } = await import("../functions/api/instructor/class/refund.js");
    return refundPost({
      request: makeRequest("/api/instructor/class/refund", { body: { registrationId: adaReg.id }, cookie: host.cookie }),
      env,
    });
  })());
  assert.equal(refund.result.status, 200);
  const refundData = await refund.result.json();
  assert.equal(refundData.ok, true);
  assert.equal(refundData.promotedEmail, "bola@example.com");

  const bolaSeat = await env.DB.prepare(
    `SELECT b.verified_at, b.waitlisted_at, b.is_paid FROM webinar_bookings b
     JOIN webinar_registrations r ON r.id = b.registration_id
     WHERE r.email = ?`,
  )
    .bind("bola@example.com")
    .first();
  assert.ok(bolaSeat.verified_at, "Bola holds the freed seat");
  assert.equal(bolaSeat.waitlisted_at, null);
  assert.equal(bolaSeat.is_paid, 0, "the promoted seat still needs payment");

  // Bola can now pay: the capacity check sees room again. Without a Paystack
  // key the init stops at the gateway step, not at capacity.
  const payAfter = await payInitPost({
    request: makeRequest("/api/webinar/pay/init", { body: { email: "bola@example.com" }, cookie: bolaCookie }),
    env,
  });
  assert.notEqual(payAfter.status, 409, "capacity no longer blocks Bola's payment");

  void adaCookie;
  void session;
});
