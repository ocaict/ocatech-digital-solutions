// POST /api/webinar/revoke — Revoke a registration's join token (host only).
// Body: { email }
// Sets revoked_at timestamp so the link stops working.

import { verifyAdminSession } from "../../lib/auth.js";
import { jsonResponse } from "../../lib/seminar-verify.js";
import {
  currentWebinarSession,
  isWebinarHost,
  promoteNextWaitlisted,
} from "../../lib/webinar.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse({ ok: false, message: "Staff sign-in required." }, 401);
  }

  if (!isWebinarHost(env, session)) {
    return jsonResponse({ ok: false, message: "Only the webinar host can revoke links." }, 403);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const email = String(body.email || "").trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse({ ok: false, message: "Valid email required." }, 400);
  }

  const restore = body.restore === true;

  try {
    if (restore) {
      const result = await env.DB.prepare(
        `UPDATE webinar_registrations SET revoked_at = NULL WHERE email = ? AND revoked_at IS NOT NULL`,
      ).bind(email).run();

      if (Number(result?.meta?.changes || 0) === 0) {
        return jsonResponse({ ok: false, message: "No revoked registration found for that email." }, 404);
      }

      return jsonResponse({ ok: true, message: "Access restored." });
    }

    const result = await env.DB.prepare(
      `UPDATE webinar_registrations SET revoked_at = datetime('now') WHERE email = ? AND revoked_at IS NULL`,
    ).bind(email).run();

    if (Number(result?.meta?.changes || 0) === 0) {
      return jsonResponse({ ok: false, message: "No active registration found for that email." }, 404);
    }

    // Revoking frees any seat this registration held: offer it to the next
    // person on the current webinar's waitlist.
    let promotedEmail = "";
    try {
      const current = await currentWebinarSession(env.DB).catch(() => null);
      if (current && current.status !== "ended" && !current.cancelled_at) {
        const promoted = await promoteNextWaitlisted(env.DB, current);
        if (promoted?.registration_id) {
          const promotedRow = await env.DB.prepare(
            "SELECT email FROM webinar_registrations WHERE id = ?",
          )
            .bind(promoted.registration_id)
            .first();
          promotedEmail = promotedRow?.email || "";
          if (promotedEmail) {
            console.log("WEBINAR: waitlist promoted after revocation", {
              sessionId: current.id,
              registrationId: promoted.registration_id,
              email: promotedEmail,
            });
          }
        }
      }
    } catch (promotionError) {
      console.error("webinar waitlist promotion after revocation failed:", promotionError);
    }

    return jsonResponse({
      ok: true,
      promotedEmail,
      message: promotedEmail
        ? `Access revoked. ${promotedEmail} was moved off the waitlist into the freed seat.`
        : "Access revoked.",
    });
  } catch (error) {
    console.error("webinar revoke failed:", error);
    return jsonResponse({ ok: false, message: restore ? "Failed to restore access." : "Failed to revoke access." }, 500);
  }
}