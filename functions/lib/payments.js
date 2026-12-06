// Payments: one fulfilment path shared by the Paystack webhook and the browser return page.
//
// Design rules (OWASP Third-Party Payment Gateway Integration Cheat Sheet):
//   - The server-to-server webhook is the source of truth; the browser redirect is only a hint.
//   - Every callback is signature-verified, idempotent, and amount-checked against the stored intent.
//   - Money movements are append-only ledger entries; the student balance is derived from them.
//   - A payment is credited at most once, enforced by UNIQUE(ledger_entries.reference).

import { config } from "../generated/chat-facts.mjs";
import {
  normalizePhone,
  normalizeEmail,
  isValidEmail,
  issueAuthToken,
  hmacSha512Hex,
  timingSafeEqualHex,
} from "./auth.js";

const KOBO = 100;

export async function verifyWebhookSignature(rawBody, signature, secret) {
  if (!signature || !secret) return false;
  const expected = await hmacSha512Hex(secret, rawBody);
  return timingSafeEqualHex(expected, signature);
}

/** Record a non-PII payment anomaly for the daily owner digest email. Never throws. */
export async function recordPaymentAlert(env, { route, reason, reference = null, detail = null }) {
  const db = env?.DB;
  if (!db) return false;
  try {
    const cleanDetail = detail ? JSON.stringify(detail).slice(0, 500) : null;
    await db
      .prepare("INSERT INTO payment_alerts (route, reason, reference, detail) VALUES (?, ?, ?, ?)")
      .bind(String(route || "payments").slice(0, 60), String(reason || "unknown").slice(0, 60), reference ? String(reference).slice(0, 80) : null, cleanDetail)
      .run();
    return true;
  } catch {
    return false;
  }
}

/**
 * Send one daily digest email covering all unsent payment_alerts, then mark them sent.
 * Does nothing when there are zero pending alerts.
 */
export async function sendDailyPaymentDigest(env) {
  const db = env?.DB;
  if (!db) return { ok: false, reason: "no-db", count: 0 };

  let rows = [];
  try {
    const res = await db
      .prepare("SELECT id, created_at, route, reason, reference, detail FROM payment_alerts WHERE digest_sent_at IS NULL ORDER BY id ASC LIMIT 100")
      .all();
    rows = res?.results || [];
  } catch {
    return { ok: false, reason: "table-missing", count: 0 };
  }

  if (rows.length === 0) return { ok: true, sent: false, count: 0 };
  if (!env.RESEND_API_KEY || !env.NOTIFY_EMAIL) {
    return { ok: false, reason: "email-not-configured", count: rows.length };
  }

  const lines = [
    `OCATECH Daily Payment Alert Digest (${rows.length} item${rows.length === 1 ? "" : "s"})`,
    "",
    ...rows.map((r) => `- [${r.created_at}] ${r.route} · ${r.reason}${r.reference ? ` · ref=${r.reference}` : ""}${r.detail ? ` · ${r.detail}` : ""}`),
    "",
    "Review these references in your Paystack dashboard and /portal/admin/.",
  ];

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.RESEND_FROM || "OCATECH Alerts <onboarding@resend.dev>",
        to: [env.NOTIFY_EMAIL],
        subject: `OCATECH Daily Alert Digest: ${rows.length} payment issue${rows.length === 1 ? "" : "s"} to review`,
        text: lines.join("\n"),
      }),
    });
    if (!response.ok) return { ok: false, reason: "resend-failed", count: rows.length };

    const ids = rows.map((r) => Number(r.id)).filter((id) => Number.isFinite(id));
    if (ids.length > 0) {
      const placeholders = ids.map(() => "?").join(", ");
      await db
        .prepare(`UPDATE payment_alerts SET digest_sent_at = datetime('now') WHERE id IN (${placeholders})`)
        .bind(...ids)
        .run();
    }
    return { ok: true, sent: true, count: rows.length };
  } catch (error) {
    console.error("payments: daily digest send failed", { message: error?.message });
    return { ok: false, reason: "network-error", count: rows.length };
  }
}

/** Resolve the course slug from the stored payment row, tolerating legacy rows. */
function resolveCourseSlug(payment) {
  if (payment.course_slug) return payment.course_slug;
  const match = Object.entries(config.courseCatalog || {})
    .find(([, course]) => course.title === payment.course);
  return match ? match[0] : "";
}

