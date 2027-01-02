// Multi-course accounts and money correctness.
//
// A student can hold several courses. Money and receipts must follow
// the course they belong to, and a payment must be all-or-nothing:
//
//   1. Overpayment is recorded and reported instead of silently absorbed.
//   2. The dashboard gets a fee, paid and balance figure for every course.
//   3. Materials cover every active course, not just the primary one.
//   4. A receipt reads its own ledger entry, so it cannot show a stale intent amount.
//   5. A balance checkout names one course and cannot pay another student's.
//   6. Desk actions add, edit and withdraw one course without touching the rest.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { fulfilPayment, recomputeEnrolmentBalance, recomputeStudentBalance } from "../functions/lib/payments.js";
import { onRequestGet as portalMe } from "../functions/api/portal/me.js";
import { onRequestGet as receiptHandler } from "../functions/api/pay/receipt.js";
import { onRequestPost as payBalance } from "../functions/api/portal/pay-balance.js";
import { onRequestPost as verifyCertificate } from "../functions/api/verify.js";
import { onRequestPost as submitProject } from "../functions/api/portal/submit-project.js";
import {
  onRequestPost as adminPost,
  onRequestGet as adminGet,
} from "../functions/api/portal/admin.js";
import {
  createSession,
  createSessionCookie,
  createAdminSession,
  ADMIN_COOKIE_NAME,
} from "../functions/lib/auth.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");

const COURSE_A = {
  slug: "certificate-in-computer-application",
  title: "Certificate in Computer Application",
  fee: 30000,
};
const COURSE_B = {
  slug: "digital-marketing",
  title: "Digital Marketing",
  fee: 100000,
};
const COURSE_C = {
  slug: "graphic-design",
  title: "Graphic Design",
  fee: 60000,
};

const PHONE = "08165321429";

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  return { DB, IP_SALT: "test-salt" };
}

/** A pending intent row. It is the amount authority the webhook fulfils. */
function createIntent(env, {
  reference,
  course = COURSE_A,
  amount,
  plan = "half",
  phone = PHONE,
  email = "ada@example.com",
} = {}) {
  const amountPaid = Number.isFinite(amount)
    ? amount
    : Math.round(course.fee / 2);

  env.DB.prepare(`
    INSERT INTO payments
      (reference, name, phone, email, course, course_slug, total_fee,
       amount_paid, balance_due, plan, status)
    VALUES (?, 'Ada Lovelace', ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `).bind(
    reference,
    phone,
    email,
    course.title,
    course.slug,
    course.fee,
    amountPaid,
    Math.max(0, course.fee - amountPaid),
    plan,
  ).run();

  return { reference, amountPaid };
}

async function payIntent(env, options) {
  const intent = createIntent(env, options);
  const result = await fulfilPayment(env, {
    reference: intent.reference,
    amountKobo: intent.amountPaid * 100,
    currency: "NGN",
  });
  assert.equal(result.ok, true, result.reason || "fulfilment should succeed");
  return result;
}

function studentRequest(url, token) {
  return new Request(`https://ict.ocatech.workers.dev${url}`, {
    headers: { Cookie: createSessionCookie(token) },
  });
}

async function adminPostAction(env, token, action, body) {
  const request = new Request(
    `https://ict.ocatech.workers.dev/api/portal/admin?action=${action}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `${ADMIN_COOKIE_NAME}=${token}`,
      },
      body: JSON.stringify(body),
    },
  );
  const response = await adminPost({ request, env });
  return { status: response.status, body: await response.json() };
}

async function adminGetAction(env, token, action, query = "") {
  const request = new Request(
    `https://ict.ocatech.workers.dev/api/portal/admin?action=${action}${query}`,
    { headers: { Cookie: `${ADMIN_COOKIE_NAME}=${token}` } },
  );
  const response = await adminGet({ request, env });
  return { status: response.status, body: await response.json() };
}

/* ------------------------------------------------------------------ */
/* 1. Overpayment is reported, not swallowed                           */
/* ------------------------------------------------------------------ */

test("paying more than the outstanding balance reports the overpayment", async () => {
  const env = freshEnv();
  const first = await payIntent(env, { reference: "OCA-OVER-1" });

  // The course is half paid, so half the fee is still owed. Pay that plus ₦5,000.
  const owed = COURSE_A.fee - Math.round(COURSE_A.fee / 2);
  const second = await payIntent(env, {
    reference: "OCA-OVER-2",
    amount: owed + 5000,
  });

  assert.equal(second.enrolmentId, first.enrolmentId);
  assert.equal(second.overpaidKobo, 5000 * 100, "the extra ₦5,000 is flagged for a refund");
  assert.equal(second.balanceDue, 0, "the course is settled, never negative");

  const balance = await recomputeEnrolmentBalance(env.DB, first.enrolmentId);
  assert.equal(balance.balanceKobo, 0);

  const credit = await env.DB.prepare(
    "SELECT amount_kobo, note FROM ledger_entries WHERE reference = ?",
  ).bind("OCA-OVER-2").first();
  assert.equal(credit.amount_kobo, (owed + 5000) * 100, "the full amount received is kept on record");
  assert.match(credit.note, /refund due/i);

  const totals = await recomputeStudentBalance(env.DB, second.studentId);
  assert.equal(totals.balanceKobo, 0);
  assert.equal(totals.settledKobo, (COURSE_A.fee + 5000) * 100, "overpayment stays visible in the total paid");
});

/* ------------------------------------------------------------------ */
/* 2. The dashboard sees each course separately                        */
/* ------------------------------------------------------------------ */

