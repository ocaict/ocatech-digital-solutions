// LMS learner reads and the one access check used by pages, the progress form
// and the R2 file proxy (Phase 3.3). Rules:
//   signed in -> active account -> active or completed enrolment -> published
//   course, module and lesson. Fee rule stays "enrolled only" until Phase 3.8.

import { config } from "../generated/chat-facts.mjs";
import { getAccountFromSession } from "./accounts.js";
import { COOKIE_NAME, getCookie } from "./auth.js";
import { formatWebinarWhen, parseSqlUtc } from "./webinar.js";

export const DELIVERY_LABELS = {
  self_paced: "Self-paced",
  live: "Live classes",
  hybrid: "Hybrid: lessons and live classes",
};

const LESSON_KIND_LABELS = {
  text: "Reading",
  video: "Video",
  file: "File",
  link: "Link",
  live: "Live class",
};

export function kindLabel(kind) {
  return LESSON_KIND_LABELS[kind] || "Lesson";
}

/** 11-character YouTube video id from a link or bare id, or an empty string. */
export function youtubeVideoId(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return text;
  let url;
  try {
    url = new URL(text);
  } catch {
    return "";
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return "";
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  let id = "";
  if (host === "youtu.be") {
    id = url.pathname.split("/").filter(Boolean)[0] || "";
  } else if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") {
      id = url.searchParams.get("v") || "";
    } else {
      const parts = url.pathname.split("/").filter(Boolean);
      if (["embed", "shorts", "live", "v"].includes(parts[0])) id = parts[1] || "";
    }
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : "";
}

export function deliveryLabel(delivery) {
  return DELIVERY_LABELS[delivery] || DELIVERY_LABELS.self_paced;
}

export function toIsoUtc(value) {
  if (!value) return null;
  const text = String(value).trim();
  if (!text) return null;
  return text.includes("T") ? text : `${text.replace(" ", "T")}Z`;
}

export function formatWhen(value) {
  const date = value instanceof Date ? value : parseSqlUtc(value);
  if (!date || Number.isNaN(date.getTime())) return "";
  return formatWebinarWhen(date);
}

/** Returns the account for the current request, or null. */
export async function resolveLmsAccount(request, env) {
  if (!env?.DB) return null;
  const token = getCookie(request, COOKIE_NAME);
  if (!token) return null;
  return getAccountFromSession(env.DB, token);
}

/** Enrolled (active or completed) link between this account and a course. */
export async function getEnrolment(db, accountId, slug) {
  return db
    .prepare(
      `SELECT e.enrolment_id, e.student_id, e.course_slug, e.course_title, e.status,
              e.total_fee_kobo, e.group_id, e.enrolled_at, g.name AS group_name
       FROM students s
       JOIN enrolments e ON e.student_id = s.student_id
       LEFT JOIN lms_groups g ON g.id = e.group_id
       WHERE s.account_id = ? AND e.course_slug = ?
         AND e.status IN ('active', 'completed')
       ORDER BY e.enrolled_at DESC, e.enrolment_id DESC
       LIMIT 1`,
    )
    .bind(accountId, slug)
    .first();
}

