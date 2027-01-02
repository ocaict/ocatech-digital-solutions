// Free and paid self-enrolment (Phase 3.8).
// Price comes from lms_courses.fee_kobo only. 0 = free, above 0 = paid.

import { config } from "../generated/chat-facts.mjs";
import { normalizePhone, normalizeEmail, isValidEmail } from "./auth.js";
import { nextStudentId, enrolmentIdFor } from "./payments.js";

export function formatNaira(value) {
  return `₦${Math.round(Number(value || 0)).toLocaleString("en-NG")}`;
}

export function priceLabel(feeKobo) {
  const kobo = Math.max(0, Math.round(Number(feeKobo || 0)));
  return kobo > 0 ? formatNaira(kobo / 100) : "Free";
}

/** Published course with at least one published lesson, and its current price. */
export async function getOpenCourse(db, slug) {
  const safeSlug = String(slug || "").toLowerCase();
  if (!/^[a-z0-9-]+$/.test(safeSlug)) return null;
  const row = await db
    .prepare(
      `SELECT c.course_slug, c.title, c.fee_kobo, c.is_custom, c.delivery, c.summary,
              c.level, c.duration, c.track, c.sequential, c.published
       FROM lms_courses c
       WHERE c.course_slug = ? AND c.published = 1
         AND EXISTS (
           SELECT 1 FROM lms_lessons l
           JOIN lms_modules m ON m.id = l.module_id
           WHERE m.course_slug = c.course_slug AND m.published = 1 AND l.published = 1
         )
       LIMIT 1`,
    )
    .bind(safeSlug)
    .first()
    .catch(() => null);
  if (!row) return null;
  return {
    ...row,
    slug: row.course_slug,
    title: config.courseCatalog?.[safeSlug]?.title || row.title || safeSlug,
    fee_naira: Math.round(Number(row.fee_kobo || 0) / 100),
  };
}

export async function getAnyEnrolment(db, studentId, slug) {
  return db
    .prepare(
      `SELECT enrolment_id, student_id, course_slug, status
       FROM enrolments WHERE student_id = ? AND course_slug = ? LIMIT 1`,
    )
    .bind(studentId, slug)
    .first();
}

/**
 * Find or create the student record linked to this account.
 * A valid phone number is required for self-enrolment when there is no student row.
 */
