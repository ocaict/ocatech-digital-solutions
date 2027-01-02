import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import {
  verifyWebhookSignature,
  fulfilPayment,
  recomputeEnrolmentBalance,
  recordPaymentAlert,
  sendDailyPaymentDigest,
} from "../functions/lib/payments.js";
import { hmacSha512Hex, generateNumericCode, createSession, COOKIE_NAME } from "../functions/lib/auth.js";
import { onRequestPost as payInitPost } from "../functions/api/pay/init.js";
import { onRequestPost as payBalancePost } from "../functions/api/portal/pay-balance.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
const driftSql = fs.readFileSync(path.join(root, "db", "migrations", "007-schema-drift.sql"), "utf8");

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  return { DB, IP_SALT: "test-salt" };
}

function insertIntent(env, {
  reference,
  phone = "08165321429",
  email = "ada@example.com",
  courseSlug = "digital-marketing",
  courseTitle = "Digital Marketing",
  totalFee = 100000,
  amountPaid = 50000,
  plan = "half",
  studentId = null,
  enrolmentId = null,
} = {}) {
  env.DB.prepare(`
    INSERT INTO payments
      (reference, name, phone, email, course, course_slug, total_fee,
       amount_paid, balance_due, plan, status, student_id, enrolment_id)
    VALUES (?, 'Ada Lovelace', ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
  `).bind(
    reference,
    phone,
    email,
    courseTitle,
    courseSlug,
    totalFee,
    amountPaid,
    Math.max(0, totalFee - amountPaid),
    plan,
    studentId,
    enrolmentId,
  ).run();
}

const SECRET = "sk_test_example_secret";

test("webhook signature accepts the exact body and secret", async () => {
  const body = JSON.stringify({ event: "charge.success", data: { reference: "OCA-1" } });
  const signature = await hmacSha512Hex(SECRET, body);
  assert.equal(await verifyWebhookSignature(body, signature, SECRET), true);
});

test("webhook signature rejects a modified body", async () => {
  const body = JSON.stringify({ event: "charge.success", data: { reference: "OCA-1", amount: 100 } });
  const signature = await hmacSha512Hex(SECRET, body);
  const tampered = body.replace("100", "1");
  assert.equal(await verifyWebhookSignature(tampered, signature, SECRET), false);
});

test("webhook signature rejects a wrong secret, a missing signature and a missing secret", async () => {
  const body = "{}";
  const signature = await hmacSha512Hex(SECRET, body);
  assert.equal(await verifyWebhookSignature(body, signature, "sk_other"), false);
  assert.equal(await verifyWebhookSignature(body, "", SECRET), false);
  assert.equal(await verifyWebhookSignature(body, signature, ""), false);
});

test("webhook signature is case-insensitive about hex encoding", async () => {
  const body = '{"event":"charge.success"}';
  const signature = await hmacSha512Hex(SECRET, body);
  assert.equal(await verifyWebhookSignature(body, signature.toUpperCase(), SECRET), true);
});

test("generateNumericCode returns the requested number of digits", () => {
  for (const length of [4, 6]) {
    for (let i = 0; i < 20; i += 1) {
      const code = generateNumericCode(length);
      assert.match(code, new RegExp(`^\\d{${length}}$`));
    }
  }
});

test("generateNumericCode is not trivially predictable", () => {
  const codes = new Set(Array.from({ length: 50 }, () => generateNumericCode(6)));
  assert.ok(codes.size > 40, "50 draws should almost never collide");
});

test("007-schema-drift.sql runs cleanly twice on a fresh database", () => {
  const env = freshEnv();
  env.DB.exec(driftSql);
  env.DB.exec(driftSql);
  const idx = env.DB.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_students_email'").get();
  assert.ok(idx, "unique email index stays in place");
});