/**
 * Student IDs come from a counter row, not COUNT(*)+1.
 * Two simultaneous enrolments can never produce the same ID.
 */
export async function nextStudentId(db) {
  const row = await db
    .prepare(
      `INSERT INTO counters (name, value) VALUES ('student_id', 1)
       ON CONFLICT(name) DO UPDATE SET value = value + 1
       RETURNING value`,
    )
    .first();
  const value = Number(row?.value);
  if (!Number.isFinite(value) || value < 1) {
    throw new Error("student id counter unavailable");
  }
  return `OCA-2026-${String(value).padStart(3, "0")}`;
}

export async function recordLedgerEntry(db, { studentId, enrolmentId = null, kind, reference, amountKobo, note = null }) {
  const result = await db
    .prepare(
      `INSERT OR IGNORE INTO ledger_entries
         (student_id, enrolment_id, kind, reference, amount_kobo, note)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(studentId, enrolmentId, kind, reference, Math.round(amountKobo), note)
    .run();
  return result?.meta?.changes === 1;
}

/** Recalculate a student's balance from the ledger and cache it on the student row. */
export async function recomputeStudentBalance(db, studentId) {
  const row = await db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN kind = 'charge' THEN amount_kobo ELSE 0 END), 0) AS charged,
         COALESCE(SUM(CASE WHEN kind = 'payment' THEN amount_kobo ELSE 0 END), 0) AS paid,
         COALESCE(SUM(CASE WHEN kind = 'waiver' THEN amount_kobo ELSE 0 END), 0) AS waived,
         COALESCE(SUM(CASE WHEN kind = 'refund' THEN amount_kobo ELSE 0 END), 0) AS refunded,
         COALESCE(SUM(CASE WHEN kind IN ('payment', 'waiver') THEN amount_kobo
                           WHEN kind = 'refund' THEN -amount_kobo ELSE 0 END), 0) AS settled
       FROM ledger_entries WHERE student_id = ?`,
    )
    .bind(studentId)
    .first();

  const charged = Number(row?.charged || 0);
  const paid = Number(row?.paid || 0);
  const waived = Number(row?.waived || 0);
  const refunded = Number(row?.refunded || 0);
  const settled = Number(row?.settled || 0);
  const balance = Math.max(0, charged - settled);

  await db
    .prepare("UPDATE students SET amount_paid = ?, balance_due = ? WHERE student_id = ?")
    .bind(Math.round(settled / KOBO), Math.round(balance / KOBO), studentId)
    .run();

  return {
    chargedKobo: charged,
    paidKobo: paid,
    waivedKobo: waived,
    refundedKobo: refunded,
    settledKobo: settled,
    balanceKobo: balance,
  };
}