export async function ensureStudentForAccount(db, account, rawPhone = "", { allowMissingPhone = false } = {}) {
  const linked = await db
    .prepare("SELECT * FROM students WHERE account_id = ? LIMIT 1")
    .bind(account.id)
    .first();
  if (linked) return { ok: true, student: linked };

  const email = normalizeEmail(account.email);
  if (email) {
    const byEmail = await db
      .prepare("SELECT * FROM students WHERE lower(trim(email)) = ? LIMIT 1")
      .bind(email)
      .first();
    if (byEmail) {
      if (byEmail.account_id && Number(byEmail.account_id) !== Number(account.id)) {
        return { ok: false, error: "email_taken", message: "This email already belongs to another student record." };
      }
      if (!byEmail.account_id) {
        await db.prepare("UPDATE students SET account_id = ? WHERE student_id = ? AND account_id IS NULL")
          .bind(account.id, byEmail.student_id).run().catch(() => {});
      }
      return { ok: true, student: { ...byEmail, account_id: account.id } };
    }
  }

  const phoneInput = String(rawPhone || account.phone || "").trim();
  const phone = normalizePhone(phoneInput);
  if ((phoneInput && !/^0[789]\d{9}$/.test(phone)) || (!phone && !allowMissingPhone)) {
    return { ok: false, error: "phone", message: "Enter a valid Nigerian phone number, for example 08012345678." };
  }

  const byPhone = phone
    ? await db.prepare("SELECT * FROM students WHERE phone = ? LIMIT 1").bind(phone).first()
    : null;
  if (byPhone) {
    if (byPhone.account_id && Number(byPhone.account_id) !== Number(account.id)) {
      return { ok: false, error: "phone_taken", message: "That phone number is already on another student record." };
    }
    if (!byPhone.account_id) {
      await db.prepare("UPDATE students SET account_id = ? WHERE student_id = ? AND account_id IS NULL")
        .bind(account.id, byPhone.student_id).run().catch(() => {});
    }
    return { ok: true, student: { ...byPhone, account_id: account.id } };
  }

  const studentId = await nextStudentId(db);
  const name = String(account.name || email.split("@")[0] || "Student").slice(0, 80);
  try {
    await db
      .prepare(
        `INSERT INTO students
           (student_id, name, phone, email, password_hash, email_verified_at, status, account_id)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
      )
      .bind(studentId, name, phone || null, email || null, account.password_hash || "", account.email_verified_at || null, account.id)
      .run();
  } catch (error) {
    const raced = await db.prepare("SELECT * FROM students WHERE account_id = ? LIMIT 1").bind(account.id).first();
    if (raced) return { ok: true, student: raced };
    throw error;
  }
  const student = await db.prepare("SELECT * FROM students WHERE student_id = ?").bind(studentId).first();
  return { ok: true, student };
}

/** Enrol in a free course at once. No ledger row is written. */
export async function enrolFree(db, account, course, rawPhone = "") {
  if (Number(course.fee_kobo || 0) > 0) {
    return { ok: false, error: "paid", message: "This course is paid. Pay the course price to enrol." };
  }
  const found = await ensureStudentForAccount(db, account, rawPhone);
  if (!found.ok) return found;
  const student = found.student;

  const existing = await getAnyEnrolment(db, student.student_id, course.slug);
  if (existing) {
    if (existing.status === "active" || existing.status === "completed") {
      return { ok: true, already: true, redirect: `/portal/courses/${encodeURIComponent(course.slug)}/` };
    }
    return { ok: false, error: "withdrawn", message: "This course is not active on your record. Please speak with the front desk." };
  }

  const enrolmentId = enrolmentIdFor(student.student_id, course.slug);
  try {
    await db
      .prepare(
        `INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, total_fee_kobo, status)
         VALUES (?, ?, ?, ?, 0, 'active')`,
      )
      .bind(enrolmentId, student.student_id, course.slug, course.title)
      .run();
  } catch (error) {
    const raced = await getAnyEnrolment(db, student.student_id, course.slug);
    if (!raced) throw error;
  }
  return { ok: true, redirect: `/portal/courses/${encodeURIComponent(course.slug)}/` };
}

/** Start one full-price Paystack payment for a paid course. */
export async function startPaidEnrolment(env, account, course, rawPhone = "") {
  const db = env.DB;
  if (Number(course.fee_kobo || 0) <= 0) {
    return { ok: false, error: "free", message: "This course is free. Use the free enrolment button." };
  }
  const found = await ensureStudentForAccount(db, account, rawPhone);
  if (!found.ok) return found;
  const student = found.student;

  const existing = await getAnyEnrolment(db, student.student_id, course.slug);
  if (existing) {
    if (existing.status === "active" || existing.status === "completed") {
      return { ok: true, already: true, redirect: `/portal/courses/${encodeURIComponent(course.slug)}/` };
    }
    return { ok: false, error: "withdrawn", message: "This course is not active on your record. Please speak with the front desk." };
  }

  const secretKey = (env.PAYSTACK_SECRET_KEY || "").trim();
  if (!secretKey) {
    return {
      ok: false,
      error: "paystack",
      message: "Online card payment is not set up yet. Pay at the centre desk or message us on WhatsApp to enrol.",
    };
  }

  const feeNaira = Math.round(Number(course.fee_kobo) / 100);
  if (feeNaira <= 0) return { ok: false, error: "fee", message: "Course price is not set." };

  const reference = `OCA-ENR-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const email = isValidEmail(normalizeEmail(account.email)) ? normalizeEmail(account.email) : "";
  const phone = String(student.phone || "");
  const customerEmail = email || `${phone.replace(/\D/g, "")}@student.ocatech.workers.dev`;

  try {
    await db
      .prepare(
        `INSERT INTO payments
           (reference, name, phone, email, course, course_slug, total_fee, amount_paid, balance_due, plan, status, student_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'full', 'pending', ?)`,
      )
      .bind(reference, student.name, phone, email || null, course.title, course.slug, feeNaira, feeNaira, student.student_id)
      .run();
  } catch (error) {
    console.error("enrol: could not create payment intent", error);
    return { ok: false, error: "storage", message: "Could not start the payment. Please try again." };
  }

  try {
    const paystackRes = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: customerEmail,
        amount: feeNaira * 100,
        reference,
        callback_url: `${config.siteUrl}/api/pay/verify`,
        metadata: {
          student_id: student.student_id,
          name: student.name,
          phone,
          course: course.title,
          course_slug: course.slug,
          plan: "full",
          total_fee: feeNaira,
          amount_paid: feeNaira,
          custom_fields: [
            { display_name: "Student Name", variable_name: "student_name", value: student.name },
            { display_name: "Course", variable_name: "course_title", value: course.title },
            { display_name: "Payment Type", variable_name: "payment_type", value: "Full course fee" },
          ],
        },
      }),
    });
    const data = await paystackRes.json().catch(() => ({}));
    if (!paystackRes.ok || !data.status || !data.data?.authorization_url) {
      await db.prepare("DELETE FROM payments WHERE reference = ? AND status = 'pending'").bind(reference).run().catch(() => {});
      console.error("enrol: Paystack init failed", data?.message || paystackRes.status);
      return { ok: false, error: "paystack", message: "Could not start the payment. Please try again or pay at the centre desk." };
    }
    return { ok: true, authorization_url: data.data.authorization_url, reference };
  } catch (error) {
    console.error("enrol: Paystack network error", error?.message);
    await db.prepare("DELETE FROM payments WHERE reference = ? AND status = 'pending'").bind(reference).run().catch(() => {});
    return { ok: false, error: "network", message: "Network error connecting to payment. Please try again." };
  }
}
