import { config } from "../../generated/chat-facts.mjs";

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});

const clean = (val, max = 200) => String(val || "").replace(/[\r\n]+/g, " ").trim().slice(0, max);

async function ensureTable(db) {
  if (!db) return;
  try {
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS payments (
        reference TEXT PRIMARY KEY,
        lead_id INTEGER,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        email TEXT,
        course TEXT NOT NULL,
        total_fee INTEGER NOT NULL,
        amount_paid INTEGER NOT NULL,
        balance_due INTEGER NOT NULL DEFAULT 0,
        plan TEXT NOT NULL,
        payment_method TEXT DEFAULT 'paystack',
        status TEXT NOT NULL DEFAULT 'pending',
        channel TEXT,
        paid_at TEXT
      );
    `).run();
  } catch {}
}

export async function onRequestPost(context) {
  const { request, env } = context;

  let body = {};
  try {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      body = await request.json().catch(() => ({}));
    } else if (contentType.includes("application/x-www-form-urlencoded")) {
      const formData = await request.formData();
      body = Object.fromEntries(formData.entries());
    }
  } catch {
    return jsonResponse({ ok: false, message: "Invalid request payload." }, 400);
  }

  // Honeypot check
  if (body.website) {
    return jsonResponse({ ok: true, message: "Accepted." });
  }

  const name = clean(body.name, 80);
  const rawPhone = clean(body.phone, 30);
  const email = clean(body.email, 120);
  const courseSlug = clean(body.course, 80);
  const plan = ["half", "deposit", "full"].includes(body.plan || body.payment_plan)
    ? (body.plan || body.payment_plan)
    : "half";
  const mode = clean(body.mode, 40) || "In person";
  const sourcePage = clean(body.sourcePage, 120) || "/apply/";

  if (!name || name.length < 2) {
    return jsonResponse({ ok: false, message: "Please provide a valid full name." }, 400);
  }

  const phoneDigits = rawPhone.replace(/[\s-]/g, "");
  if (!/^(?:\+?234|0)[789]\d{9}$/.test(phoneDigits)) {
    return jsonResponse({ ok: false, message: "Please enter a valid Nigerian phone number." }, 400);
  }

  const course = config.courseCatalog ? config.courseCatalog[courseSlug] : null;
  if (!course) {
    return jsonResponse({ ok: false, message: "Please select a valid course." }, 400);
  }

  const totalFee = Number(course.fee) || 0;
  if (totalFee <= 0) {
    return jsonResponse({ ok: false, message: "Course fee not configured." }, 400);
  }

  let amountToPay = totalFee;
  if (plan === "half") {
    amountToPay = Math.round(totalFee / 2);
  } else if (plan === "deposit") {
    amountToPay = Math.min(10000, totalFee);
  }
  const balanceDue = Math.max(0, totalFee - amountToPay);

  // Generate unique Paystack reference
  const datePart = Date.now().toString(36).toUpperCase();
  const randPart = Math.random().toString(36).slice(2, 6).toUpperCase();
  const reference = `OCA-${datePart}-${randPart}`;

  if (env.DB) {
    await ensureTable(env.DB);
    try {
      // Record lead in leads table
      const leadRes = await env.DB.prepare(`
        INSERT INTO leads (type, name, phone, email, course, mode, status, source_page, utm_source, utm_medium, utm_campaign, referrer)
        VALUES ('learn', ?, ?, ?, ?, ?, 'payment_pending', ?, ?, ?, ?, ?)
      `).bind(
        name,
        rawPhone,
        email || null,
        courseSlug,
        mode,
        sourcePage,
        clean(body.utm_source, 80) || null,
        clean(body.utm_medium, 80) || null,
        clean(body.utm_campaign, 80) || null,
        clean(body.referrer, 200) || null
      ).run();

      const leadId = leadRes?.meta?.last_row_id || null;

      // Record pending payment
      await env.DB.prepare(`
        INSERT INTO payments (reference, lead_id, name, phone, email, course, total_fee, amount_paid, balance_due, plan, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
      `).bind(
        reference,
        leadId,
        name,
        rawPhone,
        email || null,
        course.title,
        totalFee,
        amountToPay,
        balanceDue,
        plan
      ).run();
    } catch (err) {
      console.error("D1 error in pay/init:", err);
    }
  }

  const secretKey = (env.PAYSTACK_SECRET_KEY || "").trim();
  if (!secretKey) {
    return jsonResponse({
      ok: false,
      message: "Paystack payments are being activated. Please select 'Pay in Person / Bank Transfer' or message us on WhatsApp.",
    }, 503);
  }

  // Use student's email or fallback to a phone-based email identifier
  const cleanDigits = phoneDigits.replace(/^\+?234/, "0");
  const customerEmail = email || `${cleanDigits}@student.ocatech.workers.dev`;
  const callbackUrl = `${config.siteUrl}/api/pay/verify`;

  const planLabel = plan === "half"
    ? "50% 1st Installment"
    : plan === "deposit"
    ? "Seat Reservation Deposit"
    : "Full Tuition Fee";

  try {
    const paystackRes = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: customerEmail,
        amount: amountToPay * 100, // Paystack requires amount in kobo
        reference,
        callback_url: callbackUrl,
        metadata: {
          name,
          phone: rawPhone,
          course: course.title,
          courseSlug,
          plan,
          planLabel,
          totalFee,
          amountToPay,
          balanceDue,
          custom_fields: [
            { display_name: "Student Name", variable_name: "student_name", value: name },
            { display_name: "Phone Number", variable_name: "phone_number", value: rawPhone },
            { display_name: "Course Enrolled", variable_name: "course_title", value: course.title },
            { display_name: "Payment Plan", variable_name: "payment_plan", value: planLabel },
            { display_name: "Remaining Balance", variable_name: "balance_due", value: `₦${balanceDue.toLocaleString()}` },
          ],
        },
      }),
    });

    const data = await paystackRes.json();
    if (!data.status || !data.data?.authorization_url) {
      console.error("Paystack init error:", data);
      return jsonResponse({
        ok: false,
        message: data.message || "Could not initialize payment with Paystack. Please try again.",
      }, 502);
    }

    return jsonResponse({
      ok: true,
      authorization_url: data.data.authorization_url,
      reference,
    });
  } catch (err) {
    console.error("Network error calling Paystack:", err);
    return jsonResponse({ ok: false, message: "Network error connecting to payment gateway." }, 502);
  }
}
