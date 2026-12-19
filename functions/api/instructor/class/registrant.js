// POST /api/instructor/class/registrant — Host adds or pre-confirms a registrant.
// Stores a hashed access token and marks confirmed_at immediately without spending email quota.

import { isValidEmail, normalizeEmail, verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import {
  currentWebinarSession,
  deriveNameFromEmail,
  isWebinarHost,
  makeWebinarToken,
  webinarHostEmail,
} from "../../../lib/webinar.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse({ ok: false, message: "Sign in as the webinar host to manage registrants." }, 401);
  }

  if (!isWebinarHost(env, session)) {
    const message = session.email
      ? "Only the configured webinar host can add registrants."
      : `Sign in with ${webinarHostEmail(env)} to add registrants.`;
    return jsonResponse({ ok: false, message }, 403);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const email = normalizeEmail(String(body.email || "").slice(0, 200));
  if (!isValidEmail(email)) {
    return jsonResponse({ ok: false, message: "Please enter a valid email address." }, 400);
  }

  const rawName = String(body.name || "").replace(/[\r\n]+/g, " ").trim().slice(0, 80);
  const name = rawName || deriveNameFromEmail(email);
  const current = await currentWebinarSession(env.DB).catch(() => null);

  try {
    const existing = await env.DB.prepare(
      `SELECT id, confirmed_at, revoked_at FROM webinar_registrations WHERE email = ?`,
    )
      .bind(email)
      .first();

    let registrationId = Number(existing?.id || 0);
    if (existing) {
      await env.DB.prepare(
        `UPDATE webinar_registrations
         SET name = CASE WHEN ? = '' THEN name ELSE ? END,
             confirmed_at = COALESCE(confirmed_at, datetime('now')),
             verified_at = COALESCE(verified_at, datetime('now')),
             revoked_at = NULL,
             unsubscribed_at = NULL
         WHERE id = ?`,
      )
        .bind(rawName, name, existing.id)
        .run();
    } else {
      const { hash } = await makeWebinarToken();
      const inserted = await env.DB.prepare(
        `INSERT INTO webinar_registrations (email, name, token_hash, confirmed_at, verified_at)
         VALUES (?, ?, ?, datetime('now'), datetime('now'))`,
      )
        .bind(email, name, hash)
        .run();
      registrationId = Number(inserted?.meta?.last_row_id || 0);
    }

    // Give the person a verified seat for the current webinar when one exists.
    let booked = false;
    if (registrationId && current?.id && (current.status === "live" || current.status === "scheduled")) {
      await env.DB.prepare(
        `INSERT INTO webinar_bookings (session_id, registration_id, verified_at)
         VALUES (?, ?, datetime('now'))
         ON CONFLICT(session_id, registration_id) DO UPDATE SET
           verified_at = COALESCE(webinar_bookings.verified_at, excluded.verified_at),
           cancelled_at = NULL`,
      )
        .bind(current.id, registrationId)
        .run();
      booked = true;
    }

    if (existing) {
      return jsonResponse({
        ok: true,
        added: false,
        booked,
        message: existing.revoked_at
          ? `Restored and confirmed ${email}.`
          : `Confirmed ${email}.`,
      });
    }

    return jsonResponse({
      ok: true,
      added: true,
      booked,
      message: `Added and confirmed ${email}.`,
    });
  } catch (error) {
    console.error("webinar manual registrant failed:", error);
    return jsonResponse({ ok: false, message: "Could not save registrant. Please try again." }, 500);
  }
}
