// GET/POST /api/staff/accept
//
// Staff set their password from an invite link. GET checks the token so the
// page can show who the invite is for. POST sets the password and activates
// the staff row. The token is single use and expires after 7 days.

import {
  jsonResponse,
  isSameOrigin,
  validatePassword,
  hashSecret,
  pinIterations,
} from "../../lib/auth.js";
import { findStaffInvite, acceptStaffInvite } from "../../lib/staff-invites.js";

const INVALID_INVITE = "This invite link is no longer valid. Ask the centre owner to send a new one.";

async function readBody(request) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return request.json().catch(() => ({}));
  }
  const form = await request.formData().catch(() => null);
  return form ? Object.fromEntries(form.entries()) : {};
}

async function audit(env, actor, action, target, detail) {
  try {
    await env.DB
      .prepare("INSERT INTO admin_audit (actor, action, target, detail) VALUES (?, ?, ?, ?)")
      .bind(actor || null, action, target || null, detail ? JSON.stringify(detail).slice(0, 1000) : null)
      .run();
  } catch (error) {
    console.error("staff accept audit write failed:", error);
  }
}

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!env.DB) return jsonResponse({ ok: false, message: "Service is temporarily unavailable." }, 503);

  const token = new URL(request.url).searchParams.get("token") || "";
  const invite = await findStaffInvite(env.DB, token);
  if (!invite) return jsonResponse({ ok: false, message: INVALID_INVITE }, 400);

  return jsonResponse({
    ok: true,
    staff: { name: invite.name, email: invite.email, role: invite.role },
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env.DB) return jsonResponse({ ok: false, message: "Service is temporarily unavailable." }, 503);
  if (!isSameOrigin(request)) return jsonResponse({ ok: false, message: "Request blocked." }, 403);

  const body = await readBody(request);
  const token = String(body.token || "").trim();
  const password = String(body.password || "").slice(0, 200);

  if (!token || !password) {
    return jsonResponse({ ok: false, message: "Enter a password to continue." }, 400);
  }

  const invite = await findStaffInvite(env.DB, token);
  if (!invite) return jsonResponse({ ok: false, message: INVALID_INVITE }, 400);

  const passwordError = validatePassword(password, { email: invite.email });
  if (passwordError) return jsonResponse({ ok: false, message: passwordError }, 400);

  let staff = null;
  try {
    const passwordHash = await hashSecret(password, pinIterations(env));
    staff = await acceptStaffInvite(env.DB, token, passwordHash);
  } catch (error) {
    console.error("staff invite accept failed:", error);
    return jsonResponse({ ok: false, message: "Could not set the password. Please try again." }, 500);
  }
  if (!staff) return jsonResponse({ ok: false, message: INVALID_INVITE }, 400);

  await audit(env, `${staff.name} (${staff.role})`, "staff-invite-accepted", staff.staff_id, { role: staff.role });

  return jsonResponse({
    ok: true,
    message: "Password set. Sign in with your email and password.",
    redirect: "/portal/login/",
  });
}