test("duplicate webhook fulfils once and leaves a single ledger credit", async () => {
  const env = freshEnv();
  insertIntent(env, { reference: "OCA-DUP-1" });

  const first = await fulfilPayment(env, {
    reference: "OCA-DUP-1",
    channel: "card",
    paidAt: new Date().toISOString(),
    amountKobo: 50000 * 100,
    currency: "NGN",
  });
  const second = await fulfilPayment(env, {
    reference: "OCA-DUP-1",
    channel: "card",
    paidAt: new Date().toISOString(),
    amountKobo: 50000 * 100,
    currency: "NGN",
  });

  assert.equal(first.ok, true);
  assert.equal(first.alreadyApplied, false);
  assert.equal(second.ok, true);
  assert.equal(second.alreadyApplied, true);

  const credits = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM ledger_entries WHERE reference = 'OCA-DUP-1'",
  ).first();
  assert.equal(credits.total, 1);
});

test("unknown reference returns unknown-reference and writes nothing", async () => {
  const env = freshEnv();
  const result = await fulfilPayment(env, {
    reference: "OCA-UNKNOWN",
    channel: "card",
    paidAt: new Date().toISOString(),
    amountKobo: 50000 * 100,
    currency: "NGN",
  });

  assert.equal(result.ok, false);
  assert.equal(result.reason, "unknown-reference");

  const rows = await env.DB.prepare("SELECT COUNT(*) AS total FROM ledger_entries").first();
  assert.equal(rows.total, 0);
});

test("amount mismatch (under and over) and currency mismatch write nothing", async () => {
  const env = freshEnv();
  insertIntent(env, { reference: "OCA-MISMATCH", amountPaid: 50000 });

  const under = await fulfilPayment(env, {
    reference: "OCA-MISMATCH",
    channel: "card",
    paidAt: new Date().toISOString(),
    amountKobo: 49900 * 100,
    currency: "NGN",
  });
  assert.equal(under.ok, false);
  assert.equal(under.reason, "amount-mismatch");

  const over = await fulfilPayment(env, {
    reference: "OCA-MISMATCH",
    channel: "card",
    paidAt: new Date().toISOString(),
    amountKobo: 50500 * 100,
    currency: "NGN",
  });
  assert.equal(over.ok, false);
  assert.equal(over.reason, "amount-mismatch");

  const fx = await fulfilPayment(env, {
    reference: "OCA-MISMATCH",
    channel: "card",
    paidAt: new Date().toISOString(),
    amountKobo: 50000 * 100,
    currency: "USD",
  });
  assert.equal(fx.ok, false);
  assert.equal(fx.reason, "currency-mismatch");

  const ledgerCount = await env.DB.prepare("SELECT COUNT(*) AS total FROM ledger_entries").first();
  const studentCount = await env.DB.prepare("SELECT COUNT(*) AS total FROM students").first();
  const paymentRow = await env.DB.prepare("SELECT status FROM payments WHERE reference = 'OCA-MISMATCH'").first();
  assert.equal(ledgerCount.total, 0);
  assert.equal(studentCount.total, 0);
  assert.equal(paymentRow.status, "pending");
});

test("mid-batch failure leaves no partial charge or credit rows", async () => {
  const env = freshEnv();
  insertIntent(env, { reference: "OCA-BATCH-FAIL", amountPaid: 50000 });

  // Inject a failure on the 2nd statement inside batch() after the charge statement runs.
  const realBatch = env.DB.batch.bind(env.DB);
  env.DB.batch = async (statements) => {
    env.DB.raw.exec("BEGIN");
    try {
      const first = statements[0];
      env.DB.raw.prepare(first.sql).run(...(first.params || []));
      throw new Error("simulated D1 batch failure");
    } catch (err) {
      env.DB.raw.exec("ROLLBACK");
      throw err;
    }
  };

  await assert.rejects(
    () => fulfilPayment(env, {
      reference: "OCA-BATCH-FAIL",
      channel: "card",
      paidAt: new Date().toISOString(),
      amountKobo: 50000 * 100,
      currency: "NGN",
    }),
    /simulated D1 batch failure/,
  );

  env.DB.batch = realBatch;
  const ledgerRows = await env.DB.prepare("SELECT COUNT(*) AS total FROM ledger_entries").first();
  const paymentRow = await env.DB.prepare("SELECT status FROM payments WHERE reference = 'OCA-BATCH-FAIL'").first();
  assert.equal(ledgerRows.total, 0, "charge must roll back with the batch");
  assert.equal(paymentRow.status, "pending", "payment status must stay pending");
});

