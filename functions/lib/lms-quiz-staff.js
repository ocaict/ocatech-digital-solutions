// Phase 3.7: staff quiz and exam builder, question editor and attempts view.
// Owner and instructors build quizzes. Answer keys stay on the server.

import { cleanRichField, cleanText, isKnownCourse, toInt } from "./lms-staff.js";
import { SHOW_RESULT_OPTIONS, parseCorrect, parseOptions } from "./lms-quizzes.js";

const KINDS = new Set(["quiz", "exam"]);
const QUESTION_KINDS = new Set(["single", "truefalse", "multi"]);

function boolInt(value) {
  return value === true || value === 1 || value === "1" || value === "true" || value === "on" ? 1 : 0;
}

function mapQuizRow(row) {
  return {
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
    published: Number(row.published || 0) === 1,
    position: Number(row.position || 1),
    question_count: Number(row.question_count || 0),
    attempt_count: Number(row.attempt_count || 0),
  };
}

export async function listQuizzes(db, slug) {
  const { results } = await db
    .prepare(
      `SELECT a.id, a.course_slug, a.module_id, m.title AS module_title, a.title, a.kind,
              a.instructions, a.instructions_format, a.pass_percent, a.time_limit_minutes, a.max_attempts,
              a.shuffle_questions, a.show_result, a.published, a.position,
              (SELECT COUNT(*) FROM lms_questions q WHERE q.assessment_id = a.id) AS question_count,
              (SELECT COUNT(*) FROM lms_attempts at WHERE at.assessment_id = a.id) AS attempt_count
       FROM lms_assessments a
       LEFT JOIN lms_modules m ON m.id = a.module_id
       WHERE a.course_slug = ?
       ORDER BY a.position ASC, a.id ASC`,
    )
    .bind(slug)
    .all();
  return (results || []).map(mapQuizRow);
}

async function getAssessment(db, id) {
  return db
    .prepare(
      `SELECT a.id, a.course_slug, a.module_id, m.title AS module_title, a.title, a.kind,
              a.instructions, a.instructions_format, a.pass_percent, a.time_limit_minutes, a.max_attempts,
              a.shuffle_questions, a.show_result, a.published, a.position
       FROM lms_assessments a
       LEFT JOIN lms_modules m ON m.id = a.module_id
       WHERE a.id = ?`,
    )
    .bind(Number(id))
    .first();
}

function mapQuestionRow(row) {
  return {
    id: Number(row.id),
    assessment_id: Number(row.assessment_id),
    kind: row.kind,
    prompt: row.prompt,
    options: row.kind === "truefalse" ? ["True", "False"] : parseOptions(row.options_json),
    correct: parseCorrect(row.correct_json),
    points: Number(row.points || 1),
    position: Number(row.position || 1),
  };
}

export async function getQuizDetail(db, id) {
  const row = await getAssessment(db, id);
  if (!row) return null;
  const quiz = mapQuizRow({ ...row, question_count: 0, attempt_count: 0 });
  const { results: questionRows } = await db
    .prepare(
      `SELECT id, assessment_id, kind, prompt, options_json, correct_json, points, position
       FROM lms_questions WHERE assessment_id = ? ORDER BY position ASC, id ASC`,
    )
    .bind(Number(id))
    .all();
  const questions = (questionRows || []).map(mapQuestionRow);
  quiz.question_count = questions.length;

  const { results: attemptRows } = await db
    .prepare(
      `SELECT at.id, at.assessment_id, at.account_id, a.name AS learner_name, a.email AS learner_email,
              at.started_at, at.expires_at, at.submitted_at, at.score_percent, at.passed,
              at.status, at.extra_attempt_granted,
              (SELECT g.name FROM students s
                 JOIN enrolments e ON e.student_id = s.student_id
                 LEFT JOIN lms_groups g ON g.id = e.group_id
                 WHERE s.account_id = at.account_id AND e.course_slug = ?
                 ORDER BY e.enrolled_at DESC, e.enrolment_id DESC LIMIT 1) AS group_name
       FROM lms_attempts at
       JOIN accounts a ON a.id = at.account_id
       WHERE at.assessment_id = ?
       ORDER BY at.id DESC`,
    )
    .bind(row.course_slug, Number(id))
    .all();
  const attempts = (attemptRows || []).map((item) => ({
    id: Number(item.id),
    account_id: Number(item.account_id),
    learner_name: item.learner_name || "Learner",
    learner_email: item.learner_email || "",
    group_name: item.group_name || "",
    started_at: item.started_at || null,
    expires_at: item.expires_at || null,
    submitted_at: item.submitted_at || null,
    score_percent: item.score_percent == null ? null : Number(item.score_percent),
    passed: item.passed == null ? null : Number(item.passed) === 1,
    status: item.status,
    extra_attempt_granted: Number(item.extra_attempt_granted || 0),
  }));
  quiz.attempt_count = attempts.length;

  const { results: groupRows } = await db
    .prepare("SELECT id, name FROM lms_groups WHERE course_slug = ? ORDER BY name ASC, id ASC")
    .bind(row.course_slug)
    .all();
  return {
    quiz,
    questions,
    attempts,
    groups: (groupRows || []).map((group) => ({ id: Number(group.id), name: group.name })),
  };
}

