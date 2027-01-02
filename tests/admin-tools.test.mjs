import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { onRequestGet as adminGet, onRequestPost as adminPost } from "../functions/api/portal/admin.js";
import { onRequestPost as applyPost } from "../functions/api/apply.js";
import { onRequestPost as payInitPost } from "../functions/api/pay/init.js";
import { createAdminSession, ADMIN_COOKIE_NAME } from "../functions/lib/auth.js";
import { config } from "../functions/generated/chat-facts.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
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

  const adminJs = fs.readFileSync(path.join(root, "assets", "js", "portal-admin.js"), "utf8");
  assert.doesNotMatch(adminJs, /Record Desk Payment for/);
  assert.doesNotMatch(adminJs, /Payment Channel:/);
  assert.match(adminJs, /enrolment_id: enrolmentId/);
});
