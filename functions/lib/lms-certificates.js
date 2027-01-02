// Phase 3.6: final project status and certificate readiness.
// One rule check is used by the learner course page, the staff report, the
// staff issue action and the legacy admin Graduate action.

import { getCourseTree, getDoneSet, getFeeStatus, isLessonComplete } from "./lms.js";
import { getExamStatus } from "./lms-quizzes.js";

export const PROJECT_STATUS_LABELS = {
  pending: "Submitted, waiting for review",
  approved: "Approved",
  revision_requested: "Needs work",
};

export function projectStatusLabel(status) {
  return PROJECT_STATUS_LABELS[status] || "Not submitted";
}

const SETTINGS_COLUMNS = `course_slug, title, fee_kobo, level, duration, track, is_custom,
  delivery, sequential, certificate_rule, published, summary, updated_at,
  project_title, project_instructions, project_instructions_format, project_due_date, project_published,
  project_rubric_json, require_lessons, require_project, require_exam, require_fees`;

export function parseRubric(raw) {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 6) : [];
  } catch {
    return [];
  }
}

export async function getCourseCertificateSettings(db, slug) {
  try {
    return await db
      .prepare(`SELECT ${SETTINGS_COLUMNS} FROM lms_courses WHERE course_slug = ?`)
      .bind(slug)
      .first();
  } catch {
    return db
      .prepare(
        `SELECT course_slug, title, fee_kobo, level, duration, track, is_custom,
                delivery, sequential, certificate_rule, published, summary, updated_at,
                project_title, project_instructions, project_instructions_format, project_due_date, project_published,
                require_lessons, require_project, require_exam, require_fees
         FROM lms_courses WHERE course_slug = ?`,
      )
      .bind(slug)
      .first();
  }
}

export async function getProjectSubmission(db, enrolmentId) {
  if (!enrolmentId) return null;
  return db
    .prepare(
      `SELECT enrolment_id, student_id, project_title, project_url, notes, status,
              trainer_feedback, submitted_at, reviewed_at
       FROM project_submissions WHERE enrolment_id = ?`,
    )
    .bind(enrolmentId)
    .first();
}

export async function getCertificateForEnrolment(db, enrolmentId) {
  if (!enrolmentId) return null;
  return db
    .prepare(
      `SELECT code, course, issued_on, revoked
       FROM certificates WHERE enrolment_id = ? AND revoked = 0
       ORDER BY issued_on DESC, code ASC LIMIT 1`,
    )
    .bind(enrolmentId)
    .first();
}

function flag(value, fallback) {
  if (value === undefined || value === null) return fallback;
  return Number(value) === 1 || value === true ? 1 : 0;
}

function projectDetail(status) {
  if (status === "approved") return "Approved";
  if (status === "revision_requested") return "Needs work. Check the feedback.";
  if (status === "pending") return "Submitted, waiting for review";
  return "Not submitted";
}

/**
 * Readiness for one learner or a preview.
 * Returns { eligible, checks, missing, preview, lessons, project, project_settings,
 *           rule_note, certificate, rule }.
 * Required checks only block eligibility. Live attendance is never required.
 */