/** Recalculate one enrolment's balance from the ledger. */
export async function recomputeEnrolmentBalance(db, enrolmentId) {
  const row = await db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN kind = 'charge' THEN amount_kobo ELSE 0 END), 0) AS charged,
         COALESCE(SUM(CASE WHEN kind = 'payment' THEN amount_kobo ELSE 0 END), 0) AS paid,
         COALESCE(SUM(CASE WHEN kind = 'waiver' THEN amount_kobo ELSE 0 END), 0) AS waived,
         COALESCE(SUM(CASE WHEN kind = 'refund' THEN amount_kobo ELSE 0 END), 0) AS refunded,
         COALESCE(SUM(CASE WHEN kind IN ('payment', 'waiver') THEN amount_kobo
                           WHEN kind = 'refund' THEN -amount_kobo ELSE 0 END), 0) AS settled
       FROM ledger_entries WHERE enrolment_id = ?`,
    )
    .bind(enrolmentId)
    .first();

  const charged = Number(row?.charged || 0);
  const paid = Number(row?.paid || 0);
  const waived = Number(row?.waived || 0);
  const refunded = Number(row?.refunded || 0);
  const settled = Number(row?.settled || 0);
  return {
    chargedKobo: charged,
    paidKobo: paid,
    waivedKobo: waived,
    refundedKobo: refunded,
    settledKobo: settled,
    balanceKobo: Math.max(0, charged - settled),
  };
}

/**
 * Enrolment IDs are derived, not random: OCA-2026-001-WEB.
 * The suffix matches the SQL backfill in db/migrations/008-enrolments.sql
 * (first three letters of the slug with the dashes removed).
 */
export function enrolmentIdFor(studentId, courseSlug) {
  const code = String(courseSlug || "").replace(/-/g, "").slice(0, 3).toUpperCase();
  return `${studentId}-${code || "GEN"}`;
}

/**
 * Find or create the student record for a paid intent.
 * New accounts have no credential at all: the portal is activated later, by the desk.
 */
async function ensureStudent(db, payment, courseSlug) {
  const phone = normalizePhone(payment.phone);
  if (!phone) throw new Error("payment has no usable phone number");

  const cleanEmail = isValidEmail(normalizeEmail(payment.email)) ? normalizeEmail(payment.email) : null;

  const existing = await db
    .prepare("SELECT student_id, email FROM students WHERE phone = ?")
    .bind(phone)
    .first();
  if (existing) {
    if (cleanEmail && (!existing.email || !String(existing.email).trim())) {
      await db
        .prepare("UPDATE students SET email = ? WHERE student_id = ? AND (email IS NULL OR trim(email) = '')")
        .bind(cleanEmail, existing.student_id)
        .run()
        .catch(() => {});
    }
    return existing.student_id;
  }

  const studentId = await nextStudentId(db);
  try {
    await db
      .prepare(
        `INSERT INTO students
           (student_id, name, phone, email, course_slug, course_title,
            total_fee, amount_paid, balance_due, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 'active')`,
      )
      .bind(
        studentId,
        payment.name,
        phone,
        cleanEmail,
        courseSlug || payment.course,
        payment.course,
        payment.total_fee,
        payment.total_fee,
      )
      .run();
  } catch (error) {
    // Lost a race with another callback: reuse the row that won.
    const raced = await db
      .prepare("SELECT student_id FROM students WHERE phone = ?")
      .bind(phone)
      .first();
    if (raced) return raced.student_id;
    throw error;
  }

  return studentId;
}

/**
 * Find or create the enrolment for this paid course.
 * A student may hold many enrolments; UNIQUE(student_id, course_slug) makes
 * buying the same course twice idempotent instead of a second charge.
 */
async function ensureEnrolment(db, payment, courseSlug) {
  const slug = courseSlug || payment.course_slug || "";
  if (!slug) throw new Error("payment has no resolvable course slug");

  const studentId = payment.student_id || await ensureStudent(db, payment, courseSlug);

  const existing = await db
    .prepare("SELECT enrolment_id FROM enrolments WHERE student_id = ? AND course_slug = ?")
    .bind(studentId, slug)
    .first();
  if (existing) return { studentId, enrolmentId: existing.enrolment_id, created: false };

  const enrolmentId = enrolmentIdFor(studentId, slug);
  try {
    await db
      .prepare(
        `INSERT INTO enrolments
           (enrolment_id, student_id, course_slug, course_title, total_fee_kobo)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(
        enrolmentId,
        studentId,
        slug,
        payment.course || slug,
        Math.round(Number(payment.total_fee) * KOBO),
      )
      .run();
  } catch (error) {
    // Lost a race with another callback for the same course: reuse the row that won.
    const raced = await db
      .prepare("SELECT enrolment_id FROM enrolments WHERE student_id = ? AND course_slug = ?")
      .bind(studentId, slug)
      .first();
    if (raced) return { studentId, enrolmentId: raced.enrolment_id, created: false };
    throw error;
  }

  return { studentId, enrolmentId, created: true };
}

function formatPlanLabel(plan) {
  if (plan === "half") return "50% 1st Installment";
  if (plan === "deposit") return "Seat Reservation Deposit";
  if (plan === "balance_clearance") return "Tuition Balance Clearance";
  return "Full Tuition Fee";
}

export function hasVerifiedResendSender(env) {
  const from = String(env?.RESEND_FROM || "").trim();
  return Boolean(from && !from.toLowerCase().includes("resend.dev"));
}

