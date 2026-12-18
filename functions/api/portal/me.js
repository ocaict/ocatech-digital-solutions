import { config } from "../../generated/chat-facts.mjs";
import {
  COOKIE_NAME,
  jsonResponse,
  getCookie,
  getStudentFromSession,
} from "./auth-helper.js";

export async function onRequestGet(context) {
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

  // Certificates are per course. The legacy name fallback only applies to rows
  // written before certificates carried a student_id.
  let certificate = null;
  let certificates = [];
  try {
    const { results } = await env.DB.prepare(`
      SELECT code, course, issued_on, enrolment_id FROM certificates
      WHERE revoked = 0 AND (student_id = ? OR (student_id IS NULL AND name = ?))
      ORDER BY issued_on ASC
    `).bind(student.student_id, student.name).all();
    certificates = results || [];
  } catch {}

  const certByEnrolment = new Map();
  const certByCourse = new Map();
  for (const cert of certificates) {
    if (cert.enrolment_id) certByEnrolment.set(cert.enrolment_id, cert);
    if (cert.course) certByCourse.set(cert.course, cert);
  }

  // Payment history for this student only. Never match on name.
  let payments = [];
  try {
    const { results } = await env.DB.prepare(`
      SELECT reference, amount_paid, balance_due, plan, channel, paid_at, status
      FROM payments
      WHERE status = 'success' AND (student_id = ? OR (student_id IS NULL AND phone = ?))
      ORDER BY paid_at DESC
    `).bind(student.student_id, student.phone).all();
    payments = results || [];
  } catch {}

  // Refunds and waivers are ledger adjustments, not payment rows.
  let adjustments = [];
  try {
    const { results } = await env.DB.prepare(`
      SELECT l.reference, l.kind, l.amount_kobo, l.note, l.created_at,
             l.enrolment_id, e.course_title
      FROM ledger_entries l
      LEFT JOIN enrolments e ON e.enrolment_id = l.enrolment_id
      WHERE l.student_id = ? AND l.kind IN ('refund', 'waiver')
      ORDER BY l.created_at DESC, l.id DESC
    `).bind(student.student_id).all();
    adjustments = results || [];
  } catch {}

  // Capstone submissions are per course. Legacy rows map to the student's first
  // enrolment through migration 010.
  const projectByEnrolment = new Map();
  try {
    const { results } = await env.DB.prepare(`
      SELECT enrolment_id, project_title, project_url, notes, status,
             trainer_feedback, submitted_at, reviewed_at
      FROM project_submissions WHERE student_id = ?
    `).bind(student.student_id).all();
    for (const row of results || []) {
      if (row.enrolment_id) projectByEnrolment.set(row.enrolment_id, row);
    }
  } catch {}

  // Attendance is per course too. Count and keep the latest 30 dates for each.
  const attendanceByEnrolment = new Map();
  try {
    const { results } = await env.DB.prepare(`
      SELECT enrolment_id, date, status FROM attendance
      WHERE student_id = ? ORDER BY date DESC
    `).bind(student.student_id).all();
    for (const row of results || []) {
      if (!row.enrolment_id) continue;
      const entry = attendanceByEnrolment.get(row.enrolment_id) || { total: 0, attended: 0, logs: [] };
      entry.total += 1;
      if (row.status === "present") entry.attended += 1;
      if (entry.logs.length < 30) entry.logs.push({ date: row.date, status: row.status });
      attendanceByEnrolment.set(row.enrolment_id, entry);
    }
  } catch {}

  // Topic ticks are per enrolment. Older databases without the table still load.
  const topicsByEnrolment = new Map();
  try {
    const { results } = await env.DB.prepare(
      "SELECT enrolment_id, topic_index FROM topic_progress WHERE student_id = ? ORDER BY topic_index ASC",
    ).bind(student.student_id).all();
    for (const row of results || []) {
      if (!row.enrolment_id) continue;
      const list = topicsByEnrolment.get(row.enrolment_id) || [];
      list.push(Number(row.topic_index));
      topicsByEnrolment.set(row.enrolment_id, list);
    }
  } catch {}

  const emptyAttendance = () => ({
    total_classes: 0,
    attended_classes: 0,
    percentage: 0,
    logs: [],
  });

  // Every course this student holds, with the money for that course derived from
  // the ledger. A second course is a second enrolment, not a second student.
  let enrolments = [];
  try {
    const { results } = await env.DB.prepare(`
      SELECT e.enrolment_id, e.course_slug, e.course_title, e.batch_schedule,
             e.status, e.enrolled_at, e.total_fee_kobo,
             COALESCE(SUM(
               CASE WHEN l.kind IN ('payment', 'waiver') THEN l.amount_kobo
                    WHEN l.kind = 'refund' THEN -l.amount_kobo
                    ELSE 0 END
             ), 0) AS settled_kobo
      FROM enrolments e
      LEFT JOIN ledger_entries l ON l.enrolment_id = e.enrolment_id
      WHERE e.student_id = ?
      GROUP BY e.enrolment_id
      ORDER BY e.enrolled_at ASC, e.enrolment_id ASC
    `).bind(student.student_id).all();

    enrolments = (results || []).map((row) => {
      const meta = config.courseCatalog ? config.courseCatalog[row.course_slug] : null;
      const totalFee = Math.round(Number(row.total_fee_kobo || 0) / 100);
      const amountPaid = Math.round(Number(row.settled_kobo || 0) / 100);
      return {
        enrolment_id: row.enrolment_id,
        course_slug: row.course_slug,
        course_title: row.course_title,
        batch_schedule: row.batch_schedule || "Schedule assigned on Day 1",
        status: row.status,
        enrolled_at: row.enrolled_at,
        total_fee: totalFee,
        amount_paid: amountPaid,
        balance_due: Math.max(0, totalFee - amountPaid),
        duration: meta?.duration || "6 weeks",
        level: meta?.level || "Beginner",
        outcomes: meta?.outcomes || [],
        tools: meta?.tools || [],
        modules: Array.isArray(meta?.modules) ? meta.modules : [],
        final_project: meta?.finalProject || "",
        certificate:
          certByEnrolment.get(row.enrolment_id) ||
          certByCourse.get(row.course_title) ||
          null,
        attendance: (() => {
          const entry = attendanceByEnrolment.get(row.enrolment_id);
          if (!entry) return emptyAttendance();
          return {
            total_classes: entry.total,
            attended_classes: entry.attended,
            percentage: entry.total ? Math.round((entry.attended / entry.total) * 100) : 0,
            logs: entry.logs,
          };
        })(),
        project_submission: projectByEnrolment.get(row.enrolment_id) || null,
        topic_progress: (() => {
          const map = {};
          for (const idx of topicsByEnrolment.get(row.enrolment_id) || []) map[idx] = true;
          return map;
        })(),
      };
    });
  } catch (error) {
    console.error("Portal enrolment lookup error:", error);
  }

  // Keep the old single-course fields for cached dashboard bundles. They point at
  // the active course when there is one, otherwise the first course on record.
  // Nothing course-specific is read from the student row (migration 015).
  const primary = enrolments.find((item) => item.status === "active") || enrolments[0] || null;
  const primaryMeta = primary;

  const attendance = primary?.attendance || emptyAttendance();
  const projectSubmission = primary?.project_submission || null;

  // Keep one top-level certificate for older dashboard bundles, but only when it
  // belongs to the course the bundle is showing. Every enrolment also carries its
  // own certificate, so a completed second course still appears on its card.
  certificate = primary?.certificate || null;

  return jsonResponse({
    ok: true,
    student: {
      student_id: student.student_id,
      name: student.name,
      phone: student.phone,
      email: student.email,
      course_slug: primary?.course_slug || "",
      course_title: primary?.course_title || "",
      total_fee: primary?.total_fee ?? 0,
      amount_paid: primary?.amount_paid ?? 0,
      balance_due: primary?.balance_due ?? 0,
      batch_schedule: primary?.batch_schedule || "Schedule assigned on Day 1",
      status: primary?.status || student.status,
      enrolled_at: primary?.enrolled_at || student.enrolled_at,
      duration: primaryMeta?.duration || "6 weeks",
      level: primaryMeta?.level || "Beginner",
      outcomes: primaryMeta?.outcomes || [],
      tools: primaryMeta?.tools || [],
      modules: primaryMeta?.modules || [],
      final_project: primaryMeta?.final_project || "",
      enrolments,
      certificate,
      payments,
      adjustments,
      project_submission: projectSubmission,
      attendance,
    },
  });
}
