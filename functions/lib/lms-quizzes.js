// Phase 3.7: learner quizzes and exams.
// Questions and answer keys live on the server. Attempt pages never receive
// correct_json. Grading, attempt limits and the timer are checked here.

import {
  getCourseSettings,
  getCourseTree,
  getDoneSet,
  getLmsAccess,
  getLmsHome,
  isLessonComplete,
} from "./lms.js";

export const SHOW_RESULT_OPTIONS = new Set(["score", "score_and_answers", "none"]);

export function parseOptions(raw) {
  try {
    const list = JSON.parse(raw || "[]");
    return Array.isArray(list) ? list.map((item) => String(item ?? "")) : [];
  } catch {
    return [];
  }
}

export function parseCorrect(raw) {
  try {
    const value = JSON.parse(raw || "null");
    if (Array.isArray(value)) {
      return [...new Set(value.map(Number).filter(Number.isInteger))].sort((a, b) => a - b);
    }
    return Number.isInteger(value) ? value : Number.isInteger(Number(value)) ? Number(value) : null;
  } catch {
    return null;
  }
}

function normalizeMultiAnswer(raw, optionCount) {
  if (!Array.isArray(raw)) return null;
  const list = [...new Set(raw.map(Number).filter((v) => Number.isInteger(v) && v >= 0 && v < optionCount))].sort((a, b) => a - b);
  return list.length ? list : null;
}

function isAnswerMatch(question, response) {
  if (question.kind === "multi") {
    const expected = Array.isArray(question.correct) ? [...question.correct].sort((a, b) => a - b) : [];
    return Array.isArray(response) && expected.length > 0 && response.length === expected.length && response.every((v, i) => v === expected[i]);
  }
  return response !== null && response >= 0 && response < question.options.length && response === question.correct;
}

export function sqlUtcIso(value) {
  if (!value) return null;
  const text = String(value).trim();
  if (!text) return null;
  return text.includes("T") ? text : `${text.replace(" ", "T")}Z`;
}

export function attemptExpired(attempt, now = Date.now()) {
  if (!attempt?.expires_at) return false;
  const expires = Date.parse(sqlUtcIso(attempt.expires_at));
  return Number.isFinite(expires) && now > expires;
}

async function getPublishedModule(db, courseSlug, moduleId) {
  if (moduleId == null) return null;
  return db
    .prepare("SELECT id, title, published FROM lms_modules WHERE id = ? AND course_slug = ?")
    .bind(Number(moduleId), courseSlug)
    .first();
}

async function moduleLockedForLearner(db, slug, accountId, moduleId, sequential) {
  if (!sequential || moduleId == null || !accountId) return false;
  const tree = await getCourseTree(db, slug);
  const module = tree.modules.find((item) => Number(item.id) === Number(moduleId));
  if (!module || !module.lessons.length) return false;
  const done = await getDoneSet(db, accountId, module.lessons.map((lesson) => lesson.id));
  return !module.lessons.every((lesson) => isLessonComplete(lesson, done));
}

async function getAttemptRows(db, assessmentId, accountId) {
  const { results } = await db
    .prepare(
      `SELECT id, assessment_id, account_id, started_at, expires_at, submitted_at,
              score_points, total_points, score_percent, passed, status,
              extra_attempt_granted, question_order_json
       FROM lms_attempts
       WHERE assessment_id = ? AND account_id = ?
       ORDER BY id ASC`,
    )
    .bind(Number(assessmentId), Number(accountId))
    .all();
  return results || [];
}

function statsFromAttempts(rows, assessment) {
  const submitted = rows.filter((row) => row.status === "submitted");
  const inProgress = rows.filter((row) => row.status === "in_progress");
  const latestProgress = inProgress.length ? inProgress[inProgress.length - 1] : null;
  const extra = rows.reduce((sum, row) => sum + Number(row.extra_attempt_granted || 0), 0);
  const allowed =
    assessment.kind === "exam" ? Math.max(1, Number(assessment.max_attempts || 2)) + extra : null;
  const used = submitted.length;
  const scores = submitted
    .map((row) => (row.score_percent == null ? null : Number(row.score_percent)))
    .filter((value) => value != null);
  const latest = submitted.length ? submitted[submitted.length - 1] : null;
  return {
    attempts: rows,
    used,
    extra,
    allowed,
    left: allowed == null ? null : Math.max(0, allowed - used),
    best_percent: scores.length ? Math.max(...scores) : null,
    passed: submitted.some((row) => Number(row.passed) === 1),
    latest_submitted: latest,
    in_progress: latestProgress,
    in_progress_expired: latestProgress ? attemptExpired(latestProgress) : false,
  };
}

