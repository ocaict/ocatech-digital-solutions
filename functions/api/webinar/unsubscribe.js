// GET or POST /api/webinar/unsubscribe — Stop webinar reminder emails.
//
// GET only shows a confirmation page, because mail scanners and link
// previewers fetch every link with GET and would otherwise opt people out
// silently. POST does the work: either the visitor presses the button on that
// page, or their mail client sends `List-Unsubscribe=One-Click` with no Origin
// header. The signed link is the credential, so this route skips the
// same-origin guard in functions/worker.js.
//
// The personal join link is left working: people can still attend, and
// registering again turns reminders back on.

import { isValidEmail, normalizeEmail } from "../../lib/auth.js";
import { webinarActionPage } from "../../lib/webinar-email-actions.js";
import { verifyWebinarAction } from "../../lib/webinar.js";

function readLink(request) {
  const url = new URL(request.url);
  return {
    email: normalizeEmail(url.searchParams.get("e") || ""),
    signature: url.searchParams.get("s") || "",
    path: `${url.pathname}${url.search}`,
  };
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const { email, signature, path } = readLink(request);

  if (!env.DB) {
    return webinarActionPage({
      title: "This is unavailable right now",
      message: "Please try again in a moment.",
      status: 503,
    });
  }

  if (!isValidEmail(email) || !(await verifyWebinarAction(env, email, "unsubscribe", signature))) {
    return webinarActionPage({
      title: "This link is not valid",
      message: "The link may have been cut short by your email app. Register again and use the unsubscribe link in the new email.",
      status: 400,
    });
  }

  return webinarActionPage({
    title: "Stop webinar reminders?",
    message: "This stops reminder emails only. Your personal join link keeps working, so you can still attend any webinar.",
    form: { action: path, label: "Stop reminder emails" },
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return webinarActionPage({
      title: "This is unavailable right now",
      message: "Please try again in a moment.",
      status: 503,
    });
  }

  const { email, signature } = readLink(request);

  if (!isValidEmail(email) || !(await verifyWebinarAction(env, email, "unsubscribe", signature))) {
    return webinarActionPage({
      title: "This link is not valid",
      message: "The link may have been cut short by your email app. Register again and use the unsubscribe link in the new email.",
      status: 400,
    });
  }

  try {
    await env.DB.prepare(
      "UPDATE webinar_registrations SET unsubscribed_at = datetime('now') WHERE email = ?",
    )
      .bind(email)
      .run();
  } catch (error) {
    console.error("webinar unsubscribe failed:", error);
    return webinarActionPage({
      title: "We could not unsubscribe you",
      message: "Please try again in a moment.",
      status: 500,
    });
  }

  return webinarActionPage({
    title: "You are unsubscribed",
    message: "We will not send you any more webinar reminders. Your personal join link still works if you want to attend. If you change your mind, register again and confirm the new email.",
  });
}
