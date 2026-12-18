import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { onRequestGet as adminGet, onRequestPost as adminPost } from "../functions/api/portal/admin.js";
import { ADMIN_COOKIE_NAME } from "../functions/lib/auth.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  return { DB, IP_SALT: "test-salt", ADMIN_PASSWORD: "owner-secret-password" };
}

function cookieFrom(res) {
  const raw = res.headers.get("Set-Cookie") || "";
  const match = raw.match(new RegExp(`${ADMIN_COOKIE_NAME}=([^;]+)`));
  return match ? `${ADMIN_COOKIE_NAME}=${match[1]}` : "";
}

function post(env, action, body, cookie = "") {
  return adminPost({
    request: new Request(`https://ict.ocatech.workers.dev/api/portal/admin?action=${action}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://ict.ocatech.workers.dev",
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
    env,
  });
}

function get(env, action, cookie = "", extra = "") {
  return adminGet({
    request: new Request(`https://ict.ocatech.workers.dev/api/portal/admin?action=${action}${extra}`, {
      headers: { ...(cookie ? { Cookie: cookie } : {}) },
    }),
    env,
  });
}

test("shared ADMIN_PASSWORD login works as owner and can create desk & owner staff accounts", async () => {
  const env = freshEnv();

  const loginRes = await post(env, "login", { password: env.ADMIN_PASSWORD });
  assert.equal(loginRes.status, 302);
  assert.equal(loginRes.headers.get("location"), "/instructor/dashboard/");
  const ownerCookie = cookieFrom(loginRes);
  assert.ok(ownerCookie);

  const meRes = await get(env, "me", ownerCookie);
  const me = await meRes.json();
  assert.equal(me.staff.role, "owner");

  // Create a desk receptionist account.
  const deskCreate = await post(env, "create-staff", {
    name: "Adaobi Nwosu",
    email: "ada@ocatech.com.ng",
    role: "desk",
    password: "MangoLamp!8",
  }, ownerCookie);
  assert.equal(deskCreate.status, 200);
  const deskData = await deskCreate.json();
  assert.equal(deskData.staff.staff_id, "STF-001");
  assert.equal(deskData.staff.role, "desk");

  const listRes = await get(env, "staff-list", ownerCookie);
  const list = await listRes.json();
  assert.equal(list.staff.length, 1);
  assert.equal("password_hash" in list.staff[0], false);
});

test("shared ADMIN_PASSWORD login stops once an active named owner exists", async () => {
  const env = freshEnv();
  const bootstrap = await post(env, "login", { password: env.ADMIN_PASSWORD });
  assert.equal(bootstrap.status, 302);
  const bootstrapCookie = cookieFrom(bootstrap);

  const created = await post(env, "create-staff", {
    name: "Chigozie Oluegwu",
    email: "owner@ocatech.com.ng",
    role: "owner",
    password: "MangoLamp!8",
  }, bootstrapCookie);
  assert.equal(created.status, 200);

  const namedLogin = await post(env, "login", { email: "owner@ocatech.com.ng", password: "MangoLamp!8" });
  assert.equal(namedLogin.status, 302);
  assert.ok(cookieFrom(namedLogin));

  const sharedAgain = await post(env, "login", { password: env.ADMIN_PASSWORD });
  assert.equal(sharedAgain.status, 403);
  assert.equal(cookieFrom(sharedAgain), "");
  assert.match((await sharedAgain.json()).message, /staff email/i);
});