async function sendPaymentEmail(env, payment, channel) {
  if (!env.RESEND_API_KEY || !env.NOTIFY_EMAIL) return false;

  const planLabel = formatPlanLabel(payment.plan);
  const remaining = Number(payment.course_balance_due ?? payment.balance_due ?? 0);

  const lines = [
    "Payment confirmed via Paystack:",
    `Reference: ${payment.reference}`,
    `Student: ${payment.name}${payment.student_id ? ` (${payment.student_id})` : ""}`,
    `Phone: ${payment.phone}`,
    `Email: ${payment.email || "not supplied"}`,
    `Course: ${payment.course}`,
    `Payment plan: ${planLabel}`,
    `Amount paid today: NGN ${Number(payment.amount_paid).toLocaleString()}`,
    `Remaining course balance: NGN ${remaining.toLocaleString()}`,
    `Payment channel: ${channel || "online"}`,
    `Time: ${new Date().toISOString()}`,
  ];

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.RESEND_FROM || "OCATECH Payments <onboarding@resend.dev>",
        to: [env.NOTIFY_EMAIL],
        reply_to: payment.email || undefined,
        subject: `Payment confirmed: NGN ${Number(payment.amount_paid).toLocaleString()} from ${payment.name} (${payment.course})`,
        text: lines.join("\n"),
      }),
    });
    return response.ok;
  } catch (error) {
    console.error("Resend payment email error:", error);
    return false;
  }
}

async function sendStudentReceiptEmail(env, db, payment) {
  if (!env?.RESEND_API_KEY || !hasVerifiedResendSender(env)) return false;

  const recipient = normalizeEmail(payment.email);
  if (!isValidEmail(recipient)) return false;

  const siteUrl = config.siteUrl || "https://ict.ocatech.workers.dev";
  const planLabel = formatPlanLabel(payment.plan);
  const remaining = Number(payment.course_balance_due ?? payment.balance_due ?? 0);

  let activationCode = null;
  try {
    const student = await db
      .prepare("SELECT password_hash FROM students WHERE student_id = ?")
      .bind(payment.student_id)
      .first();
    if (student && !student.password_hash) {
      const issued = await issueAuthToken(db, payment.student_id, "activate", 30 * 24 * 60 * 60 * 1000);
      activationCode = issued.code;
    }
  } catch (error) {
    console.error("payments: failed to issue student activation token", { reference: payment.reference, message: error?.message });
  }

  const lines = [
    `Hello ${payment.name},`,
    "",
    "Thank you for your payment to OCATECH Digital Solutions.",
    "",
    `Reference: ${payment.reference}`,
    `Student ID: ${payment.student_id}`,
    `Course: ${payment.course}`,
    `Payment plan: ${planLabel}`,
    `Amount paid: NGN ${Number(payment.amount_paid).toLocaleString()}`,
    `Remaining course balance: NGN ${remaining.toLocaleString()}`,
    `Receipt: ${siteUrl}/payment-success/?ref=${encodeURIComponent(payment.reference)}`,
    "",
  ];

  if (activationCode) {
    lines.push(
      "Activate your student portal account to view materials, attendance and receipts:",
      `1. Open: ${siteUrl}/portal/activate/`,
      `2. Enter your email (${recipient}) and activation code: ${activationCode}`,
      "3. Choose your password (at least 12 characters). This code expires in 30 days.",
      "",
    );
  } else {
    lines.push(
      `Sign in to your student portal at: ${siteUrl}/portal/login/`,
      "",
    );
  }

  lines.push(
    `Refund policy: ${siteUrl}/refund-policy/`,
    `Forgot your password? Reset it at ${siteUrl}/portal/reset/ or message our front desk on WhatsApp: https://wa.me/2348165321429`,
    "OCATECH Digital Solutions · 62 New Market Road, Onitsha",
  );

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.RESEND_FROM.trim(),
        to: [recipient],
        subject: `OCATECH Payment Receipt (${payment.reference}) — ${payment.course}`,
        text: lines.join("\n"),
      }),
    });
    return response.ok;
  } catch (error) {
    console.error("Resend student receipt email error:", error);
    return false;
  }
}

