// GET /api/webinar/confirm — Confirm a registration for reminder emails.
// The link is signed, so no login is needed.

import { isValidEmail, normalizeEmail } from "../../lib/auth.js";
import { webinarActionPage } from "../../lib/webinar-email-actions.js";
import { verifyWebinarAction } from "../../lib/webinar.js";

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.DB) {
    return webinarActionPage({
      title: "This is unavailable right now",
      message: "Please try again in a moment.",
      status: 503,
    });
  }

  const url = new URL(request.url);
  const email = normalizeEmail(url.searchParams.get("e") || "");
  const signature = url.searchParams.get("s") || "";

  if (!isValidEmail(email) || !(await verifyWebinarAction(env, email, "confirm", signature))) {
    return webinarActionPage({
      title: "This link is not valid",
      message: "The link may have been cut short by your email app. Register again to get a fresh one.",
      status: 400,
    });
  }

  let changes = 0;
  try {
    const updated = await env.DB.prepare(
      "UPDATE webinar_registrations SET confirmed_at = datetime('now'), unsubscribed_at = NULL WHERE email = ?",
    )
      .bind(email)
      .run();
    changes = Number(updated?.meta?.changes || 0);
  } catch (error) {
    console.error("webinar confirm failed:", error);
    return webinarActionPage({
      title: "We could not confirm your email",
      message: "Please try again in a moment.",
      status: 500,
    });
  }

  if (changes === 0) {
    return webinarActionPage({
      title: "That email is not registered",
      message: "Register on the webinar page first and we will send you a fresh link and confirmation.",
      status: 404,
      linkLabel: "Open the webinar page",
    });
  }

  return webinarActionPage({
    title: "Reminders are on",
    message: "We will email you before each webinar you register for. Register for the next webinar on the webinar page, and keep this email address confirmed for reminders.",
    linkLabel: "Open the webinar page",
  });
}
