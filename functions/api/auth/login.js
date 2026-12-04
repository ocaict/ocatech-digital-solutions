// Student sign-in with email + password.
//
// Design notes:
//   - One generic error for unknown email and wrong password (no account enumeration).
//   - Per-account lockout, plus a per-IP ceiling (OWASP).
//   - The password check always runs, even for an unknown email, so timing does not
//     reveal whether the account exists.
//   - "Verified email" means the centre confirmed the address at enrolment and the
//     student completed activation with a desk-issued code.

import {
  jsonResponse,
  normalizeEmail,
  isValidEmail,
  hashSecret,
  verifySecret,
  pinIterations,
  createSession,
  createSessionCookie,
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

const GENERIC_ERROR = "Email or password is incorrect.";
const LOCKOUT_ERROR = "Too many attempts. Please wait 15 minutes, or message us on WhatsApp.";

// Built once per isolate and reused, so an unknown email costs the same as a real one.
let dummyHash = null;
async function getDummyHash(iterations) {
  if (!dummyHash) dummyHash = await hashSecret("timing-equaliser-not-a-real-password", iterations);
  return dummyHash;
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

  let student = null;
  try {
    student = await env.DB
      .prepare(
        `SELECT student_id, name, email, course_slug, course_title, balance_due, status,
                email_verified_at, password_hash
         FROM students WHERE lower(trim(email)) = ?`,
      )
      .bind(email)
      .first();
  } catch (error) {
    console.error("password login lookup failed:", error);
    return jsonResponse({ ok: false, message: "A server error occurred. Please try again." }, 500);
  }

  const stored = student?.password_hash || (await getDummyHash(iterations));
  const verification = await verifySecret(password, stored, { iterations });

  if (!student || !verification.ok) {
    await logAttempt(env.DB, "student-password", email, ipHash, "fail");
    return jsonResponse({ ok: false, message: GENERIC_ERROR }, 401);
  }

  // These states are only disclosed after the password is correct.
  if (!student.email_verified_at) {
    return jsonResponse({
      ok: false,
      message: "This account is not activated yet. Use the activation code from the centre desk, or message us on WhatsApp.",
    }, 403);
  }

  if (student.status === "suspended" || student.status === "archived") {
    return jsonResponse({
      ok: false,
      message: "This account is not active. Please speak with centre management.",
    }, 403);
  }

  await clearFailures(env.DB, "student-password", email);
  await logAttempt(env.DB, "student-password", email, ipHash, "success");

  // Upgrade the stored hash if the iteration count has moved on.
  if (verification.needsRehash) {
    try {
      const upgraded = await hashSecret(password, iterations);
      await env.DB
        .prepare("UPDATE students SET password_hash = ? WHERE student_id = ?")
        .bind(upgraded, student.student_id)
        .run();
    } catch (error) {
      console.error("password rehash failed:", error);
    }
  }

  try {
    const token = await createSession(env.DB, student.student_id);
    return jsonResponse({
      ok: true,
      student: {
        student_id: student.student_id,
        name: student.name,
        course_title: student.course_title,
        course_slug: student.course_slug,
        balance_due: student.balance_due,
      },
    }, 200, { "Set-Cookie": createSessionCookie(token) });
  } catch (error) {
    console.error("session creation failed:", error);
    return jsonResponse({ ok: false, message: "A server error occurred during sign-in." }, 500);
  }
}
