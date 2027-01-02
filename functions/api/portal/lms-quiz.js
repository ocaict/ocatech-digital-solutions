// GET/POST /portal/courses/{slug}/quizzes/{id}/ and
// /portal/courses/{slug}/quizzes/{id}/attempt/{attemptId}/
// Learner quiz and exam pages (Phase 3.7). Plain form posts, so they work
// without JavaScript. The answer key never goes to the browser.
// Admin: attempt pages show one question per page and grade on the server.

import { isSameOrigin } from "../../lib/auth.js";
import {
  getCourseTree,
  getDoneSet,
  lessonStates,
  nextStep,
  resolveLmsAccount,
} from "../../lib/lms.js";
import {
  attemptExpired,
  finalizeAttempt,
  getAttemptPageData,
  getAttemptResultData,
  getLearnerAssessments,
  getQuizPageData,
  loadAttemptForAccount,
  saveAttemptResponse,
  startQuizAttempt,
} from "../../lib/lms-quizzes.js";
import {
  htmlResponse,
  redirectResponse,
  renderMessagePage,
  renderQuizLandingPage,
  renderQuizQuestionPage,
  renderQuizResultPage,
} from "../../lib/lms-player.js";

const LANDING_ERRORS = {
  no_attempts: "No attempts left. Ask your instructor for an extra attempt.",
  locked: "Finish the lessons in this module first.",
  no_questions: "This quiz has no questions yet.",
  start: "Could not start the attempt. Please try again.",
};

const QUESTION_ERRORS = {
  bad_choice: "Choose one of the given answers.",
  bad_question: "Question not found. Reload the page and try again.",
  closed: "This attempt is already submitted.",
};

function messageForPage(data, account = null) {
  if (data.reason === "disabled") {
    return htmlResponse(
      renderMessagePage({
        heading: "Account not active",
        text: "Your account is disabled. Please contact the centre for help.",
        account,
      }),
      403,
    );
  }
  if (data.reason === "not_enrolled") {
    return htmlResponse(
      renderMessagePage({
        heading: "Not enrolled",
        text: `You are not enrolled in ${data.title}. Enrol first, then come back to this course.`,
        courseTitle: data.title,
        courseSlug: data.slug,
        account,
      }),
      403,
    );
  }
  if (data.reason === "quiz_not_found") {
    return htmlResponse(
      renderMessagePage({
        heading: "Quiz not found",
        text: "This quiz is not published or does not exist.",
        courseTitle: data.access?.title || "",
        courseSlug: data.access?.enrolment?.course_slug || data.access?.course?.course_slug || "",
        account,
      }),
      404,
    );
  }
  if (data.reason === "unknown_course") {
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
      courseTitle: data.title || "",
      courseSlug: data.slug || "",
      account,
    }),
    404,
  );
}

function stateFromStats(stats) {
  return {
    attempts_used: stats.used,
    attempts_left: stats.left,
    attempts_allowed: stats.allowed,
    extra_attempts: stats.extra,
    best_percent: stats.best_percent,
    passed: stats.passed,
    latest_submitted_id: stats.latest_submitted ? Number(stats.latest_submitted.id) : null,
    in_progress_id: stats.in_progress ? Number(stats.in_progress.id) : null,
    in_progress_expired: stats.in_progress_expired,
  };
}

async function renderResult(env, account, slug, page, attempt) {
  const { assessment } = page;
  const result = await getAttemptResultData(env.DB, { attempt, assessment });
  const fresh = await getQuizPageData(env.DB, account, slug, assessment.id);
  const canRetry = Boolean(
    fresh.ok &&
      !fresh.locked &&
      fresh.questions.length &&
      (assessment.kind === "quiz" || Number(fresh.stats.left || 0) > 0),
  );
  const sequential = Boolean(page.access.course?.sequential);
  const tree = await getCourseTree(env.DB, slug);
  const doneSet = await getDoneSet(env.DB, account.id, tree.lessons.map((lesson) => lesson.id));
  const states = lessonStates(tree, doneSet, sequential);
  const quizzes = await getLearnerAssessments(env.DB, slug, account.id, { sequential });
  const nextTarget = nextStep(tree, { quizId: assessment.id }, states, quizzes, { base: `/portal/courses/${encodeURIComponent(slug)}` });
  return htmlResponse(
    renderQuizResultPage({
      slug,
      courseTitle: page.access.title,
      quiz: assessment,
      attempt,
      result,
      canRetry,
      nextTarget,
      account,
    }),
  );
}