export async function getCertificateEligibility(db, {
  enrolment = null,
  settings = null,
  tree = null,
  doneSet = null,
  fee = null,
  accountId: givenAccountId = null,
  preview = false,
} = {}) {
  const slug = settings?.course_slug || enrolment?.course_slug || "";
  const courseSettings = settings || (slug ? await getCourseCertificateSettings(db, slug) : null);
  const rule = {
    require_lessons: flag(courseSettings?.require_lessons, 1),
    require_project: flag(courseSettings?.require_project, 0),
    require_exam: flag(courseSettings?.require_exam, 0),
    require_fees: flag(courseSettings?.require_fees, 0),
  };
  const projectSettings = {
    title: courseSettings?.project_title || "",
    instructions: courseSettings?.project_instructions || "",
    instructions_format: courseSettings?.project_instructions_format === "html" ? "html" : "text",
    due_date: courseSettings?.project_due_date || "",
    published: flag(courseSettings?.project_published, 0) === 1,
    rubric: parseRubric(courseSettings?.project_rubric_json),
  };

  let courseTree = tree;
  let done = new Set();
  if (!preview && !courseTree && slug) courseTree = await getCourseTree(db, slug);
  const lessons = courseTree?.lessons || [];

  if (!preview && enrolment) {
    if (doneSet) {
      done = doneSet;
    } else {
      let accountId = givenAccountId == null ? null : Number(givenAccountId);
      if (accountId == null) {
        try {
          const student = await db
            .prepare("SELECT account_id FROM students WHERE student_id = ?")
            .bind(enrolment.student_id)
            .first();
          accountId = student?.account_id == null ? null : Number(student.account_id);
        } catch {
          accountId = null;
        }
      }
      if (accountId && lessons.length) {
        done = await getDoneSet(db, accountId, lessons.map((lesson) => lesson.id));
      }
    }
  }
  const lessonsDone = lessons.filter((lesson) => isLessonComplete(lesson, done)).length;
  const lessonsTotal = lessons.length;

  const project = !preview && enrolment ? await getProjectSubmission(db, enrolment.enrolment_id) : null;
  const certificate = !preview && enrolment ? await getCertificateForEnrolment(db, enrolment.enrolment_id) : null;

  let feeStatus = fee;
  if (!preview && !feeStatus && enrolment) feeStatus = await getFeeStatus(db, enrolment);
  if (preview && !feeStatus) feeStatus = { key: "free", label: "Free course", balance: 0 };

  const previewDetail = "Checked on each learner's account.";
  const lessonsOk = lessonsTotal > 0 && lessonsDone === lessonsTotal;
  const projectOk = project?.status === "approved";
  const feesOk = Boolean(feeStatus && (feeStatus.key === "paid" || feeStatus.key === "free" || Number(feeStatus.balance || 0) <= 0));

  let examStatus = { total: 0, passed: 0, ok: false, detail: "No exam published yet" };
  if (!preview && slug && rule.require_exam === 1) {
    let examAccountId = givenAccountId == null ? null : Number(givenAccountId);
    if (examAccountId == null && enrolment) {
      try {
        const student = await db
          .prepare("SELECT account_id FROM students WHERE student_id = ?")
          .bind(enrolment.student_id)
          .first();
        examAccountId = student?.account_id == null ? null : Number(student.account_id);
      } catch {
        examAccountId = null;
      }
    }
    examStatus = await getExamStatus(db, { courseSlug: slug, accountId: examAccountId });
  }

  const checks = [
    {
      key: "lessons",
      label: "All lessons done",
      required: rule.require_lessons === 1,
      ok: preview ? false : lessonsOk,
      detail: preview ? previewDetail : lessonsTotal ? `${lessonsDone} of ${lessonsTotal} done` : "No lessons published yet",
    },
    {
      key: "project",
      label: "Final project approved",
      required: rule.require_project === 1,
      ok: preview ? false : projectOk,
      detail: preview ? previewDetail : projectDetail(project?.status || null),
    },
    {
      key: "fees",
      label: "Fees paid in full",
      required: rule.require_fees === 1,
      ok: preview ? false : feesOk,
      detail: preview ? previewDetail : feeStatus?.label || "Free course",
    },
    {
      key: "exam",
      label: "Exam passed",
      required: rule.require_exam === 1,
      ok: preview ? false : examStatus.ok,
      detail: preview ? previewDetail : examStatus.detail,
    },
  ];
  const missing = checks
    .filter((check) => check.required && !check.ok)
    .map((check) => `${check.label}: ${check.detail}`);

  return {
    eligible: !preview && missing.length === 0,
    checks,
    missing,
    preview: Boolean(preview),
    lessons: { done: lessonsDone, total: lessonsTotal },
    project,
    project_settings: projectSettings,
    rule_note: courseSettings?.certificate_rule || "",
    certificate,
    fee: feeStatus,
    rule,
  };
}

/**
 * Issue one certificate for an enrolment after the rule check passes.
 * Reuses the existing certificates row and the existing code (enrolment_id).
 * Staff role checks and the audit row live with the caller.
 */
