import {
  COOKIE_NAME,
  normalizePhone,
  getCookie,
  getStudentFromSession,
  verifyAdminSession,
} from "../portal/auth-helper.js";

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});

const PUBLIC_FIELDS = [
  "reference", "course", "mode", "total_fee", "amount_paid",
  "balance_due", "plan", "status", "channel", "paid_at",
];

const publicView = (row) => Object.fromEntries(
  PUBLIC_FIELDS.filter((key) => key in row).map((key) => [key, row[key]]),
);

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const ref = url.searchParams.get("ref") || url.searchParams.get("reference") || "";

  if (!ref || !env.DB) {
    return jsonResponse({ ok: false, message: "Missing reference or storage unavailable." }, 400);
  }

  try {
    const row = await env.DB.prepare(`
      SELECT p.*,
             p.amount_paid AS intent_amount_paid, p.balance_due AS intent_balance_due,
             COALESCE(SUM(
               CASE WHEN l.kind IN ('payment', 'waiver') THEN l.amount_kobo
                    WHEN l.kind = 'refund' THEN -l.amount_kobo
                    ELSE 0 END
             ), 0) AS settled_kobo
      FROM payments p
      LEFT JOIN ledger_entries l
        ON (p.enrolment_id IS NOT NULL AND l.enrolment_id = p.enrolment_id)
        OR (p.enrolment_id IS NULL AND p.student_id IS NOT NULL AND l.student_id = p.student_id)
      WHERE p.reference = ?
      GROUP BY p.reference
    `).bind(ref).first();

    if (!row) {
      return jsonResponse({ ok: false, message: "Receipt not found." }, 404);
    }

    // Payments made before the mode column existed still have it on their lead.
    if (!row.mode && row.lead_id) {
      try {
        const lead = await env.DB.prepare("SELECT mode FROM leads WHERE id = ?").bind(row.lead_id).first();
        row.mode = lead?.mode || null;
      } catch {}
    }

    // A receipt belongs to one payment. Read that exact ledger entry instead of
    // the running total, so a second payment does not change the first receipt.
    let entry = null;
    try {
      entry = await env.DB.prepare(`
        SELECT id, amount_kobo, enrolment_id
        FROM ledger_entries
        WHERE reference = ? AND kind = 'payment'
      `).bind(ref).first();
    } catch {}

    // The balance shown is the balance immediately after this payment. Older
    // rows without a ledger entry fall back to the current course balance.
    let settledKobo = Number(row.settled_kobo || 0);
    if (entry && entry.enrolment_id) {
      try {
        const atTime = await env.DB.prepare(`
          SELECT COALESCE(SUM(
                   CASE WHEN kind IN ('payment', 'waiver') THEN amount_kobo
                        WHEN kind = 'refund' THEN -amount_kobo
                        ELSE 0 END
                 ), 0) AS settled
          FROM ledger_entries
          WHERE enrolment_id = ? AND id <= ?
        `).bind(entry.enrolment_id, entry.id).first();
        settledKobo = Number(atTime?.settled || 0);
      } catch {}
    }

    const totalFee = Number(row.total_fee || 0);
    const ledgerPaid = Math.round(settledKobo / 100);
    const paidKobo = entry ? Number(entry.amount_kobo || 0) : null;
    const amountPaid = row.status === "success"
      ? (paidKobo !== null ? Math.round(paidKobo / 100) : ledgerPaid)
      : Number(row.intent_amount_paid || 0);
    const balanceDue = entry
      ? Math.max(0, totalFee - ledgerPaid)
      : Math.max(0, totalFee - amountPaid);
    const receipt = {
      ...row,
      amount_paid: amountPaid,
      balance_due: balanceDue,
    };
    delete receipt.intent_amount_paid;
    delete receipt.intent_balance_due;
    delete receipt.settled_kobo;

    // Receipts are fully readable by the student they belong to, and by the desk.
    const session = await getStudentFromSession(env.DB, getCookie(request, COOKIE_NAME));
    const isAdmin = Boolean(await verifyAdminSession(env.DB, request));
    const ownsReceipt = Boolean(
      isAdmin ||
      (session && normalizePhone(row.phone) === normalizePhone(session.phone)),
    );

    if (!ownsReceipt) {
      return jsonResponse({ ok: true, payment: publicView(receipt), student_id: null, redacted: true });
    }

    let studentId = row.student_id || session?.student_id || null;
    if (!studentId) {
      try {
        const student = await env.DB.prepare("SELECT student_id FROM students WHERE phone = ?")
          .bind(normalizePhone(row.phone)).first();
        studentId = student?.student_id || null;
      } catch {}
    }

    return jsonResponse({ ok: true, payment: receipt, student_id: studentId });
  } catch (err) {
    console.error("D1 error in pay/receipt:", err);
    return jsonResponse({ ok: false, message: "Error retrieving receipt." }, 500);
  }
}