/**
 * Published quizzes/exams for one course and one learner, in course order.
 * Module-linked assessments stay hidden while their module is unpublished.
 */
export async function getLearnerAssessments(db, slug, accountId, { sequential = false } = {}) {
  const { results } = await db
    .prepare(
      `SELECT a.id, a.course_slug, a.module_id, a.title, a.kind, a.instructions, a.instructions_format,
              a.pass_percent, a.time_limit_minutes, a.max_attempts, a.shuffle_questions,
              a.show_result, a.position, m.title AS module_title,
              (SELECT COUNT(*) FROM lms_questions q WHERE q.assessment_id = a.id) AS question_count
       FROM lms_assessments a
       LEFT JOIN lms_modules m ON m.id = a.module_id AND m.published = 1
       WHERE a.course_slug = ? AND a.published = 1
         AND (a.module_id IS NULL OR m.id IS NOT NULL)
       ORDER BY COALESCE(m.position, 9999) ASC, a.position ASC, a.id ASC`,
    )
    .bind(slug)
    .all();

  const list = [];
  for (const row of results || []) {
    const assessment = {
      id: Number(row.id),
      course_slug: row.course_slug,
      module_id: row.module_id == null ? null : Number(row.module_id),
      module_title: row.module_title || "",
      title: row.title,
      kind: row.kind,
      instructions: row.instructions || "",
      instructions_format: row.instructions_format === "html" ? "html" : "text",
      pass_percent: Number(row.pass_percent || 60),
      time_limit_minutes: row.time_limit_minutes == null ? null : Number(row.time_limit_minutes),
      max_attempts: Number(row.max_attempts || 2),
      shuffle_questions: Number(row.shuffle_questions || 0) === 1,
      show_result: row.show_result || "score",
      position: Number(row.position || 1),
      question_count: Number(row.question_count || 0),
    };
    const rows = accountId ? await getAttemptRows(db, assessment.id, accountId) : [];
    const stats = statsFromAttempts(rows, assessment);
    list.push({
      ...assessment,
      locked: accountId
        ? await moduleLockedForLearner(db, slug, accountId, assessment.module_id, sequential)
        : false,
      attempts_used: stats.used,
      attempts_allowed: stats.allowed,
      attempts_left: stats.left,
      extra_attempts: stats.extra,
      best_percent: assessment.show_result === "none" ? null : stats.best_percent,
      passed: stats.passed,
      latest_submitted_id: stats.latest_submitted ? Number(stats.latest_submitted.id) : null,
      in_progress_id: stats.in_progress ? Number(stats.in_progress.id) : null,
      in_progress_expired: stats.in_progress_expired,
    });
  }
  return list;
}

async function loadQuestions(db, assessmentId, withAnswers = false) {
  const columns = withAnswers
    ? "id, kind, prompt, options_json, correct_json, points, position"
    : "id, kind, prompt, options_json, points, position";
  const { results } = await db
    .prepare(`SELECT ${columns} FROM lms_questions WHERE assessment_id = ? ORDER BY position ASC, id ASC`)
    .bind(Number(assessmentId))
    .all();
  return (results || []).map((row) => ({
    id: Number(row.id),
    kind: row.kind,
    prompt: row.prompt,
    options: row.kind === "truefalse" ? ["True", "False"] : parseOptions(row.options_json),
    points: Number(row.points || 1),
    position: Number(row.position || 1),
    ...(withAnswers ? { correct: parseCorrect(row.correct_json) } : {}),
  }));
}

/**
 * Quiz page gate for a signed-in learner: course access, published quiz,
 * published module, ordered questions and attempt stats. No answer keys.
 */