test("the portal returns a fee, paid and balance for every course", async () => {
  const env = freshEnv();
  const first = await payIntent(env, { reference: "OCA-ME-1", course: COURSE_A });
  const second = await payIntent(env, { reference: "OCA-ME-2", course: COURSE_B });

  const token = await createSession(env.DB, first.studentId);
  const response = await portalMe({
    request: studentRequest("/api/portal/me", token),
    env,
  });
  assert.equal(response.status, 200);

  const data = await response.json();
  assert.equal(data.ok, true);
  assert.equal(data.student.enrolments.length, 2, "both courses reach the dashboard");

  const a = data.student.enrolments.find((row) => row.enrolment_id === first.enrolmentId);
  const b = data.student.enrolments.find((row) => row.enrolment_id === second.enrolmentId);

  assert.equal(a.total_fee, COURSE_A.fee);
  assert.equal(a.amount_paid, Math.round(COURSE_A.fee / 2));
  assert.equal(a.balance_due, COURSE_A.fee - Math.round(COURSE_A.fee / 2));

  assert.equal(b.total_fee, COURSE_B.fee);
  assert.equal(b.amount_paid, Math.round(COURSE_B.fee / 2));
  assert.equal(b.balance_due, COURSE_B.fee - Math.round(COURSE_B.fee / 2));

  // Each course also carries its own learning content, not the primary course's.
  assert.equal(a.duration, "6 weeks");
  assert.equal(b.duration, "8 weeks");
  assert.ok(a.tools.includes("Microsoft Word"));
  assert.ok(b.tools.includes("Meta Business Suite and Ads Manager"));
  assert.notDeepEqual(a.outcomes, b.outcomes);

  // The legacy single-course fields still resolve for cached dashboard bundles.
  assert.equal(data.student.total_fee, COURSE_A.fee);
  assert.equal(data.student.course_slug, COURSE_A.slug);
});

/* ------------------------------------------------------------------ */
/* 3. Receipts read the ledger                                         */
/* ------------------------------------------------------------------ */

test("a receipt shows that payment and the balance after it, not a later total", async () => {
  const env = freshEnv();
  const first = await payIntent(env, { reference: "OCA-RCPT-1" });
  await payIntent(env, { reference: "OCA-RCPT-2" });

  // The first receipt is requested after the second payment. It must still show
  // the first half payment and the balance as it stood then.
  const response = await receiptHandler({
    request: new Request("https://ict.ocatech.workers.dev/api/pay/receipt?ref=OCA-RCPT-1"),
    env,
  });
  assert.equal(response.status, 200);

  const data = await response.json();
  assert.equal(data.ok, true);
  assert.equal(data.redacted, true, "an anonymous visitor sees the public view");
  assert.equal(data.payment.amount_paid, COURSE_A.fee / 2);
  assert.equal(data.payment.balance_due, COURSE_A.fee / 2);
  assert.equal("name" in data.payment, false, "the student name is not exposed");
  assert.equal("phone" in data.payment, false, "the phone number is not exposed");

  const token = await createSession(env.DB, first.studentId);
  const ownerResponse = await receiptHandler({
    request: new Request("https://ict.ocatech.workers.dev/api/pay/receipt?ref=OCA-RCPT-1", {
      headers: { Cookie: createSessionCookie(token) },
    }),
    env,
  });
  const ownerData = await ownerResponse.json();
  assert.equal(ownerData.redacted, undefined);
  assert.equal(ownerData.student_id, first.studentId);
  assert.equal(ownerData.payment.amount_paid, COURSE_A.fee / 2);
  assert.equal(ownerData.payment.balance_due, COURSE_A.fee / 2);

  // The second receipt shows the second half and a cleared balance.
  const secondResponse = await receiptHandler({
    request: new Request("https://ict.ocatech.workers.dev/api/pay/receipt?ref=OCA-RCPT-2", {
      headers: { Cookie: createSessionCookie(token) },
    }),
    env,
  });
  const secondData = await secondResponse.json();
  assert.equal(secondData.payment.amount_paid, COURSE_A.fee / 2);
  assert.equal(secondData.payment.balance_due, 0);

  // A later refund does not rewrite the receipt for a payment already made.
  const adminToken = await createAdminSession(env.DB);
  await adminPostAction(env, adminToken, "refund", {
    student_id: first.studentId,
    enrolment_id: first.enrolmentId,
    amount: 2000,
    reason: "Partial refund after the course started",
  });
  const afterRefund = await receiptHandler({
    request: new Request("https://ict.ocatech.workers.dev/api/pay/receipt?ref=OCA-RCPT-1", {
      headers: { Cookie: createSessionCookie(token) },
    }),
    env,
  });
  const afterData = await afterRefund.json();
  assert.equal(afterData.payment.amount_paid, COURSE_A.fee / 2);
  assert.equal(afterData.payment.balance_due, COURSE_A.fee / 2);

  // The desk sees the full receipt, including the student ID.
  const adminResponse = await receiptHandler({
    request: new Request("https://ict.ocatech.workers.dev/api/pay/receipt?ref=OCA-RCPT-1", {
      headers: { Cookie: `${ADMIN_COOKIE_NAME}=${adminToken}` },
    }),
    env,
  });
  const adminData = await adminResponse.json();
  assert.equal(adminData.redacted, undefined);
  assert.equal(adminData.student_id, first.studentId);
});

/* ------------------------------------------------------------------ */
/* 4. Balance checkout names one course                                */
/* ------------------------------------------------------------------ */