export async function onRequestGet(context) {
  const { request, env, params } = context;
  if (!env?.DB) return htmlResponse("<h1>Service unavailable</h1>", 503);
  const slug = String(params?.slug || "").toLowerCase();
  const url = new URL(request.url);
  const account = await resolveLmsAccount(request, env);
  if (!account) {
    return redirectResponse(`/portal/login/?next=${encodeURIComponent(url.pathname + url.search)}`);
  }
  const current = account;

  const page = await getQuizPageData(env.DB, current, slug, params?.id);
  if (!page.ok) return messageForPage(page, current);
  const { assessment, questions, locked, stats } = page;
  const base = `/portal/courses/${encodeURIComponent(slug)}`;
  const quizUrl = `${base}/quizzes/${assessment.id}/`;

  if (params?.attemptId) {
    const attemptRow = await loadAttemptForAccount(env.DB, {
      attemptId: params.attemptId,
      accountId: current.id,
      assessmentId: assessment.id,
    });
    if (!attemptRow) {
      return htmlResponse(
        renderMessagePage({
          heading: "Attempt not found",
          text: "That attempt is not on your account.",
          courseTitle: page.access.title,
          courseSlug: slug,
          account: current,
        }),
        404,
      );
    }
    let attempt = attemptRow;
    if (attempt.status === "in_progress" && attemptExpired(attempt)) {
      attempt = await finalizeAttempt(env.DB, { attempt, assessment });
    }
    if (attempt.status === "submitted") {
      return renderResult(env, current, slug, page, attempt);
    }
    const questionIndex = Number(url.searchParams.get("q") || 0);
    const data = await getAttemptPageData(env.DB, {
      account: current,
      quiz: { assessment, questions, locked, access: page.access },
      attemptId: params.attemptId,
      questionIndex,
    });
    if (!data.ok) {
      return htmlResponse(
        renderMessagePage({
          heading: "Attempt not found",
          text: "That attempt is not on your account.",
          courseTitle: page.access.title,
          courseSlug: slug,
          account: current,
        }),
        404,
      );
    }
    if (data.result) return renderResult(env, current, slug, page, data.attempt);
    const errorKey = String(url.searchParams.get("error") || "");
    return htmlResponse(
      renderQuizQuestionPage({
        slug,
        courseTitle: page.access.title,
        quiz: assessment,
        attempt: data.attempt,
        question: data.question,
        index: data.index,
        total: data.total,
        selected: data.selected,
        timeLeftSeconds: data.timeLeftSeconds,
        errorText: QUESTION_ERRORS[errorKey] || "",
        account: current,
      }),
    );
  }

  const errorKey = String(url.searchParams.get("error") || "");
  return htmlResponse(
    renderQuizLandingPage({
      slug,
      courseTitle: page.access.title,
      quiz: assessment,
      questionCount: questions.length,
      locked,
      preview: false,
      state: stateFromStats(stats),
      errorText: LANDING_ERRORS[errorKey] || "",
      account: current,
    }),
  );
}

export async function onRequestPost(context) {
  const { request, env, params } = context;
  if (!env?.DB) return htmlResponse("<h1>Service unavailable</h1>", 503);
  if (!isSameOrigin(request)) return htmlResponse("<h1>Request blocked</h1>", 403);
  const slug = String(params?.slug || "").toLowerCase();
  const account = await resolveLmsAccount(request, env);
  if (!account) {
    const url = new URL(request.url);
    return redirectResponse(`/portal/login/?next=${encodeURIComponent(url.pathname + url.search)}`);
  }
  const current = account;

  const page = await getQuizPageData(env.DB, current, slug, params?.id);
  if (!page.ok) return messageForPage(page, current);
  const { assessment, questions, locked } = page;
  const base = `/portal/courses/${encodeURIComponent(slug)}`;
  const quizUrl = `${base}/quizzes/${assessment.id}/`;

  let form;
  try {
    form = await request.formData();
  } catch {
    return redirectResponse(quizUrl, 303);
  }

  if (!params?.attemptId) {
    const action = String(form.get("action") || "");
    if (action !== "start") return redirectResponse(quizUrl, 303);
    const started = await startQuizAttempt(env.DB, { account: current, quiz: page });
    if (!started.ok) {
      return redirectResponse(`${quizUrl}?error=${encodeURIComponent(started.error || "start")}`, 303);
    }
    return redirectResponse(`${quizUrl}attempt/${started.attemptId}/`, 303);
  }

  const attemptRow = await loadAttemptForAccount(env.DB, {
    attemptId: params.attemptId,
    accountId: current.id,
    assessmentId: assessment.id,
  });
  const attemptUrl = `${quizUrl}attempt/${params.attemptId}/`;
  if (!attemptRow) {
    return redirectResponse(`${quizUrl}?error=start`, 303);
  }
  if (attemptRow.status !== "in_progress") return redirectResponse(attemptUrl, 303);
  if (attemptExpired(attemptRow)) {
    await finalizeAttempt(env.DB, { attempt: attemptRow, assessment });
    return redirectResponse(attemptUrl, 303);
  }

  const questionId = String(form.get("question_id") || "");
  const index = Math.max(0, Number.parseInt(String(form.get("index") || "0"), 10) || 0);
  const targetQuestion = questions.find((q) => Number(q.id) === Number(questionId));
  const rawChoices = targetQuestion?.kind === "multi"
    ? form.getAll("choice").map((v) => String(v)).filter((v) => v !== "")
    : null;
  const choice = form.get("choice");
  if (targetQuestion?.kind === "multi" ? rawChoices.length > 0 : (choice !== null && String(choice) !== "")) {
    const saved = await saveAttemptResponse(env.DB, {
      attempt: attemptRow,
      questions,
      questionId,
      choice: targetQuestion?.kind === "multi" ? rawChoices : String(choice),
    });
    if (!saved.ok) {
      return redirectResponse(`${attemptUrl}?q=${index}&error=${encodeURIComponent(saved.error || "bad_choice")}`, 303);
    }
  }

  const go = String(form.get("go") || "");
  if (go === "submit") {
    await finalizeAttempt(env.DB, { attempt: attemptRow, assessment });
    return redirectResponse(attemptUrl, 303);
  }
  const total = questions.length;
  let next = index;
  if (go === "prev") next = Math.max(0, index - 1);
  else if (go === "next") next = Math.min(total - 1, index + 1);
  return redirectResponse(`${attemptUrl}?q=${next}`, 303);
}
