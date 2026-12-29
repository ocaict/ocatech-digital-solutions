import { config } from "../../generated/chat-facts.mjs";
import { recomputeEnrolmentBalance } from "../../lib/payments.js";
import {
  COOKIE_NAME,
  jsonResponse,
  getCookie,
  getStudentFromSession,
} from "./auth-helper.js";

/** Start one Paystack payment for the full outstanding balance of one enrolment. */
export async function createBalanceCheckout(env, student, enrolment) {
  if (!env?.DB || !student || !enrolment) {
    return { ok: false, status: 400, message: "Choose a course to pay for." };
  }
  const balanceKobo = (await recomputeEnrolmentBalance(env.DB, enrolment.enrolment_id)).balanceKobo;
  const balance = Math.round(balanceKobo / 100);
  if (balance <= 0) {
    return { ok: false, status: 400, message: "Your course fee is already fully settled." };
  }

  const courseSlug = enrolment.course_slug;
  const courseTitle = enrolment.course_title;
  const totalFee = Math.round(Number(enrolment.total_fee_kobo || 0) / 100);
  const secretKey = (env.PAYSTACK_SECRET_KEY || "").trim();
  if (!secretKey) {
    return {
      ok: false,
      status: 503,
      message: "Online card payment is not set up right now. Please pay at the centre desk or message us on WhatsApp.",
    };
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
      enrolment.enrolment_id,
    ).run();
  } catch (err) {
    console.error("D1 error in pay-balance:", err);
    return { ok: false, status: 503, message: "Could not start the payment. Please try again." };
  }

  const cleanPhone = String(student.phone || "").replace(/\D/g, "");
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
        amount: balance * 100,
        reference,
        callback_url: callbackUrl,
        metadata: {
          student_id: student.student_id,
          enrolment_id: enrolment.enrolment_id,
          name: student.name,
          phone: student.phone,
          course: courseTitle,
          plan: "balance_clearance",
          amountPaid: balance,
          custom_fields: [
            { display_name: "Student ID", variable_name: "student_id", value: student.student_id },
            { display_name: "Student Name", variable_name: "student_name", value: student.name },
            { display_name: "Course", variable_name: "course_title", value: courseTitle },
            { display_name: "Payment Type", variable_name: "payment_type", value: "Balance payment" },
          ],
        },
      }),
    });
    const data = await paystackRes.json().catch(() => ({}));
    if (!paystackRes.ok || !data.status || !data.data?.authorization_url) {
      await env.DB.prepare("DELETE FROM payments WHERE reference = ? AND status = 'pending'").bind(reference).run().catch(() => {});
      return { ok: false, status: 502, message: data.message || "Could not start the payment. Please try again." };
    }
    return { ok: true, authorization_url: data.data.authorization_url, reference, enrolment_id: enrolment.enrolment_id };
  } catch (err) {
    console.error("Paystack balance init error:", err);
    await env.DB.prepare("DELETE FROM payments WHERE reference = ? AND status = 'pending'").bind(reference).run().catch(() => {});
    return { ok: false, status: 502, message: "Network error connecting to payment. Please try again." };
  }
}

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
  if (!enrolment) {
    return jsonResponse({ ok: false, message: "You have no active course to pay for. Please speak with the center desk." }, 409);
  }

  const result = await createBalanceCheckout(env, student, enrolment);
  if (!result.ok) return jsonResponse({ ok: false, message: result.message }, result.status || 400);
  return jsonResponse({
    ok: true,
    authorization_url: result.authorization_url,
    reference: result.reference,
    enrolment_id: result.enrolment_id,
  });
}
