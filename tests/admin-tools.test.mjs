import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { onRequestGet as adminGet, onRequestPost as adminPost } from "../functions/api/portal/admin.js";
import { onRequestGet as portalMe } from "../functions/api/portal/me.js";
import { onRequestPost as applyPost } from "../functions/api/apply.js";
import { onRequestPost as payInitPost } from "../functions/api/pay/init.js";
import { createAdminSession, ADMIN_COOKIE_NAME, COOKIE_NAME } from "../functions/lib/auth.js";
import { createAccountSession } from "../functions/lib/accounts.js";
import { config } from "../functions/generated/chat-facts.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
const optionalPhoneMigrationSql = fs.readFileSync(
  path.join(root, "db", "migrations", "060-optional-student-phone.sql"),
  "utf8",
);
const distDir = path.join(root, "dist");

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  return { DB, IP_SALT: "test-salt", ADMIN_PASSWORD: "owner-secret-password" };
}

function adminGetAction(env, token, action, query = "") {
  return adminGet({
    request: new Request(`https://ict.ocatech.workers.dev/api/portal/admin?action=${action}${query}`, {
      headers: token ? { Cookie: `${ADMIN_COOKIE_NAME}=${token}` } : {},
    }),
    env,
  });
}

function adminPostAction(env, token, action, body) {
  return adminPost({
    request: new Request(`https://ict.ocatech.workers.dev/api/portal/admin?action=${action}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://ict.ocatech.workers.dev",
        ...(token ? { Cookie: `${ADMIN_COOKIE_NAME}=${token}` } : {}),
      },
      body: JSON.stringify(body),
    }),
    env,
  });
}

function applyRequest(body) {
  return new Request("https://ict.ocatech.workers.dev/api/apply", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://ict.ocatech.workers.dev" },
    body: JSON.stringify(body),
  });
}

function payInitRequest(body) {
  return new Request("https://ict.ocatech.workers.dev/api/pay/init", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://ict.ocatech.workers.dev" },
    body: JSON.stringify(body),
  });
}

async function seedLead(env, { type = "learn", name, phone, email = null, course = null, service = null, message = null, status = "new" }) {
  const result = await env.DB.prepare(`
    INSERT INTO leads (type, name, phone, email, course, service, message, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(type, name, phone, email, course, service, message, status).run();
  return Number(result.meta?.last_row_id || 0);
}

async function seedPublishedCourse(env, { slug, title, feeKobo = 0, staffId = null }) {
  await env.DB.prepare(`
    INSERT INTO lms_courses
      (course_slug, title, fee_kobo, delivery, published, is_custom, created_by_staff_id)
    VALUES (?, ?, ?, 'self_paced', 1, 1, ?)
  `).bind(slug, title, feeKobo, staffId).run();
  const module = await env.DB.prepare(`
    INSERT INTO lms_modules (course_slug, title, position, published)
    VALUES (?, 'Start here', 1, 1)
  `).bind(slug).run();
  await env.DB.prepare(`
    INSERT INTO lms_lessons (module_id, title, kind, body, position, published)
    VALUES (?, 'Introduction', 'text', 'Welcome.', 1, 1)
  `).bind(Number(module.meta?.last_row_id || 0)).run();
}

async function seedVerifiedAccount(env, { email, name, phone = null, needsCompletion = 0 }) {
  const result = await env.DB.prepare(`
    INSERT INTO accounts
      (email, name, phone, password_hash, email_verified_at, status, needs_completion)
    VALUES (?, ?, ?, 'test-password-hash', ?, 'active', ?)
  `).bind(email, name, phone, needsCompletion ? null : "2027-01-02 12:00:00", needsCompletion).run();
  return Number(result.meta?.last_row_id || 0);
}

test("optional student phone migration preserves student data and sessions", async () => {
  const DB = createD1();
  try {
    DB.exec("PRAGMA foreign_keys = ON;");
    DB.exec(`
      CREATE TABLE accounts (id INTEGER PRIMARY KEY);
      CREATE TABLE students (
        student_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL UNIQUE,
        email TEXT,
        password_hash TEXT NOT NULL DEFAULT '',
        email_verified_at TEXT,
        email_verified_by TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
        notes TEXT,
        account_id INTEGER REFERENCES accounts(id),
        needs_completion INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX idx_students_phone ON students(phone);
      CREATE UNIQUE INDEX idx_students_account ON students(account_id) WHERE account_id IS NOT NULL;
      CREATE UNIQUE INDEX idx_students_email
        ON students(lower(trim(email))) WHERE email IS NOT NULL AND trim(email) != '';
      CREATE TABLE portal_sessions (
        token TEXT PRIMARY KEY,
        student_id TEXT NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        expires_at TEXT NOT NULL
      );
      INSERT INTO accounts (id) VALUES (1);
      INSERT INTO students (student_id, name, phone, email, account_id)
        VALUES ('OCA-MIG', 'Existing Learner', '08030000001', 'existing@example.com', 1);
      INSERT INTO portal_sessions (token, student_id, expires_at)
        VALUES ('session-token', 'OCA-MIG', '2099-01-01');
    `);

    DB.exec(optionalPhoneMigrationSql);

    const student = await DB.prepare("SELECT name, phone, account_id FROM students WHERE student_id = 'OCA-MIG'").first();
    assert.deepEqual(student, { name: "Existing Learner", phone: "08030000001", account_id: 1 });
    const session = await DB.prepare("SELECT student_id FROM portal_sessions WHERE token = 'session-token'").first();
    assert.deepEqual(session, { student_id: "OCA-MIG" });
    DB.prepare("INSERT INTO students (student_id, name, phone) VALUES ('OCA-NOPHONE-1', 'No Phone One', NULL)").run();
    DB.prepare("INSERT INTO students (student_id, name, phone) VALUES ('OCA-NOPHONE-2', 'No Phone Two', NULL)").run();
    assert.deepEqual((await DB.prepare("PRAGMA foreign_key_check").all()).results, []);
  } finally {
    DB.close();
  }
});

test("staff can assign a verified account and record payment against its course", async () => {
  const env = freshEnv();
  await seedPublishedCourse(env, {
    slug: "registered-account-course",
    title: "Registered Account Course",
    feeKobo: 3000000,
  });
  const accountId = await seedVerifiedAccount(env, {
    email: "registered@example.com",
    name: "Registered Learner",
  });
  const pendingId = await seedVerifiedAccount(env, {
    email: "pending@example.com",
    name: "Pending Learner",
    needsCompletion: 1,
  });
  const token = await createAdminSession(env.DB);

  const optionsResponse = await adminGetAction(env, token, "account-enrolment-options");
  assert.equal(optionsResponse.status, 200);
  const options = await optionsResponse.json();
  assert.ok(options.accounts.some((account) => account.id === accountId));
  assert.ok(!options.accounts.some((account) => account.id === pendingId));
  assert.ok(options.courses.some((course) => course.slug === "registered-account-course"));

  const invalidPhone = await adminPostAction(env, token, "assign-account-course", {
    account_id: accountId,
    course_slug: "registered-account-course",
    phone: "not-a-number",
  });
  assert.equal(invalidPhone.status, 400);

  const assigned = await adminPostAction(env, token, "assign-account-course", {
    account_id: accountId,
    course_slug: "registered-account-course",
  });
  assert.equal(assigned.status, 200, JSON.stringify(await assigned.clone().json()));
  const assignment = await assigned.json();
  const student = await env.DB.prepare(
    "SELECT student_id, account_id, email, email_verified_at, phone FROM students WHERE account_id = ?",
  ).bind(accountId).first();
  assert.ok(student);
  assert.equal(student.student_id, assignment.student_id);
  assert.equal(Number(student.account_id), accountId);
  assert.ok(student.email_verified_at);
  assert.equal(student.phone, null);

  const charge = await env.DB.prepare(
    "SELECT amount_kobo FROM ledger_entries WHERE enrolment_id = ? AND kind = 'charge'",
  ).bind(assignment.enrolment_id).first();
  assert.equal(charge.amount_kobo, 3000000);

  const payment = await adminPostAction(env, token, "record-payment", {
    student_id: assignment.student_id,
    enrolment_id: assignment.enrolment_id,
    amount: 10000,
    channel: "bank_transfer",
  });
  assert.equal(payment.status, 200, JSON.stringify(await payment.clone().json()));
  assert.equal((await payment.json()).receipt.balance_due, 20000);
  assert.equal((await env.DB.prepare("SELECT phone FROM payments WHERE enrolment_id = ?").bind(assignment.enrolment_id).first()).phone, "");

  const accountToken = await createAccountSession(env.DB, accountId);
  const portalResponse = await portalMe({
    request: new Request("https://ict.ocatech.workers.dev/api/portal/me", {
      headers: { Cookie: `${COOKIE_NAME}=${accountToken}` },
    }),
    env,
  });
  const portal = await portalResponse.json();
  assert.equal(portalResponse.status, 200);
  assert.equal(portal.student.enrolments[0].course_slug, "registered-account-course");

  const refreshed = await adminGetAction(env, token, "account-enrolment-options");
  assert.ok(!(await refreshed.json()).accounts.some((account) => account.id === accountId));
});

test("instructors can assign only to their course groups and cannot record payment", async () => {
  const env = freshEnv();
  await env.DB.prepare(`
    INSERT INTO staff (staff_id, name, email, role, password_hash, active)
    VALUES ('STF-ASSIGN', 'Instructor One', 'instructor@example.com', 'instructor', 'test-hash', 1)
  `).run();
  await seedPublishedCourse(env, {
    slug: "instructor-group-course",
    title: "Instructor Group Course",
    feeKobo: 2000000,
  });
  await seedPublishedCourse(env, {
    slug: "instructor-owned-course",
    title: "Instructor Owned Course",
    staffId: "STF-ASSIGN",
  });
  await seedPublishedCourse(env, {
    slug: "unassigned-course",
    title: "Unassigned Course",
    feeKobo: 1000000,
  });
  await env.DB.prepare(`
    INSERT INTO lms_groups (course_slug, name, instructor_staff_id, status)
    VALUES ('instructor-group-course', 'Instructor group', 'STF-ASSIGN', 'active')
  `).run();
  const accountId = await seedVerifiedAccount(env, {
    email: "instructor-assignee@example.com",
    name: "Instructor Assignee",
    phone: "08031234568",
  });
  const token = await createAdminSession(env.DB, {
    role: "instructor",
    staffId: "STF-ASSIGN",
  });

  const optionsResponse = await adminGetAction(env, token, "account-enrolment-options");
  assert.equal(optionsResponse.status, 200);
  const options = await optionsResponse.json();
  assert.ok(options.accounts.some((account) => account.id === accountId));
  assert.ok(options.courses.some((course) => course.slug === "instructor-group-course"));
  assert.ok(options.courses.some((course) => course.slug === "instructor-owned-course"));
  assert.ok(!options.courses.some((course) => course.slug === "unassigned-course"));

  const denied = await adminPostAction(env, token, "assign-account-course", {
    account_id: accountId,
    course_slug: "unassigned-course",
  });
  assert.equal(denied.status, 403);

  const assigned = await adminPostAction(env, token, "assign-account-course", {
    account_id: accountId,
    course_slug: "instructor-group-course",
  });
  assert.equal(assigned.status, 200);

  const payment = await adminPostAction(env, token, "record-payment", {
    student_id: (await assigned.json()).student_id,
    amount: 1000,
    channel: "cash_at_center",
  });
  assert.equal(payment.status, 403);
});

test("leads inbox requires staff sign-in and returns filtered leads with counts", async () => {
  const env = freshEnv();
  const unauth = await adminGetAction(env, "", "leads");
  assert.equal(unauth.status, 401);

  await seedLead(env, { name: "Ada New", phone: "08030000001", course: "digital-marketing", status: "new" });
  await seedLead(env, { name: "Bola Pending", phone: "08030000002", course: "it-support-networking", status: "payment_pending" });
  await seedLead(env, { name: "Chidi Paid", phone: "08030000003", course: "ccna-networking", status: "paid" });
  await seedLead(env, { type: "service", name: "Dara Quote", phone: "08030000004", service: "cctv-installation", status: "contacted" });
  const enrolledId = await seedLead(env, { name: "Efe Enrolled", phone: "08030000005", course: "python-programming", status: "enrolled" });

  const token = await createAdminSession(env.DB);
  const allRes = await adminGetAction(env, token, "leads");
  assert.equal(allRes.status, 200);
  const all = await allRes.json();
  assert.equal(all.ok, true);
  assert.equal(all.leads.length, 5);
  assert.deepEqual(all.counts, { all: 5, new: 2, contacted: 1, enrolled: 2 });
  assert.equal(all.leads.find((lead) => lead.id === enrolledId).status, "enrolled");

  const newRes = await adminGetAction(env, token, "leads", "&status=new");
  const newLeads = await newRes.json();
  assert.equal(newLeads.leads.length, 2);
  assert.ok(newLeads.leads.every((lead) => ["new", "payment_pending"].includes(lead.status)));
  const bundleLead = newLeads.leads.find((lead) => lead.course === "it-support-networking");
  assert.equal(bundleLead.course_title, "Hardware, CCNA & Cybersecurity Bundle");
  assert.equal(bundleLead.is_bundle, true);

  const serviceRes = await adminGetAction(env, token, "leads", "&type=service");
  assert.equal((await serviceRes.json()).leads.length, 1);

  const searchRes = await adminGetAction(env, token, "leads", "&q=Bola");
  const searched = await searchRes.json();
  assert.equal(searched.leads.length, 1);
  assert.equal(searched.leads[0].name, "Bola Pending");
});

test("staff can mark a lead contacted or enrolled, and the change is audited", async () => {
  const env = freshEnv();
  const id = await seedLead(env, { name: "Ada New", phone: "08030000001", course: "digital-marketing" });
  const token = await createAdminSession(env.DB);

  const badStatus = await adminPostAction(env, token, "update-lead", { id, status: "paid" });
  assert.equal(badStatus.status, 400);
  const missing = await adminPostAction(env, token, "update-lead", { id: 9999, status: "contacted" });
  assert.equal(missing.status, 404);

  const contacted = await adminPostAction(env, token, "update-lead", { id, status: "contacted" });
  assert.equal(contacted.status, 200);
  assert.equal((await contacted.json()).lead.status, "contacted");
  const row = await env.DB.prepare("SELECT status FROM leads WHERE id = ?").bind(id).first();
  assert.equal(row.status, "contacted");

  const auditRow = await env.DB.prepare(
    "SELECT actor, detail FROM admin_audit WHERE action = 'update-lead' AND target = ?",
  ).bind(String(id)).first();
  assert.ok(auditRow, "lead status changes should be audited");
  assert.match(auditRow.detail, /contacted/);
});

test("desk payments reject bad channels and overpayment", async () => {
  const env = freshEnv();
  const token = await createAdminSession(env.DB);

  const walkin = await adminPostAction(env, token, "new-student", {
    name: "Emeka Obi",
    phone: "08031234567",
    email: "emeka@example.com",
    course_slug: "custom-paid-course",
    total_fee: 100000,
    amount_paid: 50000,
    channel: "cash_at_center",
  });

  assert.equal(walkin.status, 200, JSON.stringify(await walkin.clone().json()));
  const studentId = (await walkin.json()).student.student_id;

  const enrolmentsRes = await adminGetAction(env, token, "student-enrolments", `&student_id=${studentId}`);
  const enrolments = (await enrolmentsRes.json()).enrolments;
  assert.equal(enrolments.length, 1);
  const enrolmentId = enrolments[0].enrolment_id;
  assert.equal(enrolments[0].balance_due, 50000);

  const badChannel = await adminPostAction(env, token, "record-payment", {
    student_id: studentId,
    enrolment_id: enrolmentId,
    amount: 1000,
    channel: "crypto",
  });
  assert.equal(badChannel.status, 400);

  const overpay = await adminPostAction(env, token, "record-payment", {
    student_id: studentId,
    enrolment_id: enrolmentId,
    amount: 60000,
    channel: "cash_at_center",
  });
  assert.equal(overpay.status, 400);
  assert.match((await overpay.json()).message, /balance/i);

  const paymentsBefore = await env.DB.prepare("SELECT COUNT(*) AS total FROM payments WHERE student_id = ?")
    .bind(studentId).first();
  assert.equal(paymentsBefore.total, 1, "rejected payments must not add receipt rows");

  const paid = await adminPostAction(env, token, "record-payment", {
    student_id: studentId,
    enrolment_id: enrolmentId,
    amount: 10000,
    channel: "pos_at_center",
  });
  assert.equal(paid.status, 200);
  const receipt = (await paid.json()).receipt;
  assert.equal(receipt.enrolment_id, enrolmentId);
  assert.equal(receipt.balance_due, 40000);
});

test("reopening an enrolment resets the retention completion date", async () => {
  const env = freshEnv();
  const token = await createAdminSession(env.DB);
  env.DB.prepare(
    "INSERT INTO students (student_id, name, phone, email) VALUES ('OCA-RET', 'Retention Learner', '08012345678', 'retention@example.com')",
  ).run();
  env.DB.prepare(
    `INSERT INTO enrolments
     (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status, completed_at)
     VALUES ('E-RET', 'OCA-RET', 'python-programming', 'Python Programming', 1000000, 'completed', datetime('now', '-7 months'))`,
  ).run();

  const reopened = await adminPostAction(env, token, "update-enrolment", {
    enrolment_id: "E-RET", status: "active",
  });
  assert.equal(reopened.status, 200);
  const active = await env.DB.prepare("SELECT completed_at FROM enrolments WHERE enrolment_id = 'E-RET'").first();
  assert.equal(active.completed_at, null);

  const completed = await adminPostAction(env, token, "update-enrolment", {
    enrolment_id: "E-RET", status: "completed",
  });
  assert.equal(completed.status, 200);
  const reCompleted = await env.DB.prepare("SELECT completed_at FROM enrolments WHERE enrolment_id = 'E-RET'").first();
  assert.ok(reCompleted.completed_at);
  const completedAtMs = new Date(`${reCompleted.completed_at.replace(" ", "T")}Z`).getTime();
  assert.ok(Date.now() - completedAtMs < 60_000);
});

test("bundle enquiry is accepted in person, refused online, and not sent to Paystack", async () => {
  const env = freshEnv();
  const bundle = config.bundleCatalog["it-support-networking"];
  assert.ok(bundle);
  assert.equal(bundle.fee, 0);
  assert.equal(bundle.onlineAvailable, false);
  assert.deepEqual(bundle.courseSlugs, [
    "hardware-maintenance-and-wifi-networking",
    "cybersecurity",
    "ccna-networking",
  ]);

  const inPerson = await applyPost({
    request: applyRequest({
      type: "learn",
      name: "Ngozi Eze",
      phone: "08031234567",
      course: "it-support-networking",
      mode: "In person",
      consent: "true",
    }),
    env,
  });
  assert.equal(inPerson.status, 200);
  const lead = await env.DB.prepare("SELECT course, mode FROM leads WHERE phone = '2348031234567'").first();
  assert.equal(lead.course, "it-support-networking");
  assert.equal(lead.mode, "In person");

  const online = await applyPost({
    request: applyRequest({
      type: "learn",
      name: "Ngozi Eze",
      phone: "08031234568",
      course: "it-support-networking",
      mode: "Online",
      consent: "true",
    }),
    env,
  });
  assert.equal(online.status, 400);

  const pay = await payInitPost({
    request: payInitRequest({
      name: "Ngozi Eze",
      phone: "08031234567",
      email: "ngozi@example.com",
      course: "it-support-networking",
      mode: "In person",
      plan: "full",
      consent: true,
    }),
    env,
  });
  assert.equal(pay.status, 400);
  assert.match((await pay.json()).message, /center desk/i);
  const paymentCount = await env.DB.prepare("SELECT COUNT(*) AS total FROM payments").first();
  assert.equal(paymentCount.total, 0);
});

test("built apply and admin pages expose the new controls", () => {
  assert.ok(!fs.existsSync(path.join(distDir, "paths")), "paths page should not build");

  const applyHtml = fs.readFileSync(path.join(distDir, "apply", "index.html"), "utf8");
  assert.match(applyHtml, /<!--apply-course-options-->/);
  assert.match(applyHtml, /<option value="not-sure-yet">Not sure yet<\/option>/);
  assert.doesNotMatch(applyHtml, /<option value="it-support-networking"/, "unpublished bundle must not show");
  assert.doesNotMatch(applyHtml, /name="payment_method"/, "payment preference is removed");
  assert.doesNotMatch(applyHtml, /name="mode"/, "learning mode option is removed");

  const adminHtml = fs.readFileSync(path.join(distDir, "staff", "index.html"), "utf8");
  for (const name of ["overview", "students", "courses", "attendance", "projects", "enquiries", "staff", "ai"]) {
    assert.match(adminHtml, new RegExp(`id="admin-page-${name}"`), `missing ${name} page`);
    assert.match(adminHtml, new RegExp(`data-admin-page="${name}"`), `missing ${name} page marker`);
    assert.match(adminHtml, new RegExp(`data-admin-page-link="${name}"`), `missing ${name} menu link`);
  }
  assert.doesNotMatch(adminHtml, /id="admin-panel-classes"/, "old Classes tab is gone");
  assert.doesNotMatch(adminHtml, /id="mat-form"/, "legacy materials form is gone");
  assert.doesNotMatch(adminHtml, /id="admin-panel-live"/, "old public webinar host panel is gone");
  assert.match(adminHtml, /id="leads-table-body"/);
  assert.match(adminHtml, /id="deskpay-modal"/);
  assert.match(adminHtml, /id="deskpay-course"/);
  assert.match(adminHtml, /id="account-enrolment-card"/);
  assert.match(adminHtml, /id="account-enrolment-account"/);
  assert.match(adminHtml, /Phone number \(optional\)/);

  const adminJs = fs.readFileSync(path.join(root, "assets", "js", "portal-admin.js"), "utf8");
  assert.doesNotMatch(adminJs, /Record Desk Payment for/);
  assert.doesNotMatch(adminJs, /Payment Channel:/);
  assert.match(adminJs, /enrolment_id: enrolmentId/);
  assert.match(adminJs, /assign-account-course/);
});
