// GET /api/instructor/class/attendance — Get attendance records for current class.
// Requires staff authentication (existing portal session).
import { jsonResponse } from "../../../lib/seminar-verify.js";
import { verifyAdminSession } from "../../../lib/auth.js";

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  // Require staff authentication
  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse({ ok: false, message: "Staff sign-in required." }, 401);
  }

  try {
    const rows = await env.DB.prepare(`
      SELECT email, name, joined_at, left_at
      FROM class_attendance
      WHERE class_id = 'weekly'
      ORDER BY joined_at ASC
    `).all();

    return jsonResponse({
      ok: true,
      attendance: rows.results || [],
    });
  } catch (error) {
    console.error("class attendance failed:", error);
    return jsonResponse({ ok: false, message: "Failed to get attendance." }, 500);
  }
}