test("a balance checkout charges the chosen course only", async () => {
  const env = freshEnv();
  const first = await payIntent(env, { reference: "OCA-BAL-1", course: COURSE_A });
  await payIntent(env, { reference: "OCA-BAL-2", course: COURSE_B });
  env.PAYSTACK_SECRET_KEY = "sk_test_example";

  let sentBody = null;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    sentBody = JSON.parse(init.body);
    return new Response(
      JSON.stringify({ status: true, data: { authorization_url: "https://checkout.paystack.com/balance" } }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const token = await createSession(env.DB, first.studentId);
    const response = await payBalance({
      request: new Request("https://ict.ocatech.workers.dev/api/portal/pay-balance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: createSessionCookie(token),
        },
        body: JSON.stringify({ enrolment_id: first.enrolmentId }),
      }),
      env,
    });
    assert.equal(response.status, 200);

    const data = await response.json();
    assert.equal(data.ok, true);
    assert.equal(data.enrolment_id, first.enrolmentId);
    assert.equal(sentBody.amount, (COURSE_A.fee - Math.round(COURSE_A.fee / 2)) * 100);
    assert.equal(sentBody.metadata.enrolment_id, first.enrolmentId);

    const intent = await env.DB.prepare(
      "SELECT course_slug, amount_paid, enrolment_id, plan FROM payments WHERE reference = ?",
    ).bind(data.reference).first();
    assert.equal(intent.course_slug, COURSE_A.slug);
    assert.equal(intent.enrolment_id, first.enrolmentId);
    assert.equal(intent.plan, "balance_clearance");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("a student cannot start a balance payment on another student's course", async () => {
  const env = freshEnv();
  const mine = await payIntent(env, { reference: "OCA-BAL-MINE" });

  const second = await payIntent(env, {
    reference: "OCA-BAL-THEIRS",
    course: COURSE_B,
  });

  // Both payments used the same phone, so they are the same student. Move the
  // second course to a different student to model a course they do not hold.
  await env.DB.prepare(`
    INSERT INTO students (student_id, name, phone, email)
    VALUES ('OCA-2026-999', 'Grace Hopper', '08030000000', 'grace@example.com')
  `).run();
  await env.DB.prepare("UPDATE enrolments SET student_id = 'OCA-2026-999' WHERE enrolment_id = ?")
    .bind(second.enrolmentId).run();

  env.PAYSTACK_SECRET_KEY = "sk_test_example";
  const token = await createSession(env.DB, mine.studentId);

  const response = await payBalance({
    request: new Request("https://ict.ocatech.workers.dev/api/portal/pay-balance", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: createSessionCookie(token),
      },
      body: JSON.stringify({ enrolment_id: second.enrolmentId }),
    }),
    env,
  });

  assert.equal(response.status, 404);
  const data = await response.json();
  assert.equal(data.ok, false);

  const intents = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM payments WHERE plan = 'balance_clearance'",
  ).first();
  assert.equal(intents.total, 0, "no checkout is opened for a course they do not hold");
});

/* ------------------------------------------------------------------ */
/* 5. Desk actions move one course at a time                           */
/* ------------------------------------------------------------------ */

async function seedWalkIn(env) {
  const token = await createAdminSession(env.DB);
  const created = await adminPostAction(env, token, "new-student", {
    name: "Ada Lovelace",
    phone: PHONE,
    email: "ada@example.com",
    course_slug: COURSE_A.slug,
    total_fee: COURSE_A.fee,
    amount_paid: 15000,
    channel: "cash_at_center",
  });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  return token;
}

test("the desk can add, edit and withdraw one course without touching the other", async () => {
  const env = freshEnv();
  const token = await seedWalkIn(env);

  const added = await adminPostAction(env, token, "add-enrolment", {
    student_id: "OCA-2026-001",
    course_slug: COURSE_B.slug,
    total_fee: COURSE_B.fee,
    batch_schedule: "Evening (4PM–6PM)",
  });
  assert.equal(added.status, 200, JSON.stringify(added.body));
  assert.equal(added.body.enrolment.course_slug, COURSE_B.slug);
  assert.equal(added.body.enrolment.total_fee, COURSE_B.fee);
  assert.equal(added.body.enrolment.balance_due, COURSE_B.fee);

  const enrolmentId = added.body.enrolment.enrolment_id;

  const charge = await env.DB.prepare(
    "SELECT amount_kobo FROM ledger_entries WHERE enrolment_id = ? AND kind = 'charge'",
  ).bind(enrolmentId).first();
  assert.equal(charge.amount_kobo, COURSE_B.fee * 100, "the new course carries its own charge");

  const paid = await adminPostAction(env, token, "record-payment", {
    student_id: "OCA-2026-001",
    enrolment_id: enrolmentId,
    amount: 40000,
    channel: "pos_at_center",
  });
  assert.equal(paid.status, 200, JSON.stringify(paid.body));
  assert.equal(paid.body.receipt.enrolment_id, enrolmentId);
  assert.equal(paid.body.receipt.balance_due, COURSE_B.fee - 40000);
  assert.equal(paid.body.receipt.course, COURSE_B.title);

  const afterDesk = await adminGetAction(env, token, "student-enrolments", "&student_id=OCA-2026-001");
  assert.equal(afterDesk.status, 200);
  assert.equal(afterDesk.body.enrolments.length, 2);

  const courseA = afterDesk.body.enrolments.find((row) => row.course_slug === COURSE_A.slug);
  const courseB = afterDesk.body.enrolments.find((row) => row.course_slug === COURSE_B.slug);
  assert.equal(courseA.balance_due, COURSE_A.fee - 15000, "the other course is untouched");
  assert.equal(courseB.balance_due, COURSE_B.fee - 40000);

  const edited = await adminPostAction(env, token, "update-enrolment", {
    enrolment_id: enrolmentId,
    total_fee: 120000,
    batch_schedule: "Weekend (10AM–1PM)",
  });
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
  assert.equal(edited.body.enrolment.total_fee, 120000);
  assert.equal(edited.body.enrolment.balance_due, 120000 - 40000);

  const updatedCharge = await env.DB.prepare(
    "SELECT amount_kobo FROM ledger_entries WHERE enrolment_id = ? AND kind = 'charge'",
  ).bind(enrolmentId).first();
  assert.equal(updatedCharge.amount_kobo, 120000 * 100, "the charge follows the edited fee");

  const withdrawn = await adminPostAction(env, token, "withdraw-enrolment", {
    enrolment_id: enrolmentId,
  });
  assert.equal(withdrawn.status, 200, JSON.stringify(withdrawn.body));

  const status = await env.DB.prepare(
    "SELECT status FROM enrolments WHERE enrolment_id = ?",
  ).bind(enrolmentId).first();
  assert.equal(status.status, "withdrawn");

  const kept = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM ledger_entries WHERE enrolment_id = ?",
  ).bind(enrolmentId).first();
  assert.equal(kept.total, 2, "withdrawal never deletes the money trail");

  const stillThere = await env.DB.prepare(
    "SELECT status FROM enrolments WHERE student_id = ? AND course_slug = ?",
  ).bind("OCA-2026-001", COURSE_A.slug).first();
  assert.equal(stillThere.status, "active", "the other course stays active");
});