test("desk staff actions are attributed by name, and owner-only actions return 403", async () => {
  const env = freshEnv();
  const ownerLogin = await post(env, "login", { password: env.ADMIN_PASSWORD });
  const ownerCookie = cookieFrom(ownerLogin);

  await post(env, "create-staff", {
    name: "Adaobi Nwosu",
    email: "ada@ocatech.com.ng",
    role: "desk",
    password: "MangoLamp!8",
  }, ownerCookie);

  // Unknown email and wrong password return the same generic error.
  const badEmail = await post(env, "login", { email: "nobody@ocatech.com.ng", password: "MangoLamp!8" });
  const badPass = await post(env, "login", { email: "ada@ocatech.com.ng", password: "wrong password value" });
  assert.equal(badEmail.status, 401);
  assert.equal(badPass.status, 401);
  assert.equal((await badEmail.json()).message, (await badPass.json()).message);

  // Valid desk sign-in.
  const deskLogin = await post(env, "login", {
    email: "ada@ocatech.com.ng",
    password: "MangoLamp!8",
  });
  assert.equal(deskLogin.status, 302);
  assert.equal(deskLogin.headers.get("location"), "/instructor/dashboard/");
  const deskCookie = cookieFrom(deskLogin);

  // Desk CAN register a walk-in student, and audit records her name.
  const walkin = await post(env, "new-student", {
    name: "Emeka Obi",
    phone: "08031234567",
    email: "emeka@example.com",
    course_slug: "digital-marketing",
    amount_paid: 50000,
    channel: "cash_at_center",
  }, deskCookie);
  assert.equal(walkin.status, 200);
  const studentId = (await walkin.json()).student.student_id;

  // Desk CANNOT run owner-only actions.
  for (const [act, payload] of [
    ["refund", { student_id: studentId, enrolment_id: `${studentId}-DIG`, amount: 5000, reason: "Test" }],
    ["waiver", { student_id: studentId, enrolment_id: `${studentId}-DIG`, amount: 5000, reason: "Test" }],
    ["archive-student", { student_id: studentId }],
    ["delete-student", { student_id: studentId }],
    ["erase-student", { student_id: studentId }],
    ["create-staff", { name: "X", email: "x@ocatech.com.ng", role: "owner", password: "PaperCloud@7" }],
  ]) {
    const blocked = await post(env, act, payload, deskCookie);
    assert.equal(blocked.status, 403, `${act} must be blocked for desk role`);
  }
  for (const getAct of ["staff-list", "audit-log", "export-student"]) {
    const blocked = await get(env, getAct, deskCookie, `&student_id=${studentId}`);
    assert.equal(blocked.status, 403, `${getAct} must be blocked for desk role`);
  }

  // Owner audit log shows Adaobi's exact name on the walk-in registration.
  const auditRes = await get(env, "audit-log", ownerCookie);
  const { entries } = await auditRes.json();
  const walkinAudit = entries.find((e) => e.action === "new-student" && e.target === studentId);
  assert.ok(walkinAudit);
  assert.equal(walkinAudit.actor, "Adaobi Nwosu (desk)");

  // Disabling a staff account immediately invalidates her session cookie and blocks login.
  const disableRes = await post(env, "update-staff", { staff_id: "STF-001", active: false }, ownerCookie);
  assert.equal(disableRes.status, 200);

  const afterDisable = await get(env, "me", deskCookie);
  assert.equal(afterDisable.status, 401);

  const relogin = await post(env, "login", {
    email: "ada@ocatech.com.ng",
    password: "MangoLamp!8",
  });
  assert.equal(relogin.status, 403);
});

test("owner can archive a student with the archive-student action sent by the admin screen", async () => {
  const env = freshEnv();
  const ownerCookie = cookieFrom(await post(env, "login", { password: env.ADMIN_PASSWORD }));

  const walkin = await post(env, "new-student", {
    name: "Emeka Obi",
    phone: "08031234567",
    email: "emeka@example.com",
    course_slug: "digital-marketing",
    amount_paid: 0,
  }, ownerCookie);
  assert.equal(walkin.status, 200);
  const studentId = (await walkin.json()).student.student_id;

  await env.DB.prepare("INSERT INTO portal_sessions (token, student_id, expires_at) VALUES (?, ?, ?)")
    .bind("session-hash", studentId, new Date(Date.now() + 86400000).toISOString()).run();

  const archived = await post(env, "archive-student", { student_id: studentId }, ownerCookie);
  assert.equal(archived.status, 200);
  const data = await archived.json();
  assert.equal(data.ok, true);
  assert.match(data.message, /archived/i);

  const row = env.DB.raw.prepare("SELECT status, password_hash FROM students WHERE student_id = ?").get(studentId);
  assert.equal(row.status, "archived");
  assert.equal(row.password_hash, "");
  assert.equal(
    env.DB.raw.prepare("SELECT COUNT(*) AS n FROM portal_sessions WHERE student_id = ?").get(studentId).n,
    0,
  );
});
