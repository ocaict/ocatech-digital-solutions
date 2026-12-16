// POST /api/instructor/class/remind — Host sends a one-off webinar reminder.
// Guarded per session so the button cannot spam the list.

import { verifyAdminSession } from "../../../lib/auth.js";
import { jsonResponse } from "../../../lib/seminar-verify.js";
import { isWebinarHost } from "../../../lib/webinar.js";
import { sendWebinarReminderNow } from "../../../lib/webinar-reminders.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database unavailable." }, 503);
  }

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return jsonResponse({ ok: false, message: "Sign in as the webinar host to send a reminder." }, 401);
  }

  if (!isWebinarHost(env, session)) {
    return jsonResponse({ ok: false, message: "Only the webinar host can send a reminder." }, 403);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}
  const note = String(body.note || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);

  try {
    const result = await sendWebinarReminderNow(env, { note });
    if (!result.ok) {
      if (result.reason === "too-soon") {
        return jsonResponse({
          ok: false,
          message: `A reminder was sent recently. Try again in ${result.waitMinutes} minute${result.waitMinutes === 1 ? "" : "s"}.`,
        }, 429);
      }
      if (result.reason === "budget") {
        return jsonResponse({
          ok: false,
          message: "Daily email limit reached. Try again tomorrow or share the invite on WhatsApp.",
        }, 429);
      }
      if (result.reason === "no-recipients") {
        return jsonResponse({ ok: true, message: "No confirmed registrations to remind yet.", sent: 0 });
      }
      return jsonResponse({ ok: false, message: "There is no scheduled or live webinar to remind people about." }, 400);
    }

    const suffix = result.capped > 0
      ? ` (${result.capped} skipped because today’s daily email limit was reached.)`
      : "";
    return jsonResponse({
      ok: true,
      message: result.sent > 0
        ? `Reminder sent to ${result.sent} ${result.sent === 1 ? "person" : "people"}.${suffix}`
        : "No reminder was sent.",
      sent: result.sent,
      failed: result.failed || 0,
      capped: result.capped || 0,
    });
  } catch (error) {
    console.error("webinar remind now failed:", error);
    return jsonResponse({ ok: false, message: "Could not send the reminder. Please try again." }, 500);
  }
}
