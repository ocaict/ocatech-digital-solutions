// Stage 2: webinars use the shared account.
// A signed-in account books without an OTP code; the join gate is unchanged.

import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { onRequestGet as statusGet } from "../functions/api/webinar/status.js";
import { onRequestPost as bookPost } from "../functions/api/webinar/book.js";
import { onRequestPost as joinPost } from "../functions/api/webinar/join.js";
import { onRequestGet as calendarGet } from "../functions/api/webinar/calendar.ics.js";
import { onRequestGet as portalMe } from "../functions/api/portal/me.js";
import { createAccount, createAccountSession } from "../functions/lib/accounts.js";
import { COOKIE_NAME } from "../functions/lib/auth.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");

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
    JAAS_PRIVATE_KEY: PRIVATE_KEY,
    JAAS_APP_ID: "vpaas-magic-cookie-test",
    JAAS_KEY_ID: "test-key-id",
    JAAS_DOMAIN: "8x8.vc",
    WEBINAR_HOST_EMAIL: "ocatechskill@gmail.com",
    ...overrides,
  };
}

function makeRequest(pathname, { method = "GET", body, cookie } = {}) {
  const headers = { Origin: "https://ict.ocatech.workers.dev" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (cookie) headers.Cookie = cookie;
  return new Request(`https://ict.ocatech.workers.dev${pathname}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function signedInAccount(env, { name = "Ada Lovelace", email = "ada@example.com" } = {}) {
  const account = await createAccount(env.DB, {
    name,
    email,
    passwordHash: "test-hash",
    emailVerifiedAt: new Date().toISOString(),
  });
  const token = await createAccountSession(env.DB, account.id);
  return { account, cookie: `${COOKIE_NAME}=${token}` };
}

async function scheduledSession(env, title = "Excel basics") {
  const start = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const toSql = (date) => date.toISOString().slice(0, 19).replace("T", " ");
  const inserted = await env.DB
    .prepare(
      `INSERT INTO webinar_sessions (title, status, scheduled_at, scheduled_end_at, max_registrants, is_paid, price_cents, currency)
       VALUES (?, 'scheduled', ?, ?, 0, 0, 0, 'NGN')`,
    )
    .bind(title, toSql(start), toSql(end))
    .run();
  return { id: Number(inserted.meta.last_row_id), title };
}

test("a signed-in account sees its name and email in webinar status and can book without an OTP", async () => {
  const env = freshEnv();
  const session = await scheduledSession(env);
  const { account, cookie } = await signedInAccount(env);

  const before = await statusGet({ request: makeRequest("/api/webinar/status", { cookie }), env });
  const beforeData = await before.json();
  assert.equal(beforeData.ok, true);
  assert.equal(beforeData.verified, true);
  assert.equal(beforeData.accountSignedIn, true);
  assert.equal(beforeData.signedInEmail, "ada@example.com");
  assert.equal(beforeData.signedInName, "Ada Lovelace");
  assert.equal(beforeData.booked, false);
  assert.equal(beforeData.canBook, true);

  // The account gets its own verified registration row, linked to the account.
  const registration = await env.DB
    .prepare("SELECT id, account_id, verified_at FROM webinar_registrations WHERE email = ?")
    .bind("ada@example.com")
    .first();
  assert.ok(registration, "registration row exists");
  assert.equal(Number(registration.account_id), Number(account.id));
  assert.ok(registration.verified_at, "no OTP needed for a signed-in account");

  const booked = await bookPost({
    request: makeRequest("/api/webinar/book", { method: "POST", body: {}, cookie }),
    env,
  });
  assert.equal(booked.status, 200, await booked.clone().text());
  const bookedData = await booked.json();
  assert.equal(bookedData.ok, true);
  assert.equal(bookedData.booked, true);
  assert.equal(bookedData.sessionId, session.id);

  const row = await env.DB
    .prepare("SELECT verified_at FROM webinar_bookings WHERE session_id = ? AND registration_id = ?")
    .bind(session.id, registration.id)
    .first();
  assert.ok(row?.verified_at, "the booking holds a confirmed seat");

  const after = await statusGet({ request: makeRequest("/api/webinar/status", { cookie }), env });
  const afterData = await after.json();
  assert.equal(afterData.booked, true);
  assert.equal(afterData.canBook, false);

  // My webinars in the portal lists the booked session as a free webinar.
  const me = await portalMe({ request: makeRequest("/api/portal/me", { cookie }), env });
  const meData = await me.json();
  assert.equal(meData.ok, true);
  assert.equal(meData.account.id, account.id);
  assert.equal(meData.webinars.length, 1);
  assert.equal(meData.webinars[0].session_id, session.id);
  assert.equal(meData.webinars[0].is_paid, false);
  assert.equal(meData.webinars[0].paid, true);
});

test("a signed-in account joins a live webinar through the same join gate", async () => {
  const env = freshEnv();
  const session = await scheduledSession(env);
  const { cookie } = await signedInAccount(env);

  const booked = await bookPost({
    request: makeRequest("/api/webinar/book", { method: "POST", body: {}, cookie }),
    env,
  });
  assert.equal(booked.status, 200);

  // Scheduled: the join page waits for the host to start.
  const early = await joinPost({
    request: makeRequest("/api/webinar/join", { method: "POST", body: {}, cookie }),
    env,
  });
  const earlyData = await early.json();
  assert.equal(earlyData.ok, true);
  assert.equal(earlyData.status, "scheduled");
  assert.equal("token" in earlyData, false);

  // Host starts the class.
  await env.DB
    .prepare("UPDATE webinar_sessions SET status = 'live', started_at = datetime('now') WHERE id = ?")
    .bind(session.id)
    .run();

  const live = await joinPost({
    request: makeRequest("/api/webinar/join", { method: "POST", body: {}, cookie }),
    env,
  });
  assert.equal(live.status, 200, await live.clone().text());
  const liveData = await live.json();
  assert.equal(liveData.status, "live");
  assert.ok(liveData.token);
  assert.equal(liveData.name, "Ada Lovelace");

  // An account with no booking is still refused: the gate is unchanged.
  const { cookie: otherCookie } = await signedInAccount(env, { name: "Ben Okeke", email: "ben@example.com" });
  const refused = await joinPost({
    request: makeRequest("/api/webinar/join", { method: "POST", body: {}, cookie: otherCookie }),
    env,
  });
  assert.equal(refused.status, 403);
  const refusedData = await refused.json();
  assert.equal(refusedData.status, "not_booked");
});

test("booking as a signed-in account fills account_id on an existing registration, and a revoked one stays revoked", async () => {
  const env = freshEnv();
  const session = await scheduledSession(env);
  const { account, cookie } = await signedInAccount(env);

  // An old OTP registration for the same email, not yet linked to an account.
  await env.DB
    .prepare(
      `INSERT INTO webinar_registrations (email, name, token_hash, confirmed_at, verified_at)
       VALUES (?, ?, ?, datetime('now'), datetime('now'))`,
    )
    .bind("ada@example.com", "Ada Obi", "old-token-hash")
    .run();

  const booked = await bookPost({
    request: makeRequest("/api/webinar/book", { method: "POST", body: {}, cookie }),
    env,
  });
  assert.equal(booked.status, 200, await booked.clone().text());

  const row = await env.DB
    .prepare("SELECT id, account_id FROM webinar_registrations WHERE email = ?")
    .bind("ada@example.com")
    .first();
  assert.equal(Number(row.account_id), Number(account.id), "the old row is linked, not duplicated");
  const count = await env.DB
    .prepare("SELECT COUNT(*) AS total FROM webinar_registrations WHERE email = ?")
    .bind("ada@example.com")
    .first();
  assert.equal(Number(count.total), 1);

  // A registration the host revoked is not revived by signing in.
  const env2 = freshEnv();
  await scheduledSession(env2);
  const second = await signedInAccount(env2, { name: "Chioma Eze", email: "chioma@example.com" });
  await env2.DB
    .prepare(
      `INSERT INTO webinar_registrations (email, name, token_hash, revoked_at)
       VALUES (?, ?, ?, datetime('now'))`,
    )
    .bind("chioma@example.com", "Chioma Eze", "revoked-token-hash")
    .run();
  const status = await statusGet({
    request: makeRequest("/api/webinar/status", { cookie: second.cookie }),
    env: env2,
  });
  const statusData = await status.json();
  assert.equal(statusData.verified, false);
  assert.equal(statusData.signedInEmail, undefined);
});

test("signed-out visitors are still not verified, and a calendar file can be fetched by session id", async () => {
  const env = freshEnv();
  const session = await scheduledSession(env, "Data analysis intro");

  const guest = await statusGet({ request: makeRequest("/api/webinar/status"), env });
  const guestData = await guest.json();
  assert.equal(guestData.verified, false);
  assert.equal(guestData.accountSignedIn, false);
  assert.equal(guestData.signedInEmail, undefined);

  const calendar = await calendarGet({
    request: makeRequest(`/api/webinar/calendar.ics?id=${session.id}`),
    env,
  });
  assert.equal(calendar.status, 200);
  const ics = await calendar.text();
  assert.match(ics, /BEGIN:VEVENT/);
  assert.match(ics, /SUMMARY:Data analysis intro/);

  const missing = await calendarGet({
    request: makeRequest("/api/webinar/calendar.ics?id=9999"),
    env,
  });
  assert.equal(missing.status, 404);
});