export async function issueCertificate(db, { enrolmentId, settings = null } = {}) {
  const id = String(enrolmentId || "").trim();
  if (!id) return { ok: false, status: 400, message: "Choose a learner." };

  const enrolment = await db
    .prepare(
      `SELECT e.enrolment_id, e.student_id, e.course_slug, e.course_title, e.status,
              e.total_fee_kobo, s.name, s.account_id
       FROM enrolments e
       JOIN students s ON s.student_id = e.student_id
       WHERE e.enrolment_id = ?`,
    )
    .bind(id)
    .first();
  if (!enrolment) return { ok: false, status: 404, message: "Enrolment not found." };
  if (enrolment.status === "withdrawn") {
    return { ok: false, status: 400, message: "That course is withdrawn. Set it back to Active before issuing a certificate." };
  }

  const existing = await getCertificateForEnrolment(db, enrolment.enrolment_id);
  if (existing) {
    return {
      ok: true,
      already: true,
      message: `Certificate already issued. Code: ${existing.code}`,
      certificate: { code: existing.code, course: existing.course, issued_on: existing.issued_on },
    };
  }

  const courseSettings = settings || (await getCourseCertificateSettings(db, enrolment.course_slug));
  if (!courseSettings) {
    return { ok: false, status: 400, message: "Save the course settings before issuing a certificate." };
  }

  const eligibility = await getCertificateEligibility(db, { enrolment, settings: courseSettings });
  if (!eligibility.eligible) {
    return {
      ok: false,
      status: 400,
      message: `Not ready for a certificate yet: ${eligibility.missing.join("; ")}.`,
      missing: eligibility.missing,
    };
  }

  const today = new Date().toISOString().slice(0, 10);
  await db
    .prepare(
      `UPDATE enrolments
       SET status = 'completed', completed_at = COALESCE(completed_at, datetime('now'))
       WHERE enrolment_id = ?`,
    )
    .bind(enrolment.enrolment_id)
    .run();

  const certCode = enrolment.enrolment_id;
  const legacy = await db.prepare("SELECT code FROM certificates WHERE code = ?").bind(certCode).first();
  if (legacy) {
    await db
      .prepare(
        `UPDATE certificates
         SET student_id = ?, enrolment_id = ?, course = ?, name = ?, revoked = 0
         WHERE code = ?`,
      )
      .bind(enrolment.student_id, enrolment.enrolment_id, enrolment.course_title, enrolment.name, certCode)
      .run();
  } else {
    await db
      .prepare(
        `INSERT INTO certificates (code, name, course, issued_on, revoked, student_id, enrolment_id)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
      )
      .bind(certCode, enrolment.name, enrolment.course_title, today, enrolment.student_id, enrolment.enrolment_id)
      .run();
  }
  const saved = await db
    .prepare("SELECT code, course, issued_on FROM certificates WHERE code = ?")
    .bind(certCode)
    .first();

  const open = await db
    .prepare(
      `SELECT COUNT(*) AS total FROM enrolments
       WHERE student_id = ? AND status IN ('active', 'transferred')`,
    )
    .bind(enrolment.student_id)
    .first();
  const allCoursesCompleted = Number(open?.total || 0) === 0;
  await db
    .prepare("UPDATE students SET status = ? WHERE student_id = ?")
    .bind(allCoursesCompleted ? "completed" : "active", enrolment.student_id)
    .run();

  return {
    ok: true,
    already: false,
    message: `${enrolment.course_title} marked completed. Certificate code: ${certCode}`,
    certificate: { code: saved?.code || certCode, course: saved?.course || enrolment.course_title, issued_on: saved?.issued_on || today },
    all_courses_completed: allCoursesCompleted,
  };
}

/**
 * Gate for the legacy admin Graduate action: LMS courses with a published
 * course row must meet the same rule. Legacy courses without an LMS row pass.
 */
export async function checkLmsGraduateGate(db, enrolment) {
  if (!enrolment?.course_slug) return { ok: true, required: false };
  const settings = await getCourseCertificateSettings(db, enrolment.course_slug);
  if (!settings || Number(settings.published) !== 1) return { ok: true, required: false };
  const existing = await getCertificateForEnrolment(db, enrolment.enrolment_id);
  if (existing) return { ok: true, required: true, existing: true };
  const eligibility = await getCertificateEligibility(db, { enrolment, settings });
  if (!eligibility.eligible) {
    return {
      ok: false,
      required: true,
      missing: eligibility.missing,
      message: `Not ready for a certificate yet: ${eligibility.missing.join("; ")}.`,
    };
  }
  return { ok: true, required: true, missing: [] };
}
