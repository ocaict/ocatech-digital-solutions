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
      `SELECT id, confirmed_at, revoked_at, webinar_session_id FROM webinar_registrations WHERE email = ?`,
    )
      .bind(email)
      .first();

    if (existing) {
      await env.DB.prepare(
        `UPDATE webinar_registrations
         SET name = CASE WHEN ? = '' THEN name ELSE ? END,
             confirmed_at = COALESCE(confirmed_at, datetime('now')),
             revoked_at = NULL,
             unsubscribed_at = NULL,
             webinar_session_id = COALESCE(?, webinar_session_id),
             is_paid = CASE WHEN ? = 1 THEN 0 ELSE is_paid END
         WHERE id = ?`,
      )
        .bind(
          rawName,
          name,
          current?.id ?? null,
          current?.id && existing.webinar_session_id && Number(existing.webinar_session_id) !== Number(current.id) ? 1 : 0,
          existing.id,
        )
        .run();

      return jsonResponse({
        ok: true,
        added: false,
        message: existing.revoked_at
          ? `Restored and confirmed ${email}.`
          : `Confirmed ${email}.`,
      });
    }

    const { hash } = await makeWebinarToken();
    await env.DB.prepare(
      `INSERT INTO webinar_registrations (email, name, token_hash, confirmed_at, webinar_session_id)
       VALUES (?, ?, ?, datetime('now'), ?)`,
    )
      .bind(email, name, hash, current?.id ?? null)
      .run();

    return jsonResponse({
      ok: true,
      added: true,
      message: `Added and confirmed ${email}.`,
    });
  } catch (error) {
    console.error("webinar manual registrant failed:", error);
    return jsonResponse({ ok: false, message: "Could not save registrant. Please try again." }, 500);
  }
}
