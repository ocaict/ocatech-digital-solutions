// Staff invites by email and the instructor role (migration 033).
// Calls the real handlers against the real schema with a stubbed Resend sender.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { onRequestPost as invitePost } from "../functions/api/staff/invite.js";
import { onRequestGet as acceptGet, onRequestPost as acceptPost } from "../functions/api/staff/accept.js";
import { onRequestPost as authLogin } from "../functions/api/auth/login.js";
import { onRequestGet as adminGet, onRequestPost as adminPost } from "../functions/api/portal/admin.js";
import {
  ADMIN_COOKIE_NAME,
  createAdminSession,
  hashSecret,
} from "../functions/lib/auth.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
const ORIGIN = "https://ict.ocatech.workers.dev";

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

function jsonRequest(urlPath, body, cookie = "") {
  return new Request(`${ORIGIN}${urlPath}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: ORIGIN,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function adminCookie(env, staffId = "STF-001", role = "owner") {
  await env.DB.prepare(
    `INSERT OR IGNORE INTO staff (staff_id, name, email, role, password_hash, active)
     VALUES (?, ?, ?, ?, ?, 1)`,
  ).bind(staffId, "Centre Owner", `${role}-${staffId}@ocatech.com.ng`, role, await hashSecret("MangoLamp!8", 1000)).run();
  const numericId = Number(String(staffId).replace(/\D/g, "")) || 1;
  await env.DB.prepare("UPDATE counters SET value = MAX(value, ?) WHERE name = 'staff_id'").bind(numericId).run();
  const token = await createAdminSession(env.DB, {
    role,
    staffId,
    actor: `${role} (${role})`,
  });
  return `${ADMIN_COOKIE_NAME}=${token}`;
}

async function withOutboundEmail(fn) {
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

function inviteTokenFrom(emailText) {
  const match = String(emailText || "").match(/\/staff\/accept\/\?token=([0-9a-f]{64})/);
  return match ? match[1] : "";
}

function adminGetRequest(env, action, cookie, extra = "") {
  return adminGet({
    request: new Request(`${ORIGIN}/api/portal/admin?action=${action}${extra}`, {
      headers: cookie ? { Cookie: cookie } : {},
    }),
    env,
  });
}

function adminPostRequest(env, action, body, cookie) {
  return adminPost({
    request: jsonRequest(`/api/portal/admin?action=${action}`, body, cookie),
    env,
  });
}

test("fresh schema allows the instructor role and has staff invites", () => {
  const env = freshEnv();
  env.DB.raw
    .prepare(
      "INSERT INTO staff (staff_id, name, email, role, password_hash, active) VALUES (?, ?, ?, ?, '', 0)",
    )
    .run("STF-100", "Tutor Two", "tutor@example.com", "instructor");
  const row = env.DB.raw.prepare("SELECT role, active FROM staff WHERE staff_id = 'STF-100'").get();
  assert.equal(row.role, "instructor");
  const tables = env.DB.raw
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all()
    .map((r) => r.name);
  assert.ok(tables.includes("staff_invites"));
});

test("owner invites a staff member by email; the link sets a password and enables one-page sign-in", async () => {
  const env = freshEnv();
  const ownerCookie = await adminCookie(env);

  let token = "";
  await withOutboundEmail(async (sent) => {
    const res = await invitePost({
      request: jsonRequest("/api/staff/invite", {
        name: "Tola Instructor",
        email: "tola@ocatech.com.ng",
        role: "instructor",
      }, ownerCookie),
      env,
    });
    assert.equal(res.status, 200, await res.clone().text());
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.emailed, true);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to[0], "tola@ocatech.com.ng");
    assert.match(sent[0].subject, /invited to the OCATECH staff area/i);
    token = inviteTokenFrom(sent[0].text);
    assert.ok(token, "email contains the invite link token");
  });

  const invited = env.DB.raw.prepare("SELECT * FROM staff WHERE email = 'tola@ocatech.com.ng'").get();
  assert.ok(invited);
  assert.equal(invited.role, "instructor");
  assert.equal(invited.active, 0);
  assert.equal(invited.password_hash, "");

  const info = await acceptGet({
    request: new Request(`${ORIGIN}/api/staff/accept?token=${token}`),
    env,
  });
  assert.equal(info.status, 200);
  const infoBody = await info.json();
  assert.equal(infoBody.staff.email, "tola@ocatech.com.ng");
  assert.equal(infoBody.staff.role, "instructor");

  // Weak passwords are refused and the invite stays usable.
  const weak = await acceptPost({
    request: jsonRequest("/api/staff/accept", { token, password: "password" }),
    env,
  });
  assert.equal(weak.status, 400);
  assert.equal(env.DB.raw.prepare("SELECT active FROM staff WHERE email = 'tola@ocatech.com.ng'").get().active, 0);

  const accepted = await acceptPost({
    request: jsonRequest("/api/staff/accept", { token, password: "ClassRoom!84" }),
    env,
  });
  assert.equal(accepted.status, 200, await accepted.clone().text());
  const acceptedBody = await accepted.json();
  assert.equal(acceptedBody.ok, true);
  assert.equal(acceptedBody.redirect, "/portal/login/");

  const active = env.DB.raw.prepare("SELECT active, password_hash FROM staff WHERE email = 'tola@ocatech.com.ng'").get();
  assert.equal(active.active, 1);
  assert.notEqual(active.password_hash, "");
  const inviteRow = env.DB.raw.prepare("SELECT used_at FROM staff_invites WHERE staff_id = ?").get(invited.staff_id);
  assert.ok(inviteRow.used_at, "invite marked as used");

  // Token works once.
  const reused = await acceptPost({
    request: jsonRequest("/api/staff/accept", { token, password: "AnotherPass!9" }),
    env,
  });
  assert.equal(reused.status, 400);

  // Same sign-in form as students; instructor lands on the staff area.
  const login = await authLogin({
    request: jsonRequest("/api/auth/login", { email: "tola@ocatech.com.ng", password: "ClassRoom!84" }),
    env,
  });
  assert.equal(login.status, 200, await login.clone().text());
  const loginBody = await login.json();
  assert.equal(loginBody.ok, true);
  assert.equal(loginBody.staff.role, "instructor");
  assert.equal(loginBody.redirect, "/staff/");
  const setCookie = login.headers.get("set-cookie") || "";
  const staffCookie = setCookie.split(";")[0];
  assert.ok(staffCookie.startsWith(`${ADMIN_COOKIE_NAME}=`));

  // Instructor can view the staff profile, but not money or enquiries.
  const meRes = await adminGetRequest(env, "me", staffCookie);
  assert.equal(meRes.status, 200);
  assert.equal((await meRes.json()).staff.role, "instructor");
  const leads = await adminGetRequest(env, "leads", staffCookie);
  assert.equal(leads.status, 403);
  const recordPayment = await adminPostRequest(env, "record-payment", {}, staffCookie);
  assert.equal(recordPayment.status, 403);
  const projects = await adminGetRequest(env, "project-submissions", staffCookie);
  assert.equal(projects.status, 200);
});

test("invite rules: owner only, no duplicates, resend replaces the link, disabling revokes it", async () => {
  const env = freshEnv();
  const ownerCookie = await adminCookie(env);
  const deskCookie = await adminCookie(env, "STF-003", "desk");

  // Desk staff cannot invite.
  const blocked = await invitePost({
    request: jsonRequest("/api/staff/invite", {
      name: "Desk Attempt",
      email: "desk-attempt@ocatech.com.ng",
      role: "instructor",
    }, deskCookie),
    env,
  });
  assert.equal(blocked.status, 403);

  const first = await invitePost({
    request: jsonRequest("/api/staff/invite", {
      name: "Ada Desk",
      email: "ada-desk@ocatech.com.ng",
      role: "desk",
    }, ownerCookie),
    env,
  });
  assert.equal(first.status, 200, await first.clone().text());
  const firstBody = await first.json();
  // Without an email sender the owner gets the link to copy.
  assert.equal(firstBody.emailed, false);
  const firstToken = inviteTokenFrom(firstBody.inviteUrl);
  assert.ok(firstToken);

  // Duplicate email is refused.
  const duplicate = await invitePost({
    request: jsonRequest("/api/staff/invite", {
      name: "Ada Again",
      email: "ada-desk@ocatech.com.ng",
      role: "desk",
    }, ownerCookie),
    env,
  });
  assert.equal(duplicate.status, 409);

  // Resend replaces the earlier link.
  const staffRow = env.DB.raw.prepare("SELECT staff_id FROM staff WHERE email = 'ada-desk@ocatech.com.ng'").get();
  const resent = await invitePost({
    request: jsonRequest("/api/staff/invite", { staff_id: staffRow.staff_id }, ownerCookie),
    env,
  });
  assert.equal(resent.status, 200, await resent.clone().text());
  const resentBody = await resent.json();
  const secondToken = inviteTokenFrom(resentBody.inviteUrl);
  assert.ok(secondToken);
  assert.notEqual(secondToken, firstToken);

  const oldInfo = await acceptGet({ request: new Request(`${ORIGIN}/api/staff/accept?token=${firstToken}`), env });
  assert.equal(oldInfo.status, 400);
  const newInfo = await acceptGet({ request: new Request(`${ORIGIN}/api/staff/accept?token=${secondToken}`), env });
  assert.equal(newInfo.status, 200);

  // Disabling the staff row revokes the pending invite.
  const disabled = await adminPostRequest(env, "update-staff", { staff_id: staffRow.staff_id, active: false }, ownerCookie);
  assert.equal(disabled.status, 200);
  const afterDisable = await acceptGet({ request: new Request(`${ORIGIN}/api/staff/accept?token=${secondToken}`), env });
  assert.equal(afterDisable.status, 400);

  // An expired invite is refused.
  const third = await invitePost({
    request: jsonRequest("/api/staff/invite", {
      name: "Expired Invite",
      email: "expired@ocatech.com.ng",
      role: "desk",
    }, ownerCookie),
    env,
  });
  const thirdBody = await third.json();
  const thirdToken = inviteTokenFrom(thirdBody.inviteUrl);
  env.DB.raw.prepare("UPDATE staff_invites SET expires_at = '2000-01-01T00:00:00.000Z' WHERE used_at IS NULL").run();
  const expired = await acceptGet({ request: new Request(`${ORIGIN}/api/staff/accept?token=${thirdToken}`), env });
  assert.equal(expired.status, 400);

  // Staff with a password cannot be invited again; they reset by email instead.
  const activeResend = await invitePost({
    request: jsonRequest("/api/staff/invite", { staff_id: "STF-001" }, ownerCookie),
    env,
  });
  assert.equal(activeResend.status, 409);
});
