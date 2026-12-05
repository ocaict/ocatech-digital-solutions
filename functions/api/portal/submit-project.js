import {
  COOKIE_NAME,
  jsonResponse,
  clean,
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

  const title = clean(body.project_title, 120);
  const url = clean(body.project_url, 400);
  const notes = clean(body.notes, 500);
  const requestedEnrolmentId = clean(body.enrolment_id, 60);

  if (!title || title.length < 3) {
    return jsonResponse({ ok: false, message: "Please enter your capstone project title." }, 400);
  }

  if (!url || (!/^https?:\/\//i.test(url) && !url.startsWith("/api/portal/files/"))) {
    return jsonResponse({ ok: false, message: "Please provide a valid project URL (e.g. GitHub, Google Drive, Figma, or upload a project file)." }, 400);
  }

  // A capstone belongs to one course. Without a course, only a single active
  // enrolment is unambiguous.
  let enrolment = null;
  if (requestedEnrolmentId) {
    enrolment = await env.DB.prepare(`
      SELECT enrolment_id, course_title, status FROM enrolments
      WHERE enrolment_id = ? AND student_id = ?
    `).bind(requestedEnrolmentId, student.student_id).first();
    if (!enrolment) {
      return jsonResponse({ ok: false, message: "That course is not on your account." }, 404);
    }
  } else {
    const { results } = await env.DB.prepare(`
      SELECT enrolment_id, course_title, status FROM enrolments
      WHERE student_id = ? AND status = 'active'
      ORDER BY enrolled_at ASC, enrolment_id ASC
    `).bind(student.student_id).all();
    const active = results || [];
    if (active.length === 0) {
      return jsonResponse({ ok: false, message: "You have no active course to submit a project for." }, 400);
    }
    if (active.length > 1) {
      return jsonResponse({ ok: false, message: "Choose which course this project is for." }, 400);
    }
    enrolment = active[0];
  }

  if (enrolment.status !== "active") {
    return jsonResponse({ ok: false, message: "This course is not active. Speak with the front desk." }, 400);
  }

  try {
    await env.DB.prepare(`
      INSERT INTO project_submissions (student_id, enrolment_id, project_title, project_url, notes, status, submitted_at)
      VALUES (?, ?, ?, ?, ?, 'pending', datetime('now'))
      ON CONFLICT(enrolment_id) DO UPDATE SET
        project_title = excluded.project_title,
        project_url = excluded.project_url,
        notes = excluded.notes,
        status = 'pending',
        submitted_at = datetime('now')
    `).bind(student.student_id, enrolment.enrolment_id, title, url, notes || null).run();

    return jsonResponse({
      ok: true,
      message: `${enrolment.course_title}: capstone project submitted. Your lead instructor will review your work.`,
      submission: {
        enrolment_id: enrolment.enrolment_id,
        course_title: enrolment.course_title,
        project_title: title,
        project_url: url,
        notes,
        status: "pending",
        submitted_at: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error("Project submission error:", err);
    return jsonResponse({ ok: false, message: "Failed to save submission. Please try again." }, 500);
  }
}
