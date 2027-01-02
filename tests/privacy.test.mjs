import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { onRequestPost as applyPost } from "../functions/api/apply.js";
import { onRequestPost as payInitPost } from "../functions/api/pay/init.js";
import { onRequestGet as adminGet, onRequestPost as adminPost } from "../functions/api/portal/admin.js";
import { fulfilPayment } from "../functions/lib/payments.js";
import { createAdminSession, ADMIN_COOKIE_NAME } from "../functions/lib/auth.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  return { DB, IP_SALT: "test-salt" };
}

test("checkout and apply record privacy consent_at and policy_version", async () => {
  const env = freshEnv();
  env.PAYSTACK_SECRET_KEY = "sk_test_dummy";
  env.DB.prepare("INSERT INTO lms_courses (course_slug, title, fee_kobo, delivery, published, is_custom) VALUES ('digital-marketing', 'Digital Marketing', 10000000, 'self_paced', 1, 0)").run();
  env.DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (1, 'digital-marketing', 'Week 1', 1, 1)").run();
  env.DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, body, position, published) VALUES (1, 'Lesson one', 'text', 'Hello', 1, 1)").run();

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    status: true,
    data: { authorization_url: "https://checkout.paystack.com/test", access_code: "acc", reference: "ref" },
  }), { status: 200, headers: { "Content-Type": "application/json" } });

  try {
    // Explicit consent: false must be refused before creating an intent.
    const declined = await payInitPost({
      request: new Request("https://ict.ocatech.workers.dev/api/pay/init", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://ict.ocatech.workers.dev" },
        body: JSON.stringify({
          name: "Chinedu Okafor",
          phone: "08165321429",
          email: "chinedu@example.com",
          course: "digital-marketing",
          plan: "full",
          consent: false,
        }),
      }),
      env,
    });
    assert.equal(declined.status, 400);

    // Valid checkout saves consent_at + policy_version on both payments and leads.
    const accepted = await payInitPost({
      request: new Request("https://ict.ocatech.workers.dev/api/pay/init", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://ict.ocatech.workers.dev" },
        body: JSON.stringify({
          name: "Chinedu Okafor",
          phone: "08165321429",
          email: "chinedu@example.com",
          course: "digital-marketing",
          plan: "full",
          consent: true,
          policy_version: "2026-12-05",
        }),
      }),
      env,
    });
    assert.equal(accepted.status, 200);
    const { reference } = await accepted.json();

    const payment = await env.DB.prepare("SELECT consent_at, policy_version FROM payments WHERE reference = ?")
      .bind(reference).first();
    assert.ok(payment.consent_at, "payments.consent_at is stored");
    assert.equal(payment.policy_version, "2026-12-05");

    // Standard enquiry form also records consent_at + policy_version.
    const enquiry = await applyPost({
      request: new Request("https://ict.ocatech.workers.dev/api/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://ict.ocatech.workers.dev" },
        body: JSON.stringify({
          type: "learn",
          name: "Ngozi Eze",
          phone: "08031234567",
          email: "ngozi@example.com",
          course: "digital-marketing",
          consent: "true",
          policy_version: "2026-12-05",
        }),
      }),
      env,
    });
    assert.equal(enquiry.status, 200);
    const leadRow = await env.DB.prepare("SELECT consent_at, policy_version FROM leads WHERE phone = '2348031234567'").first();
    assert.ok(leadRow.consent_at);
    assert.equal(leadRow.policy_version, "2026-12-05");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("admin export-student and erase-student enforce NDPA rights while keeping ledger rows", async () => {
  const env = freshEnv();
  const deletedR2Keys = [];
  env.BUCKET = {
    async list({ prefix }) {
      return { objects: [{ key: `${prefix}project.pdf`, size: 1024, uploaded: "2026-12-05T10:00:00Z" }] };
    },
    async delete(key) {
      if (key.endsWith("pending.pdf")) throw new Error("temporary R2 failure");
      deletedR2Keys.push(key);
    },
  };

  await env.DB.prepare(`
    INSERT INTO payments (reference, name, phone, email, course, course_slug, total_fee, amount_paid, balance_due, plan, status, consent_at, policy_version)
    VALUES ('OCA-NDPA-1', 'Ada Lovelace', '08165321429', 'ada@example.com', 'Digital Marketing', 'digital-marketing', 100000, 50000, 50000, 'half', 'pending', '2026-12-05T09:00:00Z', '2026-12-05')
  `).run();
  await env.DB.prepare(`
    INSERT INTO leads (type, name, phone, email, course, status, consent_at, policy_version)
    VALUES ('learn', 'Ada Lovelace', '2348165321429', 'ada@example.com', 'digital-marketing', 'paid', '2026-12-05T09:00:00Z', '2026-12-05')
  `).run();

  const fulfilled = await fulfilPayment(env, {
    reference: "OCA-NDPA-1",
    channel: "card",
    paidAt: new Date().toISOString(),
    amountKobo: 50000 * 100,
    currency: "NGN",
  });
  const studentId = fulfilled.studentId;
  const enrolmentId = fulfilled.enrolmentId;

  await env.DB.prepare(`
    INSERT INTO attendance (student_id, enrolment_id, date, status)
    VALUES (?, ?, '2026-12-05', 'present')
  `).bind(studentId, enrolmentId).run();
  await env.DB.prepare(`
    INSERT INTO project_submissions (student_id, enrolment_id, project_title, project_url)
    VALUES (?, ?, 'Storefront', ?)
  `).bind(studentId, enrolmentId, `/api/portal/files/${encodeURIComponent(`submissions/${studentId}/cap.pdf`)}`).run();
  await env.DB.prepare(
    `INSERT INTO storage_objects
     (object_key, purpose, uploader_type, uploader_id, original_name, content_type, size_bytes, student_id)
     VALUES (?, 'submissions', 'student', ?, 'cap.pdf', 'application/pdf', 1024, ?)`,
  ).bind(`submissions/${studentId}/cap.pdf`, studentId, studentId).run();
  await env.DB.prepare(
    `INSERT INTO storage_objects
     (object_key, purpose, uploader_type, uploader_id, original_name, content_type, size_bytes, student_id)
     VALUES (?, 'submissions', 'student', ?, 'pending.pdf', 'application/pdf', 1024, ?)`,
  ).bind(`submissions/${studentId}/pending.pdf`, studentId, studentId).run();
  await env.DB.prepare(`
    INSERT INTO certificates (code, student_id, enrolment_id, name, course, issued_on)
    VALUES (?, ?, ?, 'Ada Lovelace', 'Digital Marketing', '2026-12-05')
  `).bind(enrolmentId, studentId, enrolmentId).run();

  const adminToken = await createAdminSession(env.DB);
  const adminHeaders = {
    "Content-Type": "application/json",
    Origin: "https://ict.ocatech.workers.dev",
    Cookie: `${ADMIN_COOKIE_NAME}=${adminToken}`,
  };

  // 1. Export returns full student record without password_hash.
  const exportRes = await adminGet({
    request: new Request(`https://ict.ocatech.workers.dev/api/portal/admin?action=export-student&student_id=${studentId}`, {
      headers: adminHeaders,
    }),
    env,
  });
  assert.equal(exportRes.status, 200);
  const exported = await exportRes.json();
  assert.equal(exported.ok, true);
  assert.equal(exported.data.student.student_id, studentId);
  assert.equal("password_hash" in exported.data.student, false, "password_hash must never be exported");
  assert.equal(exported.data.enrolments.length, 1);
  assert.equal(exported.data.payments.length, 1);
  assert.equal(exported.data.ledger_entries.length, 2);
  assert.equal(exported.data.attendance.length, 1);
  assert.equal(exported.data.project_submissions.length, 1);
  assert.equal(exported.data.certificates.length, 1);
  assert.equal(exported.data.leads.length, 1);
  assert.equal(exported.data.r2_objects.length, 1);

  // 2. Hard erasure deletes PII, R2 files, attendance, projects, certs, leads — but keeps ledger_entries.
  const eraseRes = await adminPost({
    request: new Request("https://ict.ocatech.workers.dev/api/portal/admin?action=erase-student", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ student_id: studentId }),
    }),
    env,
  });
  assert.equal(eraseRes.status, 200);
  const erased = await eraseRes.json();
  assert.equal(erased.ok, true);
  assert.ok(deletedR2Keys.includes(`submissions/${studentId}/project.pdf`));
  assert.ok(deletedR2Keys.includes(`submissions/${studentId}/cap.pdf`));
  assert.equal(erased.r2DeletePending, 1);
  const pendingFile = await env.DB.prepare(
    "SELECT status FROM storage_objects WHERE object_key = ?",
  ).bind(`submissions/${studentId}/pending.pdf`).first();
  assert.equal(pendingFile.status, "delete_pending");

  const studentRow = await env.DB.prepare("SELECT name, phone, email, status FROM students WHERE student_id = ?").bind(studentId).first();
  assert.equal(studentRow.name, "Erased Student");
  assert.equal(studentRow.phone, `erased:${studentId}`);
  assert.equal(studentRow.email, null);
  assert.equal(studentRow.status, "archived");

  const payRow = await env.DB.prepare("SELECT name, phone, email, amount_paid FROM payments WHERE reference = 'OCA-NDPA-1'").first();
  assert.equal(payRow.name, "Erased Student");
  assert.equal(payRow.email, null);
  assert.equal(payRow.amount_paid, 50000, "financial amount remains for accounting");

  const ledgerCount = await env.DB.prepare("SELECT COUNT(*) AS total FROM ledger_entries WHERE student_id = ?").bind(studentId).first();
  assert.equal(ledgerCount.total, 2, "required ledger rows remain intact");

  const attCount = await env.DB.prepare("SELECT COUNT(*) AS total FROM attendance WHERE student_id = ?").bind(studentId).first();
  const projCount = await env.DB.prepare("SELECT COUNT(*) AS total FROM project_submissions WHERE student_id = ?").bind(studentId).first();
  const certCount = await env.DB.prepare("SELECT COUNT(*) AS total FROM certificates WHERE student_id = ?").bind(studentId).first();
  const leadCount = await env.DB.prepare("SELECT COUNT(*) AS total FROM leads WHERE phone = '2348165321429'").first();
  assert.equal(attCount.total, 0);
  assert.equal(projCount.total, 0);
  assert.equal(certCount.total, 0);
  assert.equal(leadCount.total, 0);
});