export async function saveQuiz(db, body) {
  const id = toInt(body.id, 0);
  const existing = id > 0 ? await getAssessment(db, id) : null;
  if (id > 0 && !existing) return { ok: false, status: 404, message: "Quiz not found." };

  const slug = existing?.course_slug || cleanText(body.course_slug, 80).toLowerCase();
  if (!(await isKnownCourse(db, slug))) {
    return { ok: false, status: 400, message: "Choose a course from the catalogue or create one first." };
  }
  const title = body.title === undefined ? existing?.title || "" : cleanText(body.title, 160);
  if (title.length < 2) {
    return { ok: false, status: 400, message: "Enter a quiz or exam title (2 to 160 characters)." };
  }
  const kind = body.kind === undefined ? existing?.kind || "quiz" : String(body.kind);
  if (!KINDS.has(kind)) return { ok: false, status: 400, message: "Choose Quiz or Exam." };

  const passPercent = body.pass_percent === undefined ? Number(existing?.pass_percent || 60) : toInt(body.pass_percent, NaN);
  if (!Number.isInteger(passPercent) || passPercent < 1 || passPercent > 100) {
    return { ok: false, status: 400, message: "Pass mark must be between 1 and 100." };
  }

  const maxAttempts = body.max_attempts === undefined ? Number(existing?.max_attempts || 2) : toInt(body.max_attempts, NaN);
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 20) {
    return { ok: false, status: 400, message: "Attempts must be between 1 and 20." };
  }

  let timeLimit = existing?.time_limit_minutes == null ? null : Number(existing.time_limit_minutes);
  if (body.time_limit_minutes !== undefined) {
    const raw = String(body.time_limit_minutes ?? "").trim();
    if (!raw) {
      timeLimit = null;
    } else {
      const parsed = toInt(raw, NaN);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 480) {
        return { ok: false, status: 400, message: "Time limit must be between 1 and 480 minutes, or blank for no limit." };
      }
      timeLimit = parsed;
    }
  }

  let moduleId = existing?.module_id == null ? null : Number(existing.module_id);
  if (body.module_id !== undefined) {
    const raw = String(body.module_id ?? "").trim();
    if (!raw) {
      moduleId = null;
    } else {
      const parsed = toInt(raw, 0);
      const module = await db
        .prepare("SELECT id FROM lms_modules WHERE id = ? AND course_slug = ?")
        .bind(parsed, slug)
        .first();
      if (!module) return { ok: false, status: 400, message: "Choose a module from this course." };
      moduleId = parsed;
    }
  }

  const shuffle = body.shuffle_questions === undefined ? Number(existing?.shuffle_questions || 0) : boolInt(body.shuffle_questions);
  const showResult = body.show_result === undefined ? existing?.show_result || "score" : String(body.show_result);
  if (!SHOW_RESULT_OPTIONS.has(showResult)) {
    return { ok: false, status: 400, message: "Choose when learners see their score." };
  }
  let instructions = existing?.instructions || null;
  let instructionsFormat = existing?.instructions_format === "html" ? "html" : "text";
  if (body.instructions !== undefined || body.instructions_format !== undefined) {
    const field = cleanRichField(
      body.instructions === undefined ? existing?.instructions || "" : body.instructions,
      2000,
      (body.instructions_format === undefined ? existing?.instructions_format : body.instructions_format) === "html" ? "html" : "text",
    );
    if (!field.ok) return { ok: false, status: 400, message: field.message };
    instructions = field.value;
    instructionsFormat = field.format;
  }
  const published = body.published === undefined ? Number(existing?.published || 0) : boolInt(body.published);

  let position = existing ? Number(existing.position || 1) : 0;
  if (body.position !== undefined && String(body.position).trim() !== "") {
    const parsed = toInt(body.position, 0);
    if (parsed < 1 || parsed > 999) {
      return { ok: false, status: 400, message: "Position must be between 1 and 999." };
    }
    position = parsed;
  }
  if (!position) {
    const row = await db
      .prepare("SELECT COALESCE(MAX(position), 0) AS max_pos FROM lms_assessments WHERE course_slug = ?")
      .bind(slug)
      .first();
    position = Number(row?.max_pos || 0) + 1;
  }

  if (published) {
    const countRow = await db
      .prepare("SELECT COUNT(*) AS n FROM lms_questions WHERE assessment_id = ?")
      .bind(id || 0)
      .first();
    const questionCount = id > 0 ? Number(countRow?.n || 0) : 0;
    if (!questionCount) {
      return { ok: false, status: 400, message: "Add at least one question before publishing." };
    }
  }

  if (existing) {
    await db
      .prepare(
        `UPDATE lms_assessments
         SET title = ?, kind = ?, instructions = ?, instructions_format = ?, pass_percent = ?, time_limit_minutes = ?,
             max_attempts = ?, shuffle_questions = ?, show_result = ?, published = ?,
             module_id = ?, position = ?
         WHERE id = ?`,
      )
      .bind(title, kind, instructions, instructionsFormat, passPercent, timeLimit, maxAttempts, shuffle, showResult, published, moduleId, position, id)
      .run();
  } else {
    const result = await db
      .prepare(
        `INSERT INTO lms_assessments (
           course_slug, module_id, title, kind, instructions, instructions_format, pass_percent,
           time_limit_minutes, max_attempts, shuffle_questions, show_result, published, position
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(slug, moduleId, title, kind, instructions, instructionsFormat, passPercent, timeLimit, maxAttempts, shuffle, showResult, published, position)
      .run();
    body.id = Number(result.meta?.last_row_id || 0);
  }

  const detail = await getQuizDetail(db, id > 0 ? id : body.id);
  return {
    ok: true,
    message: published ? "Quiz saved and published." : "Quiz saved as a draft.",
    quiz: detail?.quiz,
  };
}

export async function deleteQuiz(db, body) {
  const id = toInt(body.id, 0);
  const row = await getAssessment(db, id);
  if (!row) return { ok: false, status: 404, message: "Quiz not found." };
  await db.prepare("DELETE FROM lms_answers WHERE attempt_id IN (SELECT id FROM lms_attempts WHERE assessment_id = ?)").bind(id).run();
  await db.prepare("DELETE FROM lms_attempts WHERE assessment_id = ?").bind(id).run();
  await db.prepare("DELETE FROM lms_questions WHERE assessment_id = ?").bind(id).run();
  await db.prepare("DELETE FROM lms_assessments WHERE id = ?").bind(id).run();
  return { ok: true, message: "Quiz deleted." };
}

export async function moveQuiz(db, body) {
  const id = toInt(body.id, 0);
  const row = await getAssessment(db, id);
  if (!row) return { ok: false, status: 404, message: "Quiz not found." };
  const direction = body.direction === "up" ? -1 : body.direction === "down" ? 1 : 0;
  if (!direction) return { ok: false, status: 400, message: "Choose up or down." };
  const { results } = await db
    .prepare("SELECT id FROM lms_assessments WHERE course_slug = ? ORDER BY position ASC, id ASC")
    .bind(row.course_slug)
    .all();
  const ids = (results || []).map((item) => Number(item.id));
  const index = ids.indexOf(id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= ids.length) {
    return { ok: true, message: "Already at the end of the list.", quiz: (await getQuizDetail(db, id))?.quiz };
  }
  [ids[index], ids[target]] = [ids[target], ids[index]];
  for (let i = 0; i < ids.length; i += 1) {
    await db.prepare("UPDATE lms_assessments SET position = ? WHERE id = ?").bind(i + 1, ids[i]).run();
  }
  return { ok: true, message: "Order saved.", quiz: (await getQuizDetail(db, id))?.quiz };
}

export async function saveQuestion(db, body) {
  const assessmentId = toInt(body.assessment_id, 0);
  const assessment = await getAssessment(db, assessmentId);
  if (!assessment) return { ok: false, status: 404, message: "Quiz not found." };

  const id = toInt(body.id, 0);
  let existing = null;
  if (id > 0) {
    existing = await db
      .prepare("SELECT id, assessment_id, kind, prompt, options_json, correct_json, points, position FROM lms_questions WHERE id = ?")
      .bind(id)
      .first();
    if (!existing || Number(existing.assessment_id) !== assessmentId) {
      return { ok: false, status: 404, message: "Question not found for this quiz." };
    }
  }

  const kind = body.kind === undefined ? existing?.kind || "single" : String(body.kind);
  if (!QUESTION_KINDS.has(kind)) {
    return { ok: false, status: 400, message: "Choose Single choice, Multiple answers, or True/False." };
  }
  const prompt = cleanText(body.prompt, 500);
  if (prompt.length < 2) {
    return { ok: false, status: 400, message: "Enter a question (2 to 500 characters)." };
  }
  const points = body.points === undefined ? Number(existing?.points || 1) : toInt(body.points, NaN);
  if (!Number.isInteger(points) || points < 1 || points > 10) {
    return { ok: false, status: 400, message: "Points must be between 1 and 10." };
  }

  let options;
  let correct;
  if (kind === "truefalse") {
    options = ["True", "False"];
    correct = toInt(body.correct, -1);
    if (correct !== 0 && correct !== 1) {
      return { ok: false, status: 400, message: "Choose True or False as the correct answer." };
    }
  } else if (kind === "multi") {
    const rawOptions = Array.isArray(body.options) ? body.options : [];
    options = rawOptions.map((item) => cleanText(item, 200)).filter((item) => item.length > 0).slice(0, 6);
    if (options.length < 2) {
      return { ok: false, status: 400, message: "Add at least two answer choices." };
    }
    const rawCorrect = Array.isArray(body.correct) ? body.correct : [];
    const unique = [...new Set(rawCorrect.map((v) => toInt(v, -1)).filter((v) => Number.isInteger(v) && v >= 0 && v < options.length))].sort((a, b) => a - b);
    if (unique.length < 1) {
      return { ok: false, status: 400, message: "Select at least one correct answer." };
    }
    correct = unique;
  } else {
    const rawOptions = Array.isArray(body.options) ? body.options : [];
    options = rawOptions.map((item) => cleanText(item, 200)).filter((item) => item.length > 0).slice(0, 6);
    if (options.length < 2) {
      return { ok: false, status: 400, message: "Add at least two answer choices." };
    }
    correct = toInt(body.correct, -1);
    if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) {
      return { ok: false, status: 400, message: "Choose which answer is correct." };
    }
  }

  let position = existing ? Number(existing.position || 1) : 0;
  if (!position) {
    const row = await db
      .prepare("SELECT COALESCE(MAX(position), 0) AS max_pos FROM lms_questions WHERE assessment_id = ?")
      .bind(assessmentId)
      .first();
    position = Number(row?.max_pos || 0) + 1;
  }

  const optionsJson = JSON.stringify(options);
  const correctJson = JSON.stringify(correct);
  let savedId = id;
  if (existing) {
    await db
      .prepare("UPDATE lms_questions SET kind = ?, prompt = ?, options_json = ?, correct_json = ?, points = ? WHERE id = ?")
      .bind(kind, prompt, optionsJson, correctJson, points, id)
      .run();
  } else {
    const result = await db
      .prepare(
        `INSERT INTO lms_questions (assessment_id, kind, prompt, options_json, correct_json, points, position)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(assessmentId, kind, prompt, optionsJson, correctJson, points, position)
      .run();
    savedId = Number(result.meta?.last_row_id || 0);
  }
  return {
    ok: true,
    message: existing ? "Question saved." : "Question added.",
    question: {
      id: savedId,
      assessment_id: assessmentId,
      kind,
      prompt,
      options,
      correct,
      points,
      position,
    },
  };
}

