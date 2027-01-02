// GET /portal/courses/{slug}/ and /portal/courses/{slug}/lessons/{id}/
// Server-rendered learner course player (Phase 3.3). Works without JS.

import {
  getActivityMap,
  getCourseAnnouncements,
  getCourseLiveClasses,
  getCourseTree,
  getDoneSet,
  getFeeStatus,
  getLessonDetail,
  getLessonNote,
  getLmsAccess,
  getResumeLesson,
  lessonStates,
  neighbours,
  nextStep,
  progressSummary,
  resolveLmsAccount,
} from "../../lib/lms.js";
import { errorText, noticeText } from "../../lib/lms-account-html.js";
import { createBalanceCheckout } from "./pay-balance.js";
import { isSameOrigin } from "../../lib/auth.js";
import { getCertificateEligibility } from "../../lib/lms-certificates.js";
import { getLearnerAssessments } from "../../lib/lms-quizzes.js";
import {
  VIDEO_CSP,
  htmlResponse,
  redirectResponse,
  renderCoursePage,
  renderLessonPage,
  renderMessagePage,
} from "../../lib/lms-player.js";

function messageFor(access, account = null) {
  if (access.reason === "disabled") {
    return htmlResponse(
      renderMessagePage({
        heading: "Account not active",
        text: "Your account is disabled. Please contact the centre for help.",
        account,
      }),
      403,
    );
  }
  if (access.reason === "not_enrolled") {
    return htmlResponse(
      renderMessagePage({
        heading: "Not enrolled",
        text: `You are not enrolled in ${access.title}. Enrol first, then come back to this course.`,
        courseTitle: access.title,
        courseSlug: access.slug,
        account,
      }),
      403,
    );
  }
  if (access.reason === "unknown_course") {
    return htmlResponse(
      renderMessagePage({
        heading: "Course not found",
        text: "We could not find that course. Check the link or browse the courses page.",
        account,
      }),
      404,
    );
  }
  return htmlResponse(
    renderMessagePage({
      heading: "Course not open yet",
      text: "This course is not published for learners yet. Please check back later.",
      courseTitle: access.title,
      courseSlug: access.slug,
      account,
    }),
    404,
  );
}

