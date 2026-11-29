import {
  COOKIE_NAME,
  jsonResponse,
  getCookie,
  getStudentFromSession,
  ensurePortalTables,
} from "./auth-helper.js";

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);
  }

  await ensurePortalTables(env.DB);

  const token = getCookie(request, COOKIE_NAME);
  if (!token) {
    return jsonResponse({ ok: false, message: "Unauthenticated" }, 401);
  }

  const student = await getStudentFromSession(env.DB, token);
  if (!student) {
    return jsonResponse({ ok: false, message: "Session expired or invalid" }, 401);
  }

  try {
    const { results } = await env.DB.prepare(`
      SELECT id, week_num, title, description, download_url, file_type, created_at
      FROM materials
      WHERE course_slug = ? OR course_slug = 'all'
      ORDER BY week_num ASC, id ASC
    `).bind(student.course_slug).all();

    return jsonResponse({
      ok: true,
      course_slug: student.course_slug,
      course_title: student.course_title,
      materials: results || [],
    });
  } catch (err) {
    console.error("Portal materials error:", err);
    return jsonResponse({ ok: false, message: "Could not load materials." }, 500);
  }
}