test("editing a student changes contact details only", async () => {
  const env = freshEnv();
  const token = await seedWalkIn(env);

  const added = await adminPostAction(env, token, "add-enrolment", {
    student_id: "OCA-2026-001",
    course_slug: COURSE_B.slug,
    total_fee: COURSE_B.fee,
  });
  assert.equal(added.status, 200, JSON.stringify(added.body));

  // An older cached admin bundle may still send course, batch and fee. The
  // server ignores them: those fields belong to the Courses panel.
  const edited = await adminPostAction(env, token, "update-student", {
    student_id: "OCA-2026-001",
    name: "Ada King",
    phone: "08031234567",
    email: "ada.king@example.com",
    course_slug: COURSE_C.slug,
    batch_schedule: "Evening (4:00 PM – 6:00 PM)",
    total_fee: 5000,
  });
  assert.equal(edited.status, 200, JSON.stringify(edited.body));

  const student = await env.DB.prepare(
    "SELECT name, phone, email FROM students WHERE student_id = ?",
  ).bind("OCA-2026-001").first();
  assert.equal(student.name, "Ada King");
  assert.equal(student.phone, "08031234567");
  assert.equal(student.email, "ada.king@example.com");

  const enrolments = await env.DB.prepare(
    "SELECT course_slug, total_fee_kobo FROM enrolments WHERE student_id = ? ORDER BY course_slug",
  ).bind("OCA-2026-001").all();
  assert.deepEqual(
    enrolments.results.map((row) => [row.course_slug, row.total_fee_kobo]),
    [
      [COURSE_A.slug, COURSE_A.fee * 100],
      [COURSE_B.slug, COURSE_B.fee * 100],
    ],
    "each course keeps its own fee and there is no hidden third enrolment",
  );

  const ledger = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM ledger_entries WHERE student_id = ? AND kind = 'charge'",
  ).bind("OCA-2026-001").first();
  assert.equal(ledger.total, 2, "the charge trail is unchanged");
});

test("the desk cannot add the same course twice", async () => {
  const env = freshEnv();
  const token = await seedWalkIn(env);

  const again = await adminPostAction(env, token, "add-enrolment", {
    student_id: "OCA-2026-001",
    course_slug: COURSE_A.slug,
    total_fee: COURSE_A.fee,
  });
  assert.equal(again.status, 200);
  assert.equal(again.body.alreadyEnrolled, true);

  const charges = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM ledger_entries WHERE kind = 'charge'",
  ).first();
  assert.equal(charges.total, 1, "no second charge for the same course");
});

test("the admin directory derives course and money totals from enrolments", async () => {
  const env = freshEnv();
  const token = await createAdminSession(env.DB);

  await payIntent(env, { reference: "OCA-DIR-1", course: COURSE_A });
  await payIntent(env, { reference: "OCA-DIR-2", course: COURSE_B });

  const listing = await adminGetAction(env, token, "students");
  assert.equal(listing.status, 200);
  assert.equal(listing.body.students.length, 1, "one person is one row, however many courses");

  const row = listing.body.students[0];
  assert.equal(row.course_slug, COURSE_A.slug, "the active course is the display heading");
  assert.equal(row.course_title, COURSE_A.title);
  assert.equal(row.total_fee, COURSE_A.fee + COURSE_B.fee, "billed covers every course");
  const expectedPaid = Math.round(COURSE_A.fee / 2) + Math.round(COURSE_B.fee / 2);
  assert.equal(row.amount_paid, expectedPaid);
  assert.equal(row.balance_due, COURSE_A.fee + COURSE_B.fee - expectedPaid);
});

test("the printed statement derives its heading and totals from the courses held", async () => {
  const env = freshEnv();
  const token = await createAdminSession(env.DB);

  await payIntent(env, { reference: "OCA-STMT-1", course: COURSE_A });
  await payIntent(env, { reference: "OCA-STMT-2", course: COURSE_B });

  const receipt = await adminGetAction(env, token, "student-receipt", "&student_id=OCA-2026-001");
  assert.equal(receipt.status, 200);
  assert.equal(receipt.body.student.course_slug, COURSE_A.slug);
  assert.equal(receipt.body.student.course_title, COURSE_A.title);
  assert.equal(receipt.body.student.total_fee, COURSE_A.fee + COURSE_B.fee);
  const expectedPaid = Math.round(COURSE_A.fee / 2) + Math.round(COURSE_B.fee / 2);
  assert.equal(receipt.body.student.amount_paid, expectedPaid);
  assert.equal(receipt.body.student.balance_due, COURSE_A.fee + COURSE_B.fee - expectedPaid);
});

/* ------------------------------------------------------------------ */
/* 6. Graduation and certificates follow the course                    */
/* ------------------------------------------------------------------ */