export async function getQuizPageData(db, account, slug, assessmentId) {
  if (!account) return { ok: false, status: 401, reason: "signed_out" };
  const access = await getLmsAccess(db, account, slug);
  if (!access.ok) return access;

  const row = await db
    .prepare(
      `SELECT a.id, a.course_slug, a.module_id, m.title AS module_title, a.title, a.kind,
              a.instructions, a.instructions_format, a.pass_percent, a.time_limit_minutes, a.max_attempts,
              a.shuffle_questions, a.show_result, a.published, a.position
       FROM lms_assessments a
       LEFT JOIN lms_modules m ON m.id = a.module_id
       WHERE a.id = ? AND a.course_slug = ?`,
    )
    .bind(Number(assessmentId), slug)
    .first();
  if (!row || Number(row.published || 0) !== 1) {
    return { ok: false, status: 404, reason: "quiz_not_found", access };
  }
  if (row.module_id != null) {
    const module = await getPublishedModule(db, slug, row.module_id);
    if (!module || Number(module.published || 0) !== 1) {
      return { ok: false, status: 404, reason: "quiz_not_found", access };
    }
  }

  const assessment = {
    id: Number(row.id),
    course_slug: row.course_slug,
    module_id: row.module_id == null ? null : Number(row.module_id),
    module_title: row.module_title || "",
    title: row.title,
    kind: row.kind,
    instructions: row.instructions || "",
    instructions_format: row.instructions_format === "html" ? "html" : "text",
    pass_percent: Number(row.pass_percent || 60),
    time_limit_minutes: row.time_limit_minutes == null ? null : Number(row.time_limit_minutes),
    max_attempts: Number(row.max_attempts || 2),
    shuffle_questions: Number(row.shuffle_questions || 0) === 1,
    show_result: row.show_result || "score",
    position: Number(row.position || 1),
  };
  const questions = await loadQuestions(db, assessment.id);
  const rows = await getAttemptRows(db, assessment.id, account.id);
  const stats = statsFromAttempts(rows, assessment);
  const locked = await moduleLockedForLearner(
    db,
    slug,
    account.id,
    assessment.module_id,
    Boolean(access.course.sequential),
  );
  return {
    ok: true,
    access,
    assessment,
    questions,
    locked,
    stats,
  };
}

/** Staff preview of a published quiz landing page (no attempt, no answer key). */
export async function getQuizPreviewData(db, slug, assessmentId) {
  const row = await db
    .prepare(
      `SELECT a.id, a.course_slug, a.module_id, m.title AS module_title, a.title, a.kind,
              a.instructions, a.instructions_format, a.pass_percent, a.time_limit_minutes, a.max_attempts,
              a.shuffle_questions, a.show_result, a.published, a.position
       FROM lms_assessments a
       LEFT JOIN lms_modules m ON m.id = a.module_id
       WHERE a.id = ? AND a.course_slug = ?`,
    )
    .bind(Number(assessmentId), slug)
    .first();
  if (!row || Number(row.published || 0) !== 1) return null;
  if (row.module_id != null) {
    const module = await getPublishedModule(db, slug, row.module_id);
    if (!module || Number(module.published || 0) !== 1) return null;
  }
  const assessment = {
    id: Number(row.id),
    course_slug: row.course_slug,
    module_id: row.module_id == null ? null : Number(row.module_id),
    module_title: row.module_title || "",
    title: row.title,
    kind: row.kind,
    instructions: row.instructions || "",
    instructions_format: row.instructions_format === "html" ? "html" : "text",
    pass_percent: Number(row.pass_percent || 60),
    time_limit_minutes: row.time_limit_minutes == null ? null : Number(row.time_limit_minutes),
    max_attempts: Number(row.max_attempts || 2),
    shuffle_questions: Number(row.shuffle_questions || 0) === 1,
    show_result: row.show_result || "score",
    position: Number(row.position || 1),
  };
  const questions = await loadQuestions(db, assessment.id);
  return { assessment, questions };
}

function orderedQuestions(attempt, questions) {
  const byId = new Map(questions.map((question) => [question.id, question]));
  let order = [];
  try {
    const parsed = JSON.parse(attempt?.question_order_json || "[]");
    if (Array.isArray(parsed)) order = parsed.map(Number).filter((id) => byId.has(id));
  } catch {
    order = [];
  }
  for (const question of questions) {
    if (!order.includes(question.id)) order.push(question.id);
  }
  return order.map((id) => byId.get(id)).filter(Boolean);
}

