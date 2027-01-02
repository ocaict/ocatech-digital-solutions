import { config } from "../../generated/chat-facts.mjs";
import {
  nextStudentId,
  recomputeStudentBalance,
  recomputeEnrolmentBalance,
  enrolmentIdFor,
  sendDailyPaymentDigest,
} from "../../lib/payments.js";
import {
  GROQ_CHAT_MODELS,
  GROQ_MODEL_SETTING,
  DEFAULT_GROQ_MODEL,
  isAllowedGroqModel,
  groqModelLabel,
  resolveGroqModel,
} from "../../lib/groq-models.js";
import { emailTransport, hasVerifiedResendSender, loadResendConfig } from "../../lib/email.js";
import {
  ADMIN_COOKIE_NAME,
  jsonResponse,
  clean,
  normalizePhone,
  normalizeEmail,
  isValidEmail,
  validatePassword,
  hashSecret,
  verifySecret,
  pinIterations,
  getCookie,
  clearAdminCookie,
  createAdminCookie,
  createAdminSession,
  verifyAdminSession,
  hashIp,
  countFailures,
  countIpFailures,
  logAttempt,
  tokenHash,
  sha256Hex,
  timingSafeEqual,
  LOCKOUT_FAILURES,
  LOCKOUT_WINDOW_MS,
  IP_FAILURE_CEILING,
  IP_WINDOW_MS,
} from "./auth-helper.js";
import { nextStaffId } from "../../lib/staff-invites.js";
import {
  findAccountByEmail,
  findAccountForStudent,
  issueAccountResetCode,
  revokeAccountSessions,
} from "../../lib/accounts.js";
import { checkLmsGraduateGate } from "../../lib/lms-certificates.js";
import { ensureStudentForAccount } from "../../lib/lms-enrol.js";
import { listVisibleCourses } from "../../lib/public-courses.js";

const encoder = new TextEncoder();
const OWNER_ONLY_POST = new Set([
  "refund", "waiver", "archive-student", "delete-student", "erase-student", "create-staff", "update-staff", "send-digest", "update-ai-model",
  "update-resend-config",
]);
const OWNER_ONLY_GET = new Set([
  "export-student", "staff-list", "audit-log", "ai-settings",
  "email-settings",
]);
const LEAD_UPDATE_STATUSES = new Set(["new", "contacted", "enrolled"]);
const DESK_PAYMENT_CHANNELS = new Set(["cash_at_center", "pos_at_center", "bank_transfer"]);
const isOwnerRole = (session) => session?.role === "owner" || session?.role === "admin";
const roleOf = (session) => (isOwnerRole(session) ? "owner" : (session?.role === "instructor" ? "instructor" : "desk"));
// Instructors can assign only to their own course scope; other student and payment actions stay desk/owner-only.
const INSTRUCTOR_BLOCKED_POST = new Set([
  "update-lead", "new-student", "record-payment", "add-enrolment", "update-enrolment",
  "withdraw-enrolment", "reset-pin", "reset-password", "graduate",
]);
const INSTRUCTOR_BLOCKED_GET = new Set(["leads", "student-receipt"]);

let dummyAdminHash = null;
async function getDummyHash(iterations) {
  if (!dummyAdminHash) {
    dummyAdminHash = await hashSecret("timing-equaliser-not-a-staff-password", iterations);
  }
  return dummyAdminHash;
}

/** Match both 0816... and 234816... formats stored across students and leads. */
function phoneVariants(phone) {
  const local = normalizePhone(phone);
  const e164Digits = local.startsWith("0") ? `234${local.slice(1)}` : local;
  return { local, e164Digits };
}

async function accountAssignmentCourses(db, session) {
  const courses = await listVisibleCourses(db);
  if (roleOf(session) !== "instructor") return courses;

  const staffId = String(session?.staff_id || "");
  if (!staffId) return [];
  const [ownedResult, groupResult] = await Promise.all([
    db.prepare(
      "SELECT course_slug FROM lms_courses WHERE is_custom = 1 AND created_by_staff_id = ?",
    ).bind(staffId).all(),
    db.prepare(
      "SELECT DISTINCT course_slug FROM lms_groups WHERE instructor_staff_id = ? AND status IN ('planned', 'active')",
    ).bind(staffId).all(),
  ]);
  const allowed = new Set([
    ...(ownedResult.results || []).map((row) => row.course_slug),
    ...(groupResult.results || []).map((row) => row.course_slug),
  ]);
  return courses.filter((course) => allowed.has(course.slug));
}

/** Delete a student's submissions and retain registry rows when R2 deletion fails. */
async function deleteStudentUploads(env, studentId, projectUrls = []) {
  if (!env?.BUCKET) return { deleted: 0, pending: 0 };
  const keys = new Set();
  if (env.DB) {
    try {
      const { results } = await env.DB.prepare(
        "SELECT object_key FROM storage_objects WHERE student_id = ?",
      ).bind(studentId).all();
      for (const row of results || []) if (row?.object_key) keys.add(row.object_key);
    } catch (error) {
      console.error("Student storage registry lookup failed:", error);
    }
  }
  for (const url of projectUrls) {
    if (typeof url === "string" && url.startsWith("/api/portal/files/")) {
      try {
        const key = decodeURIComponent(url.slice("/api/portal/files/".length));
        if (key.startsWith(`submissions/${studentId}/`)) keys.add(key);
      } catch {}
    }
  }
  if (typeof env.BUCKET.list === "function") {
    try {
      let cursor;
      do {
        const listed = await env.BUCKET.list({ prefix: `submissions/${studentId}/`, cursor, limit: 1000 });
        for (const obj of listed?.objects || []) if (obj?.key) keys.add(obj.key);
        cursor = listed?.truncated ? listed.cursor : undefined;
      } while (cursor);
    } catch (error) {
      console.error("Student R2 listing failed:", error);
    }
  }
  let deleted = 0;
  let pending = 0;
  for (const key of keys) {
    if (!key.startsWith(`submissions/${studentId}/`)) continue;
    try {
      await env.BUCKET.delete(key);
      deleted += 1;
      if (env.DB) {
        try {
          await env.DB.prepare("DELETE FROM storage_objects WHERE object_key = ? AND student_id = ?")
            .bind(key, studentId).run();
        } catch (error) {
          console.error("Deleted R2 object registry cleanup failed:", error);
        }
      }
    } catch (error) {
      pending += 1;
      console.error("Student R2 object deletion failed:", error);
      if (env.DB) {
        try {
          await env.DB.prepare(
            `UPDATE storage_objects
             SET status = 'delete_pending', linked_type = NULL, linked_id = NULL, updated_at = datetime('now')
             WHERE object_key = ? AND student_id = ?`,
          ).bind(key, studentId).run();
        } catch (registryError) {
          console.error("Could not mark R2 object for deletion retry:", registryError);
        }
      }
    }
  }
  return { deleted, pending };
}

