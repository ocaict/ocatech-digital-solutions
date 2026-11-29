import { config } from "../../generated/chat-facts.mjs";
import {
  COOKIE_NAME,
  jsonResponse,
  getCookie,
  getStudentFromSession,
  ensurePortalTables,
} from "./auth-helper.js";

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);
  }

  await ensurePortalTables(env.DB);

  const token = getCookie(request, COOKIE_NAME);
  if (!token) {
    return jsonResponse({ ok: false, message: "Unauthenticated" }, 401);
  }

  const student = await getStudentFromSession(env.DB, token);
  if (!student) {
    return jsonResponse({ ok: false, message: "Session expired or invalid" }, 401);
  }

  // Check if a certificate has been issued for this student
  let certificate = null;
  try {
    const certRow = await env.DB.prepare(`
      SELECT code, course, issued_on FROM certificates
      WHERE name = ? AND revoked = 0
    `).bind(student.name).first();
    certificate = certRow || null;
  } catch {}

  // Fetch payment installment history for this student
  let payments = [];
  try {
    const { results } = await env.DB.prepare(`
      SELECT reference, amount_paid, balance_due, plan, channel, paid_at, status
      FROM payments
      WHERE (phone = ? OR name = ?) AND status = 'success'
      ORDER BY paid_at DESC
    `).bind(student.phone, student.name).all();
    payments = results || [];
  } catch {}

  const courseMeta = config.courseCatalog ? config.courseCatalog[student.course_slug] : null;

  return jsonResponse({
    ok: true,
    student: {
      student_id: student.student_id,
      name: student.name,
      phone: student.phone,
      email: student.email,
      course_slug: student.course_slug,
      course_title: student.course_title,
      total_fee: student.total_fee,
      amount_paid: student.amount_paid,
      balance_due: student.balance_due,
      batch_schedule: student.batch_schedule || "Schedule assigned on Day 1",
      status: student.status,
      enrolled_at: student.enrolled_at,
      duration: courseMeta?.duration || "6 weeks",
      level: courseMeta?.level || "Beginner",
      outcomes: courseMeta?.outcomes || [],
      tools: courseMeta?.tools || [],
      final_project: courseMeta?.finalProject || "",
      certificate,
      payments,
    },
  });
}