export async function loadAttemptForAccount(db, { attemptId, accountId, assessmentId }) {
  return db
    .prepare(
      `SELECT id, assessment_id, account_id, started_at, expires_at, submitted_at,
              score_points, total_points, score_percent, passed, status,
              extra_attempt_granted, question_order_json
       FROM lms_attempts
       WHERE id = ? AND assessment_id = ? AND account_id = ?`,
    )
    .bind(Number(attemptId), Number(assessmentId), Number(accountId))
    .first();
}

async function loadAnswerRows(db, attemptId) {
  const { results } = await db
    .prepare("SELECT question_id, response_json, correct, awarded_points FROM lms_answers WHERE attempt_id = ?")
    .bind(Number(attemptId))
    .all();
  return results || [];
}

/**
 * Grade one in-progress attempt and save the result. Missing answers count as
 * wrong. Safe to call again on a submitted attempt: it returns it unchanged.
 */
export async function finalizeAttempt(db, { attempt, assessment }) {
  if (!attempt) return null;
  if (attempt.status === "submitted") return attempt;

  const gradedQuestions = await loadQuestions(db, assessment.id, true);
  const answers = await loadAnswerRows(db, attempt.id);
  const answerByQuestion = new Map(answers.map((row) => [Number(row.question_id), row]));
  const order = orderedQuestions(attempt, gradedQuestions);

  let totalPoints = 0;
  let scorePoints = 0;
  for (const question of gradedQuestions) {
    totalPoints += question.points;
    const saved = answerByQuestion.get(question.id);
    let response = null;
    if (saved && saved.response_json != null) {
      try {
        const parsed = JSON.parse(saved.response_json);
        response = question.kind === "multi"
          ? normalizeMultiAnswer(parsed, question.options.length)
          : (Number.isInteger(parsed) ? parsed : null);
      } catch {
        response = null;
      }
    }
    const isValid = question.kind === "multi"
      ? Array.isArray(response) && response.length > 0
      : response !== null && response >= 0 && response < question.options.length;
    const correct = isValid && isAnswerMatch(question, response);
    const awarded = correct ? question.points : 0;
    scorePoints += awarded;
    await db
      .prepare(
        `INSERT INTO lms_answers (attempt_id, question_id, response_json, correct, awarded_points)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(attempt_id, question_id) DO UPDATE SET
           response_json = excluded.response_json,
           correct = excluded.correct,
           awarded_points = excluded.awarded_points`,
      )
      .bind(
        Number(attempt.id),
        question.id,
        response === null ? null : JSON.stringify(response),
        correct ? 1 : 0,
        awarded,
      )
      .run();
  }

  const scorePercent = totalPoints > 0 ? Math.round((scorePoints / totalPoints) * 100) : 0;
  const passed = scorePercent >= Number(assessment.pass_percent || 60) ? 1 : 0;
  await db
    .prepare(
      `UPDATE lms_attempts
       SET status = 'submitted', submitted_at = datetime('now'),
           score_points = ?, total_points = ?, score_percent = ?, passed = ?
       WHERE id = ? AND status = 'in_progress'`,
    )
    .bind(scorePoints, totalPoints, scorePercent, passed, Number(attempt.id))
    .run();

  return {
    ...attempt,
    status: "submitted",
    score_points: scorePoints,
    total_points: totalPoints,
    score_percent: scorePercent,
    passed,
  };
}