export async function deleteQuestion(db, body) {
  const id = toInt(body.id, 0);
  const existing = await db.prepare("SELECT id, assessment_id FROM lms_questions WHERE id = ?").bind(id).first();
  if (!existing) return { ok: false, status: 404, message: "Question not found." };
  await db.prepare("DELETE FROM lms_answers WHERE question_id = ?").bind(id).run();
  await db.prepare("DELETE FROM lms_questions WHERE id = ?").bind(id).run();
  return { ok: true, message: "Question deleted.", assessment_id: Number(existing.assessment_id) };
}

export async function moveQuestion(db, body) {
  const id = toInt(body.id, 0);
  const existing = await db.prepare("SELECT id, assessment_id FROM lms_questions WHERE id = ?").bind(id).first();
  if (!existing) return { ok: false, status: 404, message: "Question not found." };
  const direction = body.direction === "up" ? -1 : body.direction === "down" ? 1 : 0;
  if (!direction) return { ok: false, status: 400, message: "Choose up or down." };
  const assessmentId = Number(existing.assessment_id);
  const { results } = await db
    .prepare("SELECT id FROM lms_questions WHERE assessment_id = ? ORDER BY position ASC, id ASC")
    .bind(assessmentId)
    .all();
  const ids = (results || []).map((item) => Number(item.id));
  const index = ids.indexOf(id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= ids.length) {
    return { ok: true, message: "Already at the end of the list." };
  }
  [ids[index], ids[target]] = [ids[target], ids[index]];
  for (let i = 0; i < ids.length; i += 1) {
    await db.prepare("UPDATE lms_questions SET position = ? WHERE id = ?").bind(i + 1, ids[i]).run();
  }
  return { ok: true, message: "Question order saved." };
}

