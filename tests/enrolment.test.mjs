// Phase 0 regression tests (completed former implementation plan).
//
// These call the real handlers and the real db/schema.sql. Each one failed before
// Phase 0 and must keep passing afterwards:
//
//   1. Fulfilment wrote a `pin_hash` column that db/schema.sql dropped, so every
//      purchase on a fresh database threw "no column named pin_hash".
//   2. pay/init accepted a second, different course for a student the schema can
//      only represent once — taking the money and enrolling them on nothing.
//   3. Two duplicate schema files kept the stale `pin_hash` definition alive.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { fulfilPayment, recomputeEnrolmentBalance, recomputeStudentBalance } from "../functions/lib/payments.js";
import { onRequestPost as initPayment } from "../functions/api/pay/init.js";
import { onRequestPost as adminAction } from "../functions/api/portal/admin.js";
import { createAdminSession, ADMIN_COOKIE_NAME } from "../functions/lib/auth.js";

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

const PHONE = "08165321429";

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  // Catalogue courses are free in data/courses.json, so seed paid LMS rows
  // for the two courses these tests exercise through pay/init.
  for (const c of [COURSE_A, COURSE_B]) {
    const moduleId = c === COURSE_A ? 1 : 2;
    DB.prepare("INSERT INTO lms_courses (course_slug, title, fee_kobo, delivery, published, is_custom) VALUES (?, ?, ?, 'self_paced', 1, 0)")
      .bind(c.slug, c.title, c.fee * 100).run();
    DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (?, ?, 'Week 1', 1, 1)")
      .bind(moduleId, c.slug).run();
    DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, body, position, published) VALUES (?, 'Lesson one', 'text', 'Hello', 1, 1)")
      .bind(moduleId).run();
  }
  return { DB, IP_SALT: "test-salt" };
}

/** The pending intent row that the webhook fulfils. It is the amount authority. */
function createIntent(env, { reference, phone = PHONE, course = COURSE_A, plan = "half" } = {}) {
  const amountPaid = plan === "half"
    ? Math.round(course.fee / 2)
    : plan === "deposit"
      ? Math.min(10000, course.fee)
      : course.fee;

  env.DB.prepare(`
    INSERT INTO payments
      (reference, name, phone, email, course, course_slug, total_fee,
       amount_paid, balance_due, plan, status)
    VALUES (?, 'Ada Lovelace', ?, 'ada@example.com', ?, ?, ?, ?, ?, ?, 'pending')
  `).bind(
    reference,
    phone,
    course.title,
    course.slug,
    course.fee,
    amountPaid,
    Math.max(0, course.fee - amountPaid),
    plan,
  ).run();

  return { reference, amountPaid };
}

function payRequest(body) {
  return new Request("https://ict.ocatech.workers.dev/api/pay/init", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://ict.ocatech.workers.dev" },
    body: JSON.stringify(body),
  });
}

function baseBody(overrides = {}) {
  return {
    name: "Ada Lovelace",
    phone: PHONE,
    email: "ada@example.com",
    course: COURSE_B.slug,
    plan: "full",
    sourcePage: "/apply/",
    ...overrides,
  };
}

/* ------------------------------------------------------------------ */
/* 1. Fulfilment on a database built from db/schema.sql                */
/* ------------------------------------------------------------------ */

