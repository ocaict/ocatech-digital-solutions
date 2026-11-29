import { normalizePhone } from "../portal/auth-helper.js";

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const ref = url.searchParams.get("ref") || url.searchParams.get("reference") || "";

  if (!ref || !env.DB) {
    return jsonResponse({ ok: false, message: "Missing reference or storage unavailable." }, 400);
  }

  try {
    const row = await env.DB.prepare(`
      SELECT reference, name, phone, email, course, total_fee, amount_paid, balance_due, plan, status, channel, paid_at
      FROM payments WHERE reference = ?
    `).bind(ref).first();

    if (!row) {
      return jsonResponse({ ok: false, message: "Receipt not found." }, 404);
    }

    let studentId = null;
    if (row.phone) {
      try {
        const student = await env.DB.prepare("SELECT student_id FROM students WHERE phone = ?")
          .bind(normalizePhone(row.phone)).first();
        studentId = student?.student_id || null;
      } catch {}
    }

    return jsonResponse({ ok: true, payment: row, student_id: studentId });
  } catch (err) {
    console.error("D1 error in pay/receipt:", err);
    return jsonResponse({ ok: false, message: "Error retrieving receipt." }, 500);
  }
}
