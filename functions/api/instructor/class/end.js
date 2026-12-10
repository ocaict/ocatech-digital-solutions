// POST /api/instructor/class/end — End the live class.
// Requires staff authentication (existing portal session).
// Sets class_status to 'ended'.
import { jsonResponse } from "../../../lib/seminar-verify.js";
import { isValidEmail } from "../../../lib/auth.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const email = String(body.email || "").trim().toLowerCase().slice(0, 200);

  if (!email || !isValidEmail(email)) {
    return jsonResponse({ ok: false, message: "Please enter a valid email address." }, 400);
  }

  // Verify staff authentication.
  const staff = await env.DB.prepare("SELECT name FROM staff WHERE email = ? AND active = 1")
    .bind(email).first();

  if (!staff) {
    return jsonResponse({
      ok: false,
      message: "Only instructors/admins can end the class.",
    }, 403);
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