export async function grantExtraAttempt(db, body) {
  const assessmentId = toInt(body.assessment_id, 0);
  const accountId = toInt(body.account_id, 0);
  const assessment = await getAssessment(db, assessmentId);
  if (!assessment) return { ok: false, status: 404, message: "Quiz not found." };
  const latest = await db
    .prepare("SELECT id, extra_attempt_granted FROM lms_attempts WHERE assessment_id = ? AND account_id = ? ORDER BY id DESC LIMIT 1")
    .bind(assessmentId, accountId)
    .first();
  if (!latest) {
    return { ok: false, status: 400, message: "This learner has no attempt yet. Raise the attempt limit in the quiz settings instead." };
  }
  await db
    .prepare("UPDATE lms_attempts SET extra_attempt_granted = extra_attempt_granted + 1 WHERE id = ?")
    .bind(Number(latest.id))
    .run();
  return { ok: true, message: "One extra attempt granted." };
}

export async function resetAttempts(db, body) {
  const assessmentId = toInt(body.assessment_id, 0);
  const accountId = toInt(body.account_id, 0);
  const assessment = await getAssessment(db, assessmentId);
  if (!assessment) return { ok: false, status: 404, message: "Quiz not found." };
  await db
    .prepare("DELETE FROM lms_answers WHERE attempt_id IN (SELECT id FROM lms_attempts WHERE assessment_id = ? AND account_id = ?)")
    .bind(assessmentId, accountId)
    .run();
  await db
    .prepare("DELETE FROM lms_attempts WHERE assessment_id = ? AND account_id = ?")
    .bind(assessmentId, accountId)
    .run();
  return { ok: true, message: "Attempts reset for this learner." };
}