async function sendMismatchAlert(env, details) {
  if (!env?.RESEND_API_KEY || !env?.NOTIFY_EMAIL) return false;
  const lines = [
    "Payment held for manual review (not credited):",
    `Reference: ${details.reference}`,
    `Reason: ${details.reason}`,
    `Expected intent (NGN): ${Math.round(Number(details.expectedKobo || 0) / KOBO).toLocaleString()}`,
    `Received from Paystack (NGN): ${Math.round(Number(details.receivedKobo || 0) / KOBO).toLocaleString()}`,
    details.outstandingKobo !== undefined
      ? `Current balance due (NGN): ${Math.round(Number(details.outstandingKobo || 0) / KOBO).toLocaleString()}`
      : null,
    `Time: ${new Date().toISOString()}`,
  ].filter(Boolean);

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.RESEND_FROM || "OCATECH Payments <onboarding@resend.dev>",
        to: [env.NOTIFY_EMAIL],
        subject: `Payment review needed: ${details.reference} (${details.reason})`,
        text: lines.join("\n"),
      }),
    });
    return response.ok;
  } catch (error) {
    console.error("Resend mismatch alert error:", error);
    return false;
  }
}

/**
 * Fail closed if a balance_clearance intent exceeds what the enrolment currently owes
 * (for example, when a desk payment or waiver settled the balance mid-checkout).
 */
async function checkStaleBalanceIntent(env, db, { payment, enrolmentId, expectedKobo, receivedKobo }) {
  if (payment.plan !== "balance_clearance" || !enrolmentId) return null;
  const before = await recomputeEnrolmentBalance(db, enrolmentId);
  const chargedKobo = before.chargedKobo > 0
    ? before.chargedKobo
    : Math.round(Number(payment.total_fee) * KOBO);
  const outstandingKobo = Math.max(0, chargedKobo - before.settledKobo);
  if (expectedKobo <= outstandingKobo) return null;

  console.error("payments: stale balance intent rejected", {
    reference: payment.reference,
    expectedKobo,
    outstandingKobo,
  });
  await recordPaymentAlert(env, {
    route: "payments",
    reason: "stale-balance-intent",
    reference: payment.reference,
    detail: { expectedKobo, outstandingKobo },
  });
  await sendMismatchAlert(env, {
    reference: payment.reference,
    reason: "stale-balance-intent",
    expectedKobo,
    receivedKobo,
    outstandingKobo,
  }).catch(() => {});
  return { ok: false, reason: "amount-mismatch", payment, outstandingKobo };
}

/**
 * Apply a confirmed Paystack transaction exactly once.
 *
 * @returns {{ ok: boolean, reason?: string, alreadyApplied?: boolean, payment?: object, studentId?: string|null }}
 */
