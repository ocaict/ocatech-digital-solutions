// Account sign-in with email + password.
//
// Design notes:
//   - One generic error for unknown email and wrong password (no account enumeration).
//   - Per-account lockout, plus a per-IP ceiling (OWASP).
//   - The password check always runs, even for an unknown email, so timing does not
//     reveal whether the account exists.
//   - Accounts are the sign-in identity (migration 032). A student row created at
//     the desk before accounts existed is matched and linked on first sign-in.

import {
  jsonResponse,
  normalizeEmail,
  isValidEmail,
  hashSecret,
  verifySecret,
  pinIterations,
  createSessionCookie,
  createAdminCookie,
  hashIp,
  countFailures,
  countIpFailures,
  logAttempt,
  clearFailures,
  LOCKOUT_FAILURES,
  LOCKOUT_WINDOW_MS,
  IP_FAILURE_CEILING,
  IP_WINDOW_MS,
} from "../../lib/auth.js";
import {
  findAccountByEmail,
  ensureAccountForStudent,
  createAccountSession,
} from "../../lib/accounts.js";
import { createAdminSession } from "../../lib/auth.js";

const GENERIC_ERROR = "Email or password is incorrect.";
const LOCKOUT_ERROR = "Too many attempts. Please wait 15 minutes, or message us on WhatsApp.";

// Built once per isolate and reused, so an unknown email costs the same as a real one.
let dummyHash = null;
async function getDummyHash(iterations) {
  if (!dummyHash) dummyHash = await hashSecret("timing-equaliser-not-a-real-password", iterations);
  return dummyHash;
}

// Staff sign in with the same email + password form as everyone else.
// Returns a Response on success, or null when the details are not a staff match.
async function tryStaffLogin(context, email, password) {
  const { request, env } = context;
  const ipHash = await hashIp(request, env.IP_SALT || "local");
  const iterations = pinIterations(env);

  let member = null;
  try {
    const [acctFailures, ipFailures] = await Promise.all([
      countFailures(env.DB, "staff", email, LOCKOUT_WINDOW_MS),
      countIpFailures(env.DB, "staff", ipHash, IP_WINDOW_MS),
    ]);
    if (acctFailures >= LOCKOUT_FAILURES || ipFailures >= IP_FAILURE_CEILING) {
      return jsonResponse({ ok: false, message: LOCKOUT_ERROR }, 429, { "Retry-After": "900" });
    }
  } catch (error) {
    console.error("staff login throttle check failed:", error);
  }

  try {
    member = await env.DB
      .prepare("SELECT staff_id, name, email, role, password_hash, active FROM staff WHERE lower(trim(email)) = ?")
      .bind(email)
      .first();
  } catch (error) {
    console.error("staff login lookup failed:", error);
    return null;
  }

  const storedHash = member?.password_hash || (await getDummyHash(iterations));
  const check = await verifySecret(password, storedHash, { iterations });
  if (!member || !check.ok) return null;

  if (Number(member.active) !== 1) {
    return jsonResponse({ ok: false, message: "This staff account has been disabled." }, 403);
  }

  if (check.needsRehash) {
    try {
      const upgraded = await hashSecret(password, iterations);
      await env.DB.prepare("UPDATE staff SET password_hash = ? WHERE staff_id = ?")
        .bind(upgraded, member.staff_id).run();
    } catch (error) {
      console.error("staff password rehash failed:", error);
    }
  }

  await env.DB.prepare("UPDATE staff SET last_login_at = datetime('now') WHERE staff_id = ?")
    .bind(member.staff_id).run().catch(() => {});
  await logAttempt(env.DB, "staff", email, ipHash, "success");

  const actorLabel = `${member.name} (${member.role})`;
  const token = await createAdminSession(env.DB, {
    role: member.role,
    staffId: member.staff_id,
    actor: actorLabel,
  });
  await env.DB
    .prepare("INSERT INTO admin_audit (actor, action, target, detail) VALUES (?, ?, ?, ?)")
    .bind(actorLabel, "staff-login", member.staff_id, null)
    .run()
    .catch(() => {});

  return jsonResponse({
    ok: true,
    role: "staff",
    staff: { name: member.name, role: member.role },
    redirect: "/staff/",
  }, 200, { "Set-Cookie": createAdminCookie(token) });
}

