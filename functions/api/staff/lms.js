// Staff LMS API (Phase 3.4): course builder, modules, lessons, class groups,
// live-class attendance and course reports. GET for reads, POST for writes.
// Owner and instructors build courses. All signed-in staff see groups,
// attendance and reports.

import { verifyAdminSession, jsonResponse, isSameOrigin } from "../../lib/auth.js";
import {
  addAnnouncement,
  addLesson,
  addModule,
  approveRetentionCleanup,
  assignGroup,
  audit,
  canBuildCourses,
  canIssueCertificates,
  canReviewProjects,
  cancelClass,
  cleanText,
  courseReportCsv,
  createCourse,
  deleteAnnouncement,
  deleteStorageFile,
  deleteLesson,
  deleteModule,
  endClass,
  getCourseBuilder,
  getCourseReport,
  isCatalogueSlug,
  getCoursesOverview,
  getGroupsView,
  getLiveAttendance,
  hostClass,
  isKnownCourse,
  issueCertificateForEnrolment,
  listStorageFiles,
  listRetentionCandidates,
  markAttendance,
  moveLesson,
  moveModule,
  reorderLessons,
  reorderModules,
  reviewProject,
  retryStorageDeletion,
  roleOf,
  setRetentionHold,
  saveCourse,
  saveGroup,
  scheduleClass,
  toInt,
  updateClass,
  updateLesson,
  updateModule,
} from "../../lib/lms-staff.js";
import {
  deleteQuestion,
  deleteQuiz,
  getQuizDetail,
  grantExtraAttempt,
  listQuizzes,
  moveQuestion,
  moveQuiz,
  resetAttempts,
  saveQuestion,
  saveQuiz,
} from "../../lib/lms-quiz-staff.js";

const BUILDER_ACTIONS = new Set([
  "create-course",
  "save-course",
  "add-module",
  "update-module",
  "move-module",
  "reorder-modules",
  "delete-module",
  "add-lesson",
  "update-lesson",
  "move-lesson",
  "reorder-lessons",
  "delete-lesson",
  "add-announcement",
  "delete-announcement",
  "delete-file",
  "schedule-class",
  "update-class",
  "cancel-class",
  "host-class",
  "end-class",
  "save-quiz",
  "delete-quiz",
  "move-quiz",
  "save-question",
  "delete-question",
  "move-question",
  "grant-attempt",
  "reset-attempts",
]);