test("graduating one course issues one certificate and leaves the other open", async () => {
  const env = freshEnv();
  const first = await payIntent(env, { reference: "OCA-GRAD-1", course: COURSE_A });
  const second = await payIntent(env, { reference: "OCA-GRAD-2", course: COURSE_B });
  const token = await createAdminSession(env.DB);

  const graduated = await adminPostAction(env, token, "graduate", {
    student_id: first.studentId,
    enrolment_id: first.enrolmentId,
  });
  assert.equal(graduated.status, 200, JSON.stringify(graduated.body));
  assert.equal(graduated.body.certificate.code, first.enrolmentId);
  assert.equal(graduated.body.certificate.course, COURSE_A.title);
  assert.equal(graduated.body.all_courses_completed, false);

  const firstRow = await env.DB.prepare(
    "SELECT status, completed_at FROM enrolments WHERE enrolment_id = ?",
  ).bind(first.enrolmentId).first();
  assert.equal(firstRow.status, "completed");
  assert.ok(firstRow.completed_at, "the course records when it was completed");

  const secondRow = await env.DB.prepare(
    "SELECT status FROM enrolments WHERE enrolment_id = ?",
  ).bind(second.enrolmentId).first();
  assert.equal(secondRow.status, "active", "the second course keeps running");

  const student = await env.DB.prepare(
    "SELECT status FROM students WHERE student_id = ?",
  ).bind(first.studentId).first();
  assert.equal(student.status, "active", "the person is not graduated while a course is open");

  // The dashboard gets the certificate on the course it belongs to.
  const sessionToken = await createSession(env.DB, first.studentId);
  const response = await portalMe({
    request: studentRequest("/api/portal/me", sessionToken),
    env,
  });
  const data = await response.json();
  const a = data.student.enrolments.find((row) => row.enrolment_id === first.enrolmentId);
  const b = data.student.enrolments.find((row) => row.enrolment_id === second.enrolmentId);
  assert.equal(a.certificate.code, first.enrolmentId);
  assert.equal(b.certificate, null, "the open course has no certificate yet");

  // The public verifier names the course, not just the student.
  const verifyRequest = new Request("https://ict.ocatech.workers.dev/api/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: first.enrolmentId }),
  });
  const verified = await verifyCertificate({ request: verifyRequest, env });
  const verifiedBody = await verified.json();
  assert.equal(verifiedBody.ok, true);
  assert.equal(verifiedBody.course, COURSE_A.title);
  assert.equal(verifiedBody.name, "Ada Lovelace");
});

test("the last course graduates the person and every certificate is unique", async () => {
  const env = freshEnv();
  const first = await payIntent(env, { reference: "OCA-LAST-1", course: COURSE_A });
  const second = await payIntent(env, { reference: "OCA-LAST-2", course: COURSE_B });
  const token = await createAdminSession(env.DB);

  for (const enrolmentId of [first.enrolmentId, second.enrolmentId]) {
    const result = await adminPostAction(env, token, "graduate", {
      student_id: first.studentId,
      enrolment_id: enrolmentId,
    });
    assert.equal(result.status, 200, JSON.stringify(result.body));
  }

  const student = await env.DB.prepare(
    "SELECT status FROM students WHERE student_id = ?",
  ).bind(first.studentId).first();
  assert.equal(student.status, "completed", "all courses are complete");

  const certs = await env.DB.prepare(
    "SELECT code, enrolment_id, course FROM certificates WHERE student_id = ? ORDER BY code",
  ).bind(first.studentId).all();
  assert.equal(certs.results.length, 2, "one certificate per course");
  assert.deepEqual(
    certs.results.map((row) => row.code).sort(),
    [first.enrolmentId, second.enrolmentId].sort(),
  );

  // Clicking Graduate again returns the existing certificate, not a duplicate.
  const again = await adminPostAction(env, token, "graduate", {
    student_id: first.studentId,
    enrolment_id: first.enrolmentId,
  });
  assert.equal(again.status, 200, JSON.stringify(again.body));
  assert.equal(again.body.certificate.code, first.enrolmentId);

  const count = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM certificates WHERE enrolment_id = ?",
  ).bind(first.enrolmentId).first();
  assert.equal(count.total, 1);
});

test("graduating without a course is refused when the student holds more than one", async () => {
  const env = freshEnv();
  const first = await payIntent(env, { reference: "OCA-AMB-1", course: COURSE_A });
  await payIntent(env, { reference: "OCA-AMB-2", course: COURSE_B });
  const token = await createAdminSession(env.DB);

  const ambiguous = await adminPostAction(env, token, "graduate", {
    student_id: first.studentId,
  });
  assert.equal(ambiguous.status, 400);
  assert.match(ambiguous.body.message, /Courses/i);

  const count = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM certificates WHERE student_id = ?",
  ).bind(first.studentId).first();
  assert.equal(count.total, 0, "nothing is issued until a course is chosen");
});

test("another student's course cannot be graduated through the wrong record", async () => {
  const env = freshEnv();
  const first = await payIntent(env, { reference: "OCA-OWN-1", course: COURSE_A });
  const token = await createAdminSession(env.DB);

  env.DB.prepare(`
    INSERT INTO students (student_id, name, phone, email)
    VALUES ('OCA-2026-900', 'Grace Hopper', '08030000000', 'grace@example.com')
  `).run();

  const blocked = await adminPostAction(env, token, "graduate", {
    student_id: "OCA-2026-900",
    enrolment_id: first.enrolmentId,
  });
  assert.equal(blocked.status, 404);

  const certs = await env.DB.prepare("SELECT COUNT(*) AS total FROM certificates").first();
  assert.equal(certs.total, 0);
});

/* ------------------------------------------------------------------ */
/* 7. Attendance and capstone follow the course                        */
/* ------------------------------------------------------------------ */

test("the register marks each course separately on the same day", async () => {
  const env = freshEnv();
  const first = await payIntent(env, { reference: "OCA-ATT-1", course: COURSE_A });
  const second = await payIntent(env, { reference: "OCA-ATT-2", course: COURSE_B });
  const token = await createAdminSession(env.DB);
  const date = "2026-12-01";

  const present = await adminPostAction(env, token, "toggle-attendance", {
    student_id: first.studentId,
    enrolment_id: first.enrolmentId,
    date,
    status: "present",
  });
  assert.equal(present.status, 200, JSON.stringify(present.body));

  const absent = await adminPostAction(env, token, "toggle-attendance", {
    student_id: first.studentId,
    enrolment_id: second.enrolmentId,
    date,
    status: "absent",
  });
  assert.equal(absent.status, 200, JSON.stringify(absent.body));

  const register = await adminGetAction(env, token, "attendance", `&date=${date}`);
  assert.equal(register.status, 200, JSON.stringify(register.body));
  assert.equal(register.body.records.length, 2, "one row per active course");

  const firstRow = register.body.records.find((row) => row.enrolment_id === first.enrolmentId);
  const secondRow = register.body.records.find((row) => row.enrolment_id === second.enrolmentId);
  assert.equal(firstRow.attendance_status, "present");
  assert.equal(secondRow.attendance_status, "absent");
  assert.equal(firstRow.course_title, COURSE_A.title);
  assert.equal(secondRow.course_title, COURSE_B.title);

  // The student's dashboard counts each course on its own.
  const sessionToken = await createSession(env.DB, first.studentId);
  const response = await portalMe({
    request: studentRequest("/api/portal/me", sessionToken),
    env,
  });
  const data = await response.json();
  const a = data.student.enrolments.find((row) => row.enrolment_id === first.enrolmentId);
  const b = data.student.enrolments.find((row) => row.enrolment_id === second.enrolmentId);
  assert.equal(a.attendance.total_classes, 1);
  assert.equal(a.attendance.attended_classes, 1);
  assert.equal(a.attendance.percentage, 100);
  assert.equal(b.attendance.total_classes, 1);
  assert.equal(b.attendance.attended_classes, 0);
  assert.equal(b.attendance.percentage, 0);
});

