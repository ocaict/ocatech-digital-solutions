// GET /staff/preview/{slug}/ and /staff/preview/{slug}/lessons/{id}/
// Staff-only "View as learner" preview (Phase 3.4). Shows the published tree
// with the learner layout, without saving progress.

import { verifyAdminSession } from "../../lib/auth.js";
import {
  getCourseLiveClasses,
  getCourseSettings,
  getCourseTree,
  getLessonDetail,
  lessonStates,
  neighbours,
  nextStep,
  progressSummary,
} from "../../lib/lms.js";
import { getCertificateEligibility } from "../../lib/lms-certificates.js";
import { getLearnerAssessments, getQuizPreviewData } from "../../lib/lms-quizzes.js";
import { courseTitle, getCourseTitle, isKnownCourse } from "../../lib/lms-staff.js";
import {
  VIDEO_CSP,
  htmlResponse,
  redirectResponse,
  renderCoursePage,
  renderLessonPage,
  renderMessagePage,
  renderQuizLandingPage,
} from "../../lib/lms-player.js";

export async function onRequestGet(context) {
  const { request, env, params } = context;
  if (!env?.DB) return htmlResponse("<h1>Service unavailable</h1>", 503);

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    const url = new URL(request.url);
    return redirectResponse(`/portal/login/?next=${encodeURIComponent(url.pathname + url.search)}`);
  }

  const slug = String(params?.slug || "").toLowerCase();
  if (!(await isKnownCourse(env.DB, slug))) {
    return htmlResponse(
      renderMessagePage({ heading: "Course not found", text: "We could not find that course in the catalogue." }),
      404,
    );
  }

  const title = await getCourseTitle(env.DB, slug);
  const basePath = `/staff/preview/${slug}`;
  const tree = await getCourseTree(env.DB, slug);
  const settings = await getCourseSettings(env.DB, slug);
  const doneSet = new Set();
  const progress = progressSummary(tree, doneSet);
  const states = lessonStates(tree, doneSet, settings?.sequential);

  if (params?.lessonId) {
    const lesson = await getLessonDetail(env.DB, slug, Number(params.lessonId));
    if (!lesson) {
      return htmlResponse(
        renderMessagePage({
          heading: "Lesson not found",
          text: "This lesson is hidden or does not exist.",
          courseTitle: title,
          courseSlug: slug,
        }),
        404,
      );
    }
    const state = states.get(Number(lesson.id)) || { locked: false, complete: false };
    const { prev, index } = neighbours(tree, lesson.id, states);
    const quizzes = await getLearnerAssessments(env.DB, slug, null, { sequential: false });
    const nextTarget = nextStep(tree, { lessonId: Number(lesson.id) }, states, quizzes, { base: basePath });
    return htmlResponse(
      renderLessonPage({
        slug,
        courseTitle: title,
        moduleTitle: lesson.module_title,
        lesson,
        progress,
        isDone: false,
        locked: state.locked,
        prev,
        nextTarget,
        modules: tree.modules,
        states,
        quizzes,
        position: { number: index + 1, total: tree.lessons.length },
        basePath,
        preview: true,
      }),
      200,
      lesson.kind === "video" ? { "Content-Security-Policy": VIDEO_CSP } : {},
    );
  }

  const liveClasses = await getCourseLiveClasses(env.DB, slug, { allGroups: true });
  const quizzes = await getLearnerAssessments(env.DB, slug, null, { sequential: false });
  const certificateState = await getCertificateEligibility(env.DB, {
    settings,
    tree,
    doneSet,
    preview: true,
  });
  const url = new URL(request.url);
  const tab = String(url.searchParams.get("tab") || "overview");
  const unpublished = !settings || Number(settings.published) !== 1;
  const noContent = progress.total === 0;
  const notice = unpublished
    ? "This course is not published yet. Learners cannot see it until you publish a module and at least one lesson."
    : noContent
      ? "No lessons are published yet. Publish a module and a lesson to show content here."
      : "";
  return htmlResponse(
    renderCoursePage({
      slug,
      title,
      delivery: settings?.delivery || "self_paced",
      enrolment: null,
      modules: tree.modules,
      progress,
      states,
      liveClasses,
      quizzes,
      fee: null,
      certificateState,
      basePath,
      preview: true,
      tab,
      notice,
    }),
  );
}

/** GET /staff/preview/{slug}/quizzes/{id}/ — staff view of a published quiz start page. */
export async function onRequestQuizGet(context) {
  const { request, env, params } = context;
  if (!env?.DB) return htmlResponse("<h1>Service unavailable</h1>", 503);
  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    const url = new URL(request.url);
    return redirectResponse(`/portal/login/?next=${encodeURIComponent(url.pathname + url.search)}`);
  }
  const slug = String(params?.slug || "").toLowerCase();
  if (!(await isKnownCourse(env.DB, slug))) {
    return htmlResponse(
      renderMessagePage({ heading: "Course not found", text: "We could not find that course in the catalogue." }),
      404,
    );
  }
  const data = await getQuizPreviewData(env.DB, slug, params?.quizId);
  if (!data) {
    return htmlResponse(
      renderMessagePage({
        heading: "Quiz not found",
        text: "This quiz is hidden or does not exist.",
        courseTitle: await getCourseTitle(env.DB, slug),
        courseSlug: slug,
      }),
      404,
    );
  }
  const title = await getCourseTitle(env.DB, slug);
  return htmlResponse(
    renderQuizLandingPage({
      slug,
      courseTitle: title,
      quiz: data.assessment,
      questionCount: data.questions.length,
      preview: true,
      basePath: `/staff/preview/${slug}`,
      notice: "Preview: learners see this page without the preview note.",
    }),
  );
}