test("fulfilment creates the student, one charge and one credit on a fresh schema", async () => {
  const env = freshEnv();
  const { reference, amountPaid } = createIntent(env, { reference: "OCA-TEST-001" });

  const result = await fulfilPayment(env, {
    reference,
    channel: "card",
    paidAt: new Date().toISOString(),
    amountKobo: amountPaid * 100,
    currency: "NGN",
  });

  assert.equal(result.ok, true, result.reason || "fulfilment should succeed");
  assert.equal(result.reason, undefined);

  const student = await env.DB.prepare("SELECT * FROM students WHERE phone = ?").bind(PHONE).first();
  assert.ok(student, "a student row should exist");
  assert.equal(student.password_hash, "", "a new desk student has no password until they create an account");
  assert.equal("course_slug" in student, false, "the student row no longer carries a course");

  const enrolment = await env.DB.prepare(
    "SELECT course_slug, course_title, total_fee_kobo FROM enrolments WHERE student_id = ?",
  ).bind(student.student_id).first();
  assert.equal(enrolment.course_slug, COURSE_A.slug);
  assert.equal(enrolment.total_fee_kobo, COURSE_A.fee * 100);

  const ledger = await env.DB.prepare(
    "SELECT kind, reference, enrolment_id, amount_kobo FROM ledger_entries WHERE student_id = ? ORDER BY id",
  ).bind(student.student_id).all();

  assert.equal(ledger.results.length, 2, "one charge and one payment");
  assert.deepEqual(
    ledger.results.map((row) => row.kind),
    ["charge", "payment"],
  );
  assert.equal(ledger.results[0].amount_kobo, COURSE_A.fee * 100);
  assert.equal(result.enrolmentId, "OCA-2026-001-CER");
  assert.equal(ledger.results[0].reference, `enrol:${result.enrolmentId}`);
  assert.equal(ledger.results[0].enrolment_id, result.enrolmentId);
  assert.equal(ledger.results[1].reference, reference);
  assert.equal(ledger.results[1].amount_kobo, amountPaid * 100);

  const balance = await recomputeEnrolmentBalance(env.DB, result.enrolmentId);
  assert.equal(balance.settledKobo, amountPaid * 100);
  assert.equal(balance.balanceKobo, (COURSE_A.fee - amountPaid) * 100);
  assert.equal(result.balanceDue, COURSE_A.fee - amountPaid);
});

test("a replayed webhook credits the student exactly once", async () => {
  const env = freshEnv();
  const { reference, amountPaid } = createIntent(env, { reference: "OCA-TEST-002" });

  const first = await fulfilPayment(env, {
    reference,
    amountKobo: amountPaid * 100,
    currency: "NGN",
  });
  const second = await fulfilPayment(env, {
    reference,
    amountKobo: amountPaid * 100,
    currency: "NGN",
  });

  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.equal(second.alreadyApplied, true);

  const payments = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM ledger_entries WHERE kind = 'payment'",
  ).first();
  assert.equal(payments.total, 1, "the reference is unique, so it credits once");

  const credit = await env.DB.prepare(
    "SELECT COALESCE(SUM(amount_kobo), 0) AS paid FROM ledger_entries WHERE kind = 'payment'",
  ).first();
  assert.equal(credit.paid, amountPaid * 100, "a replay must not inflate the amount paid");
});

test("an amount that does not match the intent writes nothing", async () => {
  const env = freshEnv();
  const { reference, amountPaid } = createIntent(env, { reference: "OCA-TEST-003" });

  const result = await fulfilPayment(env, {
    reference,
    amountKobo: (amountPaid - 1000) * 100,
    currency: "NGN",
  });

  assert.equal(result.ok, false);
  assert.equal(result.reason, "amount-mismatch");

  const ledger = await env.DB.prepare("SELECT COUNT(*) AS total FROM ledger_entries").first();
  assert.equal(ledger.total, 0, "no ledger rows on a mismatch");

  const student = await env.DB.prepare("SELECT COUNT(*) AS total FROM students").first();
  assert.equal(student.total, 0, "no account on a mismatch");
});

/* ------------------------------------------------------------------ */
/* 2. The second-course guard in pay/init                              */
/* ------------------------------------------------------------------ */