test("attendance without a course is refused when the student holds more than one", async () => {
  const env = freshEnv();
  const first = await payIntent(env, { reference: "OCA-ATT-AMB-1", course: COURSE_A });
  await payIntent(env, { reference: "OCA-ATT-AMB-2", course: COURSE_B });
  const token = await createAdminSession(env.DB);

  const ambiguous = await adminPostAction(env, token, "toggle-attendance", {
    student_id: first.studentId,
    date: "2026-12-02",
    status: "present",
  });
  assert.equal(ambiguous.status, 400);
  assert.match(ambiguous.body.message, /more than one active course/i);

  const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM attendance").first();
  assert.equal(count.total, 0, "nothing is written without a course");
});

test("each course has its own capstone submission and review", async () => {
  const env = freshEnv();
  const first = await payIntent(env, { reference: "OCA-PRJ-1", course: COURSE_A });
  const second = await payIntent(env, { reference: "OCA-PRJ-2", course: COURSE_B });
  const sessionToken = await createSession(env.DB, first.studentId);

  const submit = (enrolmentId, title) => {
    const request = new Request("https://ict.ocatech.workers.dev/api/portal/submit-project", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: createSessionCookie(sessionToken),
      },
      body: JSON.stringify({
        enrolment_id: enrolmentId,
        project_title: title,
        project_url: `https://github.com/ada/${title.toLowerCase().replace(/\s+/g, "-")}`,
        notes: `${title} notes`,
      }),
    });
    return submitProject({ request, env });
  };

  const firstSubmit = await submit(first.enrolmentId, "Computer Application Portfolio");
  assert.equal(firstSubmit.status, 200, JSON.stringify(await firstSubmit.clone().json()));
  const secondSubmit = await submit(second.enrolmentId, "Marketing Campaign");
  assert.equal(secondSubmit.status, 200, JSON.stringify(await secondSubmit.clone().json()));

  const rows = await env.DB.prepare(
    "SELECT enrolment_id, project_title, status FROM project_submissions ORDER BY enrolment_id",
  ).all();
  assert.equal(rows.results.length, 2, "one project per course");
  assert.deepEqual(
    rows.results.map((row) => row.enrolment_id).sort(),
    [first.enrolmentId, second.enrolmentId].sort(),
  );

  const response = await portalMe({
    request: studentRequest("/api/portal/me", sessionToken),
    env,
  });
  const data = await response.json();
  const a = data.student.enrolments.find((row) => row.enrolment_id === first.enrolmentId);
  const b = data.student.enrolments.find((row) => row.enrolment_id === second.enrolmentId);
  assert.equal(a.project_submission.project_title, "Computer Application Portfolio");
  assert.equal(b.project_submission.project_title, "Marketing Campaign");

  // The desk sees both submissions with the right course.
  const adminToken = await createAdminSession(env.DB);
  const list = await adminGetAction(env, adminToken, "project-submissions");
  assert.equal(list.status, 200, JSON.stringify(list.body));
  assert.equal(list.body.submissions.length, 2);
  const listA = list.body.submissions.find((row) => row.enrolment_id === first.enrolmentId);
  assert.equal(listA.course_title, COURSE_A.title);

  // Approving one course leaves the other waiting.
  const approved = await adminPostAction(env, adminToken, "review-project", {
    student_id: first.studentId,
    enrolment_id: first.enrolmentId,
    status: "approved",
    trainer_feedback: "Cleared.",
  });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));

  const afterA = await env.DB.prepare(
    "SELECT status, trainer_feedback FROM project_submissions WHERE enrolment_id = ?",
  ).bind(first.enrolmentId).first();
  const afterB = await env.DB.prepare(
    "SELECT status FROM project_submissions WHERE enrolment_id = ?",
  ).bind(second.enrolmentId).first();
  assert.equal(afterA.status, "approved");
  assert.equal(afterA.trainer_feedback, "Cleared.");
  assert.equal(afterB.status, "pending");
});

test("a project cannot be submitted against another student's course", async () => {
  const env = freshEnv();
  const first = await payIntent(env, { reference: "OCA-PRJ-OWN-1", course: COURSE_A });
  const sessionToken = await createSession(env.DB, first.studentId);

  const request = new Request("https://ict.ocatech.workers.dev/api/portal/submit-project", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: createSessionCookie(sessionToken),
    },
    body: JSON.stringify({
      enrolment_id: "OCA-2026-999-WEB",
      project_title: "Wrong Student Project",
      project_url: "https://github.com/ada/wrong",
    }),
  });
  const response = await submitProject({ request, env });
  assert.equal(response.status, 404);

  const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM project_submissions").first();
  assert.equal(count.total, 0);
});