export async function onRequestGet(context) {
  const { request, env, params } = context;
  if (!env?.DB) return htmlResponse("<h1>Service unavailable</h1>", 503);

  const account = await resolveLmsAccount(request, env);
  if (!account) {
    const url = new URL(request.url);
    return redirectResponse(`/portal/login/?next=${encodeURIComponent(url.pathname + url.search)}`);
  }

  const slug = String(params?.slug || "").toLowerCase();
  const access = await getLmsAccess(env.DB, account, slug);
  if (!access.ok) return messageFor(access, account);

  const tree = await getCourseTree(env.DB, slug);
  const doneSet = await getDoneSet(env.DB, account.id, tree.lessons.map((lesson) => lesson.id));
  const progress = progressSummary(tree, doneSet);
  const states = lessonStates(tree, doneSet, access.course.sequential, { enrolment: access.enrolment });

  if (params?.lessonId) {
    const lesson = await getLessonDetail(env.DB, slug, Number(params.lessonId));
    if (!lesson) {
      return htmlResponse(
        renderMessagePage({
          heading: "Lesson not found",
          text: "This lesson is not available.",
          courseTitle: access.title,
          courseSlug: slug,
          account,
        }),
        404,
      );
    }
    const state = states.get(Number(lesson.id)) || { locked: false, complete: false };
    const { prev, index } = neighbours(tree, lesson.id, states);
    const quizzes = await getLearnerAssessments(env.DB, slug, account.id, {
      sequential: Boolean(access.course.sequential),
    });
    const base = `/portal/courses/${encodeURIComponent(slug)}`;
    const nextTarget = nextStep(tree, { lessonId: Number(lesson.id) }, states, quizzes, { base });
    const saved = String(new URL(request.url).searchParams.get("saved") || "");
    const notice =
      saved === "done"
        ? "Lesson saved as done."
        : saved === "not_done"
          ? "Lesson saved as not done."
          : saved === "note"
            ? "Note saved."
            : saved === "note_cleared"
              ? "Note cleared."
              : "";
    const note = state.locked ? "" : await getLessonNote(env.DB, account.id, Number(lesson.id));
    return htmlResponse(
      renderLessonPage({
        slug,
        courseTitle: access.title,
        moduleTitle: lesson.module_title,
        lesson,
        progress,
        isDone: doneSet.has(Number(lesson.id)),
        locked: state.locked,
        unlockNote: state.unlockNote || "",
        prev,
        nextTarget,
        modules: tree.modules,
        states,
        quizzes,
        position: { number: index + 1, total: tree.lessons.length },
        note,
        notice,
        account,
      }),
      200,
      lesson.kind === "video" ? { "Content-Security-Policy": VIDEO_CSP } : {},
    );
  }

  const liveClasses = await getCourseLiveClasses(env.DB, slug, {
    accountId: account.id,
    sequential: Boolean(access.course.sequential),
    groupId: access.enrolment.group_id,
  });
  const quizzes = await getLearnerAssessments(env.DB, slug, account.id, {
    sequential: Boolean(access.course.sequential),
  });
  const fee = await getFeeStatus(env.DB, access.enrolment);
  const certificateState = await getCertificateEligibility(env.DB, {
    enrolment: access.enrolment,
    settings: access.course,
    tree,
    doneSet,
    fee,
  });
  const url = new URL(request.url);
  const tab = String(url.searchParams.get("tab") || "overview");
  const saved = String(url.searchParams.get("saved") || "");
  const error = String(url.searchParams.get("error") || "");
  const notice = saved === "project_saved" ? noticeText(saved) : "";
  const banner = error ? errorText(error) : "";
  const activityMap = await getActivityMap(env.DB, account.id, tree.lessons.map((lesson) => lesson.id));
  const announcements = await getCourseAnnouncements(env.DB, slug, access.enrolment?.group_id ?? null);
  const target = getResumeLesson(tree, states, activityMap);
  const continueUrl = target ? `/portal/courses/${slug}/lessons/${target.id}/` : null;
  return htmlResponse(
    renderCoursePage({
      slug,
      title: access.title,
      summary: access.course.summary || "",
      delivery: access.course.delivery,
      enrolment: access.enrolment,
      modules: tree.modules,
      progress,
      states,
      liveClasses,
      quizzes,
      announcements,
      fee,
      certificateState,
      tab,
      continueUrl,
      notice: notice || banner,
      account,
    }),
  );
}

// POST /portal/courses/{slug}/pay: pay the full outstanding balance (works without JS).
export async function onRequestPostPay(context) {
  const { request, env, params } = context;
  if (!env?.DB) return htmlResponse("<h1>Service unavailable</h1>", 503);
  if (!isSameOrigin(request)) return htmlResponse("<h1>Request blocked</h1>", 403);
  const account = await resolveLmsAccount(request, env);
  if (!account) {
    const url = new URL(request.url);
    return redirectResponse(`/portal/login/?next=${encodeURIComponent(url.pathname + url.search)}`);
  }
  const slug = String(params?.slug || "").toLowerCase();
  const access = await getLmsAccess(env.DB, account, slug);
  if (!access.ok) return messageFor(access, account);
  const student = await env.DB
    .prepare("SELECT student_id, name, phone, email FROM students WHERE student_id = ? LIMIT 1")
    .bind(access.enrolment.student_id)
    .first()
    .catch(() => null);
  const result = student
    ? await createBalanceCheckout(env, student, access.enrolment)
    : { ok: false, message: "Student record not found." };
  if (!result.ok) {
    return htmlResponse(
      renderMessagePage({
        heading: "Payment not started",
        text: result.message || "Could not start the payment.",
        courseTitle: access.title,
        courseSlug: slug,
      }),
      400,
    );
  }
  return redirectResponse(result.authorization_url, 303);
}