/** A course is open to learners only when a published module has a published lesson. */
export async function hasPublishedContent(db, slug) {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM lms_lessons l
       JOIN lms_modules m ON m.id = l.module_id
       WHERE m.course_slug = ? AND m.published = 1 AND l.published = 1`,
    )
    .bind(slug)
    .first();
  return Number(row?.n || 0) > 0;
}

export async function getCourseSettings(db, slug) {
  try {
    return await db
      .prepare(
        `SELECT course_slug, title, fee_kobo, is_custom, delivery, sequential, certificate_rule, published, summary,
                project_title, project_instructions, project_instructions_format, project_due_date, project_published,
                project_rubric_json, require_lessons, require_project, require_exam, require_fees
         FROM lms_courses WHERE course_slug = ?`,
      )
      .bind(slug)
      .first();
  } catch {
    return db
      .prepare(
        `SELECT course_slug, title, fee_kobo, is_custom, delivery, sequential, certificate_rule, published, summary,
                project_title, project_instructions, project_instructions_format, project_due_date, project_published,
                require_lessons, require_project, require_exam, require_fees
         FROM lms_courses WHERE course_slug = ?`,
      )
      .bind(slug)
      .first();
  }
}

/**
 * One access decision for a course page and everything under it.
 * Returns { ok: true, enrolment, course, title } or { ok: false, status, reason, title }.
 */
export async function getLmsAccess(db, account, slug) {
  if (!account) return { ok: false, status: 401, reason: "signed_out" };
  if (account.status && account.status !== "active") {
    return { ok: false, status: 403, reason: "disabled" };
  }
  const safeSlug = String(slug || "").toLowerCase();
  const catalogue = config.courseCatalog?.[safeSlug] || null;
  const enrolment = await getEnrolment(db, account.id, safeSlug);
  if (!catalogue && !enrolment) {
    return { ok: false, status: 404, reason: "unknown_course" };
  }
  if (!enrolment) {
    return {
      ok: false,
      status: 403,
      reason: "not_enrolled",
      slug: safeSlug,
      title: catalogue?.title || safeSlug,
    };
  }
  const course = await getCourseSettings(db, safeSlug);
  const title = catalogue?.title || course?.title || enrolment.course_title || safeSlug;
  if (!course || Number(course.published) !== 1 || !(await hasPublishedContent(db, safeSlug))) {
    return {
      ok: false,
      status: 404,
      reason: "unpublished",
      slug: safeSlug,
      title,
    };
  }
  return {
    ok: true,
    enrolment,
    course,
    title,
  };
}

export function sessionState(session) {
  if (!session) return "none";
  if (session.cancelled_at) return "cancelled";
  if (session.status === "live") return "live";
  if (session.status === "ended") return "ended";
  return "scheduled";
}

export function isLessonComplete(lesson, doneSet) {
  if (doneSet.has(Number(lesson.id))) return true;
  return lesson.kind === "live" && lesson.live_state === "ended";
}

/** Published modules and lessons for a course, in learner order. */
export async function getCourseTree(db, slug) {
  let moduleRows;
  try {
    const res = await db
      .prepare(
        `SELECT id, title, position, unlock_at, unlock_after_days FROM lms_modules
         WHERE course_slug = ? AND published = 1
         ORDER BY position ASC, id ASC`,
      )
      .bind(slug)
      .all();
    moduleRows = res?.results || [];
  } catch {
    const res = await db
      .prepare(
        `SELECT id, title, position FROM lms_modules
         WHERE course_slug = ? AND published = 1
         ORDER BY position ASC, id ASC`,
      )
      .bind(slug)
      .all();
    moduleRows = res?.results || [];
  }
  const { results: lessonRows } = await db
    .prepare(
      `SELECT l.id, l.module_id, l.title, l.kind, l.resource_url, l.session_id,
              l.duration_minutes, l.position,
              s.status AS session_status, s.cancelled_at AS session_cancelled_at,
              s.scheduled_at AS session_scheduled_at, s.scheduled_end_at AS session_scheduled_end_at
       FROM lms_lessons l
       JOIN lms_modules m ON m.id = l.module_id
       LEFT JOIN webinar_sessions s ON s.id = l.session_id
       WHERE m.course_slug = ? AND m.published = 1 AND l.published = 1
       ORDER BY m.position ASC, m.id ASC, l.position ASC, l.id ASC`,
    )
    .bind(slug)
    .all();

  const modules = (moduleRows || []).map((row) => ({ ...row, lessons: [] }));
  const byId = new Map(modules.map((row) => [row.id, row]));
  const lessons = [];
  for (const raw of lessonRows || []) {
    const parent = byId.get(raw.module_id);
    if (!parent) continue;
    const lesson = {
      id: Number(raw.id),
      module_id: Number(raw.module_id),
      title: raw.title,
      kind: raw.kind,
      resource_url: raw.resource_url || "",
      session_id: raw.session_id ? Number(raw.session_id) : null,
      duration_minutes: raw.duration_minutes,
      position: raw.position,
      session_status: raw.session_status || null,
      session_cancelled_at: raw.session_cancelled_at || null,
      session_scheduled_at: raw.session_scheduled_at || null,
      session_scheduled_end_at: raw.session_scheduled_end_at || null,
      live_state:
        raw.kind === "live"
          ? sessionState({ status: raw.session_status, cancelled_at: raw.session_cancelled_at })
          : null,
    };
    parent.lessons.push(lesson);
    lessons.push(lesson);
  }
  return { modules, lessons };
}

/** Full row for one lesson, including body text and session times. */
export async function getLessonDetail(db, slug, lessonId) {
  return db
    .prepare(
      `SELECT l.id, l.module_id, l.title, l.kind, l.body, l.body_format, l.resource_url, l.session_id,
              l.duration_minutes, l.position,
              m.title AS module_title, m.course_slug,
              s.title AS session_title, s.status AS session_status,
              s.cancelled_at AS session_cancelled_at,
              s.scheduled_at AS session_scheduled_at, s.scheduled_end_at AS session_scheduled_end_at
       FROM lms_lessons l
       JOIN lms_modules m ON m.id = l.module_id
       JOIN lms_courses c ON c.course_slug = m.course_slug
       LEFT JOIN webinar_sessions s ON s.id = l.session_id
       WHERE m.course_slug = ? AND l.id = ?
         AND m.published = 1 AND l.published = 1 AND c.published = 1
       LIMIT 1`,
    )
    .bind(slug, Number(lessonId))
    .first();
}

export async function getDoneSet(db, accountId, lessonIds) {
  if (!lessonIds.length) return new Set();
  // D1 allows at most 100 bound variables per query, so query in batches.
  const done = new Set();
  const batchSize = 80;
  for (let i = 0; i < lessonIds.length; i += batchSize) {
    const batch = lessonIds.slice(i, i + batchSize);
    const marks = batch.map(() => "?").join(", ");
    const { results } = await db
      .prepare(`SELECT lesson_id FROM lms_progress WHERE account_id = ? AND lesson_id IN (${marks})`)
      .bind(accountId, ...batch)
      .all();
    for (const row of results || []) done.add(Number(row.lesson_id));
  }
  return done;
}

export function progressSummary(tree, doneSet) {
  const total = tree.lessons.length;
  const done = tree.lessons.filter((lesson) => isLessonComplete(lesson, doneSet)).length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

export function moduleDripLock(module, enrolment = null, now = Date.now()) {
  if (!module) return "";
  const rawDate = String(module.unlock_at || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    const unlockMs = Date.parse(`${rawDate}T00:00:00Z`);
    if (Number.isFinite(unlockMs) && now < unlockMs) {
      const label = new Date(unlockMs).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
      return `Unlocks on ${label}`;
    }
  }
  const days = Number(module.unlock_after_days || 0);
  if (Number.isInteger(days) && days > 0 && enrolment?.enrolled_at) {
    const enrolledMs = Date.parse(toIsoUtc(enrolment.enrolled_at) || "");
    if (Number.isFinite(enrolledMs)) {
      const unlockMs = enrolledMs + days * 24 * 60 * 60 * 1000;
      if (now < unlockMs) {
        const label = new Date(unlockMs).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
        return `Unlocks on ${label}`;
      }
    }
  }
  return "";
}

/**
 * Lock state per lesson. When the course is sequential, a lesson opens only
 * after every earlier published lesson is complete. Module drip dates or
 * unlock-after-days also lock lessons until the unlock time arrives.
 */
export function lessonStates(tree, doneSet, sequential, { enrolment = null, now = Date.now() } = {}) {
  const states = new Map();
  const dripByModule = new Map();
  for (const module of tree.modules || []) {
    dripByModule.set(Number(module.id), moduleDripLock(module, enrolment, now));
  }
  let blocked = false;
  for (const lesson of tree.lessons) {
    const complete = isLessonComplete(lesson, doneSet);
    const unlockNote = dripByModule.get(Number(lesson.module_id)) || "";
    const locked = Boolean(unlockNote) || (Boolean(sequential) && blocked);
    states.set(lesson.id, { locked, complete, unlockNote });
    if (!complete) blocked = true;
  }
  return states;
}

/** Course and cohort announcements for learners, newest first. */
export async function getCourseAnnouncements(db, slug, groupId = null) {
  try {
    const { results } = await db
      .prepare(
        `SELECT id, course_slug, group_id, title, body, author_name, created_at
         FROM lms_announcements
         WHERE course_slug = ? AND (group_id IS NULL OR group_id = ?)
         ORDER BY created_at DESC, id DESC
         LIMIT 10`,
      )
      .bind(slug, groupId == null ? -1 : Number(groupId))
      .all();
    return results || [];
  } catch {
    return [];
  }
}

export function neighbours(tree, lessonId, states) {
  const index = tree.lessons.findIndex((lesson) => lesson.id === Number(lessonId));
  if (index === -1) return { index: -1, prev: null, next: null };
  const prev = index > 0 ? tree.lessons[index - 1] : null;
  const after = tree.lessons[index + 1] || null;
  const next = after && !states.get(after.id)?.locked ? after : null;
  return { index, prev, next };
}

/** First lesson that is open and not done; review the first lesson if all are done. */
export function continueTarget(tree, states) {
  const open = tree.lessons.find((lesson) => {
    const state = states.get(lesson.id);
    return state && !state.locked && !state.complete;
  });
  return open || tree.lessons[0] || null;
}

/** Private note for one lesson, or an empty string. */
export async function getLessonNote(db, accountId, lessonId) {
  const row = await db
    .prepare("SELECT note FROM lms_notes WHERE account_id = ? AND lesson_id = ? LIMIT 1")
    .bind(accountId, lessonId)
    .first()
    .catch(() => null);
  return String(row?.note || "");
}

/** Activity rows for the given lessons, keyed by lesson id. */
export async function getActivityMap(db, accountId, lessonIds) {
  const map = new Map();
  if (!lessonIds.length) return map;
  // D1 allows at most 100 bound variables per query, so query in batches.
  const batchSize = 80;
  for (let i = 0; i < lessonIds.length; i += batchSize) {
    const batch = lessonIds.slice(i, i + batchSize);
    const marks = batch.map(() => "?").join(", ");
    const { results } = await db
      .prepare(
        `SELECT lesson_id, last_viewed_at, seconds_spent, media_percent
         FROM lms_activity WHERE account_id = ? AND lesson_id IN (${marks})`,
      )
      .bind(accountId, ...batch)
      .all();
    for (const row of results || []) {
      map.set(Number(row.lesson_id), {
        last_viewed_at: row.last_viewed_at || "",
        seconds_spent: Number(row.seconds_spent || 0),
        media_percent: Number(row.media_percent || 0),
      });
    }
  }
  return map;
}

/**
 * Resume target: the last viewed lesson if it is open, else the next open
 * lesson the learner has not finished, else the first lesson.
 */
export function getResumeLesson(tree, states, activityMap = new Map()) {
  let best = null;
  let bestAt = "";
  for (const lesson of tree.lessons) {
    const activity = activityMap.get(lesson.id);
    if (!activity) continue;
    const state = states.get(lesson.id);
    if (!state || state.locked) continue;
    const at = String(activity.last_viewed_at || "");
    if (!best || at > bestAt) {
      best = lesson;
      bestAt = at;
    }
  }
  return best || continueTarget(tree, states);
}

/**
 * Next item in the learning path after a lesson or a quiz/exam:
 *   1. the next open lesson in tree order (or the next quiz in the same module)
 *   2. a module quiz or exam after the last lesson of that module, when open
 *   3. the first open lesson of a later module
 * Returns { url, title, kind } or null. Locked items are skipped.
 */
export function nextStep(tree, source, states, quizzes = [], { base = "" } = {}) {
  const lessonUrl = (lesson) => `${base}/lessons/${lesson.id}/`;
  const quizUrl = (quiz) => `${base}/quizzes/${quiz.id}/`;
  const quizKind = (quiz) => (quiz.kind === "exam" ? "exam" : "quiz");
  const moduleOrder = new Map(tree.modules.map((module, index) => [Number(module.id), index]));
  const isOpenLesson = (lesson) => {
    const state = states.get(lesson.id);
    return Boolean(state && !state.locked);
  };
  const moduleQuizzes = (moduleId) =>
    quizzes.filter((quiz) => quiz.module_id != null && Number(quiz.module_id) === Number(moduleId));

  const quizId = source && source.quizId != null ? Number(source.quizId) : null;
  if (quizId != null) {
    const quiz = quizzes.find((item) => Number(item.id) === quizId);
    if (!quiz || quiz.module_id == null) return null;
    const order = moduleQuizzes(quiz.module_id);
    const position = order.findIndex((item) => Number(item.id) === quizId);
    for (let i = position + 1; i < order.length; i += 1) {
      const nextQuiz = order[i];
      if (!nextQuiz.locked) return { url: quizUrl(nextQuiz), title: nextQuiz.title, kind: quizKind(nextQuiz) };
    }
    const quizModuleIndex = moduleOrder.get(Number(quiz.module_id));
    if (quizModuleIndex == null) return null;
    for (const lesson of tree.lessons) {
      const index = moduleOrder.get(Number(lesson.module_id));
      if (index == null || index <= quizModuleIndex) continue;
      if (isOpenLesson(lesson)) return { url: lessonUrl(lesson), title: lesson.title, kind: "lesson" };
    }
    return null;
  }

  const lessonId = source && source.lessonId != null ? Number(source.lessonId) : null;
  if (lessonId == null) return null;
  const index = tree.lessons.findIndex((lesson) => Number(lesson.id) === lessonId);
  if (index === -1) return null;
  const lesson = tree.lessons[index];
  const module = tree.modules.find((item) => Number(item.id) === Number(lesson.module_id));
  const moduleLessons = module ? module.lessons : [];
  const lastInModule = moduleLessons.length ? moduleLessons[moduleLessons.length - 1] : null;
  const isLastInModule = Boolean(lastInModule && Number(lastInModule.id) === Number(lesson.id));
  // A module quiz comes right after the last lesson in that module.
  if (isLastInModule) {
    for (const quiz of moduleQuizzes(lesson.module_id)) {
      if (!quiz.locked) return { url: quizUrl(quiz), title: quiz.title, kind: quizKind(quiz) };
    }
  }
  const after = tree.lessons[index + 1] || null;
  if (after && isOpenLesson(after)) {
    return { url: lessonUrl(after), title: after.title, kind: "lesson" };
  }
  return null;
}

export function sessionView(session, { roomUrl = null, calendarUrl = null } = {}) {
  const state = sessionState(session);
  const whenDate = session?.scheduled_at ? parseSqlUtc(session.scheduled_at) : null;
  return {
    state,
    when: whenDate ? formatWebinarWhen(whenDate) : "",
    whenIso: toIsoUtc(session?.scheduled_at),
    endIso: toIsoUtc(session?.scheduled_end_at),
    joinUrl: state === "live" ? roomUrl : null,
    calendarUrl:
      state === "scheduled" && session?.id
        ? calendarUrl || `/api/webinar/calendar.ics?id=${Number(session.id)}`
        : null,
  };
}

const LIVE_STATE_ORDER = { live: 0, scheduled: 1, ended: 2, cancelled: 3 };

function liveClassTime(item) {
  const date = parseSqlUtc(item.session_scheduled_at);
  return date ? date.getTime() : 0;
}

/** Upcoming and live classes first, then past classes, each in date order. */
export function sortLiveClasses(list) {
  return [...list].sort((a, b) => {
    const rank = (LIVE_STATE_ORDER[a.state] ?? 9) - (LIVE_STATE_ORDER[b.state] ?? 9);
    if (rank !== 0) return rank;
    const upcoming = a.state === "live" || a.state === "scheduled";
    return upcoming ? liveClassTime(a) - liveClassTime(b) : liveClassTime(b) - liveClassTime(a);
  });
}

/**
 * Every live class a learner can see in one course: published live lessons in
 * module order plus published extra classes. Extra classes with a group are
 * only for learners whose enrolment has that group_id.
 */
export async function getCourseLiveClasses(db, slug, {
  accountId = null,
  sequential = false,
  groupId = null,
  allGroups = false,
} = {}) {
  const { results: lessonRows } = await db
    .prepare(
      `SELECT l.id AS lesson_id, l.title, l.session_id,
              s.status AS session_status, s.cancelled_at AS session_cancelled_at,
              s.scheduled_at AS session_scheduled_at, s.scheduled_end_at AS session_scheduled_end_at
       FROM lms_lessons l
       JOIN lms_modules m ON m.id = l.module_id
       JOIN webinar_sessions s ON s.id = l.session_id
       WHERE m.course_slug = ? AND m.published = 1 AND l.published = 1
         AND l.kind = 'live' AND l.session_id IS NOT NULL
       ORDER BY m.position ASC, m.id ASC, l.position ASC, l.id ASC`,
    )
    .bind(slug)
    .all();

  const { results: extraRows } = await db
    .prepare(
      `SELECT cs.id AS extra_id, cs.title, cs.session_id, cs.group_id, g.name AS group_name,
              s.status AS session_status, s.cancelled_at AS session_cancelled_at,
              s.scheduled_at AS session_scheduled_at, s.scheduled_end_at AS session_scheduled_end_at
       FROM lms_course_sessions cs
       JOIN webinar_sessions s ON s.id = cs.session_id
       LEFT JOIN lms_groups g ON g.id = cs.group_id
       WHERE cs.course_slug = ? AND cs.published = 1
       ORDER BY cs.id ASC`,
    )
    .bind(slug)
    .all();

  let lockMap = new Map();
  if (accountId && sequential) {
    const tree = await getCourseTree(db, slug);
    const doneSet = await getDoneSet(db, accountId, tree.lessons.map((lesson) => lesson.id));
    lockMap = lessonStates(tree, doneSet, true);
  }

  const makeItem = (raw, source) => {
    const sessionId = Number(raw.session_id);
    const state = sessionState({
      status: raw.session_status,
      cancelled_at: raw.session_cancelled_at,
    });
    const roomUrl = `/portal/courses/${encodeURIComponent(slug)}/live/${sessionId}/`;
    const lessonId = source === "lesson" ? Number(raw.lesson_id) : null;
    return {
      source,
      id: source === "lesson" ? lessonId : Number(raw.extra_id),
      lesson_id: lessonId,
      extra_id: source === "extra" ? Number(raw.extra_id) : null,
      session_id: sessionId,
      title: raw.title,
      group_id: raw.group_id == null ? null : Number(raw.group_id),
      group_name: raw.group_name || null,
      locked: lessonId ? Boolean(lockMap.get(lessonId)?.locked) : false,
      state,
      session_status: raw.session_status || null,
      session_cancelled_at: raw.session_cancelled_at || null,
      session_scheduled_at: raw.session_scheduled_at || null,
      session_scheduled_end_at: raw.session_scheduled_end_at || null,
      when: formatWhen(raw.session_scheduled_at),
      room_url: roomUrl,
      calendar_url:
        state === "scheduled"
          ? `/api/webinar/calendar.ics?id=${sessionId}&class=1&slug=${encodeURIComponent(slug)}`
          : null,
    };
  };

  const items = (lessonRows || []).map((row) => makeItem(row, "lesson"));
  for (const row of extraRows || []) {
    const group = row.group_id == null ? null : Number(row.group_id);
    if (!allGroups && group !== null && group !== Number(groupId ?? -1)) continue;
    items.push(makeItem(row, "extra"));
  }
  return sortLiveClasses(items);
}

/**
 * Access check for one course live class: the same course gate as lessons,
 * plus the session must belong to this course (lesson or extra class) and an
 * in-module live lesson must not be locked by sequential mode.
 */
export async function getLiveSessionAccess(db, account, slug, sessionId) {
  if (!account) return { ok: false, status: 401, reason: "signed_out" };
  const access = await getLmsAccess(db, account, slug);
  if (!access.ok) return access;
  const classes = await getCourseLiveClasses(db, slug, {
    accountId: account.id,
    sequential: Boolean(access.course.sequential),
    groupId: access.enrolment.group_id,
  });
  const liveClass = classes.find((item) => item.session_id === Number(sessionId));
  if (!liveClass) return { ...access, ok: false, status: 404, reason: "not_found" };
  if (liveClass.locked) return { ...access, ok: false, status: 403, reason: "locked", liveClass };
  return { ...access, ok: true, liveClass };
}

/** Upcoming and past live classes across every published course the account is enrolled in. */
export async function getLmsLiveList(db, account) {
  if (!account) return { upcoming: [], past: [] };
  const { results } = await db
    .prepare(
      `SELECT e.enrolment_id, e.course_slug, e.course_title, e.group_id, g.name AS group_name,
              c.sequential, c.published, c.title AS lms_title
       FROM students s
       JOIN enrolments e ON e.student_id = s.student_id
       JOIN lms_courses c ON c.course_slug = e.course_slug
       LEFT JOIN lms_groups g ON g.id = e.group_id
       WHERE s.account_id = ? AND e.status IN ('active', 'completed') AND c.published = 1
       ORDER BY e.enrolled_at DESC, e.enrolment_id DESC`,
    )
    .bind(account.id)
    .all();

  const items = [];
  const seen = new Set();
  for (const row of results || []) {
    if (seen.has(row.enrolment_id)) continue;
    seen.add(row.enrolment_id);
    const slug = row.course_slug;
    if (!(await hasPublishedContent(db, slug))) continue;
    const title = config.courseCatalog?.[slug]?.title || row.lms_title || row.course_title || slug;
    const classes = await getCourseLiveClasses(db, slug, {
      accountId: account.id,
      sequential: Boolean(row.sequential),
      groupId: row.group_id,
    });
    for (const item of classes) {
      items.push({
        ...item,
        course_slug: slug,
        course_title: title,
        course_url: `/portal/courses/${encodeURIComponent(slug)}/`,
      });
    }
  }

  const sorted = sortLiveClasses(items);
  return {
    upcoming: sorted.filter((item) => item.state === "live" || item.state === "scheduled"),
    past: sorted.filter((item) => item.state === "ended" || item.state === "cancelled"),
  };
}

/** Session for a class calendar file, only when it belongs to a published course class. */
export async function getClassCalendarSession(db, slug, sessionId) {
  return db
    .prepare(
      `SELECT s.id, s.title, s.status, s.scheduled_at, s.scheduled_end_at, s.cancelled_at
       FROM webinar_sessions s
       WHERE s.id = ? AND (
         EXISTS (
           SELECT 1 FROM lms_lessons l
           JOIN lms_modules m ON m.id = l.module_id
           JOIN lms_courses c ON c.course_slug = m.course_slug
           WHERE l.session_id = s.id AND l.kind = 'live' AND l.published = 1
             AND m.published = 1 AND m.course_slug = ? AND c.published = 1
         )
         OR EXISTS (
           SELECT 1 FROM lms_course_sessions cs
           JOIN lms_courses c2 ON c2.course_slug = cs.course_slug
           WHERE cs.session_id = s.id AND cs.course_slug = ?
             AND cs.published = 1 AND c2.published = 1
         )
       )
       LIMIT 1`,
    )
    .bind(Number(sessionId), slug, slug)
    .first();
}

export async function getFeeStatus(db, enrolment) {
  let settledKobo = 0;
  try {
    const row = await db
      .prepare(
        `SELECT COALESCE(SUM(
           CASE WHEN kind IN ('payment', 'waiver') THEN amount_kobo
                WHEN kind = 'refund' THEN -amount_kobo
                ELSE 0 END
         ), 0) AS settled_kobo
         FROM ledger_entries WHERE enrolment_id = ?`,
      )
      .bind(enrolment.enrolment_id)
      .first();
    settledKobo = Number(row?.settled_kobo || 0);
  } catch {
    settledKobo = 0;
  }
  const totalKobo = Number(enrolment.total_fee_kobo || 0);
  if (totalKobo <= 0) return { key: "free", label: "Free course", balance: 0 };
  const balanceKobo = Math.max(0, totalKobo - settledKobo);
  if (balanceKobo === 0) return { key: "paid", label: "Paid in full", balance: 0 };
  const naira = Math.round(balanceKobo / 100).toLocaleString("en-NG");
  return { key: "due", label: `Balance due: ₦${naira}`, balance: Math.round(balanceKobo / 100) };
}

/**
 * Data for /portal/ My home: every active enrolment, progress, next open
 * lesson, fee status and the next live class across the learner's courses.
 */
export async function getLmsHome(db, account) {
  if (!account) return { courses: [], nextLiveClass: null };
  const { results } = await db
    .prepare(
      `SELECT e.enrolment_id, e.student_id, e.course_slug, e.course_title, e.status,
              e.total_fee_kobo, e.enrolled_at, e.group_id, g.name AS group_name,
              c.delivery, c.sequential, c.published, c.title AS lms_title
       FROM students s
       JOIN enrolments e ON e.student_id = s.student_id
       LEFT JOIN lms_courses c ON c.course_slug = e.course_slug
       LEFT JOIN lms_groups g ON g.id = e.group_id
       WHERE s.account_id = ? AND e.status IN ('active', 'completed')
       ORDER BY e.enrolled_at DESC, e.enrolment_id DESC`,
    )
    .bind(account.id)
    .all();

  const courses = [];
  const liveCandidates = [];
  const seen = new Set();
  let firstFee = null;

  for (const row of results || []) {
    if (seen.has(row.enrolment_id)) continue;
    seen.add(row.enrolment_id);
    const slug = row.course_slug;
    const title = config.courseCatalog?.[slug]?.title || row.lms_title || row.course_title || slug;
    const published = Number(row.published || 0) === 1;
    const fee = await getFeeStatus(db, row);
    if (!firstFee) firstFee = { course: title, ...fee };
    const entry = {
      slug,
      title,
      enrolment_id: row.enrolment_id,
      student_id: row.student_id,
      total_fee_kobo: Number(row.total_fee_kobo || 0),
      status: row.status || "active",
      delivery: row.delivery || "self_paced",
      delivery_label: deliveryLabel(row.delivery || "self_paced"),
      published,
      group_name: row.group_name || null,
      fee,
      course_url: published ? `/portal/courses/${slug}/` : null,
      continue_url: published ? `/portal/courses/${slug}/` : null,
      progress: { done: 0, total: 0, percent: 0 },
    };

    if (published) {
      const tree = await getCourseTree(db, slug);
      const doneSet = await getDoneSet(db, account.id, tree.lessons.map((lesson) => lesson.id));
      entry.progress = progressSummary(tree, doneSet);
      const states = lessonStates(tree, doneSet, row.sequential);
      const activityMap = await getActivityMap(db, account.id, tree.lessons.map((lesson) => lesson.id));
      const target = getResumeLesson(tree, states, activityMap);
      if (target) entry.continue_url = `/portal/courses/${slug}/lessons/${target.id}/`;
      const liveClasses = await getCourseLiveClasses(db, slug, {
        accountId: account.id,
        sequential: Boolean(row.sequential),
        groupId: row.group_id,
      });
      for (const liveClass of liveClasses) {
        if (liveClass.state === "live" || liveClass.state === "scheduled") {
          liveCandidates.push({ item: liveClass, course: title, slug });
        }
      }
    }
    courses.push(entry);
  }

  const now = Date.now();
  let nextLiveClass = null;
  const liveNow = liveCandidates.filter((item) => item.item.state === "live");
  const upcoming = liveCandidates
    .filter((item) => item.item.state === "scheduled")
    .filter((item) => {
      const date = parseSqlUtc(item.item.session_scheduled_at);
      return date && date.getTime() >= now - 30 * 60 * 1000;
    })
    .sort((a, b) => {
      const da = parseSqlUtc(a.item.session_scheduled_at)?.getTime() || 0;
      const dbTime = parseSqlUtc(b.item.session_scheduled_at)?.getTime() || 0;
      return da - dbTime;
    });
  const chosen = liveNow[0] || upcoming[0] || null;
  if (chosen) {
    const item = chosen.item;
    const lessonUrl = item.lesson_id
      ? `/portal/courses/${chosen.slug}/lessons/${item.lesson_id}/`
      : item.room_url;
    nextLiveClass = {
      title: item.title,
      course: chosen.course,
      course_slug: chosen.slug,
      course_url: `/portal/courses/${chosen.slug}/`,
      lesson_url: lessonUrl,
      room_url: item.room_url,
      session_id: item.session_id,
      source: item.source,
      state: item.state,
      when: item.when,
      whenIso: toIsoUtc(item.session_scheduled_at),
      endIso: toIsoUtc(item.session_scheduled_end_at),
      joinUrl: item.state === "live" ? item.room_url : null,
      calendarUrl: item.calendar_url,
    };
  }

  return { courses, nextLiveClass, fee: firstFee };
}

/**
 * May this account read an R2 object under lms/<course>/...? True only when a
 * published lesson in a course the account is enrolled in points at the key,
 * and that lesson is not locked by sequential mode.
 */
export async function canReadLmsKey(db, account, key) {
  if (!account || (account.status && account.status !== "active")) return false;
  if (typeof key !== "string" || !key.startsWith("lms/")) return false;
  let row = null;
  try {
    row = await db
      .prepare(
        `SELECT l.id, m.course_slug, c.sequential
         FROM lms_lessons l
         JOIN lms_modules m ON m.id = l.module_id
         JOIN lms_courses c ON c.course_slug = m.course_slug
         WHERE l.resource_url = ? AND l.kind IN ('file', 'video')
           AND l.published = 1 AND m.published = 1 AND c.published = 1
         LIMIT 1`,
      )
      .bind(key)
      .first();
  } catch {
    return false;
  }
  if (!row) return false;
  const enrolment = await getEnrolment(db, account.id, row.course_slug);
  if (!enrolment) return false;
  const tree = await getCourseTree(db, row.course_slug);
  const doneSet = await getDoneSet(db, account.id, tree.lessons.map((lesson) => lesson.id));
  const states = lessonStates(tree, doneSet, row.sequential);
  const state = states.get(Number(row.id));
  return Boolean(state && !state.locked);
}