test("project file submissions must be registered to the learner and become linked", async () => {
  const env = freshEnv();
  const owner = await payIntent(env, { reference: "OCA-PRJ-FILE-1", course: COURSE_A });
  const other = await payIntent(env, {
    reference: "OCA-PRJ-FILE-2",
    course: COURSE_B,
    phone: "08165321430",
    email: "other@example.com",
  });
  const secondCourse = await payIntent(env, {
    reference: "OCA-PRJ-FILE-3",
    course: COURSE_B,
  });
  const sessionToken = await createSession(env.DB, owner.studentId);
  const otherKey = `submissions/${other.studentId}/other.pdf`;
  const ownKey = `submissions/${owner.studentId}/own.pdf`;
  for (const [key, studentId] of [[otherKey, other.studentId], [ownKey, owner.studentId]]) {
    await env.DB.prepare(
      `INSERT INTO storage_objects
       (object_key, purpose, uploader_type, uploader_id, original_name, content_type, size_bytes, student_id)
       VALUES (?, 'submissions', 'student', ?, 'work.pdf', 'application/pdf', 10, ?)`,
    ).bind(key, studentId, studentId).run();
  }

  const submitFile = (key, enrolmentId = owner.enrolmentId) => submitProject({
    request: new Request("https://ict.ocatech.workers.dev/api/portal/submit-project", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: createSessionCookie(sessionToken),
      },
      body: JSON.stringify({
        enrolment_id: enrolmentId,
        project_title: "Portfolio",
        project_url: `/api/portal/files/${encodeURIComponent(key)}`,
      }),
    }),
    env,
  });

  const otherSubmit = await submitFile(otherKey);
  assert.equal(otherSubmit.status, 400);
  const own = await submitFile(ownKey);
  assert.equal(own.status, 200, JSON.stringify(await own.clone().json()));
  const linked = await env.DB.prepare(
    "SELECT linked_type, linked_id FROM storage_objects WHERE object_key = ?",
  ).bind(ownKey).first();
  assert.deepEqual(linked, { linked_type: "project_submission", linked_id: owner.enrolmentId });
  const reused = await submitFile(ownKey, secondCourse.enrolmentId);
  assert.equal(reused.status, 400, "one upload cannot be linked to projects in two courses");
});

test("010 moves old attendance and projects onto the student's first course", async () => {
  const env = freshEnv();
  const first = await payIntent(env, { reference: "OCA-MIG-010", course: COURSE_A });

  // Rewind both tables to the pre-010 shape.
  env.DB.exec("DROP TABLE attendance");
  env.DB.exec("DROP TABLE project_submissions");
  env.DB.exec(`
    CREATE TABLE attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id TEXT NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'present',
      recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, date)
    );
    CREATE TABLE project_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id TEXT NOT NULL UNIQUE,
      project_title TEXT NOT NULL,
      project_url TEXT NOT NULL,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      trainer_feedback TEXT,
      submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      reviewed_at TEXT
    );
  `);

  env.DB.prepare(
    "INSERT INTO attendance (student_id, date, status) VALUES (?, '2026-12-01', 'present')",
  ).bind(first.studentId).run();
  env.DB.prepare(`
    INSERT INTO project_submissions (student_id, project_title, project_url)
    VALUES (?, 'Old Portfolio', 'https://github.com/ada/old-portfolio')
  `).bind(first.studentId).run();

  env.DB.exec(fs.readFileSync(path.join(root, "db", "migrations", "010-course-records.sql"), "utf8"));

  const attendance = await env.DB.prepare(
    "SELECT enrolment_id, status FROM attendance",
  ).first();
  assert.equal(attendance.enrolment_id, first.enrolmentId);
  assert.equal(attendance.status, "present");

  const project = await env.DB.prepare(
    "SELECT enrolment_id, project_title FROM project_submissions",
  ).first();
  assert.equal(project.enrolment_id, first.enrolmentId);
  assert.equal(project.project_title, "Old Portfolio");

  // The rebuilt tables allow one row per course on the same date.
  env.DB.prepare(
    "INSERT INTO attendance (student_id, enrolment_id, date, status) VALUES (?, ?, '2026-12-01', 'absent')",
  ).bind(first.studentId, `${first.studentId}-DIG`).run();

  const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM attendance").first();
  assert.equal(count.total, 2);
});


/* ------------------------------------------------------------------ */
/* 8. Refunds and waivers are ledger entries, never edits              */
/* ------------------------------------------------------------------ */

test("a refund reduces the course balance and is capped at cash paid", async () => {
  const env = freshEnv();
  const paid = await payIntent(env, { reference: "OCA-REFUND-1", course: COURSE_A });
  const token = await createAdminSession(env.DB);

  const ledgerBefore = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM ledger_entries WHERE enrolment_id = ?",
  ).bind(paid.enrolmentId).first();

  const first = await adminPostAction(env, token, "refund", {
    student_id: paid.studentId,
    enrolment_id: paid.enrolmentId,
    amount: 5000,
    reason: "Student withdrew before the second week",
  });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.balance_due, 20000, "₦30,000 fee − ₦15,000 paid + ₦5,000 refunded");

  const totals = await recomputeStudentBalance(env.DB, paid.studentId);
  assert.equal(totals.settledKobo, 10000 * 100, "refund lowers what counts as settled");
  assert.equal(totals.balanceKobo, 20000 * 100, "the balance follows the ledger");

  // The ledger grew; nothing old was rewritten.
  const ledgerAfter = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM ledger_entries WHERE enrolment_id = ?",
  ).bind(paid.enrolmentId).first();
  assert.equal(ledgerAfter.total, ledgerBefore.total + 1);

  const paymentRows = await env.DB.prepare(
    "SELECT reference, amount_kobo FROM ledger_entries WHERE enrolment_id = ? AND kind = 'payment'",
  ).bind(paid.enrolmentId).all();
  assert.equal(paymentRows.results.length, 1);
  assert.equal(paymentRows.results[0].amount_kobo, 1500000, "the original payment is untouched");

  const listing = await adminGetAction(env, token, "student-enrolments", `&student_id=${paid.studentId}`);
  assert.equal(listing.status, 200, JSON.stringify(listing.body));
  const row = listing.body.enrolments[0];
  assert.equal(row.cash_paid, 15000);
  assert.equal(row.refunded, 5000);
  assert.equal(row.refundable, 10000);
  assert.equal(row.amount_paid, 10000);
  assert.equal(row.balance_due, 20000);
});

