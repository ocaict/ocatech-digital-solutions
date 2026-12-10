// GET /api/instructor/class/status — Get current class status.
// Requires staff authentication (existing portal session).
import { jsonResponse } from "../../../lib/seminar-verify.js";

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  try {
    const row = await env.DB.prepare("SELECT status, started_at, ended_at, updated_at FROM class_status WHERE id = 1")
      .first();

    if (!row) {
      return jsonResponse({ ok: false, message: "Class status not initialized." }, 500);
    }

    return jsonResponse({
      ok: true,
      status: row.status,
      started_at: row.started_at,
      ended_at: row.ended_at,
      updated_at: row.updated_at,
    });
  } catch (error) {
    console.error("class status failed:", error);
    return jsonResponse({ ok: false, message: "Failed to get class status." }, 500);
  }
}