/** Record one staff action. Failures here must never break the action itself. */
async function audit(env, actor, action, target, detail) {
  try {
    await env.DB
      .prepare("INSERT INTO admin_audit (actor, action, target, detail) VALUES (?, ?, ?, ?)")
      .bind(
        actor,
        action,
        target || null,
        detail ? JSON.stringify(detail).slice(0, 1000) : null,
      )
      .run();
  } catch (error) {
    console.error("admin audit write failed:", error);
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "";

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);
  }

  // 1. Admin / Staff Login
  if (action === "login") {
    let body = {};
    try {
      body = await request.json().catch(() => ({}));
    } catch {}

    const email = normalizeEmail(body.email);
    const password = clean(body.password, 200);
    const ipHash = await hashIp(request, env.IP_SALT || "local");

    // 1a. Named staff sign-in (email + personal password).
    if (email) {
      if (!isValidEmail(email) || !password) {
        return jsonResponse({ ok: false, message: "Email or password is incorrect." }, 401);
      }

      try {
        const [acctFailures, ipFailures] = await Promise.all([
          countFailures(env.DB, "staff", email, LOCKOUT_WINDOW_MS),
          countIpFailures(env.DB, "staff", ipHash, IP_WINDOW_MS),
        ]);
        if (acctFailures >= LOCKOUT_FAILURES || ipFailures >= IP_FAILURE_CEILING) {
          return jsonResponse({ ok: false, message: "Too many attempts. Please wait 15 minutes." }, 429, {
            "Retry-After": "900",
          });
        }
      } catch (error) {
        console.error("staff throttle check failed:", error);
      }

      const iterations = pinIterations(env);
      let member = null;
      try {
        member = await env.DB.prepare(
          "SELECT staff_id, name, email, role, password_hash, active FROM staff WHERE lower(trim(email)) = ?",
        ).bind(email).first();
      } catch (err) {
        console.error("staff lookup failed:", err);
      }

      const storedHash = member?.password_hash || await getDummyHash(iterations);
      const check = await verifySecret(password, storedHash, { iterations });

      if (!member || !check.ok) {
        await logAttempt(env.DB, "staff", email, ipHash, "fail");
        return jsonResponse({ ok: false, message: "Email or password is incorrect." }, 401);
      }

      if (Number(member.active) !== 1) {
        return jsonResponse({ ok: false, message: "This staff account has been disabled." }, 403);
      }

      if (check.needsRehash) {
        try {
          const upgraded = await hashSecret(password, iterations);
          await env.DB.prepare("UPDATE staff SET password_hash = ? WHERE staff_id = ?")
            .bind(upgraded, member.staff_id).run();
        } catch {}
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
      await audit(env, actorLabel, "staff-login", member.staff_id);

      return new Response(null, {
        status: 302,
        headers: {
          "Location": "/staff/",
          "Set-Cookie": createAdminCookie(token),
          "Cache-Control": "no-store",
        },
      });
    }

    // 1b. Shared owner password fallback (used until a named owner account is created).
    try {
      const failures = await countFailures(env.DB, "admin", "admin", LOCKOUT_WINDOW_MS);
      if (failures >= LOCKOUT_FAILURES) {
        return jsonResponse({ ok: false, message: "Too many attempts. Please wait 15 minutes." }, 429, {
          "Retry-After": "900",
        });
      }
    } catch (error) {
      console.error("admin throttle check failed:", error);
    }

    // The shared password is only a bootstrap login. Once an active named owner
    // can sign in, shared-password login must stop so one leaked secret cannot
    // bypass staff attribution or a disabled account.
    let hasActiveOwner = false;
    try {
      const ownerRow = await env.DB.prepare(
        "SELECT staff_id FROM staff WHERE lower(trim(role)) = 'owner' AND active = 1 AND password_hash IS NOT NULL AND password_hash <> '' LIMIT 1",
      ).first();
      hasActiveOwner = Boolean(ownerRow);
    } catch (error) {
      console.error("owner account lookup failed:", error);
    }
    if (hasActiveOwner) {
      return jsonResponse({
        ok: false,
        message: "Sign in with your staff email. The shared password is disabled while an owner account is active.",
      }, 403);
    }

    const expectedPassword = String(env.ADMIN_PASSWORD || "").trim();
    if (!expectedPassword) {
      console.error("ADMIN_PASSWORD is not configured; shared admin login is disabled.");
      return jsonResponse({
        ok: false,
        message: "Shared password login is not configured. Sign in with your staff email.",
      }, 503);
    }

    // Compare digests so the comparison is constant-time and length-independent.
    const submitted = await sha256Hex(`admin:${password}`);
    const expected = await sha256Hex(`admin:${expectedPassword}`);

    if (!password || !timingSafeEqual(encoder.encode(submitted), encoder.encode(expected))) {
      await logAttempt(env.DB, "admin", "admin", ipHash, "fail");
      return jsonResponse({ ok: false, message: "Incorrect admin password." }, 401);
    }

    await logAttempt(env.DB, "admin", "admin", ipHash, "success");
    const token = await createAdminSession(env.DB, { role: "owner", actor: "owner (shared password)" });

    return new Response(null, {
      status: 302,
      headers: {
        "Location": "/staff/",
        "Set-Cookie": createAdminCookie(token),
        "Cache-Control": "no-store",
      },
    });
  }

  // 2. Admin Logout
  if (action === "logout") {
    const token = getCookie(request, ADMIN_COOKIE_NAME);
    if (token) {
      await env.DB.prepare("DELETE FROM portal_admin_sessions WHERE token = ?")
        .bind(await tokenHash(token)).run().catch(() => {});
    }
    return jsonResponse({ ok: true }, 200, { "Set-Cookie": clearAdminCookie() });
  }

  // All subsequent actions require an active admin session
  const isAdmin = await verifyAdminSession(env.DB, request);
  if (!isAdmin) {
    return jsonResponse({ ok: false, message: "Unauthorized admin access." }, 401);
  }
  if (OWNER_ONLY_POST.has(action) && !isOwnerRole(isAdmin)) {
    return jsonResponse({ ok: false, message: "Only the centre owner can perform this action." }, 403);
  }

  // Named staff session carries "Name (role)"; shared password carries "owner (shared password)".
  const adminActor = isAdmin.actor || (isOwnerRole(isAdmin) ? "owner (shared password)" : "staff");
  if (roleOf(isAdmin) === "instructor" && INSTRUCTOR_BLOCKED_POST.has(action)) {
    return jsonResponse({ ok: false, message: "Only the owner or front desk can do this." }, 403);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  // 2b. Update one lead's follow-up status.
  if (action === "update-lead") {
    const id = Number(body.id);
    const status = clean(body.status, 20).toLowerCase();
    if (!Number.isInteger(id) || id < 1) {
      return jsonResponse({ ok: false, message: "Choose a valid enquiry." }, 400);
    }
    if (!LEAD_UPDATE_STATUSES.has(status)) {
      return jsonResponse({ ok: false, message: "Choose a valid enquiry status." }, 400);
    }

    const existing = await env.DB.prepare("SELECT id, status FROM leads WHERE id = ?").bind(id).first();
    if (!existing) return jsonResponse({ ok: false, message: "Enquiry not found." }, 404);

    await env.DB.prepare("UPDATE leads SET status = ? WHERE id = ?").bind(status, id).run();
    await audit(env, adminActor, "update-lead", String(id), { from: existing.status, to: status });

    const labels = { new: "New", contacted: "Contacted", enrolled: "Enrolled" };
    return jsonResponse({ ok: true, message: `Enquiry marked as ${labels[status]}.`, lead: { id, status } });
  }

  // 3. Quick Walk-In Enrolment (Cash/POS at desk)
  if (action === "new-student") {
    const name = clean(body.name, 80);
    const rawPhone = clean(body.phone, 30);
    const email = normalizeEmail(body.email);
    const courseSlug = clean(body.course_slug, 80);
    const amountPaid = Number(body.amount_paid) || 0;
    const batchSchedule = clean(body.batch_schedule, 80) || "Morning (10AM–12PM)";
    const channel = clean(body.channel, 40) || "cash_at_center";

    if (!name || name.length < 2) return jsonResponse({ ok: false, message: "Enter student name." }, 400);
    const phone = normalizePhone(rawPhone);
    if (phone.length < 10) return jsonResponse({ ok: false, message: "Enter valid phone number." }, 400);
    if (!isValidEmail(email)) {
      return jsonResponse({ ok: false, message: "Enter a valid email address. Students sign in with it." }, 400);
    }

    const course = config.courseCatalog ? config.courseCatalog[courseSlug] : null;
    const courseTitle = course ? course.title : courseSlug;
    const requestedFee = Number(body.total_fee);
    const totalFee = Number.isFinite(requestedFee) && requestedFee > 0
      ? requestedFee
      : (course ? course.fee : (Number(body.total_fee) || 30000));
    const balanceDue = Math.max(0, totalFee - amountPaid);

    // Atomic ID from the counter table: two simultaneous enrolments cannot collide.
    let studentId;
    try {
      studentId = await nextStudentId(env.DB);
    } catch (error) {
      console.error("student id counter unavailable:", error);
      return jsonResponse({
        ok: false,
        message: "Enrolment is temporarily unavailable. The database migration may not have been run.",
      }, 503);
    }

    try {
      const ref = `OCA-DESK-${Date.now().toString(36).toUpperCase()}`;
      const enrolmentId = enrolmentIdFor(studentId, courseSlug);

      // One atomic batch: student row, enrolment, fee charge, optional payment and receipt.
      const statements = [
        env.DB.prepare(`
          INSERT INTO students (student_id, name, phone, email, status)
          VALUES (?, ?, ?, ?, 'active')
        `).bind(
          studentId,
          name,
          phone,
          email || null
        ),
        env.DB.prepare(`
          INSERT INTO enrolments (enrolment_id, student_id, course_slug, course_title, batch_schedule, total_fee_kobo)
          VALUES (?, ?, ?, ?, ?, ?)
        `).bind(enrolmentId, studentId, courseSlug, courseTitle, batchSchedule, totalFee * 100),
        env.DB.prepare(`
          INSERT OR IGNORE INTO ledger_entries (student_id, enrolment_id, kind, reference, amount_kobo, note)
          VALUES (?, ?, 'charge', ?, ?, 'Course fee')
        `).bind(studentId, enrolmentId, `enrol:${enrolmentId}`, totalFee * 100),
      ];

      if (amountPaid > 0) {
        statements.push(
          env.DB.prepare(`
            INSERT OR IGNORE INTO ledger_entries (student_id, enrolment_id, kind, reference, amount_kobo, note)
            VALUES (?, ?, 'payment', ?, ?, 'Desk payment')
          `).bind(studentId, enrolmentId, ref, amountPaid * 100),
          env.DB.prepare(`
            INSERT INTO payments (reference, name, phone, email, course, course_slug, total_fee, amount_paid, balance_due, plan, payment_method, status, channel, paid_at, student_id, enrolment_id, applied_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'desk_payment', 'center_cash_pos', 'success', ?, datetime('now'), ?, ?, datetime('now'))
          `).bind(
            ref,
            name,
            phone,
            email || null,
            courseTitle,
            courseSlug,
            totalFee,
            amountPaid,
            Math.max(0, totalFee - amountPaid),
            channel,
            studentId,
            enrolmentId
          ),
        );
      }

      await env.DB.batch(statements);

      const balance = await recomputeStudentBalance(env.DB, studentId);
      await audit(env, adminActor, "new-student", studentId, {
        course: courseSlug,
        amount_paid: amountPaid,
        balance_due: Math.round(balance.balanceKobo / 100),
      });

      return jsonResponse({
        ok: true,
        message: `Registered. Ask the student to create an account at /portal/register/ with ${email}. The account links to this enrolment.`,
        student: {
          student_id: studentId,
          name,
          email,
        },
        receipt: amountPaid > 0 ? {
          reference: ref,
          student_id: studentId,
          name,
          phone,
          course: courseTitle,
          amount_paid: amountPaid,
          balance_due: balanceDue,
          total_fee: totalFee,
          channel,
          paid_at: new Date().toISOString(),
        } : null,
      });
    } catch (err) {
      console.error("New student insert error:", err);
      return jsonResponse({ ok: false, message: "Could not enrol this student. The email or phone number may already be in use." }, 400);
    }
  }

  // 4. Record a desk payment (cash, POS or bank transfer)
  if (action === "assign-account-course") {
    const accountId = Number(body.account_id);
    const courseSlug = clean(body.course_slug, 80).toLowerCase();
    const batchSchedule = clean(body.batch_schedule, 80) || null;
    if (!Number.isSafeInteger(accountId) || accountId <= 0 || !courseSlug) {
      return jsonResponse({ ok: false, message: "Choose a verified account and course." }, 400);
    }

    const account = await env.DB.prepare(`
      SELECT id, email, name, phone, password_hash, email_verified_at, status, needs_completion
      FROM accounts WHERE id = ?
    `).bind(accountId).first();
    if (!account || account.status !== "active" || !account.email_verified_at || Number(account.needs_completion) === 1) {
      return jsonResponse({ ok: false, message: "Choose an active, verified account that has completed registration." }, 409);
    }

    const courses = await accountAssignmentCourses(env.DB, isAdmin);
    const course = courses.find((item) => item.slug === courseSlug);
    if (!course) {
      return jsonResponse({ ok: false, message: "That course is not available for assignment." }, 403);
    }

    const email = normalizeEmail(account.email);
    const emailStudent = await env.DB.prepare(
      "SELECT student_id, account_id FROM students WHERE lower(trim(email)) = ?",
    ).bind(email).first();
    if (emailStudent?.account_id && Number(emailStudent.account_id) !== accountId) {
      return jsonResponse({ ok: false, message: "This email is already linked to a different student record." }, 409);
    }

    const phone = normalizePhone(clean(body.phone, 30) || account.phone || "");
    if (!emailStudent && phone) {
      const phoneStudent = await env.DB.prepare(
        "SELECT student_id, account_id, email FROM students WHERE phone = ?",
      ).bind(phone).first();
      if (phoneStudent && Number(phoneStudent.account_id || 0) !== accountId) {
        return jsonResponse({
          ok: false,
          message: "That phone number is already on another student record. Check the student details before assigning this course.",
        }, 409);
      }
    }

    const ensured = await ensureStudentForAccount(env.DB, account, phone);
    if (!ensured.ok) {
      const status = ["email_taken", "phone_taken"].includes(ensured.error) ? 409 : 400;
      return jsonResponse({ ok: false, message: ensured.message || "Could not link this account to a student record." }, status);
    }
    const student = ensured.student;
    await env.DB.prepare(`
      UPDATE students
      SET password_hash = ?,
          email_verified_at = COALESCE(email_verified_at, ?),
          email_verified_by = COALESCE(email_verified_by, 'self'),
          needs_completion = 0
      WHERE student_id = ? AND account_id = ?
    `).bind(account.password_hash || "", account.email_verified_at, student.student_id, accountId).run();

    const existing = await env.DB.prepare(
      "SELECT enrolment_id, status FROM enrolments WHERE student_id = ? AND course_slug = ? LIMIT 1",
    ).bind(student.student_id, courseSlug).first();
    if (existing) {
      return jsonResponse({
        ok: true,
        alreadyEnrolled: true,
        message: `${student.name} is already enrolled on ${course.title}.`,
        student_id: student.student_id,
        enrolment_id: existing.enrolment_id,
      });
    }

    const totalFee = Math.max(0, Math.round(Number(course.fee_naira || 0)));
    const enrolmentId = enrolmentIdFor(student.student_id, courseSlug);
    try {
      await env.DB.batch([
        env.DB.prepare(`
          INSERT INTO enrolments
            (enrolment_id, student_id, course_slug, course_title, batch_schedule, total_fee_kobo)
          VALUES (?, ?, ?, ?, ?, ?)
        `).bind(enrolmentId, student.student_id, courseSlug, course.title, batchSchedule, totalFee * 100),
        env.DB.prepare(`
          INSERT OR IGNORE INTO ledger_entries
            (student_id, enrolment_id, kind, reference, amount_kobo, note)
          VALUES (?, ?, 'charge', ?, ?, 'Course fee')
        `).bind(student.student_id, enrolmentId, `enrol:${enrolmentId}`, totalFee * 100),
      ]);
    } catch (error) {
      const raced = await env.DB.prepare(
        "SELECT enrolment_id FROM enrolments WHERE student_id = ? AND course_slug = ? LIMIT 1",
      ).bind(student.student_id, courseSlug).first();
      if (raced) {
        return jsonResponse({
          ok: true,
          alreadyEnrolled: true,
          message: `${student.name} is already enrolled on ${course.title}.`,
          student_id: student.student_id,
          enrolment_id: raced.enrolment_id,
        });
      }
      console.error("account course assignment failed:", error);
      return jsonResponse({ ok: false, message: "Could not assign this course. Please try again." }, 409);
    }

    const balance = await recomputeEnrolmentBalance(env.DB, enrolmentId);
    await audit(env, adminActor, "assign-account-course", student.student_id, {
      account_id: accountId,
      enrolment_id: enrolmentId,
      course: courseSlug,
      total_fee: totalFee,
    });
    return jsonResponse({
      ok: true,
      message: `${student.name} added to ${course.title}.`,
      student_id: student.student_id,
      enrolment_id: enrolmentId,
      total_fee: totalFee,
      balance_due: Math.round(balance.balanceKobo / 100),
    });
  }

  if (action === "record-payment") {
    const studentId = clean(body.student_id, 40);
    const amount = Number(body.amount) || 0;
    const requestedChannel = clean(body.channel, 40) || "cash_at_center";
    const requestedEnrolmentId = clean(body.enrolment_id, 60);

    if (!studentId || amount <= 0) {
      return jsonResponse({ ok: false, message: "Select student and enter a valid amount." }, 400);
    }
    if (!DESK_PAYMENT_CHANNELS.has(requestedChannel)) {
      return jsonResponse({ ok: false, message: "Choose cash, POS or bank transfer." }, 400);
    }
    const channel = requestedChannel;

    const student = await env.DB.prepare("SELECT * FROM students WHERE student_id = ?").bind(studentId).first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);

    // A desk payment belongs to one course. If the desk does not choose one, use
    // the first active enrolment so older screens keep working.
    let enrolment = null;
    if (requestedEnrolmentId) {
      enrolment = await env.DB.prepare(`
        SELECT enrolment_id, course_slug, course_title, total_fee_kobo
        FROM enrolments WHERE enrolment_id = ? AND student_id = ?
      `).bind(requestedEnrolmentId, studentId).first();
      if (!enrolment) {
        return jsonResponse({ ok: false, message: "That course is not on this student's account." }, 404);
      }
    } else {
      enrolment = await env.DB.prepare(`
        SELECT enrolment_id, course_slug, course_title, total_fee_kobo
        FROM enrolments WHERE student_id = ?
        ORDER BY enrolled_at ASC, enrolment_id ASC LIMIT 1
      `).bind(studentId).first();
    }

    const enrolmentId = enrolment?.enrolment_id || null;
    if (!enrolment) {
      return jsonResponse({
        ok: false,
        message: "This student has no course yet. Add a course before recording a payment.",
      }, 409);
    }
    const courseSlug = enrolment.course_slug;
    const courseTitle = enrolment.course_title;
    const totalFee = Math.round(Number(enrolment.total_fee_kobo || 0) / 100);
    const beforePayment = await recomputeEnrolmentBalance(env.DB, enrolment.enrolment_id);
    const outstanding = Math.round(beforePayment.balanceKobo / 100);
    if (amount > outstanding) {
      return jsonResponse({
        ok: false,
        message: `Amount is more than the ${courseTitle} balance of ₦${outstanding.toLocaleString("en-NG")}.`,
      }, 400);
    }
    const ref = `OCA-DESK-${Date.now().toString(36).toUpperCase()}`;

    // Ledger entry and receipt row land together, or not at all.
    await env.DB.batch([
      env.DB.prepare(`
        INSERT OR IGNORE INTO ledger_entries (student_id, enrolment_id, kind, reference, amount_kobo, note)
        VALUES (?, ?, 'payment', ?, ?, 'Desk payment')
      `).bind(studentId, enrolmentId, ref, amount * 100),
      env.DB.prepare(`
        INSERT INTO payments (reference, name, phone, email, course, course_slug, total_fee, amount_paid, balance_due, plan, payment_method, status, channel, paid_at, student_id, enrolment_id, applied_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'full', 'center_cash_pos', 'success', ?, datetime('now'), ?, ?, datetime('now'))
      `).bind(
        ref,
        student.name,
        student.phone,
        student.email,
        courseTitle,
        courseSlug,
        totalFee,
        amount,
        channel,
        studentId,
        enrolmentId
      ),
    ]);

    const balance = await recomputeStudentBalance(env.DB, studentId);
    const enrolmentBalance = enrolment
      ? await recomputeEnrolmentBalance(env.DB, enrolment.enrolment_id)
      : balance;
    const newBalance = Math.round(enrolmentBalance.balanceKobo / 100);

    // The receipt shows the balance after this payment for the course paid.
    await env.DB.prepare("UPDATE payments SET balance_due = ? WHERE reference = ?")
      .bind(newBalance, ref)
      .run();

    await audit(env, adminActor, "record-payment", studentId, {
      amount,
      channel,
      reference: ref,
      enrolment_id: enrolmentId,
    });

    return jsonResponse({
      ok: true,
      message: `Payment of ₦${amount.toLocaleString()} recorded for ${courseTitle}. Remaining balance: ₦${newBalance.toLocaleString()}`,
      receipt: {
        reference: ref,
        student_id: student.student_id,
        enrolment_id: enrolmentId,
        name: student.name,
        phone: student.phone,
        course: courseTitle,
        amount_paid: amount,
        balance_due: newBalance,
        total_fee: totalFee,
        channel,
        paid_at: new Date().toISOString(),
      },
    });
  }

  // 4a. Refund money out, or waive part of a course balance.
  // Both are append-only ledger entries. The balance is always derived, never edited.
  if (action === "refund" || action === "waiver") {
    const studentId = clean(body.student_id, 40);
    const enrolmentId = clean(body.enrolment_id, 60);
    const amount = Number(body.amount);
    const reason = clean(body.reason, 200);
    const isRefund = action === "refund";
    const label = isRefund ? "Refund" : "Waiver";

    if (!studentId || !enrolmentId) {
      return jsonResponse({ ok: false, message: "Choose a student and a course." }, 400);
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) {
      return jsonResponse({ ok: false, message: "Enter a valid amount." }, 400);
    }
    if (!reason || reason.length < 3) {
      return jsonResponse({ ok: false, message: `Enter a reason for the ${label.toLowerCase()}.` }, 400);
    }

    const enrolment = await env.DB.prepare(`
      SELECT enrolment_id, course_title FROM enrolments
      WHERE enrolment_id = ? AND student_id = ?
    `).bind(enrolmentId, studentId).first();
    if (!enrolment) {
      return jsonResponse({ ok: false, message: "That course is not on this student's account." }, 404);
    }

    const amountKobo = Math.round(amount * 100);
    const totals = await recomputeEnrolmentBalance(env.DB, enrolmentId);

    if (isRefund) {
      const refundableKobo = Math.max(0, totals.paidKobo - totals.refundedKobo);
      if (amountKobo > refundableKobo) {
        return jsonResponse({
          ok: false,
          message: `Refund cannot exceed ₦${Math.round(refundableKobo / 100).toLocaleString("en-NG")} already paid for this course.`,
        }, 400);
      }
    } else {
      const outstandingKobo = Math.max(0, totals.balanceKobo);
      if (amountKobo > outstandingKobo) {
        return jsonResponse({
          ok: false,
          message: `Waiver cannot exceed the ₦${Math.round(outstandingKobo / 100).toLocaleString("en-NG")} balance.`,
        }, 400);
      }
    }

    const reference = `OCA-${isRefund ? "REFUND" : "WAIVER"}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const note = `${label}: ${reason}`;

    // The INSERT is guarded in SQL so two staff clicks cannot push a refund past
    // what was paid, or a waiver past the outstanding balance.
    const guard = isRefund
      ? `(SELECT COALESCE(SUM(CASE WHEN kind = 'payment' THEN amount_kobo
                                   WHEN kind = 'refund' THEN -amount_kobo ELSE 0 END), 0)
          FROM ledger_entries WHERE enrolment_id = ?)`
      : `(SELECT COALESCE(SUM(CASE WHEN kind = 'charge' THEN amount_kobo
                                   WHEN kind IN ('payment', 'waiver') THEN -amount_kobo
                                   WHEN kind = 'refund' THEN amount_kobo ELSE 0 END), 0)
          FROM ledger_entries WHERE enrolment_id = ?)`;

    const inserted = await env.DB.prepare(`
      INSERT INTO ledger_entries (student_id, enrolment_id, kind, reference, amount_kobo, note)
      SELECT ?, ?, ?, ?, ?, ?
      WHERE ${guard} >= ?
    `).bind(
      studentId,
      enrolmentId,
      action,
      reference,
      amountKobo,
      note,
      enrolmentId,
      amountKobo,
    ).run();

    if (Number(inserted?.meta?.changes || 0) === 0) {
      return jsonResponse({
        ok: false,
        message: "The balance changed while saving. Reload the student and try again.",
      }, 409);
    }

    const enrolmentBalance = await recomputeEnrolmentBalance(env.DB, enrolmentId);
    await recomputeStudentBalance(env.DB, studentId);
    const newBalance = Math.round(enrolmentBalance.balanceKobo / 100);

    await audit(env, adminActor, action, studentId, {
      enrolment_id: enrolmentId,
      amount,
      reason,
      reference,
      balance: newBalance,
    });

    return jsonResponse({
      ok: true,
      message: `${label} of ₦${amount.toLocaleString("en-NG")} recorded for ${enrolment.course_title}. Balance now ₦${newBalance.toLocaleString("en-NG")}.`,
      reference,
      amount,
      balance_due: newBalance,
    });
  }

  // 4b. Add a second course to an existing student.
  if (action === "add-enrolment") {
    const studentId = clean(body.student_id, 40);
    const courseSlug = clean(body.course_slug, 80);
    const batchSchedule = clean(body.batch_schedule, 80) || null;
    const requestedFee = Number(body.total_fee);

    const student = await env.DB.prepare("SELECT * FROM students WHERE student_id = ?")
      .bind(studentId).first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);

    const catalogue = config.courseCatalog ? config.courseCatalog[courseSlug] : null;
    const lmsCourse = await env.DB.prepare(
      "SELECT course_slug, title, fee_kobo, is_custom, published FROM lms_courses WHERE course_slug = ?",
    ).bind(courseSlug).first();
    const lmsPublished = Number(lmsCourse?.published || 0) === 1;
    if (!catalogue && !lmsPublished) return jsonResponse({ ok: false, message: "Select a valid course." }, 400);

    const courseTitle = lmsPublished && Number(lmsCourse.is_custom || 0) === 1
      ? (lmsCourse.title || lmsCourse.course_slug)
      : (catalogue?.title || lmsCourse?.title || courseSlug);
    const defaultFee = lmsPublished
      ? Math.round(Number(lmsCourse.fee_kobo || 0) / 100)
      : Number(catalogue?.fee || 0);
    const totalFee = Number.isFinite(requestedFee) && requestedFee > 0 ? requestedFee : defaultFee;
    if (!Number.isFinite(totalFee) || totalFee < 0 || (totalFee === 0 && defaultFee > 0)) {
      return jsonResponse({ ok: false, message: "Enter a valid course fee." }, 400);
    }

    const existing = await env.DB.prepare(`
      SELECT enrolment_id FROM enrolments WHERE student_id = ? AND course_slug = ?
    `).bind(studentId, courseSlug).first();

    if (existing) {
      return jsonResponse({
        ok: true,
        alreadyEnrolled: true,
        message: `${student.name} is already enrolled on ${courseTitle}.`,
        enrolment_id: existing.enrolment_id,
      });
    }

    const enrolmentId = enrolmentIdFor(studentId, courseSlug);
    try {
      await env.DB.batch([
        env.DB.prepare(`
          INSERT INTO enrolments
            (enrolment_id, student_id, course_slug, course_title, batch_schedule, total_fee_kobo)
          VALUES (?, ?, ?, ?, ?, ?)
        `).bind(enrolmentId, studentId, courseSlug, courseTitle, batchSchedule, totalFee * 100),
        env.DB.prepare(`
          INSERT OR IGNORE INTO ledger_entries
            (student_id, enrolment_id, kind, reference, amount_kobo, note)
          VALUES (?, ?, 'charge', ?, ?, 'Course fee')
        `).bind(studentId, enrolmentId, `enrol:${enrolmentId}`, totalFee * 100),
      ]);
    } catch (error) {
      console.error("add-enrolment failed:", error);
      return jsonResponse({ ok: false, message: "Could not add this course. It may already exist." }, 409);
    }

    const balance = await recomputeEnrolmentBalance(env.DB, enrolmentId);
    await audit(env, adminActor, "add-enrolment", studentId, {
      enrolment_id: enrolmentId,
      course: courseSlug,
      total_fee: totalFee,
    });

    return jsonResponse({
      ok: true,
      message: `${student.name} added to ${courseTitle}.`,
      enrolment: {
        enrolment_id: enrolmentId,
        student_id: studentId,
        course_slug: courseSlug,
        course_title: courseTitle,
        batch_schedule: batchSchedule,
        total_fee: totalFee,
        balance_due: Math.round(balance.balanceKobo / 100),
        status: "active",
      },
    });
  }

  // 4c. Edit the batch, fee or status of one enrolment.
  if (action === "update-enrolment") {
    const enrolmentId = clean(body.enrolment_id, 60);
    const batchSchedule = clean(body.batch_schedule, 80);
    const requestedFee = Number(body.total_fee);
    const status = clean(body.status, 20);

    const allowedStatuses = new Set(["active", "completed", "withdrawn", "transferred"]);
    if (!enrolmentId) return jsonResponse({ ok: false, message: "Missing enrolment ID." }, 400);
    if (status && !allowedStatuses.has(status)) {
      return jsonResponse({ ok: false, message: "Choose a valid enrolment status." }, 400);
    }

    const enrolment = await env.DB.prepare(`
      SELECT e.*, s.name AS student_name
      FROM enrolments e JOIN students s ON s.student_id = e.student_id
      WHERE e.enrolment_id = ?
    `).bind(enrolmentId).first();
    if (!enrolment) return jsonResponse({ ok: false, message: "Enrolment not found." }, 404);

    const currentFee = Math.round(Number(enrolment.total_fee_kobo || 0) / 100);
    const totalFee = Number.isFinite(requestedFee) && requestedFee > 0 ? requestedFee : currentFee;
    const finalStatus = status || enrolment.status;

    await env.DB.batch([
      env.DB.prepare(`
        UPDATE enrolments
        SET batch_schedule = ?, total_fee_kobo = ?, status = ?,
            completed_at = CASE WHEN ? = 'completed' THEN COALESCE(completed_at, datetime('now')) ELSE NULL END
        WHERE enrolment_id = ?
      `).bind(
        batchSchedule || enrolment.batch_schedule,
        totalFee * 100,
        finalStatus,
        finalStatus,
        enrolmentId,
      ),
      env.DB.prepare(`
        UPDATE ledger_entries SET amount_kobo = ?
        WHERE enrolment_id = ? AND kind = 'charge'
      `).bind(totalFee * 100, enrolmentId),
    ]);

    const balance = await recomputeEnrolmentBalance(env.DB, enrolmentId);
    await audit(env, adminActor, "update-enrolment", enrolment.student_id, {
      enrolment_id: enrolmentId,
      total_fee: totalFee,
      status: finalStatus,
    });

    return jsonResponse({
      ok: true,
      message: `Updated ${enrolment.course_title} for ${enrolment.student_name}.`,
      enrolment: {
        ...enrolment,
        batch_schedule: batchSchedule || enrolment.batch_schedule,
        total_fee: totalFee,
        status: finalStatus,
        balance_due: Math.round(balance.balanceKobo / 100),
      },
    });
  }

  // 4d. Withdraw one course without deleting the student or their money records.
  if (action === "withdraw-enrolment") {
    const enrolmentId = clean(body.enrolment_id, 60);
    if (!enrolmentId) return jsonResponse({ ok: false, message: "Missing enrolment ID." }, 400);

    const enrolment = await env.DB.prepare(`
      SELECT e.*, s.name AS student_name
      FROM enrolments e JOIN students s ON s.student_id = e.student_id
      WHERE e.enrolment_id = ?
    `).bind(enrolmentId).first();
    if (!enrolment) return jsonResponse({ ok: false, message: "Enrolment not found." }, 404);

    await env.DB.prepare("UPDATE enrolments SET status = 'withdrawn' WHERE enrolment_id = ?")
      .bind(enrolmentId).run();
    await audit(env, adminActor, "withdraw-enrolment", enrolment.student_id, {
      enrolment_id: enrolmentId,
      course: enrolment.course_slug,
    });

    return jsonResponse({
      ok: true,
      message: `${enrolment.student_name} withdrawn from ${enrolment.course_title}. Payment records are kept.`,
    });
  }

  // 5. Reset credentials: issues a one-time code the student uses to set a new password.
  if (action === "reset-pin" || action === "reset-password") {
    const studentId = clean(body.student_id, 40);
    const student = await env.DB
      .prepare("SELECT student_id, name, email, email_verified_at FROM students WHERE student_id = ?")
      .bind(studentId)
      .first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);
    if (!student.email) {
      return jsonResponse({ ok: false, message: "Add an email address for this student before resetting." }, 400);
    }

    const account = await findAccountForStudent(env.DB, student);
    if (!account) {
      return jsonResponse({
        ok: true,
        message: `No login account exists for ${student.email} yet. Ask ${student.name} to create an account at /portal/register/ with this email. Their enrolment links after they confirm the email.`,
        code: null,
      });
    }

    await env.DB.batch([
      // The old password stops working immediately.
      env.DB.prepare("UPDATE students SET password_hash = '' WHERE student_id = ?")
        .bind(studentId),
      env.DB.prepare("DELETE FROM portal_sessions WHERE student_id = ?").bind(studentId),
      env.DB.prepare("UPDATE accounts SET password_hash = '' WHERE id = ?").bind(account.id),
    ]);
    await revokeAccountSessions(env.DB, account.id);

    const reset = await issueAccountResetCode(env.DB, account.id, 7 * 24 * 60 * 60 * 1000);
    await audit(env, adminActor, "reset-password", studentId);

    return jsonResponse({
      ok: true,
      message: `Reset code for ${student.name} (${student.email}): ${reset.code}. Give it to them directly; it expires in 7 days. They enter it at /portal/reset/ and choose a password.`,
      code: reset.code,
      expires_at: reset.expiresAt,
    });
  }

  // 6. Graduate one course & issue its certificate
  if (action === "graduate") {
    const studentId = clean(body.student_id, 40);
    const requestedEnrolmentId = clean(body.enrolment_id, 60);
    const student = await env.DB.prepare("SELECT * FROM students WHERE student_id = ?").bind(studentId).first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);

    // A certificate belongs to one course. When the desk does not name a course,
    // only a single active course is unambiguous.
    let enrolment = null;
    if (requestedEnrolmentId) {
      enrolment = await env.DB.prepare(
        "SELECT * FROM enrolments WHERE enrolment_id = ? AND student_id = ?",
      ).bind(requestedEnrolmentId, studentId).first();
      if (!enrolment) {
        return jsonResponse({ ok: false, message: "That course is not on this student's account." }, 404);
      }
    } else {
      const { results } = await env.DB.prepare(
        "SELECT * FROM enrolments WHERE student_id = ? AND status = 'active' ORDER BY enrolled_at ASC, enrolment_id ASC",
      ).bind(studentId).all();
      const active = results || [];
      if (active.length === 0) {
        return jsonResponse({ ok: false, message: "No active course to graduate. Open Courses to check the student's courses." }, 400);
      }
      if (active.length > 1) {
        return jsonResponse({ ok: false, message: "This student holds more than one active course. Open Courses and graduate the course you mean." }, 400);
      }
      enrolment = active[0];
    }

    if (enrolment.status === "withdrawn") {
      return jsonResponse({ ok: false, message: "That course is withdrawn. Set it back to Active with Edit before graduating it." }, 400);
    }

    const gate = await checkLmsGraduateGate(env.DB, enrolment);
    if (!gate.ok) {
      return jsonResponse({ ok: false, message: gate.message, missing: gate.missing || [] }, 400);
    }

    const today = new Date().toISOString().slice(0, 10);

    // One certificate per enrolment. Clicking Graduate twice returns the same code.
    let certificate = await env.DB.prepare(
      "SELECT code, course, issued_on FROM certificates WHERE enrolment_id = ? AND revoked = 0",
    ).bind(enrolment.enrolment_id).first();

    if (enrolment.status !== "completed" || !certificate) {
      await env.DB.prepare(`
        UPDATE enrolments
        SET status = 'completed', completed_at = COALESCE(completed_at, datetime('now'))
        WHERE enrolment_id = ?
      `).bind(enrolment.enrolment_id).run();
    }

    if (!certificate) {
      const certCode = enrolment.enrolment_id;
      const already = await env.DB.prepare("SELECT code FROM certificates WHERE code = ?")
        .bind(certCode).first();

      if (already) {
        // A legacy code on the same row: re-point it at this enrolment.
        await env.DB.prepare(`
          UPDATE certificates
          SET student_id = ?, enrolment_id = ?, course = ?, name = ?, revoked = 0
          WHERE code = ?
        `).bind(studentId, enrolment.enrolment_id, enrolment.course_title, student.name, certCode).run();
      } else {
        await env.DB.prepare(`
          INSERT INTO certificates (code, name, course, issued_on, revoked, student_id, enrolment_id)
          VALUES (?, ?, ?, ?, 0, ?, ?)
        `).bind(certCode, student.name, enrolment.course_title, today, studentId, enrolment.enrolment_id).run();
      }

      certificate = { code: certCode, course: enrolment.course_title, issued_on: today };
    }

    // The person is graduated only when no course is still open.
    const open = await env.DB.prepare(`
      SELECT COUNT(*) AS total FROM enrolments
      WHERE student_id = ? AND status IN ('active', 'transferred')
    `).bind(studentId).first();
    const allCoursesCompleted = Number(open?.total || 0) === 0;

    await env.DB.prepare("UPDATE students SET status = ? WHERE student_id = ?")
      .bind(allCoursesCompleted ? "completed" : "active", studentId).run();

    await audit(env, adminActor, "graduate", studentId, {
      course: enrolment.course_title,
      enrolment_id: enrolment.enrolment_id,
      certificate: certificate.code,
    });

    return jsonResponse({
      ok: true,
      message: `${enrolment.course_title} marked completed. Certificate code: ${certificate.code}`,
      certificate,
      all_courses_completed: allCoursesCompleted,
    });
  }

  // 6b. Update Student Details
  if (action === "update-student") {
    const studentId = clean(body.student_id, 40);
    const name = clean(body.name, 80);
    const rawPhone = clean(body.phone, 30);
    const email = normalizeEmail(body.email);

    if (!studentId) return jsonResponse({ ok: false, message: "Missing student ID." }, 400);
    if (!name || name.length < 2) return jsonResponse({ ok: false, message: "Enter student name." }, 400);
    const phone = normalizePhone(rawPhone);
    if (phone.length < 10) return jsonResponse({ ok: false, message: "Enter valid phone number." }, 400);
    if (!isValidEmail(email)) {
      return jsonResponse({ ok: false, message: "Enter a valid email address. Students sign in with it." }, 400);
    }

    const student = await env.DB.prepare("SELECT * FROM students WHERE student_id = ?").bind(studentId).first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);

    // This form edits the person only. Course, batch and fee belong to an
    // enrolment, so a change goes through the Courses panel, never here.
    // A changed email is a new, unverified login identifier. The old password must
    // stop working and every open session must end, otherwise whoever held the old
    // address could keep a working login.
    const emailChanged = normalizeEmail(student.email) !== email;
    const linkedAccount = emailChanged ? await findAccountForStudent(env.DB, student) : null;
    if (linkedAccount) {
      const other = await findAccountByEmail(env.DB, email);
      if (other && Number(other.id) !== Number(linkedAccount.id)) {
        return jsonResponse({ ok: false, message: "That email already belongs to another login account." }, 409);
      }
    }

    await env.DB.prepare(`
      UPDATE students
      SET name = ?, phone = ?, email = ?
      WHERE student_id = ?
    `).bind(name, phone, email, studentId).run();

    if (emailChanged) {
      await env.DB.batch([
        env.DB.prepare(`
          UPDATE students
          SET password_hash = '', email_verified_at = NULL, email_verified_by = NULL
          WHERE student_id = ?
        `).bind(studentId),
        env.DB.prepare("DELETE FROM portal_sessions WHERE student_id = ?").bind(studentId),
      ]);
      if (linkedAccount) {
        await env.DB.prepare(`
          UPDATE accounts
          SET email = ?, password_hash = '', email_verified_at = NULL
          WHERE id = ?
        `).bind(email, linkedAccount.id).run();
        await revokeAccountSessions(env.DB, linkedAccount.id);
      }
      await audit(env, adminActor, "change-email", studentId, { from: student.email, to: email });
    }

    const balance = await recomputeStudentBalance(env.DB, studentId);
    await audit(env, adminActor, "update-student", studentId, {
      fields: ["name", "phone", "email"],
    });

    const message = emailChanged
      ? (linkedAccount
          ? `${name} updated. The login email is now ${email}. Ask them to open /portal/register/ and confirm the new email, then set a password.`
          : `${name} updated. Ask them to create an account at /portal/register/ with ${email}.`)
      : `Student ${name} updated.`;
    return jsonResponse({
      ok: true,
      message,
      balance_due: Math.round(balance.balanceKobo / 100),
    });
  }

  // 6c. Remove a student from active lists.
  // Financial records (payments, ledger, certificates) are kept: deleting them would
  // destroy the audit trail. The account is archived and its sessions are revoked.
  if (action === "delete-student" || action === "archive-student") {
    const studentId = clean(body.student_id, 40);
    if (!studentId) return jsonResponse({ ok: false, message: "Missing student ID." }, 400);

    const student = await env.DB.prepare("SELECT student_id, name FROM students WHERE student_id = ?").bind(studentId).first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);

    await env.DB.prepare("UPDATE students SET status = 'archived', password_hash = '' WHERE student_id = ?")
      .bind(studentId).run();
    await env.DB.prepare("DELETE FROM portal_sessions WHERE student_id = ?").bind(studentId).run();

    await audit(env, adminActor, "archive-student", studentId);

    return jsonResponse({
      ok: true,
      message: `${student.name} (${studentId}) archived. Payment history is kept for records.`,
    });
  }

  // 6d. NDPA hard erasure: removes personal profile, auth, attendance, leads,
  // certificates and uploaded R2 files while keeping legally required ledger rows.
  if (action === "erase-student") {
    const studentId = clean(body.student_id, 40);
    if (!studentId) return jsonResponse({ ok: false, message: "Missing student ID." }, 400);

    const student = await env.DB.prepare(
      "SELECT student_id, name, phone, email FROM students WHERE student_id = ?",
    ).bind(studentId).first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);

    const { results: subs } = await env.DB.prepare(
      "SELECT project_url FROM project_submissions WHERE student_id = ?",
    ).bind(studentId).all();
    const r2Cleanup = await deleteStudentUploads(
      env,
      studentId,
      (subs || []).map((s) => s.project_url),
    );

    const { local, e164Digits } = phoneVariants(student.phone);
    const placeholderPhone = `erased:${studentId}`;
    const emailNorm = student.email ? normalizeEmail(student.email) : "__none__";

    await env.DB.batch([
      env.DB.prepare("DELETE FROM portal_sessions WHERE student_id = ?").bind(studentId),
      env.DB.prepare("DELETE FROM auth_tokens WHERE student_id = ?").bind(studentId),
      env.DB.prepare("DELETE FROM attendance WHERE student_id = ?").bind(studentId),
      env.DB.prepare("DELETE FROM project_submissions WHERE student_id = ?").bind(studentId),
      env.DB.prepare("DELETE FROM topic_progress WHERE student_id = ?").bind(studentId),
      env.DB.prepare("DELETE FROM certificates WHERE student_id = ?").bind(studentId),
      env.DB.prepare(
        `DELETE FROM leads
         WHERE phone IN (?, ?)
            OR (email IS NOT NULL AND trim(email) != '' AND lower(trim(email)) = ?)`,
      ).bind(local || "__none__", e164Digits || "__none__", emailNorm),
      env.DB.prepare(
        `UPDATE students
         SET name = 'Erased Student',
             phone = ?,
             email = NULL,
             password_hash = '',
             email_verified_at = NULL,
             email_verified_by = NULL,
             notes = NULL,
             status = 'archived'
         WHERE student_id = ?`,
      ).bind(placeholderPhone, studentId),
      env.DB.prepare(
        `UPDATE payments
         SET name = 'Erased Student', phone = ?, email = NULL
         WHERE student_id = ? OR phone IN (?, ?)`,
      ).bind(placeholderPhone, studentId, local || "__none__", e164Digits || "__none__"),
    ]);

    await audit(env, adminActor, "erase-student", studentId, r2Cleanup);

    return jsonResponse({
      ok: true,
      message: r2Cleanup.pending
        ? `Personal data for ${studentId} erased. ${r2Cleanup.pending} uploaded file(s) could not be deleted and remain marked for cleanup.`
        : `Personal data for ${studentId} erased. Required fee ledger rows were retained.`,
      r2Deleted: r2Cleanup.deleted,
      r2DeletePending: r2Cleanup.pending,
    });
  }

  // 8. Toggle / Mark Daily Attendance for one course
  if (action === "toggle-attendance") {
    const studentId = clean(body.student_id, 40);
    const requestedEnrolmentId = clean(body.enrolment_id, 60);
    const date = clean(body.date, 20) || new Date().toISOString().slice(0, 10);
    const status = clean(body.status, 20) || "present";

    if (!studentId) return jsonResponse({ ok: false, message: "Missing student ID." }, 400);
    if (!["present", "absent"].includes(status)) {
      return jsonResponse({ ok: false, message: "Attendance must be present or absent." }, 400);
    }

    // Roll-call belongs to one course. Without a course, only a single active
    // enrolment is unambiguous.
    let enrolment = null;
    if (requestedEnrolmentId) {
      enrolment = await env.DB.prepare(`
        SELECT enrolment_id, course_title FROM enrolments
        WHERE enrolment_id = ? AND student_id = ?
      `).bind(requestedEnrolmentId, studentId).first();
      if (!enrolment) {
        return jsonResponse({ ok: false, message: "That course is not on this student's account." }, 404);
      }
    } else {
      const { results } = await env.DB.prepare(`
        SELECT enrolment_id, course_title FROM enrolments
        WHERE student_id = ? AND status = 'active'
        ORDER BY enrolled_at ASC, enrolment_id ASC
      `).bind(studentId).all();
      const active = results || [];
      if (active.length === 0) {
        return jsonResponse({ ok: false, message: "No active course to mark attendance for." }, 400);
      }
      if (active.length > 1) {
        return jsonResponse({ ok: false, message: "This student holds more than one active course. Choose the course in the register." }, 400);
      }
      enrolment = active[0];
    }

    await env.DB.prepare(`
      INSERT INTO attendance (student_id, enrolment_id, date, status, recorded_at)
      VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(enrolment_id, date) DO UPDATE SET status = excluded.status, recorded_at = datetime('now')
    `).bind(studentId, enrolment.enrolment_id, date, status).run();

    await audit(env, adminActor, "toggle-attendance", studentId, {
      enrolment_id: enrolment.enrolment_id,
      date,
      status,
    });

    return jsonResponse({
      ok: true,
      message: `${enrolment.course_title}: ${status} on ${date}.`,
      status,
      enrolment_id: enrolment.enrolment_id,
    });
  }

  // 9. Review Capstone Project Defense for one course
  if (action === "review-project") {
    const studentId = clean(body.student_id, 40);
    const requestedEnrolmentId = clean(body.enrolment_id, 60);
    const status = clean(body.status, 30);
    const feedback = clean(body.trainer_feedback, 500);

    if (!studentId || !status) {
      return jsonResponse({ ok: false, message: "Student ID and review status are required." }, 400);
    }
    if (!["approved", "revision_requested", "pending"].includes(status)) {
      return jsonResponse({ ok: false, message: "Unknown review status." }, 400);
    }

    let enrolmentId = requestedEnrolmentId;
    if (!enrolmentId) {
      const { results } = await env.DB.prepare(
        "SELECT enrolment_id FROM project_submissions WHERE student_id = ? ORDER BY submitted_at DESC",
      ).bind(studentId).all();
      const rows = results || [];
      if (rows.length === 0) {
        return jsonResponse({ ok: false, message: "No project submission found for this student." }, 404);
      }
      if (rows.length > 1) {
        return jsonResponse({ ok: false, message: "This student has projects for more than one course. Choose the course in the submissions list." }, 400);
      }
      enrolmentId = rows[0].enrolment_id;
    }

    const updated = await env.DB.prepare(`
      UPDATE project_submissions
      SET status = ?, trainer_feedback = ?, reviewed_at = datetime('now')
      WHERE student_id = ? AND enrolment_id = ?
    `).bind(status, feedback || null, studentId, enrolmentId).run();

    if (Number(updated?.meta?.changes || 0) === 0) {
      return jsonResponse({ ok: false, message: "No project submission found for that course." }, 404);
    }

    await audit(env, adminActor, "review-project", studentId, { status, enrolment_id: enrolmentId });

    return jsonResponse({ ok: true, message: `Project status updated to ${status}.` });
  }

  // 10. Create named staff account (owner only)
  if (action === "create-staff") {
    const name = clean(body.name, 80);
    const email = normalizeEmail(body.email);
    const role = ["owner", "desk", "instructor"].includes(body.role) ? body.role : "desk";
    const password = String(body.password || "").slice(0, 200);

    if (!name || name.length < 2) return jsonResponse({ ok: false, message: "Enter the staff member's full name." }, 400);
    if (!isValidEmail(email)) return jsonResponse({ ok: false, message: "Enter a valid staff email address." }, 400);

    const passwordErr = validatePassword(password, { email });
    if (passwordErr) return jsonResponse({ ok: false, message: passwordErr }, 400);

    const existing = await env.DB.prepare("SELECT staff_id FROM staff WHERE lower(trim(email)) = ?")
      .bind(email).first();
    if (existing) return jsonResponse({ ok: false, message: "A staff account with that email already exists." }, 409);

    const staffId = await nextStaffId(env.DB);
    const passwordHash = await hashSecret(password, pinIterations(env));

    await env.DB.prepare(`
      INSERT INTO staff (staff_id, name, email, role, password_hash, active)
      VALUES (?, ?, ?, ?, ?, 1)
    `).bind(staffId, name, email, role, passwordHash).run();

    await audit(env, adminActor, "create-staff", staffId, { name, role });

    return jsonResponse({
      ok: true,
      message: `Created ${role} account for ${name} (${staffId}).`,
      staff: { staff_id: staffId, name, email, role, active: 1 },
    });
  }

  // 11. Update staff account: enable/disable, switch role, or rotate password (owner only)
  if (action === "update-staff") {
    const staffId = clean(body.staff_id, 40);
    if (!staffId) return jsonResponse({ ok: false, message: "Missing staff ID." }, 400);

    const member = await env.DB.prepare(
      "SELECT staff_id, name, email, role, active FROM staff WHERE staff_id = ?",
    ).bind(staffId).first();
    if (!member) return jsonResponse({ ok: false, message: "Staff member not found." }, 404);

    if (body.role !== undefined && !["owner", "desk", "instructor"].includes(body.role)) {
      return jsonResponse({ ok: false, message: "Choose owner, desk or instructor." }, 400);
    }
    const nextRole = body.role !== undefined ? body.role : member.role;
    const nextActive = body.active !== undefined ? (body.active ? 1 : 0) : Number(member.active);
    const newPassword = body.password ? String(body.password).slice(0, 200) : "";

    if (isAdmin.staff_id && isAdmin.staff_id === staffId && (nextActive !== 1 || nextRole !== "owner")) {
      return jsonResponse({ ok: false, message: "You cannot disable or demote your own owner account." }, 400);
    }

    if (newPassword) {
      const passwordErr = validatePassword(newPassword, { email: member.email });
      if (passwordErr) return jsonResponse({ ok: false, message: passwordErr }, 400);
      const passwordHash = await hashSecret(newPassword, pinIterations(env));
      await env.DB.prepare("UPDATE staff SET role = ?, active = ?, password_hash = ? WHERE staff_id = ?")
        .bind(nextRole, nextActive, passwordHash, staffId).run();
    } else {
      await env.DB.prepare("UPDATE staff SET role = ?, active = ? WHERE staff_id = ?")
        .bind(nextRole, nextActive, staffId).run();
    }

    if (nextActive !== 1 || newPassword) {
      await env.DB.prepare("DELETE FROM portal_admin_sessions WHERE staff_id = ?")
        .bind(staffId).run().catch(() => {});
    }
    if (nextActive !== 1) {
      await env.DB.prepare("DELETE FROM staff_invites WHERE staff_id = ? AND used_at IS NULL")
        .bind(staffId).run().catch(() => {});
    }

    await audit(env, adminActor, "update-staff", staffId, {
      role: nextRole,
      active: nextActive === 1,
      passwordRotated: Boolean(newPassword),
    });

    return jsonResponse({
      ok: true,
      message: `${member.name} (${staffId}) updated.`,
      staff: { staff_id: staffId, name: member.name, email: member.email, role: nextRole, active: nextActive },
    });
  }

  // 12. Choose the free Groq model used by chat and the computer skills check.
  if (action === "update-ai-model") {
    const model = clean(body.model, 80);
    if (!isAllowedGroqModel(model)) {
      return jsonResponse({ ok: false, message: "Choose one of the free Groq models in the list." }, 400);
    }

    const previous = await resolveGroqModel(env);
    try {
      await env.DB.prepare(`
        INSERT INTO app_settings (key, value, updated_at)
        VALUES (?, ?, datetime('now'))
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
      `).bind(GROQ_MODEL_SETTING, model).run();
    } catch (error) {
      console.error("save ai model failed:", error);
      return jsonResponse({
        ok: false,
        message: "Could not save the model. The database migration may not have been run.",
      }, 503);
    }

    await audit(env, adminActor, "update-ai-model", model, { from: previous, to: model });

    return jsonResponse({
      ok: true,
      message: `Chatbot and skills check will now use ${groqModelLabel(model)}.`,
      model,
      previous,
    });
  }

  // 12b. Save Resend email configuration for later use.
  if (action === "update-resend-config") {
    const body = await request.json().catch(() => ({}));
    const apiKey = String(body?.api_key || "").trim();
    const fromEmail = String(body?.from || "").trim();
    try {
      if (apiKey) {
        await env.DB.prepare(
          `INSERT INTO app_settings (key, value, updated_at)
           VALUES (?, ?, datetime('now'))
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
        ).bind("resend_api_key", apiKey).run();
      }
      if (fromEmail) {
        await env.DB.prepare(
          `INSERT INTO app_settings (key, value, updated_at)
           VALUES (?, ?, datetime('now'))
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
        ).bind("resend_from", fromEmail).run();
      }
    } catch (error) {
      console.error("save resend config failed:", error);
      return jsonResponse({ ok: false, message: "Could not save the email settings. The database migration may not have been run." }, 503);
    }
    await audit(env, adminActor, "update-resend-config", "resend", { from: fromEmail || null, hasKey: Boolean(apiKey) });
    return jsonResponse({ ok: true, message: "Resend configuration saved. App script email stays primary." });
  }

  // 13. Send daily payment alert digest on demand (owner only)
  if (action === "send-digest") {
    const result = await sendDailyPaymentDigest(env);
    await audit(env, adminActor, "send-digest", null, result);
    return jsonResponse({
      ok: result.ok,
      ...result,
      message: result.sent
        ? `Sent alert digest (${result.count} item${result.count === 1 ? "" : "s"}).`
        : result.count === 0
          ? "No pending payment alerts to send."
          : `Could not send digest (${result.reason}).`,
    }, result.ok ? 200 : 502);
  }

  return jsonResponse({ ok: false, message: "Unknown admin action." }, 400);
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "";

  if (!env.DB) return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);

  const isAdmin = await verifyAdminSession(env.DB, request);
  if (!isAdmin) {
    return jsonResponse({ ok: false, message: "Unauthorized" }, 401);
  }
  if (OWNER_ONLY_GET.has(action) && !isOwnerRole(isAdmin)) {
    return jsonResponse({ ok: false, message: "Only the centre owner can view this." }, 403);
  }
  const adminActor = isAdmin.actor || (isOwnerRole(isAdmin) ? "owner (shared password)" : "staff");
  if (roleOf(isAdmin) === "instructor" && INSTRUCTOR_BLOCKED_GET.has(action)) {
    return jsonResponse({ ok: false, message: "Only the owner or front desk can view this." }, 403);
  }

  // Current authenticated staff profile & role
  if (action === "me") {
    return jsonResponse({
      ok: true,
      staff: {
        staff_id: isAdmin.staff_id || null,
        name: isAdmin.name || "Owner",
        email: isAdmin.email || null,
        role: roleOf(isAdmin),
        actor: adminActor,
      },
    });
  }

  // Free Groq chat models for the owner-only model picker.
  if (action === "ai-settings") {
    return jsonResponse({
      ok: true,
      current: await resolveGroqModel(env),
      default: DEFAULT_GROQ_MODEL,
      models: GROQ_CHAT_MODELS,
    });
  }

  // Resend email configuration (owner only).
  if (action === "email-settings") {
    await loadResendConfig(env);
    const rows = await env.DB.prepare(
      `SELECT key, value FROM app_settings WHERE key LIKE 'resend_%' OR key = 'resend_api_key'`
    ).all();
    const map = (rows.results || []).reduce((m, r) => {
      m[r.key] = r.key === "resend_api_key" ? (r.value ? "••••" + String(r.value).slice(-4) : "") : r.value;
      return m;
    }, {});
    return jsonResponse({
      ok: true,
      transport: emailTransport(env),
      hasVerifiedResendSender: hasVerifiedResendSender(env),
      resendConfig: map,
    });
  }

  // Follow-up inbox for course applications, service quotes and team enquiries.
  if (action === "leads") {
    const statusFilter = clean(url.searchParams.get("status"), 20).toLowerCase();
    const typeFilter = clean(url.searchParams.get("type"), 20).toLowerCase();
    const q = clean(url.searchParams.get("q"), 80);

    const where = [];
    const params = [];
    if (statusFilter === "new") {
      where.push("status IN ('new', 'payment_pending')");
    } else if (statusFilter === "contacted") {
      where.push("status = 'contacted'");
    } else if (statusFilter === "enrolled") {
      where.push("status IN ('enrolled', 'paid')");
    } else if (statusFilter && statusFilter !== "all") {
      return jsonResponse({ ok: false, message: "Unknown enquiry filter." }, 400);
    }
    if (['learn', 'service', 'team'].includes(typeFilter)) {
      where.push("type = ?");
      params.push(typeFilter);
    }
    if (q) {
      const pattern = `%${q}%`;
      where.push("(name LIKE ? OR phone LIKE ? OR email LIKE ? OR course LIKE ? OR service LIKE ? OR message LIKE ?)");
      params.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const { results } = await env.DB.prepare(`
      SELECT id, created_at, type, name, phone, email, course, service, mode,
             start_pref, message, source_page, status,
             utm_source, utm_medium, utm_campaign, referrer
      FROM leads
      ${whereSql}
      ORDER BY created_at DESC, id DESC
      LIMIT 200
    `).bind(...params).all();

    const { results: statusRows } = await env.DB.prepare(
      "SELECT status, COUNT(*) AS total FROM leads GROUP BY status",
    ).all();
    const counts = { all: 0, new: 0, contacted: 0, enrolled: 0 };
    for (const row of statusRows || []) {
      const total = Number(row.total || 0);
      const status = String(row.status || "").toLowerCase();
      counts.all += total;
      if (status === "new" || status === "payment_pending") counts.new += total;
      else if (status === "contacted") counts.contacted += total;
      else if (status === "enrolled" || status === "paid") counts.enrolled += total;
    }

    const leads = (results || []).map((lead) => {
      const course = lead.course || "";
      const bundle = config.bundleCatalog ? config.bundleCatalog[course] : null;
      const courseMeta = config.courseCatalog ? config.courseCatalog[course] : null;
      return {
        ...lead,
        course_title: courseMeta?.title || bundle?.title || course || null,
        is_bundle: Boolean(bundle),
      };
    });

    return jsonResponse({ ok: true, leads, counts });
  }

  // Named staff directory (owner only)
  if (action === "staff-list") {
    try {
      const { results } = await env.DB.prepare(`
        SELECT staff_id, name, email, role, active, created_at, last_login_at,
               CASE WHEN password_hash = '' THEN 1 ELSE 0 END AS invited
        FROM staff ORDER BY created_at ASC
      `).all();
      return jsonResponse({ ok: true, staff: results || [] });
    } catch {
      return jsonResponse({ ok: true, staff: [], needsMigration: true });
    }
  }

  // NDPA data subject export: everything held for one student, without password_hash.
  if (action === "export-student") {
    const studentId = clean(url.searchParams.get("student_id"), 40);
    if (!studentId) return jsonResponse({ ok: false, message: "Missing student ID." }, 400);

    const student = await env.DB.prepare(
      `SELECT student_id, name, phone, email, email_verified_at, email_verified_by,
              status, enrolled_at, notes
       FROM students WHERE student_id = ?`,
    ).bind(studentId).first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);

    const { local, e164Digits } = phoneVariants(student.phone);
    const emailNorm = student.email ? normalizeEmail(student.email) : "__none__";

    const [enrolments, payments, ledger, attendance, projects, certificates, topics, leads, auditRows] = await Promise.all([
      env.DB.prepare("SELECT * FROM enrolments WHERE student_id = ? ORDER BY enrolled_at ASC").bind(studentId).all(),
      env.DB.prepare(
        `SELECT * FROM payments WHERE student_id = ? OR phone IN (?, ?) ORDER BY created_at DESC`,
      ).bind(studentId, local || "__none__", e164Digits || "__none__").all(),
      env.DB.prepare(
        "SELECT id, enrolment_id, kind, reference, amount_kobo, currency, note, created_at FROM ledger_entries WHERE student_id = ? ORDER BY id ASC",
      ).bind(studentId).all(),
      env.DB.prepare("SELECT enrolment_id, date, status, recorded_at FROM attendance WHERE student_id = ? ORDER BY date DESC").bind(studentId).all(),
      env.DB.prepare(
        "SELECT enrolment_id, project_title, project_url, notes, status, trainer_feedback, submitted_at, reviewed_at FROM project_submissions WHERE student_id = ?",
      ).bind(studentId).all(),
      env.DB.prepare("SELECT code, enrolment_id, course, issued_on, revoked FROM certificates WHERE student_id = ?").bind(studentId).all(),
      env.DB.prepare("SELECT enrolment_id, topic_index, completed_at FROM topic_progress WHERE student_id = ? ORDER BY enrolment_id, topic_index").bind(studentId).all(),
      env.DB.prepare(
        `SELECT * FROM leads
         WHERE phone IN (?, ?)
            OR (email IS NOT NULL AND trim(email) != '' AND lower(trim(email)) = ?)
         ORDER BY created_at DESC`,
      ).bind(local || "__none__", e164Digits || "__none__", emailNorm).all(),
      env.DB.prepare("SELECT at, actor, action, detail FROM admin_audit WHERE target = ? ORDER BY id DESC LIMIT 100").bind(studentId).all(),
    ]);

    let r2Objects = [];
    if (env.BUCKET && typeof env.BUCKET.list === "function") {
      try {
        const listed = await env.BUCKET.list({ prefix: `submissions/${studentId}/` });
        r2Objects = (listed?.objects || []).map((o) => ({ key: o.key, size: o.size, uploaded: o.uploaded }));
      } catch {}
    }

    await audit(env, adminActor, "export-student", studentId);

    return jsonResponse({
      ok: true,
      exported_at: new Date().toISOString(),
      data: {
        student,
        enrolments: enrolments.results || [],
        payments: payments.results || [],
        ledger_entries: ledger.results || [],
        attendance: attendance.results || [],
        project_submissions: projects.results || [],
        certificates: certificates.results || [],
        topic_progress: topics.results || [],
        leads: leads.results || [],
        r2_objects: r2Objects,
        audit_log: auditRows.results || [],
      },
    });
  }

  // Attendance register lookup for one date, one row per active course.
  if (action === "attendance") {
    const date = clean(url.searchParams.get("date"), 20) || new Date().toISOString().slice(0, 10);
    const batch = clean(url.searchParams.get("batch"), 80);

    let query = `
      SELECT e.enrolment_id, e.course_slug, e.course_title,
             e.batch_schedule,
             s.student_id, s.name, s.phone, s.email, s.email_verified_at
      FROM enrolments e
      JOIN students s ON s.student_id = e.student_id
      WHERE e.status = 'active' AND s.status != 'archived'
    `;
    let params = [];
    if (batch) {
      query += " AND e.batch_schedule = ?";
      params.push(batch);
    }
    query += " ORDER BY s.name ASC, e.course_title ASC";

    const { results: records } = await env.DB.prepare(query).bind(...params).all();

    const { results: attRecords } = await env.DB.prepare(`
      SELECT enrolment_id, status FROM attendance WHERE date = ?
    `).bind(date).all();

    const attMap = {};
    for (const r of (attRecords || [])) {
      if (r.enrolment_id) attMap[r.enrolment_id] = r.status;
    }

    const list = (records || []).map((row) => ({
      ...row,
      attendance_status: attMap[row.enrolment_id] || "unrecorded",
    }));

    return jsonResponse({ ok: true, date, batch, records: list });
  }

  // Capstone project submissions list, one row per course.
  if (action === "project-submissions") {
    const { results } = await env.DB.prepare(`
      SELECT p.id, p.student_id, p.enrolment_id, p.project_title, p.project_url,
             p.notes, p.status, p.trainer_feedback, p.submitted_at, p.reviewed_at,
             s.name, s.phone,
             e.course_title AS course_title,
             e.batch_schedule AS batch_schedule
      FROM project_submissions p
      JOIN students s ON p.student_id = s.student_id
      LEFT JOIN enrolments e ON e.enrolment_id = p.enrolment_id
      ORDER BY p.submitted_at DESC
    `).all();

    return jsonResponse({ ok: true, submissions: results || [] });
  }

  // Published LMS courses staff can assign to a student by hand.
  if (action === "assignable-courses") {
    const { results } = await env.DB.prepare(`
      SELECT c.course_slug, c.title, c.fee_kobo, c.is_custom
      FROM lms_courses c
      WHERE c.published = 1
        AND EXISTS (
          SELECT 1 FROM lms_lessons l
          JOIN lms_modules m ON m.id = l.module_id
          WHERE m.course_slug = c.course_slug AND m.published = 1 AND l.published = 1
        )
      ORDER BY c.title COLLATE NOCASE ASC
    `).all();
    const courses = (results || []).map((row) => {
      const known = config.courseCatalog?.[row.course_slug];
      const custom = Number(row.is_custom || 0) === 1;
      return {
        slug: row.course_slug,
        title: custom ? (row.title || row.course_slug) : (known?.title || row.title || row.course_slug),
        fee: Math.round(Number(row.fee_kobo || 0) / 100),
      };
    });
    return jsonResponse({ ok: true, courses });
  }

  // All courses held by one student, with the ledger balance for each.
  if (action === "student-enrolments") {
    const studentId = clean(url.searchParams.get("student_id"), 40);
    if (!studentId) return jsonResponse({ ok: false, message: "Missing student ID." }, 400);

    const student = await env.DB.prepare("SELECT student_id, name FROM students WHERE student_id = ?")
      .bind(studentId).first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);

    const { results } = await env.DB.prepare(`
      SELECT e.enrolment_id, e.course_slug, e.course_title, e.batch_schedule,
             e.status, e.enrolled_at, e.completed_at, e.total_fee_kobo,
             (SELECT c.code FROM certificates c
              WHERE c.enrolment_id = e.enrolment_id AND c.revoked = 0
              LIMIT 1) AS certificate_code,
             COALESCE(SUM(CASE WHEN l.kind = 'payment' THEN l.amount_kobo ELSE 0 END), 0) AS paid_kobo,
             COALESCE(SUM(CASE WHEN l.kind = 'refund' THEN l.amount_kobo ELSE 0 END), 0) AS refunded_kobo,
             COALESCE(SUM(CASE WHEN l.kind = 'waiver' THEN l.amount_kobo ELSE 0 END), 0) AS waived_kobo,
             COALESCE(SUM(
               CASE WHEN l.kind IN ('payment', 'waiver') THEN l.amount_kobo
                    WHEN l.kind = 'refund' THEN -l.amount_kobo
                    ELSE 0 END
             ), 0) AS settled_kobo
      FROM enrolments e
      LEFT JOIN ledger_entries l ON l.enrolment_id = e.enrolment_id
      WHERE e.student_id = ?
      GROUP BY e.enrolment_id
      ORDER BY e.enrolled_at ASC, e.enrolment_id ASC
    `).bind(studentId).all();

    const enrolments = (results || []).map((row) => {
      const totalFee = Math.round(Number(row.total_fee_kobo || 0) / 100);
      const amountPaid = Math.round(Number(row.settled_kobo || 0) / 100);
      const cashPaid = Math.round(Number(row.paid_kobo || 0) / 100);
      const refunded = Math.round(Number(row.refunded_kobo || 0) / 100);
      const waived = Math.round(Number(row.waived_kobo || 0) / 100);
      return {
        ...row,
        total_fee: totalFee,
        amount_paid: amountPaid,
        cash_paid: cashPaid,
        refunded,
        waived,
        refundable: Math.max(0, cashPaid - refunded),
        balance_due: Math.max(0, totalFee - amountPaid),
      };
    });

    return jsonResponse({ ok: true, student, enrolments });
  }

  // Single student statement of account / receipt lookup
  if (action === "student-receipt") {
    const studentId = clean(url.searchParams.get("student_id"), 40);
    if (!studentId) return jsonResponse({ ok: false, message: "Missing student ID." }, 400);

    const student = await env.DB.prepare(
      `SELECT student_id, name, phone, email, email_verified_at, email_verified_by,
              status, enrolled_at, notes
       FROM students WHERE student_id = ?`,
    ).bind(studentId).first();
    if (!student) return jsonResponse({ ok: false, message: "Student not found." }, 404);

    // The printed statement shows the primary course by name, but the totals
    // cover every course the student holds. Nothing is read from the student row.
    const primary = await env.DB.prepare(`
      SELECT course_slug, course_title, batch_schedule
      FROM enrolments
      WHERE student_id = ?
      ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'completed' THEN 1 ELSE 2 END,
               enrolled_at ASC, enrolment_id ASC
      LIMIT 1
    `).bind(studentId).first();

    const totals = await env.DB.prepare(`
      SELECT
        COALESCE((SELECT SUM(total_fee_kobo) FROM enrolments WHERE student_id = ?), 0) AS billed_kobo,
        COALESCE(SUM(CASE WHEN kind IN ('payment', 'waiver') THEN amount_kobo
                          WHEN kind = 'refund' THEN -amount_kobo ELSE 0 END), 0) AS settled_kobo
      FROM ledger_entries WHERE student_id = ?
    `).bind(studentId, studentId).first();

    const billed = Math.round(Number(totals?.billed_kobo || 0) / 100);
    const settled = Math.round(Number(totals?.settled_kobo || 0) / 100);
    const statementStudent = {
      ...student,
      course_slug: primary?.course_slug || "",
      course_title: primary?.course_title || "",
      batch_schedule: primary?.batch_schedule || "Regular Class Batch",
      total_fee: billed,
      amount_paid: settled,
      balance_due: Math.max(0, billed - settled),
    };

    const { results } = await env.DB.prepare(`
      SELECT reference, amount_paid, balance_due, plan, channel, paid_at, status
      FROM payments
      WHERE status = 'success' AND (student_id = ? OR (student_id IS NULL AND phone = ?))
      ORDER BY paid_at DESC
    `).bind(studentId, student.phone).all();

    // Refunds and waivers never live in the payments table; they are ledger
    // entries. The statement shows them so the printed total matches the ledger.
    const { results: adjustments } = await env.DB.prepare(`
      SELECT l.reference, l.kind, l.amount_kobo, l.note, l.created_at,
             l.enrolment_id, e.course_title
      FROM ledger_entries l
      LEFT JOIN enrolments e ON e.enrolment_id = l.enrolment_id
      WHERE l.student_id = ? AND l.kind IN ('refund', 'waiver')
      ORDER BY l.created_at DESC, l.id DESC
    `).bind(studentId).all();

    return jsonResponse({
      ok: true,
      student: statementStudent,
      payments: results || [],
      adjustments: adjustments || [],
    });
  }

  // Staff action log
  if (action === "audit-log") {
    const { results } = await env.DB.prepare(`
      SELECT at, actor, action, target, detail FROM admin_audit
      ORDER BY id DESC LIMIT 100
    `).all();
    return jsonResponse({ ok: true, entries: results || [] });
  }

  // Search or list students
  // Account readiness: who still cannot sign in yet.
  if (action === "auth-status") {
    const row = await env.DB.prepare(`
      SELECT
        COUNT(*) AS total,
        COALESCE(SUM(CASE WHEN email_verified_at IS NULL THEN 1 ELSE 0 END), 0) AS unverified,
        COALESCE(SUM(CASE WHEN email IS NULL OR trim(email) = '' THEN 1 ELSE 0 END), 0) AS no_email
      FROM students
      WHERE status = 'active'
    `).first();

    return jsonResponse({
      ok: true,
      total: Number(row?.total || 0),
      unverified: Number(row?.unverified || 0),
      no_email: Number(row?.no_email || 0),
    });
  }

  if (action === "account-enrolment-options") {
    const [accountsResult, courses] = await Promise.all([
      env.DB.prepare(`
        SELECT a.id, a.name, a.email,
               CASE WHEN trim(COALESCE(a.phone, '')) = '' AND NOT EXISTS (
                 SELECT 1 FROM students s
                 WHERE lower(trim(COALESCE(s.email, ''))) = lower(trim(a.email))
               ) THEN 1 ELSE 0 END AS needs_phone
        FROM accounts a
        WHERE a.status = 'active'
          AND a.email_verified_at IS NOT NULL
          AND COALESCE(a.needs_completion, 0) = 0
          AND NOT EXISTS (
            SELECT 1 FROM students s WHERE s.account_id = a.id
          )
          AND NOT EXISTS (
            SELECT 1 FROM students s
            WHERE lower(trim(COALESCE(s.email, ''))) = lower(trim(a.email))
              AND s.account_id IS NOT NULL
              AND s.account_id != a.id
          )
        ORDER BY a.created_at DESC, a.id DESC
        LIMIT 200
      `).all(),
      accountAssignmentCourses(env.DB, isAdmin),
    ]);

    return jsonResponse({
      ok: true,
      accounts: (accountsResult.results || []).map((account) => ({
        id: Number(account.id),
        name: account.name || "",
        email: account.email,
        needs_phone: Number(account.needs_phone) === 1,
      })),
      courses: courses.map((course) => ({
        slug: course.slug,
        title: course.title,
        fee_naira: Number(course.fee_naira || 0),
      })),
    });
  }

  if (action === "students" || !action) {
    const q = clean(url.searchParams.get("q"), 80);
    // Course, batch and money are derived. The primary course is the active one,
    // or the first course on record; the totals cover every course held.
    let query = `
      SELECT s.student_id, s.name, s.phone, s.email, s.email_verified_at,
             s.status, s.enrolled_at,
             e.course_title, e.course_slug, e.batch_schedule,
             ROUND(COALESCE(fe.billed_kobo, 0) / 100.0) AS total_fee,
             ROUND(COALESCE(fl.settled_kobo, 0) / 100.0) AS amount_paid,
             ROUND(MAX(0, COALESCE(fe.billed_kobo, 0) - COALESCE(fl.settled_kobo, 0)) / 100.0) AS balance_due,
             (SELECT c.code FROM certificates c
              WHERE c.student_id = s.student_id AND c.revoked = 0
              ORDER BY c.issued_on DESC LIMIT 1) AS certificate_code
      FROM students s
      LEFT JOIN enrolments e ON e.enrolment_id = (
        SELECT e2.enrolment_id FROM enrolments e2
        WHERE e2.student_id = s.student_id
        ORDER BY CASE e2.status WHEN 'active' THEN 0 WHEN 'completed' THEN 1 ELSE 2 END,
                 e2.enrolled_at ASC, e2.enrolment_id ASC
        LIMIT 1
      )
      LEFT JOIN (
        SELECT student_id, SUM(total_fee_kobo) AS billed_kobo
        FROM enrolments GROUP BY student_id
      ) fe ON fe.student_id = s.student_id
      LEFT JOIN (
        SELECT student_id,
               SUM(CASE WHEN kind IN ('payment', 'waiver') THEN amount_kobo
                        WHEN kind = 'refund' THEN -amount_kobo ELSE 0 END) AS settled_kobo
        FROM ledger_entries GROUP BY student_id
      ) fl ON fl.student_id = s.student_id
    `;
    let params = [];

    if (q) {
      query += " WHERE s.status != 'archived' AND (s.name LIKE ? OR s.phone LIKE ? OR s.student_id LIKE ?)";
      const pattern = `%${q}%`;
      params = [pattern, pattern, pattern];
    } else {
      query += " WHERE s.status != 'archived'";
    }
    query += " ORDER BY s.enrolled_at DESC LIMIT 100";

    const { results } = await env.DB.prepare(query).bind(...params).all();
    return jsonResponse({ ok: true, students: results || [] });
  }

  return jsonResponse({ ok: false, message: "Unknown action." }, 400);
}
