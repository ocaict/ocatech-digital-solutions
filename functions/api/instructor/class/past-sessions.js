// GET /api/instructor/class/past-sessions — List past webinar sessions with counts.
// Staff only.

import { verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse({ ok: false, message: "Staff sign-in required." }, 401);
  }

  try {
    const pastSessions = await env.DB.prepare(
      `SELECT id, title, status, started_at, ended_at, scheduled_at, scheduled_end_at, max_registrants,
              (SELECT COUNT(*) FROM webinar_attendance WHERE session_id = webinar_sessions.id) AS attendanceCount
       FROM webinar_sessions
       WHERE status = 'ended'
       ORDER BY ended_at DESC
       LIMIT 20`
    ).all();

    return jsonResponse({
      ok: true,
      pastSessions: pastSessions.results || [],
    });
  } catch (error) {
    console.error("past sessions failed:", error);
    return jsonResponse({ ok: false, message: "Failed to get past sessions." }, 500);
  }
}