import { config } from "../../generated/chat-facts.mjs";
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

  const balance = Number(student.balance_due) || 0;
  if (balance <= 0) {
    return jsonResponse({ ok: false, message: "Your tuition is already fully settled!" }, 400);
  }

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

  // Ensure record is logged in payments table
  try {
    await env.DB.prepare(`
      INSERT INTO payments (reference, name, phone, email, course, total_fee, amount_paid, balance_due, plan, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'balance_clearance', 'pending')
    `).bind(
      reference,
      student.name,
      student.phone,
      student.email || null,
      student.course_title,
      student.total_fee,
      balance
    ).run();
  } catch (err) {
    console.error("D1 error in pay-balance:", err);
  }

  const cleanPhone = student.phone.replace(/\D/g, "");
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
          name: student.name,
          phone: student.phone,
          course: student.course_title,
          plan: "balance_clearance",
          amountPaid: balance,
          custom_fields: [
            { display_name: "Student ID", variable_name: "student_id", value: student.student_id },
            { display_name: "Student Name", variable_name: "student_name", value: student.name },
            { display_name: "Course", variable_name: "course_title", value: student.course_title },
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
    });
  } catch (err) {
    console.error("Paystack balance init error:", err);
    return jsonResponse({ ok: false, message: "Network error connecting to payment gateway." }, 502);
  }
}
