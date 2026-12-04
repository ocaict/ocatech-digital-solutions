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

  try {
    // Materials belong to the courses the student is actually enrolled on. The
    // student row only keeps the primary course for older portal bundles.
    const { results: enrolmentRows } = await env.DB.prepare(`
      SELECT course_slug, course_title
      FROM enrolments
      WHERE student_id = ? AND status = 'active'
      ORDER BY enrolled_at ASC, enrolment_id ASC
    `).bind(student.student_id).all();

    const courses = (enrolmentRows || []).length > 0
      ? enrolmentRows
      : [{ course_slug: student.course_slug, course_title: student.course_title }];

    const slugs = [...new Set(courses.map((course) => course.course_slug).filter(Boolean))];
    const courseFilter = slugs.length > 0
      ? `course_slug IN (${slugs.map(() => "?").join(", ")}) OR course_slug = 'all'`
      : `course_slug = 'all'`;

    const { results } = await env.DB.prepare(`
      SELECT id, course_slug, week_num, title, description, download_url, file_type, created_at
      FROM materials
      WHERE ${courseFilter}
      ORDER BY course_slug ASC, week_num ASC, id ASC
    `).bind(...slugs).all();

    return jsonResponse({
      ok: true,
      course_slug: student.course_slug,
      course_title: student.course_title,
      courses,
      materials: results || [],
    });
  } catch (err) {
    console.error("Portal materials error:", err);
    return jsonResponse({ ok: false, message: "Could not load materials." }, 500);
  }
}