async function readJsonBody(request, limit = 30000) {
  const raw = await request.text();
  if (raw.length > limit) return null;
  if (!raw) return {};
  try {
    const body = JSON.parse(raw);
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

async function requireStaff(context) {
  const { request, env } = context;
  if (!env?.DB) return { error: jsonResponse({ ok: false, message: "Storage unavailable." }, 503) };
  const session = await verifyAdminSession(env.DB, request);
  if (!session) return { error: jsonResponse({ ok: false, message: "Staff sign-in required." }, 401) };
  return { session, env, request };
}

function niceError(error, fallback) {
  console.error("staff lms error:", error);
  return jsonResponse({ ok: false, message: fallback }, 500);
}

export async function onRequestGet(context) {
  const auth = await requireStaff(context);
  if (auth.error) return auth.error;
  const { env, request, session } = auth;
  const url = new URL(request.url);
  const action = cleanText(url.searchParams.get("action"), 40) || "courses";

  try {
    if (action === "courses") {
      return jsonResponse({ ok: true, courses: await getCoursesOverview(env.DB, { role: roleOf(session), staffId: session.staff_id || session.actor }), role: roleOf(session) });
    }

    if (action === "files") {
      const result = await listStorageFiles(env.DB, session, {
        search: url.searchParams.get("q") || "",
        status: url.searchParams.get("status") || "all",
      });
      if (!result.ok) return jsonResponse({ ok: false, message: result.message }, result.status);
      return jsonResponse({ ...result, role: roleOf(session) });
    }

    if (action === "retention") {
      const result = await listRetentionCandidates(env.DB, session);
      if (!result.ok) return jsonResponse({ ok: false, message: result.message }, result.status);
      return jsonResponse(result);
    }

    if (action === "course") {
      if (!canBuildCourses(session)) {
        return jsonResponse({ ok: false, message: "Only the owner or an instructor can open the course builder." }, 403);
      }
      const slug = cleanText(url.searchParams.get("course") || url.searchParams.get("slug"), 80).toLowerCase();
      if (!(await isKnownCourse(env.DB, slug))) return jsonResponse({ ok: false, message: "Unknown course." }, 404);
      const scope = { role: roleOf(session), staffId: session.staff_id || session.actor };
      if (roleOf(session) === "instructor") {
        const access = await (async () => {
          if (isCatalogueSlug(slug)) return true;
          const row = await env.DB.prepare("SELECT created_by_staff_id, is_custom FROM lms_courses WHERE course_slug = ?").bind(slug).first();
          if (row && Number(row.is_custom) === 1 && row.created_by_staff_id === (session.staff_id || session.actor)) return true;
          const g = await env.DB.prepare("SELECT 1 AS n FROM lms_groups WHERE course_slug = ? AND instructor_staff_id = ?").bind(slug, session.staff_id || session.actor).first();
          return Boolean(g);
        })();
        if (!access) return jsonResponse({ ok: false, message: "You do not have access to this course." }, 403);
      }
      const data = await getCourseBuilder(env.DB, slug, scope);
      return jsonResponse({ ok: true, ...data });
    }

    if (action === "groups") {
      const slug = cleanText(url.searchParams.get("course") || url.searchParams.get("slug"), 80).toLowerCase();
      if (!(await isKnownCourse(env.DB, slug))) return jsonResponse({ ok: false, message: "Unknown course." }, 404);
      if (roleOf(session) === "instructor") {
        const staffId = session.staff_id || session.actor;
        const access = isCatalogueSlug(slug) || (await env.DB.prepare("SELECT 1 AS n FROM lms_groups WHERE course_slug = ? AND instructor_staff_id = ?").bind(slug, staffId).first()) || (await env.DB.prepare("SELECT 1 AS n FROM lms_courses WHERE course_slug = ? AND is_custom = 1 AND created_by_staff_id = ?").bind(slug, staffId).first());
        if (!access) return jsonResponse({ ok: false, message: "You do not have access to this course." }, 403);
      }
      const data = await getGroupsView(env.DB, slug, { role: roleOf(session), staffId: session.staff_id || session.actor });
      return jsonResponse({ ok: true, ...data });
    }

    if (action === "attendance") {
      const slug = cleanText(url.searchParams.get("course") || url.searchParams.get("slug"), 80).toLowerCase();
      if (!(await isKnownCourse(env.DB, slug))) return jsonResponse({ ok: false, message: "Unknown course." }, 404);
      const sessionId = toInt(url.searchParams.get("session"), 0);
      const data = await getLiveAttendance(env.DB, slug, sessionId);
      if (!data) return jsonResponse({ ok: false, message: "Live class not found for this course." }, 404);
      return jsonResponse({ ok: true, ...data });
    }

    if (action === "report") {
      const slug = cleanText(url.searchParams.get("course") || url.searchParams.get("slug"), 80).toLowerCase();
      if (!(await isKnownCourse(env.DB, slug))) return jsonResponse({ ok: false, message: "Unknown course." }, 404);
      return jsonResponse({ ok: true, report: await getCourseReport(env.DB, slug) });
    }

    if (action === "quizzes") {
      if (!canBuildCourses(session)) {
        return jsonResponse({ ok: false, message: "Only the owner or an instructor can open the quiz editor." }, 403);
      }
      const slug = cleanText(url.searchParams.get("course") || url.searchParams.get("slug"), 80).toLowerCase();
      if (!(await isKnownCourse(env.DB, slug))) return jsonResponse({ ok: false, message: "Unknown course." }, 404);
      return jsonResponse({ ok: true, assessments: await listQuizzes(env.DB, slug) });
    }

    if (action === "quiz") {
      if (!canBuildCourses(session)) {
        return jsonResponse({ ok: false, message: "Only the owner or an instructor can open the quiz editor." }, 403);
      }
      const id = toInt(url.searchParams.get("id"), 0);
      const detail = await getQuizDetail(env.DB, id);
      if (!detail) return jsonResponse({ ok: false, message: "Quiz not found." }, 404);
      return jsonResponse({ ok: true, ...detail });
    }

    return jsonResponse({ ok: false, message: "Unknown action." }, 400);
  } catch (error) {
    return niceError(error, "Could not load the staff course data.");
  }
}

export async function onRequestPost(context) {
  const auth = await requireStaff(context);
  if (auth.error) return auth.error;
  const { env, request, session } = auth;
  if (!isSameOrigin(request)) return jsonResponse({ ok: false, message: "Request blocked." }, 403);

  const url = new URL(request.url);
  const action = cleanText(url.searchParams.get("action"), 40);
  const body = await readJsonBody(request);
  if (!body) return jsonResponse({ ok: false, message: "Invalid request body." }, 400);

  if (BUILDER_ACTIONS.has(action) && !canBuildCourses(session)) {
    const isClassAction = ["schedule-class", "update-class", "cancel-class", "host-class", "end-class"].includes(action);
    return jsonResponse(
      { ok: false, message: `Only the owner or an instructor can ${isClassAction ? "schedule, start or change" : "change"} a ${isClassAction ? "live class" : "course"}.` },
      403,
    );
  }
  if (action === "retry-file-deletion" && roleOf(session) !== "owner") {
    return jsonResponse({ ok: false, message: "Only the owner can retry file cleanup." }, 403);
  }
  if (["retention-hold", "retention-cleanup"].includes(action) && roleOf(session) !== "owner") {
    return jsonResponse({ ok: false, message: "Only the owner can manage retention cleanup." }, 403);
  }
  if (action === "review-project" && !canReviewProjects(session)) {
    return jsonResponse({ ok: false, message: "Only the owner or an instructor can review a project." }, 403);
  }
  if (action === "issue-certificate" && !canIssueCertificates(session)) {
    return jsonResponse({ ok: false, message: "Only the owner or the front desk can issue a certificate." }, 403);
  }

  const actor = session.actor || session.name || roleOf(session);
  let result;
  try {
    switch (action) {
      case "create-course":
        result = await createCourse(env.DB, body, session.staff_id || session.actor || null);
        if (result.ok) await audit(env, actor, "lms-create-course", result.course.slug, { title: result.course.title, fee: result.course.fee });
        break;
      case "save-course":
        result = await saveCourse(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-save-course", body.course_slug, { published: result.course.published, delivery: result.course.delivery });
        break;
      case "add-module":
        result = await addModule(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-add-module", body.course_slug, { title: result.module.title });
        break;
      case "update-module":
        result = await updateModule(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-update-module", String(body.id), { title: result.module.title, published: result.module.published });
        break;
      case "move-module":
        result = await moveModule(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-move-module", String(body.id), { direction: body.direction });
        break;
      case "reorder-modules":
        result = await reorderModules(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-reorder-modules", String(body.course_slug || ""), { count: Array.isArray(body.ids) ? body.ids.length : 0 });
        break;
      case "delete-module":
        result = await deleteModule(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-delete-module", String(body.id));
        break;
      case "add-lesson":
        result = await addLesson(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-add-lesson", String(result.lesson.module_id), { title: result.lesson.title, kind: result.lesson.kind });
        break;
      case "update-lesson":
        result = await updateLesson(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-update-lesson", String(body.id), { title: result.lesson.title, kind: result.lesson.kind, published: Number(result.lesson.published) === 1 });
        break;
      case "move-lesson":
        result = await moveLesson(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-move-lesson", String(body.id), { direction: body.direction });
        break;
      case "reorder-lessons":
        result = await reorderLessons(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-reorder-lessons", String(body.module_id), { count: Array.isArray(body.ids) ? body.ids.length : 0 });
        break;
      case "delete-lesson":
        result = await deleteLesson(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-delete-lesson", String(body.id));
        break;
      case "delete-file": {
        const key = cleanText(body.object_key, 500);
        result = await deleteStorageFile(env.DB, env.BUCKET, session, key);
        if (result.ok) await audit(env, actor, "lms-delete-file", key);
        break;
      }
      case "retry-file-deletion": {
        const key = cleanText(body.object_key, 500);
        result = await retryStorageDeletion(env.DB, env.BUCKET, key);
        if (result.ok) await audit(env, actor, "lms-retry-file-deletion", key);
        break;
      }
      case "retention-hold":
        result = await setRetentionHold(env.DB, body.enrolment_id, body.hold, body.reason, actor);
        if (result.ok) {
          await audit(
            env,
            actor,
            body.hold ? "lms-retention-hold" : "lms-retention-release",
            cleanText(body.enrolment_id, 80),
            body.hold ? { reason: cleanText(body.reason, 200) } : undefined,
          );
        }
        break;
      case "retention-cleanup":
        result = await approveRetentionCleanup(env.DB, env.BUCKET, body.enrolment_id);
        if (result.ok) {
          await audit(env, actor, "lms-retention-cleanup", cleanText(body.enrolment_id, 80), {
            deleted_files: result.deleted_files,
            pending_files: result.pending_files,
            topic_ticks_deleted: result.topic_ticks_deleted,
            lms_ticks_deleted: result.lms_ticks_deleted,
          });
        }
        break;
      case "add-announcement":
        result = await addAnnouncement(env.DB, body, session.name || session.actor || roleOf(session));
        if (result.ok) await audit(env, actor, "lms-add-announcement", body.course_slug, { title: result.announcement.title });
        break;
      case "delete-announcement":
        result = await deleteAnnouncement(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-delete-announcement", String(body.id));
        break;
      case "save-group":
        result = await saveGroup(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-save-group", body.course_slug || String(body.id || ""), { name: body.name });
        break;
      case "assign-group":
        result = await assignGroup(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-assign-group", String(body.group_id), { count: result.count });
        break;
      case "mark-attendance":
        result = await markAttendance(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-mark-attendance", `${body.course_slug}:${body.session_id}`, { date: result.date, saved: result.saved });
        break;
      case "schedule-class":
        result = await scheduleClass(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-schedule-class", `${body.course_slug}:${result.session_id}`, { source: result.source, module_id: body.module_id || null, group_id: body.group_id || null });
        break;
      case "update-class":
        result = await updateClass(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-update-class", `${body.course_slug}:${result.session_id}`, { source: result.source });
        break;
      case "cancel-class":
        result = await cancelClass(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-cancel-class", `${body.course_slug}:${body.id}`, { source: body.source || "lesson" });
        break;
      case "host-class":
        result = await hostClass(env, session, body);
        if (result.ok) await audit(env, actor, "lms-host-class", String(body.session_id), { title: result.title });
        break;
      case "end-class":
        result = await endClass(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-end-class", String(body.session_id));
        break;
      case "review-project":
        result = await reviewProject(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-review-project", `${body.course_slug}:${result.enrolment_id}`, { status: result.status });
        break;
      case "issue-certificate":
        result = await issueCertificateForEnrolment(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-issue-certificate", `${body.course_slug}:${body.enrolment_id}`, { code: result.certificate?.code || null, already: Boolean(result.already) });
        break;
      case "save-quiz":
        result = await saveQuiz(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-save-quiz", String(result.quiz?.id || body.id || ""), { title: result.quiz?.title, kind: result.quiz?.kind, published: result.quiz?.published });
        break;
      case "delete-quiz":
        result = await deleteQuiz(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-delete-quiz", String(body.id));
        break;
      case "move-quiz":
        result = await moveQuiz(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-move-quiz", String(body.id), { direction: body.direction });
        break;
      case "save-question":
        result = await saveQuestion(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-save-question", `${body.assessment_id}:${result.question?.id || ""}`, { kind: result.question?.kind });
        break;
      case "delete-question":
        result = await deleteQuestion(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-delete-question", String(body.id));
        break;
      case "move-question":
        result = await moveQuestion(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-move-question", String(body.id), { direction: body.direction });
        break;
      case "grant-attempt":
        result = await grantExtraAttempt(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-grant-attempt", `${body.assessment_id}:${body.account_id}`);
        break;
      case "reset-attempts":
        result = await resetAttempts(env.DB, body);
        if (result.ok) await audit(env, actor, "lms-reset-attempts", `${body.assessment_id}:${body.account_id}`);
        break;
      default:
        return jsonResponse({ ok: false, message: "Unknown action." }, 400);
    }
  } catch (error) {
    return niceError(error, "Could not save the change. Please try again.");
  }

  if (!result?.ok) {
    return jsonResponse(
      {
        ok: false,
        message: result?.message || "Could not save the change.",
        ...(Array.isArray(result?.missing) ? { missing: result.missing } : {}),
      },
      result?.status || 400,
    );
  }
  return jsonResponse(result);
}

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export async function onRequestExport(context) {
  const auth = await requireStaff(context);
  if (auth.error) return auth.error;
  const { env, request } = auth;
  const url = new URL(request.url);
  const slug = cleanText(url.searchParams.get("course") || url.searchParams.get("slug"), 80).toLowerCase();
  if (!(await isKnownCourse(env.DB, slug))) {
    return jsonResponse({ ok: false, message: "Unknown course." }, 404);
  }
  try {
    const { header, rows } = await courseReportCsv(env.DB, slug);
    const body = `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="ocatech-${slug}-report.csv"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return niceError(error, "Could not build the report.");
  }
}