test("stale balance_clearance intent is rejected when a desk payment clears the balance first", async () => {
  const env = freshEnv();
  insertIntent(env, { reference: "OCA-FIRST-HALF", amountPaid: 50000, plan: "half" });
  const initial = await fulfilPayment(env, {
    reference: "OCA-FIRST-HALF",
    channel: "card",
    paidAt: new Date().toISOString(),
    amountKobo: 50000 * 100,
    currency: "NGN",
  });
  assert.equal(initial.ok, true);

  // Student opens Paystack balance checkout for the remaining ₦50,000.
  insertIntent(env, {
    reference: "OCA-BAL-STALE",
    amountPaid: 50000,
    plan: "balance_clearance",
    studentId: initial.studentId,
    enrolmentId: initial.enrolmentId,
  });

  // Before Paystack returns, a desk cashier records a ₦50,000 cash payment on the ledger.
  await env.DB.prepare(`
    INSERT INTO ledger_entries (student_id, enrolment_id, kind, reference, amount_kobo, note)
    VALUES (?, ?, 'payment', 'OCA-DESK-CLEAR', ?, 'Desk cash')
  `).bind(initial.studentId, initial.enrolmentId, 50000 * 100).run();

  // Now the stale Paystack balance callback arrives and must fail closed.
  const stale = await fulfilPayment(env, {
    reference: "OCA-BAL-STALE",
    channel: "card",
    paidAt: new Date().toISOString(),
    amountKobo: 50000 * 100,
    currency: "NGN",
  });

  assert.equal(stale.ok, false);
  assert.equal(stale.reason, "amount-mismatch");
  assert.equal(stale.outstandingKobo, 0);

  const staleCredit = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM ledger_entries WHERE reference = 'OCA-BAL-STALE'",
  ).first();
  const staleRow = await env.DB.prepare(
    "SELECT status FROM payments WHERE reference = 'OCA-BAL-STALE'",
  ).first();
  assert.equal(staleCredit.total, 0);
  assert.equal(staleRow.status, "pending");
});

test("balance_due equals charge minus payments minus waivers plus refunds", async () => {
  const env = freshEnv();
  insertIntent(env, { reference: "OCA-BAL-MATH", totalFee: 100000, amountPaid: 50000, plan: "half" });
  const res = await fulfilPayment(env, {
    reference: "OCA-BAL-MATH",
    channel: "card",
    paidAt: new Date().toISOString(),
    amountKobo: 50000 * 100,
    currency: "NGN",
  });
  assert.equal(res.balanceDue, 50000);

  await env.DB.prepare(`
    INSERT INTO ledger_entries (student_id, enrolment_id, kind, reference, amount_kobo, note)
    VALUES (?, ?, 'waiver', 'OCA-WAIVE-1', ?, 'Scholarship')
  `).bind(res.studentId, res.enrolmentId, 15000 * 100).run();

  await env.DB.prepare(`
    INSERT INTO ledger_entries (student_id, enrolment_id, kind, reference, amount_kobo, note)
    VALUES (?, ?, 'refund', 'OCA-REFUND-1', ?, 'Partial refund')
  `).bind(res.studentId, res.enrolmentId, 10000 * 100).run();

  const after = await recomputeEnrolmentBalance(env.DB, res.enrolmentId);
  assert.equal(after.chargedKobo, 100000 * 100);
  assert.equal(after.paidKobo, 50000 * 100);
  assert.equal(after.waivedKobo, 15000 * 100);
  assert.equal(after.refundedKobo, 10000 * 100);
  assert.equal(after.balanceKobo, (100000 - 50000 - 15000 + 10000) * 100);
});

