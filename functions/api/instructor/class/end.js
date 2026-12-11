// POST /api/instructor/class/end — End the live class.
// Requires staff authentication (existing portal session).
// Sets class_status to 'ended'.
import { jsonResponse } from "../../../lib/seminar-verify.js";
import { isValidEmail, verifyAdminSession, ADMIN_COOKIE_NAME } from "../../../lib/auth.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  // Require staff authentication
  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse({ ok: false, message: "Staff sign-in required." }, 401);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const email = String(body.email || "").trim().toLowerCase().slice(0, 200);

  const staffEmail = session.email || email;

  if (!staffEmail || !isValidEmail(staffEmail)) {
    return jsonResponse({ ok: false, message: "Staff email not found in session." }, 401);
  }

  try {
    const now = new Date().toISOString();
    await env.DB.prepare(`
      UPDATE class_status SET status = 'ended', ended_at = ?, updated_at = ?
      WHERE id = 1
    `).bind(now, now).run();

    return jsonResponse({
      ok: true,
      message: "Class ended.",
      status: "ended",
    });
  } catch (error) {
    console.error("class end failed:", error);
    return jsonResponse({ ok: false, message: "Failed to end class." }, 500);
  }
}
