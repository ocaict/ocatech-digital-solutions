import { config } from "../../generated/chat-facts.mjs";
import {
  ADMIN_COOKIE_NAME,
  jsonResponse,
  clean,
  normalizePhone,
  hashPin,
  generateToken,
  getCookie,
  createAdminCookie,
  clearAdminCookie,
  ensurePortalTables,
} from "./auth-helper.js";

async function verifyAdminSession(db, request, env) {
  const token = getCookie(request, ADMIN_COOKIE_NAME);
  if (!token || !db) return false;
  try {
    const session = await db.prepare("SELECT token, expires_at FROM portal_admin_sessions WHERE token = ?")
      .bind(token).first();
    if (!session) return false;
    if (new Date(session.expires_at) < new Date()) {
      await db.prepare("DELETE FROM portal_admin_sessions WHERE token = ?").bind(token).run();
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "";

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);
  }

  await ensurePortalTables(env.DB);

  // 1. Admin Login
  if (action === "login") {
    let body = {};
    try {
      body = await request.json().catch(() => ({}));
    } catch {}

    const password = clean(body.password, 100);
    const expectedPassword = (env.ADMIN_PASSWORD || "ocatech2026").trim();

    if (!password || password !== expectedPassword) {
      return jsonResponse({ ok: false, message: "Incorrect admin password." }, 401);
    }

    const token = generateToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    await env.DB.prepare(`
      INSERT INTO portal_admin_sessions (token, role, expires_at) VALUES (?, 'admin', ?)
    `).bind(token, expiresAt).run();

    return jsonResponse({ ok: true, message: "Admin access granted." }, 200, {
      "Set-Cookie": createAdminCookie(token),
    });
  }

  // 2. Admin Logout
  if (action === "logout") {
    const token = getCookie(request, ADMIN_COOKIE_NAME);
    if (token) {
      await env.DB.prepare("DELETE FROM portal_admin_sessions WHERE token = ?").bind(token).run().catch(() => {});
    }
    return jsonResponse({ ok: true }, 200, { "Set-Cookie": clearAdminCookie() });
  }

  // All subsequent actions require active admin session
  const isAdmin = await verifyAdminSession(env.DB, request, env);
  if (!isAdmin) {
    return jsonResponse({ ok: false, message: "Unauthorized admin access." }, 401);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const salt = env.IP_SALT || "ocatech-pin-salt-2026";

  // 3. Quick Walk-In Enrolment (Cash/POS at desk)
  if (action === "new-student") {
    const name = clean(body.name, 80);
    const rawPhone = clean(body.phone, 30);
    const email = clean(body.email, 120);
    const courseSlug = clean(body.course_slug, 80);
    const amountPaid = Number(body.amount_paid) || 0;
    const batchSchedule = clean(body.batch_schedule, 80) || "Morning (10AM–12PM)";
    const channel = clean(body.channel, 40) || "cash_at_center";

    if (!name || name.length < 2) return jsonResponse({ ok: false, message: "Enter student name." }, 400);
    const phone = normalizePhone(rawPhone);
    if (phone.length < 10) return jsonResponse({ ok: false, message: "Enter valid phone number." }, 400);

    const course = config.courseCatalog ? config.courseCatalog[courseSlug] : null;
    const courseTitle = course ? course.title : courseSlug;
    const totalFee = course ? course.fee : (Number(body.total_fee) || 30000);
    const balanceDue = Math.max(0, totalFee - amountPaid);

    // Auto-generate Student ID: OCA-2026-XXX
    const countRow = await env.DB.prepare("SELECT COUNT(*) AS total FROM students").first();
    const nextNum = (countRow?.total || 0) + 1;
    const studentId = `OCA-2026-${String(nextNum).padStart(3, "0")}`;

    // Default PIN: last 4 digits of phone
    const defaultPin = phone.slice(-4) || "1234";
    const pinHash = await hashPin(defaultPin, salt);

    try {
      await env.DB.prepare(`
        INSERT INTO students (student_id, name, phone, email, course_slug, course_title, pin_hash, total_fee, amount_paid, balance_due, batch_schedule, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
      `).bind(
        studentId,
        name,
        phone,
        email || null,
        courseSlug,
        courseTitle,
        pinHash,
        totalFee,
        amountPaid,
        balanceDue,
        batchSchedule
      ).run();

      const ref = `OCA-DESK-${Date.now().toString(36).toUpperCase()}`;
      if (amountPaid > 0) {
        await env.DB.prepare(`
          INSERT INTO payments (reference, name, phone, email, course, total_fee, amount_paid, balance_due, plan, payment_method, status, channel, paid_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'desk_payment', 'center_cash_pos', 'success', ?, datetime('now'))
        `).bind(
          ref,
          name,
          phone,
          email || null,
          courseTitle,
          totalFee,
          amountPaid,
          balanceDue,
          channel
        ).run();
      }

      return jsonResponse({
        ok: true,
        message: `Student registered successfully! Student ID: ${studentId}, Default PIN: ${defaultPin}`,
        student: { student_id: studentId, name, phone, default_pin: defaultPin },
        receipt: amountPaid > 0 ? {
          reference: ref,
          student_id: studentId,
          name,
          phone,
          course: courseTitle,
          amount_paid: amountPaid,
          balance_due: balanceDue,
          total_fee: totalFee,
          channel,
          paid_at: new Date().toISOString(),
        } : null,
      });
    } catch (err) {
      console.error("New student insert error:", err);
      return jsonResponse({ ok: false, message: "A student with this phone number already exists." }, 400);
    }
  }

  // 4. Record Offline Payment (Installment at desk)
  if (action === "record-payment") {
    const studentId = clean(body.student_id, 40);
    const amount = Number(body.amount) || 0;
    const channel = clean(body.channel, 40) || "cash_at_center";

    if (!studentId || amount <= 0) {
      return jsonResponse({ ok: false, message: "Select student and enter valid amount." }, 400);
    }

    const student = await env.DB.prepare("SELECT * FROM students WHERE student_id = ?").bind(studentId).first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);

    const newAmountPaid = (student.amount_paid || 0) + amount;
    const newBalance = Math.max(0, (student.total_fee || 0) - newAmountPaid);

    await env.DB.prepare(`
      UPDATE students SET amount_paid = ?, balance_due = ? WHERE student_id = ?
    `).bind(newAmountPaid, newBalance, studentId).run();

    const ref = `OCA-DESK-${Date.now().toString(36).toUpperCase()}`;
    await env.DB.prepare(`
      INSERT INTO payments (reference, name, phone, email, course, total_fee, amount_paid, balance_due, plan, payment_method, status, channel, paid_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'desk_installment', 'center_cash_pos', 'success', ?, datetime('now'))
    `).bind(
      ref,
      student.name,
      student.phone,
      student.email,
      student.course_title,
      student.total_fee,
      amount,
      newBalance,
      channel
    ).run();

    return jsonResponse({
      ok: true,
      message: `Payment of ₦${amount.toLocaleString()} recorded. Remaining balance: ₦${newBalance.toLocaleString()}`,
      receipt: {
        reference: ref,
        student_id: student.student_id,
        name: student.name,
        phone: student.phone,
        course: student.course_title,
        amount_paid: amount,
        balance_due: newBalance,
        total_fee: student.total_fee,
        channel,
        paid_at: new Date().toISOString(),
      },
    });
  }

  // 5. 1-Click PIN Reset (resets to last 4 digits of phone)
  if (action === "reset-pin") {
    const studentId = clean(body.student_id, 40);
    const student = await env.DB.prepare("SELECT student_id, phone, name FROM students WHERE student_id = ?").bind(studentId).first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);

    const defaultPin = student.phone.slice(-4) || "1234";
    const newHash = await hashPin(defaultPin, salt);

    await env.DB.prepare("UPDATE students SET pin_hash = ? WHERE student_id = ?").bind(newHash, studentId).run();
    return jsonResponse({
      ok: true,
      message: `PIN for ${student.name} reset to default: ${defaultPin}`,
    });
  }

  // 6. Graduate Student & Issue Certificate
  if (action === "graduate") {
    const studentId = clean(body.student_id, 40);
    const student = await env.DB.prepare("SELECT * FROM students WHERE student_id = ?").bind(studentId).first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);

    await env.DB.prepare("UPDATE students SET status = 'completed' WHERE student_id = ?").bind(studentId).run();

    // Check if certificate already exists
    const existing = await env.DB.prepare("SELECT code FROM certificates WHERE name = ? AND course = ?")
      .bind(student.name, student.course_title).first();

    if (!existing) {
      const certCode = student.student_id;
      const today = new Date().toISOString().slice(0, 10);
      await env.DB.prepare(`
        INSERT INTO certificates (code, name, course, issued_on, revoked)
        VALUES (?, ?, ?, ?, 0)
      `).bind(certCode, student.name, student.course_title, today).run();
    }

    return jsonResponse({ ok: true, message: `Student marked graduated. Certificate code: ${student.student_id}` });
  }

  // 6b. Update Student Details
  if (action === "update-student") {
    const studentId = clean(body.student_id, 40);
    const name = clean(body.name, 80);
    const rawPhone = clean(body.phone, 30);
    const email = clean(body.email, 120);
    const courseSlug = clean(body.course_slug, 80);
    const batchSchedule = clean(body.batch_schedule, 80);
    const totalFee = Number(body.total_fee);

    if (!studentId) return jsonResponse({ ok: false, message: "Missing student ID." }, 400);
    if (!name || name.length < 2) return jsonResponse({ ok: false, message: "Enter student name." }, 400);
    const phone = normalizePhone(rawPhone);
    if (phone.length < 10) return jsonResponse({ ok: false, message: "Enter valid phone number." }, 400);

    const student = await env.DB.prepare("SELECT * FROM students WHERE student_id = ?").bind(studentId).first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);

    const course = config.courseCatalog ? config.courseCatalog[courseSlug] : null;
    const courseTitle = course ? course.title : (student.course_title || courseSlug);
    const finalTotalFee = Number.isFinite(totalFee) && totalFee >= 0 ? totalFee : (course ? course.fee : student.total_fee);
    const newBalance = Math.max(0, finalTotalFee - (student.amount_paid || 0));

    await env.DB.prepare(`
      UPDATE students
      SET name = ?, phone = ?, email = ?, course_slug = ?, course_title = ?, batch_schedule = ?, total_fee = ?, balance_due = ?
      WHERE student_id = ?
    `).bind(
      name,
      phone,
      email || null,
      courseSlug || student.course_slug,
      courseTitle,
      batchSchedule || student.batch_schedule,
      finalTotalFee,
      newBalance,
      studentId
    ).run();

    return jsonResponse({ ok: true, message: `Student ${name} updated successfully.` });
  }

  // 6c. Delete Student (with related records)
  if (action === "delete-student") {
    const studentId = clean(body.student_id, 40);
    if (!studentId) return jsonResponse({ ok: false, message: "Missing student ID." }, 400);

    const student = await env.DB.prepare("SELECT student_id, name FROM students WHERE student_id = ?").bind(studentId).first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);

    await env.DB.prepare("DELETE FROM students WHERE student_id = ?").bind(studentId).run();
    await env.DB.prepare("DELETE FROM attendance WHERE student_id = ?").bind(studentId).run();
    await env.DB.prepare("DELETE FROM project_submissions WHERE student_id = ?").bind(studentId).run();
    await env.DB.prepare("DELETE FROM portal_sessions WHERE student_id = ?").bind(studentId).run();
    await env.DB.prepare("DELETE FROM certificates WHERE code = ?").bind(studentId).run();

    return jsonResponse({ ok: true, message: `Student ${student.name} (${studentId}) removed completely.` });
  }

  // 7. Add Course Material
  if (action === "add-material") {
    const courseSlug = clean(body.course_slug, 80);
    const weekNum = Number(body.week_num) || 1;
    const title = clean(body.title, 120);
    const description = clean(body.description, 400);
    const downloadUrl = clean(body.download_url, 400);
    const fileType = clean(body.file_type, 20) || "pdf";

    if (!title || !downloadUrl) {
      return jsonResponse({ ok: false, message: "Title and download link are required." }, 400);
    }

    await env.DB.prepare(`
      INSERT INTO materials (course_slug, week_num, title, description, download_url, file_type)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(courseSlug, weekNum, title, description, downloadUrl, fileType).run();

    return jsonResponse({ ok: true, message: "Material added successfully." });
  }

  // 8. Toggle / Mark Daily Attendance
  if (action === "toggle-attendance") {
    const studentId = clean(body.student_id, 40);
    const date = clean(body.date, 20) || new Date().toISOString().slice(0, 10);
    const status = clean(body.status, 20) || "present";

    if (!studentId) return jsonResponse({ ok: false, message: "Missing student ID." }, 400);

    await env.DB.prepare(`
      INSERT INTO attendance (student_id, date, status, recorded_at)
      VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT(student_id, date) DO UPDATE SET status = excluded.status, recorded_at = datetime('now')
    `).bind(studentId, date, status).run();

    return jsonResponse({ ok: true, message: `Attendance marked ${status} for ${studentId} on ${date}.`, status });
  }

  // 9. Review Capstone Project Defense
  if (action === "review-project") {
    const studentId = clean(body.student_id, 40);
    const status = clean(body.status, 30);
    const feedback = clean(body.trainer_feedback, 500);

    if (!studentId || !status) {
      return jsonResponse({ ok: false, message: "Student ID and review status are required." }, 400);
    }

    await env.DB.prepare(`
      UPDATE project_submissions
      SET status = ?, trainer_feedback = ?, reviewed_at = datetime('now')
      WHERE student_id = ?
    `).bind(status, feedback || null, studentId).run();

    return jsonResponse({ ok: true, message: `Project status updated to ${status}.` });
  }

  return jsonResponse({ ok: false, message: "Unknown admin action." }, 400);
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "";

  if (!env.DB) return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);

  const isAdmin = await verifyAdminSession(env.DB, request, env);
  if (!isAdmin) {
    return jsonResponse({ ok: false, message: "Unauthorized" }, 401);
  }

  // Attendance register lookup for date and batch
  if (action === "attendance") {
    const date = clean(url.searchParams.get("date"), 20) || new Date().toISOString().slice(0, 10);
    const batch = clean(url.searchParams.get("batch"), 80);

    let query = "SELECT student_id, name, phone, course_title, batch_schedule, status FROM students WHERE status = 'active'";
    let params = [];
    if (batch) {
      query += " AND batch_schedule = ?";
      params.push(batch);
    }
    query += " ORDER BY name ASC";

    const { results: students } = await env.DB.prepare(query).bind(...params).all();

    const { results: attRecords } = await env.DB.prepare(`
      SELECT student_id, status FROM attendance WHERE date = ?
    `).bind(date).all();

    const attMap = {};
    for (const r of (attRecords || [])) attMap[r.student_id] = r.status;

    const list = (students || []).map((s) => ({
      ...s,
      attendance_status: attMap[s.student_id] || "unrecorded",
    }));

    return jsonResponse({ ok: true, date, batch, records: list });
  }

  // Capstone project submissions list
  if (action === "project-submissions") {
    const { results } = await env.DB.prepare(`
      SELECT p.id, p.student_id, p.project_title, p.project_url, p.notes, p.status, p.trainer_feedback, p.submitted_at, p.reviewed_at,
             s.name, s.phone, s.course_title, s.batch_schedule
      FROM project_submissions p
      JOIN students s ON p.student_id = s.student_id
      ORDER BY p.submitted_at DESC
    `).all();

    return jsonResponse({ ok: true, submissions: results || [] });
  }

  // Single student statement of account / receipt lookup
  if (action === "student-receipt") {
    const studentId = clean(url.searchParams.get("student_id"), 40);
    if (!studentId) return jsonResponse({ ok: false, message: "Missing student ID." }, 400);

    const student = await env.DB.prepare("SELECT * FROM students WHERE student_id = ?").bind(studentId).first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);

    const { results } = await env.DB.prepare(`
      SELECT reference, amount_paid, balance_due, plan, channel, paid_at, status
      FROM payments
      WHERE (phone = ? OR name = ?) AND status = 'success'
      ORDER BY paid_at DESC
    `).bind(student.phone, student.name).all();

    return jsonResponse({
      ok: true,
      student,
      payments: results || [],
    });
  }

  // Search or list students
  if (action === "students" || !action) {
    const q = clean(url.searchParams.get("q"), 80);
    let query = "SELECT student_id, name, phone, email, course_title, course_slug, total_fee, amount_paid, balance_due, batch_schedule, status, enrolled_at FROM students";
    let params = [];

    if (q) {
      query += " WHERE (name LIKE ? OR phone LIKE ? OR student_id LIKE ?)";
      const pattern = `%${q}%`;
      params = [pattern, pattern, pattern];
    }
    query += " ORDER BY enrolled_at DESC LIMIT 100";

    const { results } = await env.DB.prepare(query).bind(...params).all();
    return jsonResponse({ ok: true, students: results || [] });
  }

  return jsonResponse({ ok: false, message: "Unknown action." }, 400);
}