test("pay/init rejects missing or invalid email with 400 and writes nothing", async () => {
  const env = freshEnv();
  env.PAYSTACK_SECRET_KEY = "sk_test_dummy";

  for (const badEmail of [undefined, "", "not-an-email"]) {
    const res = await payInitPost({
      request: new Request("https://ict.ocatech.workers.dev/api/pay/init", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://ict.ocatech.workers.dev" },
        body: JSON.stringify({
          name: "Chinedu Okafor",
          phone: "08165321429",
          email: badEmail,
          course: "digital-marketing",
          plan: "half",
        }),
      }),
      env,
    });
    assert.equal(res.status, 400);
  }

  const leadsCount = await env.DB.prepare("SELECT COUNT(*) AS total FROM leads").first();
  const payCount = await env.DB.prepare("SELECT COUNT(*) AS total FROM payments").first();
  assert.equal(leadsCount.total, 0);
  assert.equal(payCount.total, 0);
});

test("a student without a phone can start a balance payment", async () => {
  const env = freshEnv();
  env.PAYSTACK_SECRET_KEY = "sk_test_dummy";
  await env.DB.prepare(`
    INSERT INTO students (student_id, name, phone, email, status)
    VALUES ('OCA-NOPHONE', 'No Phone Learner', NULL, 'no-phone@example.com', 'active')
  `).run();
  await env.DB.prepare(`
    INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status)
    VALUES ('OCA-NOPHONE-DIG', 'OCA-NOPHONE', 'digital-marketing', 'Digital Marketing', 10000000, 'active')
  `).run();
  await env.DB.prepare(`
    INSERT INTO ledger_entries (student_id, enrolment_id, kind, reference, amount_kobo, note)
    VALUES ('OCA-NOPHONE', 'OCA-NOPHONE-DIG', 'charge', 'enrol:OCA-NOPHONE-DIG', 10000000, 'Course fee'),
           ('OCA-NOPHONE', 'OCA-NOPHONE-DIG', 'payment', 'OCA-NOPHONE-P1', 5000000, 'Part payment')
  `).run();

  const originalFetch = globalThis.fetch;
  let paystackBody;
  globalThis.fetch = async (_url, init) => {
    paystackBody = JSON.parse(init.body);
    return new Response(JSON.stringify({
      status: true,
      data: { authorization_url: "https://checkout.paystack.com/test", access_code: "acc", reference: "ref" },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    const token = await createSession(env.DB, "OCA-NOPHONE");
    const response = await payBalancePost({
      request: new Request("https://ict.ocatech.workers.dev/api/portal/pay-balance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://ict.ocatech.workers.dev",
          Cookie: `${COOKIE_NAME}=${token}`,
        },
        body: JSON.stringify({ enrolment_id: "OCA-NOPHONE-DIG" }),
      }),
      env,
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    const intent = await env.DB.prepare("SELECT phone FROM payments WHERE reference = ?").bind(result.reference).first();
    assert.equal(intent.phone, "");
    assert.equal(paystackBody.email, "no-phone@example.com");
    assert.equal(paystackBody.metadata.phone, "");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("pay-balance logs payments: no-email for a legacy student with no email", async () => {
  const env = freshEnv();
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    status: true,
    data: { authorization_url: "https://checkout.paystack.com/test", access_code: "acc", reference: "ref" },
  }), { status: 200, headers: { "Content-Type": "application/json" } });

  try {
    env.PAYSTACK_SECRET_KEY = "sk_test_dummy";
    await env.DB.prepare(`
      INSERT INTO students (student_id, name, phone, email, status)
      VALUES ('OCA-2026-099', 'No Email Student', '08031112222', NULL, 'active')
    `).run();
    await env.DB.prepare(`
      INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status)
      VALUES ('OCA-2026-099-DIG', 'OCA-2026-099', 'digital-marketing', 'Digital Marketing', 10000000, 'active')
    `).run();
    await env.DB.prepare(`
      INSERT INTO ledger_entries (student_id, enrolment_id, kind, reference, amount_kobo, note)
      VALUES ('OCA-2026-099', 'OCA-2026-099-DIG', 'charge', 'enrol:OCA-2026-099-DIG', 10000000, 'Course fee'),
             ('OCA-2026-099', 'OCA-2026-099-DIG', 'payment', 'OCA-P-1', 5000000, 'Half')
    `).run();

    const token = await createSession(env.DB, "OCA-2026-099");
    const balRes = await payBalancePost({
      request: new Request("https://ict.ocatech.workers.dev/api/portal/pay-balance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://ict.ocatech.workers.dev",
          Cookie: `${COOKIE_NAME}=${token}`,
        },
        body: JSON.stringify({ enrolment_id: "OCA-2026-099-DIG" }),
      }),
      env,
    });
    assert.equal(balRes.status, 200);

    const noEmailWarnings = warnings.filter((w) => w.includes("payments: no-email"));
    assert.equal(noEmailWarnings.length, 1);
  } finally {
    console.warn = origWarn;
    globalThis.fetch = origFetch;
  }
});

test("fulfilPayment emails owner and student with account setup link once, and does not re-send on replay", async () => {
  const env = freshEnv();
  env.RESEND_API_KEY = "re_test_key";
  env.NOTIFY_EMAIL = "owner@ocatech.com.ng";
  env.RESEND_FROM = "OCATECH <payments@ocatech.com.ng>";

  insertIntent(env, { reference: "OCA-EMAIL-1", email: "student@example.com", amountPaid: 50000 });

  const sent = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("api.resend.com/emails")) {
      sent.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ id: "email-id" }), { status: 200 });
    }
    throw new Error(`unexpected fetch: ${url}`);
  };

  try {
    const first = await fulfilPayment(env, {
      reference: "OCA-EMAIL-1",
      channel: "card",
      paidAt: new Date().toISOString(),
      amountKobo: 50000 * 100,
      currency: "NGN",
    });
    assert.equal(first.ok, true);
    assert.equal(sent.length, 2, "owner notice and student receipt both send");

    const ownerMail = sent.find((m) => m.to.includes("owner@ocatech.com.ng"));
    const studentMail = sent.find((m) => m.to.includes("student@example.com"));
    assert.ok(ownerMail, "owner email sent");
    assert.ok(studentMail, "student receipt email sent");
    assert.match(studentMail.text, /\/portal\/register\//);
    assert.doesNotMatch(studentMail.text, /activation code/i);
    assert.match(studentMail.text, /OCA-2026-001/);

    // Replaying the callback must not re-send either email or mint another code.
    const replay = await fulfilPayment(env, {
      reference: "OCA-EMAIL-1",
      channel: "card",
      paidAt: new Date().toISOString(),
      amountKobo: 50000 * 100,
      currency: "NGN",
    });
    assert.equal(replay.alreadyApplied, true);
    assert.equal(sent.length, 2, "replayed webhook must not re-send emails");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("payment alerts record anomalies and sendDailyPaymentDigest emails once then clears queue", async () => {
  const env = freshEnv();
  env.RESEND_API_KEY = "re_test_key";
  env.NOTIFY_EMAIL = "owner@ocatech.com.ng";

  // Trigger an amount-mismatch alert through fulfilPayment and a custom webhook alert.
  insertIntent(env, { reference: "OCA-ALERT-1", amountPaid: 50000 });
  await fulfilPayment(env, {
    reference: "OCA-ALERT-1",
    channel: "card",
    paidAt: new Date().toISOString(),
    amountKobo: 40000 * 100,
    currency: "NGN",
  });
  await recordPaymentAlert(env, {
    route: "pay/webhook",
    reason: "unexpected-error",
    reference: "OCA-ALERT-2",
    detail: { message: "simulated outage" },
  });

  const sentDigests = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("api.resend.com/emails")) {
      sentDigests.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ id: "digest-id" }), { status: 200 });
    }
    throw new Error(`unexpected fetch: ${url}`);
  };

  try {
    const firstRun = await sendDailyPaymentDigest(env);
    assert.equal(firstRun.ok, true);
    assert.equal(firstRun.sent, true);
    assert.equal(firstRun.count, 2);
    assert.equal(sentDigests.length, 1);
    assert.match(sentDigests[0].text, /OCA-ALERT-1/);
    assert.match(sentDigests[0].text, /OCA-ALERT-2/);
    assert.match(sentDigests[0].text, /amount-mismatch/);

    // A second cron run on a quiet day must not send an empty email.
    const secondRun = await sendDailyPaymentDigest(env);
    assert.equal(secondRun.ok, true);
    assert.equal(secondRun.sent, false);
    assert.equal(secondRun.count, 0);
    assert.equal(sentDigests.length, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});