test("a refund cannot exceed what the student paid", async () => {
  const env = freshEnv();
  const paid = await payIntent(env, { reference: "OCA-REFUND-2", course: COURSE_A });
  const token = await createAdminSession(env.DB);

  const tooMuch = await adminPostAction(env, token, "refund", {
    student_id: paid.studentId,
    enrolment_id: paid.enrolmentId,
    amount: 20000,
    reason: "Attempted over-refund",
  });
  assert.equal(tooMuch.status, 400);
  assert.match(tooMuch.body.message, /cannot exceed/i);

  const ok = await adminPostAction(env, token, "refund", {
    student_id: paid.studentId,
    enrolment_id: paid.enrolmentId,
    amount: 15000,
    reason: "Full refund on withdrawal",
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));

  const again = await adminPostAction(env, token, "refund", {
    student_id: paid.studentId,
    enrolment_id: paid.enrolmentId,
    amount: 1,
    reason: "One naira too many",
  });
  assert.equal(again.status, 400, "nothing is left to refund");
  assert.match(again.body.message, /cannot exceed/i);

  const refunds = await env.DB.prepare(
    "SELECT COUNT(*) AS total, COALESCE(SUM(amount_kobo), 0) AS total_kobo FROM ledger_entries WHERE enrolment_id = ? AND kind = 'refund'",
  ).bind(paid.enrolmentId).first();
  assert.equal(refunds.total, 1);
  assert.equal(refunds.total_kobo, 1500000);
});

test("a waiver clears part of the balance and cannot exceed it", async () => {
  const env = freshEnv();
  const paid = await payIntent(env, { reference: "OCA-WAIVER-1", course: COURSE_A });
  const token = await createAdminSession(env.DB);

  const tooMuch = await adminPostAction(env, token, "waiver", {
    student_id: paid.studentId,
    enrolment_id: paid.enrolmentId,
    amount: 16000,
    reason: "Attempted over-waiver",
  });
  assert.equal(tooMuch.status, 400);
  assert.match(tooMuch.body.message, /cannot exceed/i);

  const first = await adminPostAction(env, token, "waiver", {
    student_id: paid.studentId,
    enrolment_id: paid.enrolmentId,
    amount: 10000,
    reason: "Hardship support approved by the owner",
  });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.balance_due, 5000, "₦30,000 fee − ₦15,000 paid − ₦10,000 waived");

  const totals = await recomputeStudentBalance(env.DB, paid.studentId);
  assert.equal(totals.settledKobo, 25000 * 100, "a waiver counts toward settled, not cash");
  assert.equal(totals.balanceKobo, 5000 * 100);

  const second = await adminPostAction(env, token, "waiver", {
    student_id: paid.studentId,
    enrolment_id: paid.enrolmentId,
    amount: 5000,
    reason: "Clear the rest",
  });
  assert.equal(second.status, 200, JSON.stringify(second.body));
  assert.equal(second.body.balance_due, 0);

  const extra = await adminPostAction(env, token, "waiver", {
    student_id: paid.studentId,
    enrolment_id: paid.enrolmentId,
    amount: 1,
    reason: "Nothing left",
  });
  assert.equal(extra.status, 400);

  // A fully waived course is not fully refundable: cash in hand is unchanged.
  const listing = await adminGetAction(env, token, "student-enrolments", `&student_id=${paid.studentId}`);
  const row = listing.body.enrolments[0];
  assert.equal(row.waived, 15000);
  assert.equal(row.refundable, 15000, "waivers do not create refundable cash");
  assert.equal(row.balance_due, 0);
});

test("the statement shows refunds and waivers beside payments", async () => {
  const env = freshEnv();
  const paid = await payIntent(env, { reference: "OCA-ADJ-1", course: COURSE_A });
  const token = await createAdminSession(env.DB);

  await adminPostAction(env, token, "refund", {
    student_id: paid.studentId,
    enrolment_id: paid.enrolmentId,
    amount: 2000,
    reason: "Price adjustment",
  });
  await adminPostAction(env, token, "waiver", {
    student_id: paid.studentId,
    enrolment_id: paid.enrolmentId,
    amount: 3000,
    reason: "Registration fee waived",
  });

  const adminStatement = await adminGetAction(
    env, token, "student-receipt", `&student_id=${paid.studentId}`,
  );
  assert.equal(adminStatement.status, 200, JSON.stringify(adminStatement.body));
  assert.equal(adminStatement.body.payments.length, 1);
  assert.equal(adminStatement.body.adjustments.length, 2);
  const kinds = adminStatement.body.adjustments.map((row) => row.kind).sort();
  assert.deepEqual(kinds, ["refund", "waiver"]);
  assert.equal(
    adminStatement.body.adjustments.find((row) => row.kind === "refund").course_title,
    COURSE_A.title,
    "each adjustment names its course",
  );

  const sessionToken = await createSession(env.DB, paid.studentId);
  const response = await portalMe({
    request: studentRequest("/api/portal/me", sessionToken),
    env,
  });
  const data = await response.json();
  assert.equal(data.student.adjustments.length, 2);
  assert.equal(data.student.amount_paid, 16000, "₦15,000 paid − ₦2,000 refunded + ₦3,000 waived");
  assert.equal(data.student.balance_due, 14000);
});

test("a refund cannot be booked against another student's course", async () => {
  const env = freshEnv();
  const paid = await payIntent(env, { reference: "OCA-ADJ-2", course: COURSE_A });
  await payIntent(env, { reference: "OCA-ADJ-3", course: COURSE_B });
  const token = await createAdminSession(env.DB);

  const wrong = await adminPostAction(env, token, "refund", {
    student_id: paid.studentId,
    enrolment_id: "OCA-2026-999-WEB",
    amount: 1000,
    reason: "Wrong course",
  });
  assert.equal(wrong.status, 404);

  const count = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM ledger_entries WHERE kind = 'refund'",
  ).first();
  assert.equal(count.total, 0);
});