/** Start (or continue) an attempt. The timer starts here on the server. */
export async function startQuizAttempt(db, { account, quiz }) {
  if (!quiz?.ok) return quiz;
  const { assessment, questions } = quiz;
  if (quiz.locked) {
    return { ok: false, status: 403, error: "locked", message: "Finish the lessons in this module first." };
  }
  if (!questions.length) {
    return { ok: false, status: 400, error: "no_questions", message: "This quiz has no questions yet." };
  }

  let rows = await getAttemptRows(db, assessment.id, account.id);
  const inProgress = rows.filter((row) => row.status === "in_progress");
  const latest = inProgress.length ? inProgress[inProgress.length - 1] : null;
  if (latest) {
    if (attemptExpired(latest)) {
      await finalizeAttempt(db, { attempt: latest, assessment });
      rows = await getAttemptRows(db, assessment.id, account.id);
    } else {
      return { ok: true, attemptId: Number(latest.id), existing: true };
    }
  }

  const stats = statsFromAttempts(rows, assessment);
  if (stats.allowed != null && stats.used >= stats.allowed) {
    return {
      ok: false,
      status: 403,
      error: "no_attempts",
      message: "No attempts left. Ask your instructor for an extra attempt.",
    };
  }

  const order = questions.map((question) => question.id);
  if (assessment.shuffle_questions) {
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  const limit = Number(assessment.time_limit_minutes || 0);
  const expiresSql = limit > 0 ? "datetime('now', ?)" : "NULL";
  const bindings = [assessment.id, account.id];
  if (limit > 0) bindings.push(`+${limit + 1} minutes`);
  bindings.push(JSON.stringify(order));
  const result = await db
    .prepare(
      `INSERT INTO lms_attempts (assessment_id, account_id, expires_at, question_order_json)
       VALUES (?, ?, ${expiresSql}, ?)`,
    )
    .bind(...bindings)
    .run();
  return { ok: true, attemptId: Number(result.meta?.last_row_id || 0), existing: false };
}

export async function saveAttemptResponse(db, { attempt, questions, questionId, choice }) {
  if (!attempt || attempt.status !== "in_progress") {
    return { ok: false, status: 400, error: "closed", message: "This attempt is already submitted." };
  }
  const question = questions.find((item) => item.id === Number(questionId));
  if (!question) return { ok: false, status: 400, error: "bad_question", message: "Question not found." };
  let storedValue;
  if (question.kind === "multi") {
    const rawList = Array.isArray(choice) ? choice : [choice];
    const clean = [...new Set(rawList.map(Number).filter((v) => Number.isInteger(v) && v >= 0 && v < question.options.length))].sort((a, b) => a - b);
    if (!clean.length) {
      return { ok: false, status: 400, error: "bad_choice", message: "Choose at least one answer." };
    }
    storedValue = clean;
  } else {
    const value = Number(choice);
    if (!Number.isInteger(value) || value < 0 || value >= question.options.length) {
      return { ok: false, status: 400, error: "bad_choice", message: "Choose one of the given answers." };
    }
    storedValue = value;
  }
  await db
    .prepare(
      `INSERT INTO lms_answers (attempt_id, question_id, response_json, correct, awarded_points)
       VALUES (?, ?, ?, NULL, NULL)
       ON CONFLICT(attempt_id, question_id) DO UPDATE SET
         response_json = excluded.response_json,
         correct = NULL,
         awarded_points = NULL`,
    )
    .bind(Number(attempt.id), question.id, JSON.stringify(storedValue))
    .run();
  return { ok: true };
}

/** Attempt page data: question at the given index, saved choice and timer. */
export async function getAttemptPageData(db, { account, quiz, attemptId, questionIndex = 0 }) {
  const attempt = await loadAttemptForAccount(db, {
    attemptId,
    accountId: account.id,
    assessmentId: quiz.assessment.id,
  });
  if (!attempt) return { ok: false, status: 404, error: "attempt_not_found" };

  if (attempt.status === "in_progress" && attemptExpired(attempt)) {
    await finalizeAttempt(db, { attempt, assessment: quiz.assessment });
    return {
      ok: true,
      attempt: { ...attempt, status: "submitted" },
      result: true,
      quiz,
    };
  }
  if (attempt.status === "submitted") {
    return { ok: true, attempt, result: true, quiz };
  }

  const ordered = orderedQuestions(attempt, quiz.questions);
  const total = ordered.length;
  const index = Math.max(0, Math.min(total - 1, Number(questionIndex) || 0));
  const question = ordered[index];
  const answers = await loadAnswerRows(db, attempt.id);
  const saved = answers.find((row) => Number(row.question_id) === question.id);
  let selected = null;
  if (saved && saved.response_json != null) {
    try {
      const parsed = JSON.parse(saved.response_json);
      selected = question.kind === "multi"
        ? (Array.isArray(parsed) ? parsed.map(Number).filter(Number.isInteger) : [])
        : Number(parsed);
    } catch {
      selected = null;
    }
  }
  return {
    ok: true,
    attempt,
    quiz,
    question,
    index,
    total,
    selected,
    result: false,
    timeLeftSeconds: attempt.expires_at
      ? Math.max(0, Math.floor((Date.parse(sqlUtcIso(attempt.expires_at)) - Date.now()) / 1000))
      : null,
  };
}

/** Result page data. Answer key only appears when show_result allows it. */
export async function getAttemptResultData(db, { attempt, assessment }) {
  const questions = await loadQuestions(db, assessment.id, true);
  const ordered = orderedQuestions(attempt, questions);
  const answers = await loadAnswerRows(db, attempt.id);
  const byQuestion = new Map(answers.map((row) => [Number(row.question_id), row]));
  const showScore = assessment.show_result !== "none";
  const showAnswers = assessment.show_result === "score_and_answers";
  const review = showAnswers
    ? ordered.map((question) => {
        const saved = byQuestion.get(question.id);
        let response = null;
        if (saved && saved.response_json != null) {
          try {
            const parsed = JSON.parse(saved.response_json);
            response = question.kind === "multi"
              ? normalizeMultiAnswer(parsed, question.options.length)
              : (Number.isInteger(parsed) ? parsed : null);
          } catch {
            response = null;
          }
        }
        const valid = question.kind === "multi"
          ? Array.isArray(response) && response.length > 0
          : response !== null && response >= 0 && response < question.options.length;
        const ok = Boolean(valid && isAnswerMatch(question, response));
        return {
          kind: question.kind,
          prompt: question.prompt,
          options: question.options,
          response: valid ? response : null,
          correct: question.correct,
          is_correct: ok,
          points: question.points,
          awarded: ok ? question.points : 0,
        };
      })
    : [];
  return {
    showScore,
    showAnswers,
    review,
    scorePercent: Number(attempt.score_percent || 0),
    scorePoints: Number(attempt.score_points || 0),
    totalPoints: Number(attempt.total_points || 0),
    passed: Number(attempt.passed || 0) === 1,
    passPercent: Number(assessment.pass_percent || 60),
  };
}

/** Quizzes across every published course on the learner's account. */
export async function getAccountQuizzes(db, account) {
  const home = await getLmsHome(db, account);
  const groups = [];
  for (const course of home.courses || []) {
    if (!course.published) continue;
    const settings = await getCourseSettings(db, course.slug);
    const assessments = await getLearnerAssessments(db, course.slug, account.id, {
      sequential: Boolean(settings?.sequential),
    });
    groups.push({
      slug: course.slug,
      title: course.title,
      course_url: `/portal/courses/${encodeURIComponent(course.slug)}/?tab=quizzes`,
      assessments,
    });
  }
  return groups;
}

/**
 * Certificate rule check for exams: every published exam in the course must
 * have a passed attempt. Quizzes never block a certificate.
 */
export async function getExamStatus(db, { courseSlug, accountId }) {
  const { results } = await db
    .prepare(
      `SELECT id, title FROM lms_assessments
       WHERE course_slug = ? AND kind = 'exam' AND published = 1
       ORDER BY position ASC, id ASC`,
    )
    .bind(courseSlug)
    .all();
  const exams = results || [];
  if (!exams.length) {
    return { total: 0, passed: 0, ok: false, detail: "No exam published yet" };
  }
  let passedCount = 0;
  if (accountId) {
    for (const exam of exams) {
      const row = await db
        .prepare(
          `SELECT id FROM lms_attempts
           WHERE assessment_id = ? AND account_id = ? AND status = 'submitted' AND passed = 1
           LIMIT 1`,
        )
        .bind(Number(exam.id), Number(accountId))
        .first();
      if (row) passedCount += 1;
    }
  }
  const ok = passedCount === exams.length;
  return {
    total: exams.length,
    passed: passedCount,
    ok,
    detail: ok ? "Passed" : `${passedCount} of ${exams.length} passed`,
  };
}
