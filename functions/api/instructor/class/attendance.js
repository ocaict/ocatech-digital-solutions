// GET /api/instructor/class/attendance — Registrations and current-session attendance.
// Staff only. Webinar attendance is stored separately from student portal progress.

import { verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import { currentWebinarSession } from "../../../lib/webinar.js";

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
    const live = await currentWebinarSession(env.DB);

    const registrations = await env.DB.prepare(
      `SELECT id, name, email, created_at, last_joined_at, confirmed_at, unsubscribed_at
       FROM webinar_registrations
       WHERE revoked_at IS NULL
       ORDER BY created_at DESC
       LIMIT 300`,
    ).all();

    let attendance = { results: [] };
    if (live?.id) {
      attendance = await env.DB.prepare(
        `SELECT name, email, joined_at
         FROM webinar_attendance
         WHERE session_id = ?
         ORDER BY joined_at ASC`,
      )
        .bind(live.id)
        .all();
    }

    return jsonResponse({
      ok: true,
      session: live
        ? { id: live.id, title: live.title, status: live.status, startedAt: live.started_at, endedAt: live.ended_at }
        : null,
      registrations: registrations.results || [],
      attendance: attendance.results || [],
    });
  } catch (error) {
    console.error("webinar attendance failed:", error);
    return jsonResponse({ ok: false, message: "Failed to get attendance." }, 500);
  }
}