async function enrolStudent(env, { course = COURSE_A } = {}) {
  const studentId = "OCA-2026-001";
  const enrolmentId = `${studentId}-CER`;
  await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO students (student_id, name, phone, email, status)
      VALUES (?, 'Ada Lovelace', ?, 'ada@example.com', 'active')
    `).bind(studentId, PHONE),
    env.DB.prepare(`
      INSERT INTO enrolments
        (enrolment_id, student_id, course_slug, course_title, total_fee_kobo)
      VALUES (?, ?, ?, ?, ?)
    `).bind(enrolmentId, studentId, course.slug, course.title, course.fee * 100),
    env.DB.prepare(`
      INSERT INTO ledger_entries (student_id, enrolment_id, kind, reference, amount_kobo)
      VALUES (?, ?, 'charge', ?, ?)
    `).bind(studentId, enrolmentId, `enrol:${enrolmentId}`, course.fee * 100),
  ]);
}

test("a second course opens a payment once enrolments exist", async () => {
  const env = freshEnv();
  await enrolStudent(env, { course: COURSE_A });
  env.PAYSTACK_SECRET_KEY = "sk_test_example";

  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    JSON.stringify({ status: true, data: { authorization_url: "https://checkout.paystack.com/second" } }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );

  try {
    const response = await initPayment({
      request: payRequest(baseBody({ course: COURSE_B.slug })),
      env,
    });

    assert.equal(response.status, 200, "the Phase 0 stopgap is gone");
    const body = await response.json();
    assert.equal(body.ok, true);

    const intent = await env.DB.prepare(
      "SELECT course_slug, total_fee, amount_paid, status FROM payments",
    ).first();
    assert.equal(intent.course_slug, COURSE_B.slug);
    assert.equal(intent.total_fee, COURSE_B.fee);
    assert.equal(intent.status, "pending");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("the guard does not block a first-time buyer", async () => {
  const env = freshEnv();
  env.PAYSTACK_SECRET_KEY = "sk_test_example";

  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    JSON.stringify({ status: true, data: { authorization_url: "https://checkout.paystack.com/test" } }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );

  try {
    const response = await initPayment({ request: payRequest(baseBody()), env });
    assert.equal(response.status, 200);

    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.authorization_url, "https://checkout.paystack.com/test");

    const payments = await env.DB.prepare(
      "SELECT course_slug, amount_paid, status FROM payments",
    ).first();
    assert.equal(payments.course_slug, COURSE_B.slug);
    assert.equal(payments.amount_paid, COURSE_B.fee);
    assert.equal(payments.status, "pending");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("the same course again is not treated as a second course", async () => {
  const env = freshEnv();
  await enrolStudent(env, { course: COURSE_A });
  env.PAYSTACK_SECRET_KEY = "sk_test_example";

  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    JSON.stringify({ status: true, data: { authorization_url: "https://checkout.paystack.com/test" } }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );

  try {
    const response = await initPayment({
      request: payRequest(baseBody({ course: COURSE_A.slug })),
      env,
    });
    assert.equal(response.status, 200, "an outstanding balance on the same course is still payable");
  } finally {
    globalThis.fetch = realFetch;
  }
});

/* ------------------------------------------------------------------ */
/* 3. One schema file                                                  */
/* ------------------------------------------------------------------ */

test("db/ has exactly one schema file, so the dropped pin_hash column cannot creep back", () => {
  const schemaFiles = fs.readdirSync(path.join(root, "db")).filter((name) => name.endsWith("-schema.sql"));
  assert.deepEqual(
    schemaFiles,
    [],
    "db/schema.sql is the only runnable schema; db/migrations/ holds the changes",
  );
  assert.ok(!/pin_hash/i.test(schemaSql), "db/schema.sql must not declare pin_hash");
});

/* ------------------------------------------------------------------ */
/* 4. One student, two courses (completed former implementation plan, Phase 1) */
/* ------------------------------------------------------------------ */

const COURSE_WEB = {
  slug: "web-development",
  title: "Web Development",
  fee: 250000,
};

const migrationSql = fs.readFileSync(
  path.join(root, "db", "migrations", "008-enrolments.sql"),
  "utf8",
);

/** Rewind a schema.sql database to the pre-008 shape so the real migration can run. */
function preMigrationEnv() {
  const env = freshEnv();
  env.DB.exec("DROP INDEX IF EXISTS idx_ledger_enrolment");
  env.DB.exec("DROP TABLE enrolments");
  env.DB.exec("ALTER TABLE ledger_entries DROP COLUMN enrolment_id");
  env.DB.exec("ALTER TABLE payments DROP COLUMN enrolment_id");
  useLegacyStudents(env);
  return env;
}

/**
 * Put back the pre-015 student shape (course and money columns on the row) so a
 * migration test can feed old data through the real SQL.
 */
function useLegacyStudents(env) {
  env.DB.exec(`
    CREATE TABLE students_legacy (
      student_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT NOT NULL UNIQUE,
      email TEXT,
      course_slug TEXT NOT NULL,
      course_title TEXT NOT NULL,
      password_hash TEXT NOT NULL DEFAULT '',
      email_verified_at TEXT,
      email_verified_by TEXT,
      total_fee INTEGER NOT NULL,
      amount_paid INTEGER NOT NULL DEFAULT 0,
      balance_due INTEGER NOT NULL DEFAULT 0,
      batch_schedule TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
      notes TEXT
    );
    DROP TABLE students;
    ALTER TABLE students_legacy RENAME TO students;
    CREATE UNIQUE INDEX idx_students_email
      ON students(lower(trim(email)))
      WHERE email IS NOT NULL AND trim(email) != '';
  `);
}

test("a second course becomes a second enrolment with its own fee and charge", async () => {
  const env = freshEnv();

  const firstIntent = createIntent(env, { reference: "OCA-TWO-1", course: COURSE_A });
  const first = await fulfilPayment(env, {
    reference: "OCA-TWO-1",
    amountKobo: firstIntent.amountPaid * 100,
    currency: "NGN",
  });
  assert.equal(first.ok, true);

  const secondIntent = createIntent(env, { reference: "OCA-TWO-2", course: COURSE_B });
  const second = await fulfilPayment(env, {
    reference: "OCA-TWO-2",
    amountKobo: secondIntent.amountPaid * 100,
    currency: "NGN",
  });
  assert.equal(second.ok, true);

  assert.equal(first.studentId, second.studentId, "one person is one student row");
  assert.notEqual(first.enrolmentId, second.enrolmentId, "each course is its own enrolment");

  const students = await env.DB.prepare("SELECT COUNT(*) AS total FROM students").first();
  assert.equal(students.total, 1, "a second course must not create a second account");

  const enrolments = await env.DB.prepare(
    "SELECT enrolment_id, course_slug, total_fee_kobo, status FROM enrolments ORDER BY course_slug",
  ).all();
  assert.equal(enrolments.results.length, 2);
  assert.deepEqual(
    enrolments.results.map((row) => row.course_slug),
    [COURSE_A.slug, COURSE_B.slug].sort(),
  );
  assert.equal(
    enrolments.results.find((row) => row.course_slug === COURSE_A.slug).total_fee_kobo,
    COURSE_A.fee * 100,
  );
  assert.equal(
    enrolments.results.find((row) => row.course_slug === COURSE_B.slug).total_fee_kobo,
    COURSE_B.fee * 100,
  );

  const charges = await env.DB.prepare(
    "SELECT reference, enrolment_id, amount_kobo FROM ledger_entries WHERE kind = 'charge' ORDER BY id",
  ).all();
  assert.equal(charges.results.length, 2, "both courses are charged");
  assert.equal(charges.results[0].reference, `enrol:${first.enrolmentId}`);
  assert.equal(charges.results[1].reference, `enrol:${second.enrolmentId}`);
  assert.equal(charges.results[0].amount_kobo, COURSE_A.fee * 100);
  assert.equal(charges.results[1].amount_kobo, COURSE_B.fee * 100);

  const credits = await env.DB.prepare(
    "SELECT enrolment_id, amount_kobo FROM ledger_entries WHERE kind = 'payment' ORDER BY id",
  ).all();
  assert.equal(credits.results[0].enrolment_id, first.enrolmentId);
  assert.equal(credits.results[1].enrolment_id, second.enrolmentId);

  const intents = await env.DB.prepare(
    "SELECT enrolment_id FROM payments ORDER BY reference",
  ).all();
  assert.deepEqual(
    intents.results.map((row) => row.enrolment_id),
    [first.enrolmentId, second.enrolmentId],
    "each payment is recorded against the course it paid for",
  );

  const student = await env.DB.prepare(
    "SELECT student_id FROM students WHERE phone = ?",
  ).bind(PHONE).first();
  const totals = await recomputeStudentBalance(env.DB, student.student_id);
  const expectedPaid = Math.round(COURSE_A.fee / 2) + Math.round(COURSE_B.fee / 2);
  assert.equal(totals.settledKobo, expectedPaid * 100);
  assert.equal(totals.balanceKobo, (COURSE_A.fee + COURSE_B.fee - expectedPaid) * 100);

  // Each course carries its own balance, independent of the other.
  const balanceA = await recomputeEnrolmentBalance(env.DB, first.enrolmentId);
  assert.equal(balanceA.chargedKobo, COURSE_A.fee * 100);
  assert.equal(balanceA.settledKobo, Math.round(COURSE_A.fee / 2) * 100);
  assert.equal(balanceA.balanceKobo, (COURSE_A.fee - Math.round(COURSE_A.fee / 2)) * 100);

  const balanceB = await recomputeEnrolmentBalance(env.DB, second.enrolmentId);
  assert.equal(balanceB.chargedKobo, COURSE_B.fee * 100);
  assert.equal(balanceB.balanceKobo, (COURSE_B.fee - Math.round(COURSE_B.fee / 2)) * 100);
});

test("buying the same course twice adds a payment but not a second charge", async () => {
  const env = freshEnv();

  const firstIntent = createIntent(env, { reference: "OCA-DUP-1", course: COURSE_A });
  await fulfilPayment(env, {
    reference: "OCA-DUP-1",
    amountKobo: firstIntent.amountPaid * 100,
    currency: "NGN",
  });

  const againIntent = createIntent(env, { reference: "OCA-DUP-2", course: COURSE_A });
  const again = await fulfilPayment(env, {
    reference: "OCA-DUP-2",
    amountKobo: againIntent.amountPaid * 100,
    currency: "NGN",
  });
  assert.equal(again.ok, true);

  const enrolments = await env.DB.prepare("SELECT COUNT(*) AS total FROM enrolments").first();
  assert.equal(enrolments.total, 1, "the course is not enrolled twice");

  const charges = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM ledger_entries WHERE kind = 'charge'",
  ).first();
  assert.equal(charges.total, 1, "the fee is charged once per course");

  const payments = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM ledger_entries WHERE kind = 'payment'",
  ).first();
  assert.equal(payments.total, 2, "both payments are real money and are kept");

  const settled = await recomputeEnrolmentBalance(env.DB, again.enrolmentId);
  assert.equal(settled.balanceKobo, 0, "two halves settle a 50% + 50% plan");
});

/* ------------------------------------------------------------------ */
/* 5. The 008 migration itself                                         */
/* ------------------------------------------------------------------ */

test("008 backfills one enrolment per student and rewrites the old charge reference", async () => {
  const env = preMigrationEnv();

  env.DB.prepare(`
    INSERT INTO students
      (student_id, name, phone, email, course_slug, course_title, total_fee,
       amount_paid, balance_due, status)
    VALUES ('OCA-2026-001', 'Ada Lovelace', ?, 'ada@example.com', 'web-development',
            'Web Development', 250000, 250000, 0, 'active')
  `).bind(PHONE).run();

  // The rows a database migrated from the old code actually holds.
  env.DB.prepare(
    "INSERT INTO ledger_entries (student_id, kind, reference, amount_kobo, note) VALUES ('OCA-2026-001', 'charge', 'enrol:OCA-2026-001', 25000000, 'Course fee')",
  ).run();
  env.DB.prepare(
    "INSERT INTO ledger_entries (student_id, kind, reference, amount_kobo, note) VALUES ('OCA-2026-001', 'payment', 'OCA-FIRST', 25000000, 'half payment')",
  ).run();

  env.DB.exec(migrationSql);

  const enrolment = await env.DB.prepare("SELECT * FROM enrolments").first();
  assert.ok(enrolment, "the student now has an enrolment");
  assert.equal(enrolment.enrolment_id, "OCA-2026-001-WEB");
  assert.equal(enrolment.course_slug, COURSE_WEB.slug);
  assert.equal(enrolment.total_fee_kobo, COURSE_WEB.fee * 100);
  assert.equal(enrolment.status, "active");

  const rows = await env.DB.prepare(
    "SELECT kind, reference, enrolment_id FROM ledger_entries ORDER BY id",
  ).all();
  assert.equal(rows.results[0].reference, "enrol:OCA-2026-001-WEB", "the charge follows the enrolment");
  assert.equal(rows.results[0].enrolment_id, "OCA-2026-001-WEB");
  assert.equal(rows.results[1].enrolment_id, "OCA-2026-001-WEB");

  // The rewrite is what stops an existing student being charged twice on their
  // next payment: the charge writer would otherwise insert a second 'enrol:' row.
  const intent = createIntent(env, { reference: "OCA-AFTER-MIGRATION", course: COURSE_WEB });
  const result = await fulfilPayment(env, {
    reference: "OCA-AFTER-MIGRATION",
    amountKobo: intent.amountPaid * 100,
    currency: "NGN",
  });

  assert.equal(result.ok, true);
  assert.equal(result.enrolmentId, "OCA-2026-001-WEB");

  const charges = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM ledger_entries WHERE kind = 'charge'",
  ).first();
  assert.equal(charges.total, 1, "the migrated charge is not duplicated");

  const student = await env.DB.prepare(
    "SELECT amount_paid, balance_due FROM students WHERE student_id = 'OCA-2026-001'",
  ).first();
  assert.equal(student.balance_due, 0);
});

/* ------------------------------------------------------------------ */
/* 6. The desk path writes the same shape as the online path          */
/* ------------------------------------------------------------------ */

test("a walk-in enrolment creates an enrolment and charges it, not the student", async () => {
  const env = freshEnv();
  const token = await createAdminSession(env.DB);

  const request = new Request(
    "https://ict.ocatech.workers.dev/api/portal/admin?action=new-student",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `${ADMIN_COOKIE_NAME}=${token}`,
      },
      body: JSON.stringify({
        name: "Walk In",
        phone: PHONE,
        email: "walkin@example.com",
        course_slug: COURSE_A.slug,
        total_fee: COURSE_A.fee,
        amount_paid: 15000,
        channel: "cash_at_center",
      }),
    },
  );

  const response = await adminAction({ request, env });
  const text = await response.text();
  assert.equal(response.status, 200, text);
  assert.equal(JSON.parse(text).ok, true);

  const enrolment = await env.DB.prepare("SELECT * FROM enrolments").first();
  assert.ok(enrolment, "a walk-in gets an enrolment");
  assert.equal(enrolment.enrolment_id, "OCA-2026-001-CER");
  assert.equal(enrolment.total_fee_kobo, COURSE_A.fee * 100);

  const ledger = await env.DB.prepare(
    "SELECT kind, reference, enrolment_id FROM ledger_entries ORDER BY id",
  ).all();
  assert.equal(ledger.results.length, 2);
  assert.equal(ledger.results[0].reference, "enrol:OCA-2026-001-CER");
  assert.equal(ledger.results[0].enrolment_id, "OCA-2026-001-CER");
  assert.equal(ledger.results[1].enrolment_id, "OCA-2026-001-CER");

  const receipt = await env.DB.prepare(
    "SELECT enrolment_id, student_id FROM payments",
  ).first();
  assert.equal(receipt.enrolment_id, "OCA-2026-001-CER");

  const walkinBalance = await recomputeEnrolmentBalance(env.DB, "OCA-2026-001-CER");
  assert.equal(walkinBalance.balanceKobo, (COURSE_A.fee - 15000) * 100);
});

/* ------------------------------------------------------------------ */
/* 7. The 015 migration makes `students` identity only                 */
/* ------------------------------------------------------------------ */

const identityMigrationSql = fs.readFileSync(
  path.join(root, "db", "migrations", "015-students-identity.sql"),
  "utf8",
);

async function columnsOf(env, table) {
  const rows = await env.DB.prepare(`PRAGMA table_info(${table})`).all();
  return (rows.results || []).map((row) => row.name);
}

test("015 drops the course and money columns and keeps the person", async () => {
  const env = freshEnv();
  useLegacyStudents(env);

  env.DB.prepare(`
    INSERT INTO students
      (student_id, name, phone, email, course_slug, course_title, total_fee,
       amount_paid, balance_due, batch_schedule, status, notes)
    VALUES ('OCA-2026-001', 'Ada Lovelace', ?, 'ada@example.com', ?, ?,
            30000, 15000, 15000, 'Morning (10AM–12PM)', 'active', 'Scholarship case')
  `).bind(PHONE, COURSE_A.slug, COURSE_A.title).run();
  env.DB.prepare(`
    INSERT INTO enrolments
      (enrolment_id, student_id, course_slug, course_title, batch_schedule, total_fee_kobo)
    VALUES ('OCA-2026-001-CER', 'OCA-2026-001', ?, ?, 'Morning (10AM–12PM)', ?)
  `).bind(COURSE_A.slug, COURSE_A.title, COURSE_A.fee * 100).run();
  env.DB.prepare(`
    INSERT INTO ledger_entries (student_id, enrolment_id, kind, reference, amount_kobo)
    VALUES ('OCA-2026-001', 'OCA-2026-001-CER', 'charge', 'enrol:OCA-2026-001-CER', ?)
  `).bind(COURSE_A.fee * 100).run();

  env.DB.exec(identityMigrationSql);

  const columns = await columnsOf(env, "students");
  for (const gone of [
    "course_slug", "course_title", "total_fee", "amount_paid",
    "balance_due", "batch_schedule",
  ]) {
    assert.equal(columns.includes(gone), false, `${gone} should be gone from students`);
  }
  assert.ok(columns.includes("name"));
  assert.ok(columns.includes("status"));

  const student = await env.DB.prepare("SELECT * FROM students WHERE phone = ?").bind(PHONE).first();
  assert.equal(student.name, "Ada Lovelace");
  assert.equal(student.email, "ada@example.com");
  assert.equal(student.notes, "Scholarship case");
  assert.equal(student.status, "active");

  const enrolment = await env.DB.prepare("SELECT * FROM enrolments").first();
  assert.equal(enrolment.course_slug, COURSE_A.slug);
  assert.equal(enrolment.batch_schedule, "Morning (10AM–12PM)");
  assert.equal(enrolment.total_fee_kobo, COURSE_A.fee * 100);

  const totals = await recomputeStudentBalance(env.DB, "OCA-2026-001");
  assert.equal(totals.chargedKobo, COURSE_A.fee * 100, "the fee charge survives the rebuild");
  assert.equal(totals.settledKobo, 0);
});

test("015 catches a student who slipped through without an enrolment", async () => {
  const env = freshEnv();
  useLegacyStudents(env);

  env.DB.prepare(`
    INSERT INTO students
      (student_id, name, phone, email, course_slug, course_title, total_fee,
       amount_paid, balance_due, batch_schedule, status)
    VALUES ('OCA-2026-001', 'Ada Lovelace', ?, 'ada@example.com', ?, ?,
            30000, 0, 30000, 'Evening (4PM–6PM)', 'active')
  `).bind(PHONE, COURSE_A.slug, COURSE_A.title).run();

  env.DB.exec(identityMigrationSql);

  const enrolment = await env.DB.prepare("SELECT * FROM enrolments").first();
  assert.ok(enrolment, "the safety net creates the missing enrolment");
  assert.equal(enrolment.enrolment_id, "OCA-2026-001-CER");
  assert.equal(enrolment.course_slug, COURSE_A.slug);
  assert.equal(enrolment.batch_schedule, "Evening (4PM–6PM)");

  const charges = await env.DB.prepare(
    "SELECT reference, amount_kobo FROM ledger_entries WHERE kind = 'charge'",
  ).all();
  assert.equal(charges.results.length, 1, "the backfilled enrolment is charged once");
  assert.equal(charges.results[0].reference, "enrol:OCA-2026-001-CER");
  assert.equal(charges.results[0].amount_kobo, COURSE_A.fee * 100);

  const totals = await recomputeStudentBalance(env.DB, "OCA-2026-001");
  assert.equal(totals.balanceKobo, COURSE_A.fee * 100);
});
