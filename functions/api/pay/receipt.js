import {
  COOKIE_NAME,
  normalizePhone,
  getCookie,
  getStudentFromSession,
} from "../portal/auth-helper.js";

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});

const PUBLIC_FIELDS = [
  "reference", "name", "course", "total_fee", "amount_paid",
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
      SELECT p.reference, p.name, p.phone, p.email, p.course, p.total_fee,
             p.amount_paid AS intent_amount_paid, p.balance_due AS intent_balance_due,
             p.plan, p.status, p.channel, p.paid_at, p.student_id, p.enrolment_id,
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

    // A receipt shows what the ledger says was paid, not a stale intent amount.
    // For a pending payment the ledger is empty, so fall back to the intent.
    const totalFee = Number(row.total_fee || 0);
    const ledgerPaid = Math.round(Number(row.settled_kobo || 0) / 100);
    const amountPaid = row.status === "success" ? ledgerPaid : Number(row.intent_amount_paid || 0);
    const receipt = {
      ...row,
      amount_paid: amountPaid,
      balance_due: Math.max(0, totalFee - amountPaid),
    };
    delete receipt.intent_amount_paid;
    delete receipt.intent_balance_due;
    delete receipt.settled_kobo;

    // Receipts are only fully readable by the student they belong to.
    const session = await getStudentFromSession(env.DB, getCookie(request, COOKIE_NAME));
    const ownsReceipt = Boolean(
      session && normalizePhone(row.phone) === normalizePhone(session.phone),
    );

    if (!ownsReceipt) {
      return jsonResponse({ ok: true, payment: publicView(receipt), student_id: null, redacted: true });
    }

    let studentId = session.student_id;
    try {
      const student = await env.DB.prepare("SELECT student_id FROM students WHERE phone = ?")
        .bind(normalizePhone(row.phone)).first();
      studentId = student?.student_id || studentId;
    } catch {}

    return jsonResponse({ ok: true, payment: receipt, student_id: studentId });
  } catch (err) {
    console.error("D1 error in pay/receipt:", err);
    return jsonResponse({ ok: false, message: "Error retrieving receipt." }, 500);
  }
}
