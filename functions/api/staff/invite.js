// POST /api/staff/invite
//
// Owner only. Invites a staff member by email. Either creates a new staff row
// (name, email, role) or resends the invite for an invited staff member
// (staff_id). The invite link lets them set a password on /staff/accept/.

import {
  jsonResponse,
  verifyAdminSession,
  isSameOrigin,
  normalizeEmail,
  isValidEmail,
  clean,
} from "../../lib/auth.js";
import { nextStaffId, issueStaffInvite } from "../../lib/staff-invites.js";
import { sendStaffInviteEmail } from "../../lib/account-mail.js";

const ROLES = new Set(["owner", "desk", "instructor"]);
const isOwnerRole = (session) => session?.role === "owner" || session?.role === "admin";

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
    console.error("staff invite audit write failed:", error);
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);
  if (!isSameOrigin(request)) return jsonResponse({ ok: false, message: "Request blocked." }, 403);

  const session = await verifyAdminSession(env.DB, request);
  if (!session) return jsonResponse({ ok: false, message: "Unauthorized" }, 401);
  if (!isOwnerRole(session)) {
    return jsonResponse({ ok: false, message: "Only the centre owner can invite staff." }, 403);
  }

  const body = await readBody(request);

  // Resend: staff_id given. New invite: name, email, role.
  const requestedStaffId = clean(body.staff_id, 40);
  let member = null;

  if (requestedStaffId) {
    member = await env.DB
      .prepare("SELECT staff_id, name, email, role, active, password_hash FROM staff WHERE staff_id = ?")
      .bind(requestedStaffId)
      .first()
      .catch(() => null);
    if (!member) return jsonResponse({ ok: false, message: "Staff member not found." }, 404);
    if (member.password_hash) {
      return jsonResponse({
        ok: false,
        message: "This staff member already has a password. They can use Forgot password on the sign-in page.",
      }, 409);
    }
  } else {
    const name = clean(body.name, 80);
    const email = normalizeEmail(body.email);
    const role = ROLES.has(body.role) ? body.role : "desk";

    if (!name || name.length < 2) {
      return jsonResponse({ ok: false, message: "Enter the staff member's full name." }, 400);
    }
    if (!isValidEmail(email)) {
      return jsonResponse({ ok: false, message: "Enter a valid staff email address." }, 400);
    }

    const existing = await env.DB
      .prepare("SELECT staff_id FROM staff WHERE lower(trim(email)) = ?")
      .bind(email)
      .first()
      .catch(() => null);
    if (existing) {
      return jsonResponse({ ok: false, message: "A staff account with that email already exists." }, 409);
    }

    const staffId = await nextStaffId(env.DB);
    await env.DB
      .prepare(
        `INSERT INTO staff (staff_id, name, email, role, password_hash, active)
         VALUES (?, ?, ?, ?, '', 0)`,
      )
      .bind(staffId, name, email, role)
      .run();
    member = { staff_id: staffId, name, email, role };
  }

  let token = "";
  try {
    ({ token } = await issueStaffInvite(env.DB, member.staff_id));
  } catch (error) {
    console.error("staff invite create failed:", error);
    return jsonResponse({ ok: false, message: "Could not create the invite. Please try again." }, 500);
  }

  const origin = new URL(request.url).origin;
  const inviteUrl = `${origin}/staff/accept/?token=${encodeURIComponent(token)}`;

  let emailed = false;
  try {
    emailed = await sendStaffInviteEmail(env, { staff: member, inviteUrl });
  } catch (error) {
    console.error("staff invite email failed:", error);
  }

  await audit(env, session.actor || session.name || "staff", "invite-staff", member.staff_id, {
    name: member.name,
    role: member.role,
    emailed: Boolean(emailed),
  });

  return jsonResponse({
    ok: true,
    emailed: Boolean(emailed),
    message: emailed
      ? `Invite sent to ${member.email}.`
      : `Email is not set up. Copy the link below and send it to ${member.email}.`,
    ...(emailed ? {} : { inviteUrl }),
    staff: {
      staff_id: member.staff_id,
      name: member.name,
      email: member.email,
      role: member.role,
    },
  });
}