async function readBody(request) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return request.json().catch(() => ({}));
  }
  const form = await request.formData().catch(() => null);
  return form ? Object.fromEntries(form.entries()) : {};
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Sign-in is temporarily unavailable." }, 503);
  }

  const body = await readBody(request);
  const email = normalizeEmail(body.email || body.identifier);
  const password = String(body.password || body.secret || "").slice(0, 200);

  if (!email || !password) {
    return jsonResponse({ ok: false, message: "Enter your email address and password." }, 400);
  }
  if (!isValidEmail(email)) {
    return jsonResponse({ ok: false, message: GENERIC_ERROR }, 401);
  }

  const iterations = pinIterations(env);
  const ipHash = await hashIp(request, env.IP_SALT || "local");

  // Throttle before touching the database lookup.
  try {
    const [accountFailures, ipFailures] = await Promise.all([
      countFailures(env.DB, "student-password", email, LOCKOUT_WINDOW_MS),
      countIpFailures(env.DB, "student-password", ipHash, IP_WINDOW_MS),
    ]);
    if (accountFailures >= LOCKOUT_FAILURES || ipFailures >= IP_FAILURE_CEILING) {
      return jsonResponse({ ok: false, message: LOCKOUT_ERROR }, 429, { "Retry-After": "900" });
    }
  } catch (error) {
    console.error("password login throttle check failed:", error);
  }

  let account = null;
  let student = null;
  try {
    account = await findAccountByEmail(env.DB, email);
    if (!account) {
      // Legacy path: a student enrolled before accounts existed, or a test row.
      student = await env.DB
        .prepare(
          `SELECT student_id, name, phone, email, status, email_verified_at, password_hash, account_id
           FROM students WHERE lower(trim(email)) = ?`,
        )
        .bind(email)
        .first();
    }
  } catch (error) {
    console.error("password login lookup failed:", error);
    return jsonResponse({ ok: false, message: "A server error occurred. Please try again." }, 500);
  }

  const stored = account?.password_hash || student?.password_hash || (await getDummyHash(iterations));
  const verification = await verifySecret(password, stored, { iterations });

  if ((!account && !student) || !verification.ok) {
    // Same form for staff: check the staff table before giving up.
    const staffResponse = await tryStaffLogin(context, email, password);
    if (staffResponse && staffResponse.ok) return staffResponse;
    if (staffResponse && staffResponse.status === 429) return staffResponse;
    await logAttempt(env.DB, "student-password", email, ipHash, "fail");
    return jsonResponse({ ok: false, message: GENERIC_ERROR }, 401);
  }

  if (!account) {
    // Student found first; create or link the account after a correct password.
    if (!student.email_verified_at) {
      return jsonResponse({
        ok: false,
        message: "This account is not set up yet. Create an account at /portal/register/ with this email, or message us on WhatsApp.",
      }, 403);
    }
    if (student.status === "suspended" || student.status === "archived") {
      return jsonResponse({
        ok: false,
        message: "This account is not active. Please speak with centre management.",
      }, 403);
    }
    try {
      account = await ensureAccountForStudent(env.DB, student, {
        passwordHash: student.password_hash,
        verified: true,
      });
    } catch (error) {
      console.error("login account link failed:", error);
    }
    if (!account) {
      return jsonResponse({ ok: false, message: "A server error occurred during sign-in." }, 500);
    }
  } else {
    // These states are only disclosed after the password is correct.
    if (!account.email_verified_at) {
      return jsonResponse({
        ok: false,
        needsVerification: true,
        message: "Confirm your email address first. Enter the 6-digit code we emailed you.",
      }, 403);
    }
    if (account.status !== "active") {
      return jsonResponse({
        ok: false,
        message: "This account is not active. Please speak with centre management.",
      }, 403);
    }
    try {
      const linked = await env.DB
        .prepare("SELECT student_id, status FROM students WHERE account_id = ?")
        .bind(account.id)
        .first();
      if (linked && (linked.status === "suspended" || linked.status === "archived")) {
        return jsonResponse({
          ok: false,
          message: "This account is not active. Please speak with centre management.",
        }, 403);
      }
      if (linked) student = linked;
    } catch (error) {
      console.error("login linked student check failed:", error);
    }
  }

  await clearFailures(env.DB, "student-password", email);
  await logAttempt(env.DB, "student-password", email, ipHash, "success");

  // Upgrade the stored hash if the iteration count has moved on.
  if (verification.needsRehash) {
    try {
      const upgraded = await hashSecret(password, iterations);
      await env.DB.prepare("UPDATE accounts SET password_hash = ? WHERE id = ?").bind(upgraded, account.id).run();
      if (student?.student_id) {
        await env.DB.prepare("UPDATE students SET password_hash = ? WHERE student_id = ?")
          .bind(upgraded, student.student_id).run();
      }
    } catch (error) {
      console.error("password rehash failed:", error);
    }
  }

  try {
    const token = await createAccountSession(env.DB, account.id);
    await env.DB.prepare("UPDATE accounts SET last_login_at = datetime('now') WHERE id = ?").bind(account.id).run().catch(() => {});
    return jsonResponse({
      ok: true,
      role: "learner",
      account: { id: account.id, name: account.name, email: account.email },
      student: student?.student_id ? { student_id: student.student_id, name: student.name || account.name } : null,
    }, 200, { "Set-Cookie": createSessionCookie(token) });
  } catch (error) {
    console.error("session creation failed:", error);
    return jsonResponse({ ok: false, message: "A server error occurred during sign-in." }, 500);
  }
}
