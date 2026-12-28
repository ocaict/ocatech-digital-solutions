// Account emails: email confirmation codes and "you already have an account" notes.
// Uses the shared sender: the current Apps Script Gmail relay is tried first,
// and a verified Resend sender is the fallback. Sign-up stays closed when no
// sender is configured.

import { canEmailStudents, sendTransactionalEmail } from "./email.js";

const SITE_URL = "https://ict.ocatech.workers.dev";

export function accountEmailReady(env) {
  return canEmailStudents(env);
}

function fromAddress(env) {
  return env.RESEND_FROM ? env.RESEND_FROM.trim() : undefined;
}

const ROLE_LABELS = { owner: "Owner", desk: "Front desk", instructor: "Instructor" };

/** Invite a new staff member to set a password through a one-time link. */
export async function sendStaffInviteEmail(env, { staff, inviteUrl }) {
  if (!accountEmailReady(env)) return false;
  const roleLabel = ROLE_LABELS[staff.role] || "Staff";
  const text = [
    `Hello ${staff.name || "there"},`,
    "",
    "You have been invited to the OCATECH staff area.",
    "",
    `Role: ${roleLabel}`,
    "Open this link to set your password:",
    "",
    inviteUrl,
    "",
    "The link works once and expires in 7 days.",
    "After you set your password, sign in with your email and password.",
    "If you did not expect this, you can ignore this email.",
    "",
    `Sign in: ${SITE_URL}/portal/login/`,
    "OCATECH Digital Solutions · 62 New Market Road, Onitsha",
  ].join("\n");

  return sendTransactionalEmail(env, {
    from: fromAddress(env),
    fromName: "OCATECH Digital Solutions",
    to: staff.email,
    subject: "You are invited to the OCATECH staff area",
    text,
  });
}

export async function sendVerifyCodeEmail(env, { account, code, alreadyVerified = false }) {
  if (!accountEmailReady(env)) return false;
  const subject = alreadyVerified
    ? "Your OCATECH sign-in code"
    : "Confirm your OCATECH account";
  const intro = alreadyVerified
    ? "Use this code to sign in to your OCATECH account:"
    : "Use this code to confirm your new OCATECH account:";
  const text = [
    `Hello ${account.name || "there"},`,
    "",
    intro,
    "",
    `    ${code}`,
    "",
    "The code works once and expires in 15 minutes.",
    "If you did not ask for this, you can ignore this email.",
    "",
    `Sign in: ${SITE_URL}/portal/login/`,
    `Forgot your password? ${SITE_URL}/portal/reset/`,
    "",
    "Need help? Message us on WhatsApp: https://wa.me/2348165321429",
    "OCATECH Digital Solutions · 62 New Market Road, Onitsha",
  ].join("\n");

  return sendTransactionalEmail(env, {
    from: fromAddress(env),
    fromName: "OCATECH Digital Solutions",
    to: account.email,
    subject,
    text,
  });
}
