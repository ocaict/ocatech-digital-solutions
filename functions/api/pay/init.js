import { config } from "../../generated/chat-facts.mjs";
import { normalizePhone, normalizeEmail, isValidEmail } from "../portal/auth-helper.js";
import { hasPublishedContent } from "../../lib/lms.js";

const POLICY_VERSION = "2026-12-05";

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});

const clean = (val, max = 200) => String(val || "").replace(/[\r\n]+/g, " ").trim().slice(0, max);

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Payments are temporarily unavailable." }, 503);
  }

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
  const email = normalizeEmail(body.email);
  const courseSlug = clean(body.course, 80);
  const requestedPlan = String(body.plan || body.payment_plan || "full").trim().toLowerCase();
  if (requestedPlan !== "full") {
    return jsonResponse({
      ok: false,
      message: "Payment plans are no longer available. Pay the full course price once, or apply to pay at the centre desk.",
    }, 400);
  }
  const plan = "full";
  const requestedMode = clean(body.mode, 40) || "In person";
  const mode = ["In person", "Online"].includes(requestedMode) ? requestedMode : null;
  const sourcePage = clean(body.sourcePage, 120) || "/apply/";

  if (!mode) {
    return jsonResponse({ ok: false, message: "Please choose in person or live online." }, 400);
  }

  if (!name || name.length < 2) {
    return jsonResponse({ ok: false, message: "Please provide a valid full name." }, 400);
  }

  const phoneDigits = rawPhone.replace(/[\s-]/g, "");
  if (!/^(?:\+?234|0)[789]\d{9}$/.test(phoneDigits)) {
    return jsonResponse({ ok: false, message: "Please enter a valid Nigerian phone number." }, 400);
  }
  const phone = normalizePhone(phoneDigits);

  if (!isValidEmail(email)) {
    return jsonResponse({
      ok: false,
      message: "Please enter a valid email address for your receipt and portal sign-in.",
    }, 400);
  }

  if (body.consent === false || body.consent === "false") {
    return jsonResponse({
      ok: false,
      message: "Please tick the privacy consent box before starting payment.",
    }, 400);
  }

  const consented = body.consent === true || body.consent === "true" || body.consent === "on" || body.consent === "1";
  const consentAt = consented ? new Date().toISOString() : null;
  const policyVersion = consented ? (clean(body.policy_version, 24) || POLICY_VERSION) : null;

  if (config.bundleCatalog && config.bundleCatalog[courseSlug]) {
    return jsonResponse({
      ok: false,
      message: "Bundle payment is arranged at the center desk. Please choose Pay Later / In Person or contact us on WhatsApp.",
    }, 400);
  }

  const course = config.courseCatalog ? config.courseCatalog[courseSlug] : null;
  if (!course) {
    return jsonResponse({ ok: false, message: "Please select a valid course." }, 400);
  }

  if (mode === "Online" && course.onlineAvailable !== true) {
    return jsonResponse({
      ok: false,
      message: "This course runs in person at our Onitsha center. Please choose in person, or contact us on WhatsApp.",
    }, 400);
  }

  // The course record in lms_courses owns the price. Public checkout uses it
  // when a row exists, and the course must be open (published with a lesson).
  let totalFee = Number(course.fee) || 0;
  if (env.DB) {
    try {
      const lmsCourse = await env.DB
        .prepare("SELECT fee_kobo, published FROM lms_courses WHERE course_slug = ?")
        .bind(courseSlug)
        .first();
      if (lmsCourse) {
        if (Number(lmsCourse.published) !== 1 || !(await hasPublishedContent(env.DB, courseSlug))) {
          return jsonResponse({ ok: false, message: "This course is not open for enrolment yet." }, 400);
        }
        totalFee = Math.round(Number(lmsCourse.fee_kobo || 0) / 100);
        if (totalFee <= 0) {
          return jsonResponse({ ok: false, message: "This course is free. Sign in and enrol free from the course page." }, 400);
        }
      }
    } catch (error) {
      console.error("pay/init: course price lookup failed", error?.message);
    }
  }
  if (totalFee <= 0) {
    return jsonResponse({ ok: false, message: "Course fee not configured." }, 400);
  }

  const amountToPay = totalFee;
  const balanceDue = 0;

  // Generate unique Paystack reference
  const datePart = Date.now().toString(36).toUpperCase();
  const randPart = Math.random().toString(36).slice(2, 6).toUpperCase();
  const reference = `OCA-${datePart}-${randPart}`;

  if (env.DB) {
    try {
      // Record lead in leads table (tolerate databases before 011-privacy-consent.sql)
      const leadParams = [
        name, phone, email || null, courseSlug, mode, sourcePage,
        clean(body.utm_source, 80) || null,
        clean(body.utm_medium, 80) || null,
        clean(body.utm_campaign, 80) || null,
        clean(body.referrer, 200) || null,
      ];
      let leadRes;
      try {
        leadRes = await env.DB.prepare(`
          INSERT INTO leads (type, name, phone, email, course, mode, status, source_page, utm_source, utm_medium, utm_campaign, referrer, consent_at, policy_version)
          VALUES ('learn', ?, ?, ?, ?, ?, 'payment_pending', ?, ?, ?, ?, ?, ?, ?)
        `).bind(...leadParams, consentAt, policyVersion).run();
      } catch (leadErr) {
        if (!/no such column/i.test(leadErr?.message || "")) throw leadErr;
        leadRes = await env.DB.prepare(`
          INSERT INTO leads (type, name, phone, email, course, mode, status, source_page, utm_source, utm_medium, utm_campaign, referrer)
          VALUES ('learn', ?, ?, ?, ?, ?, 'payment_pending', ?, ?, ?, ?, ?)
        `).bind(...leadParams).run();
      }

      const leadId = leadRes?.meta?.last_row_id || null;

      // Record the pending intent. The webhook fulfils it; this row is the amount authority.
      // Tolerate databases that have not run the mode/consent migrations yet, so an
      // owner who deploys before migrating never takes money without an intent row.
      const baseColumns = ["reference", "lead_id", "name", "phone", "email", "course", "course_slug"];
      const baseParams = [reference, leadId, name, phone, email || null, course.title, courseSlug];
      const tailColumns = ["total_fee", "amount_paid", "balance_due", "plan", "status"];
      const tailParams = [totalFee, amountToPay, balanceDue, plan, "pending"];

      let lastPayErr = null;
      let consentStored = false;
      for (const withMode of [true, false]) {
        for (const withConsent of [true, false]) {
          const columns = [
            ...baseColumns,
            ...(withMode ? ["mode"] : []),
            ...tailColumns,
            ...(withConsent ? ["consent_at", "policy_version"] : []),
          ];
          const params = [
            ...baseParams,
            ...(withMode ? [mode] : []),
            ...tailParams,
            ...(withConsent ? [consentAt, policyVersion] : []),
          ];
          const placeholders = params.map(() => "?");
          try {
            await env.DB.prepare(
              `INSERT INTO payments (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`,
            ).bind(...params).run();
            lastPayErr = null;
            consentStored = withConsent;
            break;
          } catch (payErr) {
            if (!/no such column/i.test(payErr?.message || "")) throw payErr;
            lastPayErr = payErr;
          }
        }
        if (!lastPayErr) break;
      }
      if (lastPayErr) throw lastPayErr;
      if (!consentStored) {
        console.warn("pay/init: run db/migrations/011-privacy-consent.sql to store consent_at");
      }
    } catch (err) {
      // Without the intent row the webhook cannot verify the amount, so do not take money.
      console.error("D1 error in pay/init:", err);
      return jsonResponse({ ok: false, message: "Could not start the payment. Please try again." }, 503);
    }
  }

  const secretKey = (env.PAYSTACK_SECRET_KEY || "").trim();
  if (!secretKey) {
    return jsonResponse({
      ok: false,
      message: "Paystack payments are being activated. Please select 'Pay in Person / Bank Transfer' or message us on WhatsApp.",
    }, 503);
  }

  const customerEmail = email;
  const callbackUrl = `${config.siteUrl}/api/pay/verify`;

  const planLabel = "Full course fee";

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
          mode,
          plan,
          planLabel,
          totalFee,
          amountToPay,
          balanceDue,
          custom_fields: [
            { display_name: "Student Name", variable_name: "student_name", value: name },
            { display_name: "Phone Number", variable_name: "phone_number", value: rawPhone },
            { display_name: "Course Enrolled", variable_name: "course_title", value: course.title },
            { display_name: "Learning Mode", variable_name: "learning_mode", value: mode },
            { display_name: "Payment Type", variable_name: "payment_type", value: planLabel },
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
