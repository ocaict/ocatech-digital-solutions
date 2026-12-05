import { config } from "../../generated/chat-facts.mjs";
import { recomputeEnrolmentBalance } from "../../lib/payments.js";
import {
  COOKIE_NAME,
  jsonResponse,
  getCookie,
  getStudentFromSession,
} from "./auth-helper.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);
  }

  const token = getCookie(request, COOKIE_NAME);
  if (!token) {
    return jsonResponse({ ok: false, message: "Unauthenticated" }, 401);
  }

  const student = await getStudentFromSession(env.DB, token);
  if (!student) {
    return jsonResponse({ ok: false, message: "Session expired or invalid" }, 401);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}
  const requestedEnrolmentId = String(body.enrolment_id || "").trim();

  // A student may hold several courses. The request names the course to pay, or
  // falls back to the first active enrolment for older dashboard bundles.
  let enrolment = null;
  try {
    if (requestedEnrolmentId) {
      enrolment = await env.DB.prepare(`
        SELECT enrolment_id, course_slug, course_title, batch_schedule, total_fee_kobo
        FROM enrolments
        WHERE enrolment_id = ? AND student_id = ? AND status = 'active'
      `).bind(requestedEnrolmentId, student.student_id).first();
      if (!enrolment) {
        return jsonResponse({ ok: false, message: "That course is not active on your account." }, 404);
      }
    } else {
      enrolment = await env.DB.prepare(`
        SELECT enrolment_id, course_slug, course_title, batch_schedule, total_fee_kobo
        FROM enrolments
        WHERE student_id = ? AND status = 'active'
        ORDER BY enrolled_at ASC, enrolment_id ASC LIMIT 1
      `).bind(student.student_id).first();
    }
  } catch (error) {
    console.error("pay-balance enrolment lookup failed:", error);
  }

  const balanceKobo = enrolment
    ? (await recomputeEnrolmentBalance(env.DB, enrolment.enrolment_id)).balanceKobo
    : Math.round((Number(student.balance_due) || 0) * 100);
  const balance = Math.round(balanceKobo / 100);
  if (balance <= 0) {
    return jsonResponse({ ok: false, message: "Your tuition is already fully settled!" }, 400);
  }

  const courseSlug = enrolment?.course_slug || student.course_slug;
  const courseTitle = enrolment?.course_title || student.course_title;
  const totalFee = enrolment
    ? Math.round(Number(enrolment.total_fee_kobo || 0) / 100)
    : Number(student.total_fee) || 0;

  const secretKey = (env.PAYSTACK_SECRET_KEY || "").trim();
  if (!secretKey) {
    return jsonResponse({
      ok: false,
      message: "Online card payment is currently in maintenance. Please pay at the center desk or via WhatsApp.",
    }, 503);
  }

  const datePart = Date.now().toString(36).toUpperCase();
  const randPart = Math.random().toString(36).slice(2, 6).toUpperCase();
  const reference = `OCA-BAL-${datePart}-${randPart}`;

  // The intent row is the amount authority for the webhook.
  try {
    await env.DB.prepare(`
      INSERT INTO payments (reference, name, phone, email, course, course_slug, total_fee, amount_paid, balance_due, plan, status, student_id, enrolment_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'balance_clearance', 'pending', ?, ?)
    `).bind(
      reference,
      student.name,
      student.phone,
      student.email || null,
      courseTitle,
      courseSlug,
      totalFee,
      balance,
      student.student_id,
      enrolment?.enrolment_id || null
    ).run();
  } catch (err) {
    console.error("D1 error in pay-balance:", err);
    return jsonResponse({ ok: false, message: "Could not start the payment. Please try again." }, 503);
  }

  const cleanPhone = student.phone.replace(/\D/g, "");
  if (!student.email) {
    console.warn("payments: no-email", { reference, route: "portal/pay-balance", studentId: student.student_id });
  }
  const customerEmail = student.email || `${cleanPhone}@student.ocatech.workers.dev`;
  const callbackUrl = `${config.siteUrl}/api/pay/verify`;

  try {
    const paystackRes = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: customerEmail,
        amount: balance * 100, // in kobo
        reference,
        callback_url: callbackUrl,
        metadata: {
          student_id: student.student_id,
          enrolment_id: enrolment?.enrolment_id || null,
          name: student.name,
          phone: student.phone,
          course: courseTitle,
          plan: "balance_clearance",
          amountPaid: balance,
          custom_fields: [
            { display_name: "Student ID", variable_name: "student_id", value: student.student_id },
            { display_name: "Student Name", variable_name: "student_name", value: student.name },
            { display_name: "Course", variable_name: "course_title", value: courseTitle },
            { display_name: "Payment Type", variable_name: "payment_type", value: "Tuition Balance Clearance" },
          ],
        },
      }),
    });

    const data = await paystackRes.json();
    if (!data.status || !data.data?.authorization_url) {
      return jsonResponse({
        ok: false,
        message: data.message || "Failed to initialize balance payment.",
      }, 502);
    }

    return jsonResponse({
      ok: true,
      authorization_url: data.data.authorization_url,
      reference,
      enrolment_id: enrolment?.enrolment_id || null,
    });
  } catch (err) {
    console.error("Paystack balance init error:", err);
    return jsonResponse({ ok: false, message: "Network error connecting to payment gateway." }, 502);
  }
}
