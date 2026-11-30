import {
  COOKIE_NAME,
  jsonResponse,
  clean,
  getCookie,
  getStudentFromSession,
  ensurePortalTables,
} from "./auth-helper.js";

export async function onRequestPost(context) {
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

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const title = clean(body.project_title, 120);
  const url = clean(body.project_url, 400);
  const notes = clean(body.notes, 500);

  if (!title || title.length < 3) {
    return jsonResponse({ ok: false, message: "Please enter your capstone project title." }, 400);
  }

  if (!url || (!/^https?:\/\//i.test(url) && !url.startsWith("/api/portal/files/"))) {
    return jsonResponse({ ok: false, message: "Please provide a valid project URL (e.g. GitHub, Google Drive, Figma, or upload a project file)." }, 400);
  }

  try {
    await env.DB.prepare(`
      INSERT INTO project_submissions (student_id, project_title, project_url, notes, status, submitted_at)
      VALUES (?, ?, ?, ?, 'pending', datetime('now'))
      ON CONFLICT(student_id) DO UPDATE SET
        project_title = excluded.project_title,
        project_url = excluded.project_url,
        notes = excluded.notes,
        status = 'pending',
        submitted_at = datetime('now')
    `).bind(student.student_id, title, url, notes || null).run();

    return jsonResponse({
      ok: true,
      message: "Capstone project submitted successfully! Your lead instructor will review your work.",
      submission: {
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