export async function fulfilPayment(env, { reference, channel, paidAt, amountKobo, currency }) {
  const db = env?.DB;
  if (!db) return { ok: false, reason: "no-db" };
  if (!reference) return { ok: false, reason: "no-reference" };

  const payment = await db
    .prepare("SELECT * FROM payments WHERE reference = ?")
    .bind(reference)
    .first();
  if (!payment) return { ok: false, reason: "unknown-reference" };

  if (payment.status === "success" && payment.applied_at) {
    return {
      ok: true,
      alreadyApplied: true,
      payment,
      studentId: payment.student_id || null,
      enrolmentId: payment.enrolment_id || null,
    };
  }

  const expectedKobo = Math.round(Number(payment.amount_paid) * KOBO);
  if (!Number.isFinite(expectedKobo) || expectedKobo <= 0) {
    await recordPaymentAlert(env, { route: "payments", reason: "bad-intent", reference });
    return { ok: false, reason: "bad-intent", payment };
  }
  if (Number(amountKobo) !== expectedKobo) {
    console.error("payments: amount mismatch", {
      reference,
      expectedKobo,
      receivedKobo: Number(amountKobo),
    });
    await recordPaymentAlert(env, {
      route: "payments",
      reason: "amount-mismatch",
      reference,
      detail: { expectedKobo, receivedKobo: Number(amountKobo) },
    });
    await sendMismatchAlert(env, {
      reference,
      reason: "amount-mismatch",
      expectedKobo,
      receivedKobo: amountKobo,
    }).catch(() => {});
    return { ok: false, reason: "amount-mismatch", payment };
  }
  if (currency && String(currency).toUpperCase() !== "NGN") {
    console.error("payments: currency mismatch", { reference, currency });
    await recordPaymentAlert(env, {
      route: "payments",
      reason: "currency-mismatch",
      reference,
      detail: { currency },
    });
    return { ok: false, reason: "currency-mismatch", payment };
  }

  const preCheck = await checkStaleBalanceIntent(env, db, {
    payment,
    enrolmentId: payment.enrolment_id,
    expectedKobo,
    receivedKobo: amountKobo,
  });
  if (preCheck) return preCheck;

  const courseSlug = resolveCourseSlug(payment);
  const { studentId, enrolmentId } = await ensureEnrolment(db, payment, courseSlug);

  if (!payment.enrolment_id) {
    const postCheck = await checkStaleBalanceIntent(env, db, {
      payment,
      enrolmentId,
      expectedKobo,
      receivedKobo: amountKobo,
    });
    if (postCheck) return postCheck;
  }

  // The amount the student still owes on this course before this payment. A desk
  // payment or a second course must not make this payment disappear. The charge
  // row is written in the batch below, so a brand-new enrolment has no charge yet:
  // fall back to the fee this intent carries, or the whole payment looks overpaid.
  const before = await recomputeEnrolmentBalance(db, enrolmentId);
  const chargedKobo = before.chargedKobo > 0
    ? before.chargedKobo
    : Math.round(Number(payment.total_fee) * KOBO);
  const outstandingKobo = Math.max(0, chargedKobo - before.settledKobo);
  const overpaidKobo = Math.max(0, expectedKobo - outstandingKobo);

  // All money writes commit together. A failure between the charge and the credit
  // would otherwise leave a student owing money they have already paid.
  const statements = [
    // The course fee is charged once per enrolment. The reference carries the
    // enrolment id, so a second course is a second charge instead of a dropped insert.
    db.prepare(
      `INSERT OR IGNORE INTO ledger_entries
         (student_id, enrolment_id, kind, reference, amount_kobo, note)
       VALUES (?, ?, 'charge', ?, ?, 'Course fee')`,
    ).bind(studentId, enrolmentId, `enrol:${enrolmentId}`, Number(payment.total_fee) * KOBO),

    // UNIQUE(reference) means a replayed callback cannot credit twice.
    db.prepare(
      `INSERT OR IGNORE INTO ledger_entries
         (student_id, enrolment_id, kind, reference, amount_kobo, note)
       VALUES (?, ?, 'payment', ?, ?, ?)`,
    ).bind(
      studentId,
      enrolmentId,
      payment.reference,
      expectedKobo,
      overpaidKobo > 0 ? `${payment.plan} payment (overpaid; refund due)` : `${payment.plan} payment`,
    ),

    db.prepare(
      `UPDATE payments
         SET status = 'success', channel = ?, paid_at = ?, applied_at = datetime('now'),
             student_id = ?, course_slug = ?, enrolment_id = ?
       WHERE reference = ? AND (status != 'success' OR applied_at IS NULL)`,
    ).bind(
      channel || null,
      paidAt || new Date().toISOString(),
      studentId,
      courseSlug || null,
      enrolmentId,
      reference,
    ),
  ];

  if (payment.lead_id) {
    statements.push(
      db.prepare("UPDATE leads SET status = 'paid' WHERE id = ?").bind(payment.lead_id),
    );
  }

  const results = await db.batch(statements);
  const credited = results?.[1]?.meta?.changes === 1;

  const balance = await recomputeStudentBalance(db, studentId);
  const courseBalance = await recomputeEnrolmentBalance(db, enrolmentId);

  const updated = {
    ...payment,
    status: "success",
    student_id: studentId,
    course_slug: courseSlug,
    enrolment_id: enrolmentId,
    course_balance_due: Math.round(courseBalance.balanceKobo / KOBO),
  };
  if (credited) {
    await sendPaymentEmail(env, updated, channel).catch(() => {});
    await sendStudentReceiptEmail(env, db, updated).catch(() => {});
  }

  if (overpaidKobo > 0) {
    console.warn("payments: overpayment recorded for manual refund", {
      reference,
      overpaidKobo,
    });
    await recordPaymentAlert(env, {
      route: "payments",
      reason: "overpayment-refund-due",
      reference,
      detail: { overpaidKobo },
    });
  }

  return {
    ok: true,
    alreadyApplied: !credited,
    payment: updated,
    studentId,
    enrolmentId,
    balanceDue: Math.round(balance.balanceKobo / KOBO),
    overpaidKobo,
  };
}
