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
  return db
    .prepare(
      "SELECT course_slug, delivery, sequential, certificate_rule, published FROM lms_courses WHERE course_slug = ?",
    )
    .bind(slug)
    .first();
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
  if (!course || Number(course.published) !== 1 || !(await hasPublishedContent(db, safeSlug))) {
    return {
      ok: false,
      status: 404,
      reason: "unpublished",
      slug: safeSlug,
      title: catalogue?.title || enrolment.course_title || safeSlug,
    };
  }
  return {
    ok: true,
    enrolment,
    course,
    title: catalogue?.title || enrolment.course_title || safeSlug,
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
  const { results: moduleRows } = await db
    .prepare(
      `SELECT id, title, position FROM lms_modules
       WHERE course_slug = ? AND published = 1
       ORDER BY position ASC, id ASC`,
    )
    .bind(slug)
    .all();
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
      `SELECT l.id, l.module_id, l.title, l.kind, l.body, l.resource_url, l.session_id,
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
  const marks = lessonIds.map(() => "?").join(", ");
  const { results } = await db
    .prepare(`SELECT lesson_id FROM lms_progress WHERE account_id = ? AND lesson_id IN (${marks})`)
    .bind(accountId, ...lessonIds)
    .all();
  return new Set((results || []).map((row) => Number(row.lesson_id)));
}

export function progressSummary(tree, doneSet) {
  const total = tree.lessons.length;
  const done = tree.lessons.filter((lesson) => isLessonComplete(lesson, doneSet)).length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

/**
 * Lock state per lesson. When the course is sequential, a lesson opens only
 * after every earlier published lesson is complete.
 */
export function lessonStates(tree, doneSet, sequential) {
  const states = new Map();
  let blocked = false;
  for (const lesson of tree.lessons) {
    const complete = isLessonComplete(lesson, doneSet);
    const locked = Boolean(sequential) && blocked;
    states.set(lesson.id, { locked, complete });
    if (!complete) blocked = true;
  }
  return states;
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

export function sessionView(session) {
  const state = sessionState(session);
  const whenDate = session?.scheduled_at ? parseSqlUtc(session.scheduled_at) : null;
  return {
    state,
    when: whenDate ? formatWebinarWhen(whenDate) : "",
    whenIso: toIsoUtc(session?.scheduled_at),
    endIso: toIsoUtc(session?.scheduled_end_at),
    joinUrl: state === "live" ? "/webinar/join/" : null,
    calendarUrl:
      state === "scheduled" && session?.id
        ? `/api/webinar/calendar.ics?id=${Number(session.id)}`
        : null,
  };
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
  if (totalKobo <= 0) return { key: "paid", label: "No fee on record", balance: 0 };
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
              c.delivery, c.sequential, c.published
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
    const title = config.courseCatalog?.[slug]?.title || row.course_title || slug;
    const published = Number(row.published || 0) === 1;
    const fee = await getFeeStatus(db, row);
    if (!firstFee) firstFee = { course: title, ...fee };
    const entry = {
      slug,
      title,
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
      const target = continueTarget(tree, states);
      if (target) entry.continue_url = `/portal/courses/${slug}/lessons/${target.id}/`;
      for (const lesson of tree.lessons) {
        if (lesson.kind !== "live" || !lesson.session_id) continue;
        if (lesson.live_state === "live" || lesson.live_state === "scheduled") {
          liveCandidates.push({ lesson, course: title, slug });
        }
      }
    }
    courses.push(entry);
  }

  const now = Date.now();
  let nextLiveClass = null;
  const liveNow = liveCandidates.filter((item) => item.lesson.live_state === "live");
  const upcoming = liveCandidates
    .filter((item) => item.lesson.live_state === "scheduled")
    .filter((item) => {
      const date = parseSqlUtc(item.lesson.session_scheduled_at);
      return date && date.getTime() >= now - 30 * 60 * 1000;
    })
    .sort((a, b) => {
      const da = parseSqlUtc(a.lesson.session_scheduled_at)?.getTime() || 0;
      const dbTime = parseSqlUtc(b.lesson.session_scheduled_at)?.getTime() || 0;
      return da - dbTime;
    });
  const chosen = liveNow[0] || upcoming[0] || null;
  if (chosen) {
    const view = sessionView({
      id: chosen.lesson.session_id,
      status: chosen.lesson.live_state === "live" ? "live" : "scheduled",
      scheduled_at: chosen.lesson.session_scheduled_at,
      scheduled_end_at: chosen.lesson.session_scheduled_end_at,
    });
    nextLiveClass = {
      title: chosen.lesson.title,
      course: chosen.course,
      course_url: `/portal/courses/${chosen.slug}/`,
      lesson_url: `/portal/courses/${chosen.slug}/lessons/${chosen.lesson.id}/`,
      ...view,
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
