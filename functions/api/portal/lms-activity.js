// POST /portal/courses/{slug}/lessons/{id}/activity — save last viewed, time
// spent and video position for one lesson. JSON only. No names, contacts or
// answers are stored. Failures never block the lesson.

import { isSameOrigin, jsonResponse } from "../../lib/auth.js";
import {
  getCourseTree,
  getDoneSet,
  getLmsAccess,
  getLessonDetail,
  lessonStates,
  resolveLmsAccount,
} from "../../lib/lms.js";

const MAX_SECONDS = 300;

async function readActivity(request) {
  const raw = await request.text();
  if (raw.length > 2000) return null;
  const contentType = (request.headers.get("Content-Type") || "").toLowerCase();
  let body = null;
  try {
    if (contentType.includes("application/json")) {
      body = JSON.parse(raw || "{}");
    } else {
      const form = new URLSearchParams(raw);
      body = { seconds: form.get("seconds"), mediaPercent: form.get("mediaPercent") };
    }
  } catch {
    return null;
  }
  if (!body || typeof body !== "object") return null;
  const seconds = body.seconds === undefined || body.seconds === null || body.seconds === "" ? 0 : Number(body.seconds);
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > MAX_SECONDS) return null;
  let mediaPercent = 0;
  if (body.mediaPercent !== undefined && body.mediaPercent !== null && body.mediaPercent !== "") {
    mediaPercent = Number(body.mediaPercent);
    if (!Number.isInteger(mediaPercent) || mediaPercent < 0 || mediaPercent > 100) return null;
  }
  return { seconds, mediaPercent };
}

export async function onRequestPost(context) {
  const { request, env, params } = context;
  if (!env?.DB) return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);
  if (!isSameOrigin(request)) return jsonResponse({ ok: false, message: "Request blocked." }, 403);

  const slug = String(params?.slug || "").toLowerCase();
  const lessonId = Number(params?.lessonId || 0);
  const account = await resolveLmsAccount(request, env);
  if (!account) return jsonResponse({ ok: false, message: "Unauthenticated" }, 401);

  const access = await getLmsAccess(env.DB, account, slug);
  if (!access.ok) {
    if (access.reason === "disabled") return jsonResponse({ ok: false, message: "Your account is disabled." }, 403);
    if (access.reason === "not_enrolled") {
      return jsonResponse({ ok: false, message: "You are not enrolled in this course." }, 403);
    }
    return jsonResponse({ ok: false, message: "This course is not available." }, 404);
  }

  const tree = await getCourseTree(env.DB, slug);
  const doneSet = await getDoneSet(env.DB, account.id, tree.lessons.map((lesson) => lesson.id));
  const states = lessonStates(tree, doneSet, access.course.sequential);
  const lesson = await getLessonDetail(env.DB, slug, lessonId);
  const state = states.get(lessonId);
  if (!lesson || !tree.lessons.some((item) => item.id === lessonId) || !state) {
    return jsonResponse({ ok: false, message: "This lesson was not found." }, 404);
  }
  if (state.locked) return jsonResponse({ ok: false, message: "This lesson is locked." }, 403);

  const activity = await readActivity(request);
  if (!activity) return jsonResponse({ ok: false, message: "Check the activity values." }, 400);

  await env.DB.prepare(
    `INSERT INTO lms_activity (account_id, lesson_id, last_viewed_at, seconds_spent, media_percent)
     VALUES (?, ?, datetime('now'), ?, ?)
     ON CONFLICT(account_id, lesson_id) DO UPDATE SET
       last_viewed_at = datetime('now'),
       seconds_spent = seconds_spent + excluded.seconds_spent,
       media_percent = MAX(media_percent, excluded.media_percent)`,
  )
    .bind(account.id, lessonId, activity.seconds, activity.mediaPercent)
    .run();

  return jsonResponse({ ok: true });
}
