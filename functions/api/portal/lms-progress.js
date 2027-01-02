// POST /portal/courses/{slug}/lessons/{id}/progress — mark a lesson done or not done.
// Works as a plain HTML form (303 redirect) and as a fetch call (JSON reply).

import { isSameOrigin, jsonResponse } from "../../lib/auth.js";
import {
  getCourseTree,
  getDoneSet,
  getLmsAccess,
  getLessonDetail,
  lessonStates,
  nextStep,
  progressSummary,
  resolveLmsAccount,
} from "../../lib/lms.js";
import { getLearnerAssessments } from "../../lib/lms-quizzes.js";
import { htmlResponse, redirectResponse, renderMessagePage } from "../../lib/lms-player.js";

function wantsJson(request) {
  return (request.headers.get("Accept") || "").includes("application/json");
}

function errorReply(request, status, message, { slug = "", title = "" } = {}) {
  if (wantsJson(request)) return jsonResponse({ ok: false, message }, status);
  const html = renderMessagePage({ heading: "Could not save", text: message, courseTitle: title, courseSlug: slug });
  return htmlResponse(html, status);
}

async function readDone(request) {
  const raw = await request.text();
  if (raw.length > 4000) return null;
  const contentType = (request.headers.get("Content-Type") || "").toLowerCase();
  if (contentType.includes("application/json")) {
    try {
      const body = JSON.parse(raw || "{}");
      return body && Object.prototype.hasOwnProperty.call(body, "done") ? body.done : null;
    } catch {
      return null;
    }
  }
  const value = new URLSearchParams(raw).get("done");
  return value === null ? null : value;
}

export async function onRequestPost(context) {
  const { request, env, params } = context;
  if (!env?.DB) return errorReply(request, 503, "Storage unavailable.");

  if (!isSameOrigin(request)) {
    return jsonResponse({ ok: false, message: "Request blocked." }, 403);
  }

  const slug = String(params?.slug || "").toLowerCase();
  const lessonId = Number(params?.lessonId || 0);
  const account = await resolveLmsAccount(request, env);
  if (!account) {
    if (wantsJson(request)) return jsonResponse({ ok: false, message: "Unauthenticated" }, 401);
    return redirectResponse(`/portal/login/?next=${encodeURIComponent(`/portal/courses/${slug}/`)}`);
  }

  const access = await getLmsAccess(env.DB, account, slug);
  if (!access.ok) {
    if (access.reason === "disabled") return errorReply(request, 403, "Your account is disabled.");
    if (access.reason === "not_enrolled") {
      return errorReply(request, 403, "You are not enrolled in this course.", { slug, title: access.title });
    }
    return errorReply(request, 404, "This course is not available.");
  }

  const tree = await getCourseTree(env.DB, slug);
  const doneSet = await getDoneSet(env.DB, account.id, tree.lessons.map((lesson) => lesson.id));
  const states = lessonStates(tree, doneSet, access.course.sequential);

  const lesson = await getLessonDetail(env.DB, slug, lessonId);
  const state = states.get(lessonId);
  if (!lesson || !tree.lessons.some((item) => item.id === lessonId) || !state) {
    return errorReply(request, 404, "This lesson was not found.", { slug, title: access.title });
  }
  if (state.locked) {
    return errorReply(request, 403, "This lesson is locked. Finish the earlier lessons first.", {
      slug,
      title: access.title,
    });
  }

  const rawDone = await readDone(request);
  if (rawDone === null) return errorReply(request, 400, "Choose whether the lesson is done.", { slug, title: access.title });
  const done = rawDone === true || rawDone === 1 || rawDone === "1" || rawDone === "true" || rawDone === "on";

  if (done) {
    await env.DB.prepare("INSERT OR IGNORE INTO lms_progress (account_id, lesson_id) VALUES (?, ?)")
      .bind(account.id, lessonId)
      .run();
  } else {
    await env.DB.prepare("DELETE FROM lms_progress WHERE account_id = ? AND lesson_id = ?")
      .bind(account.id, lessonId)
      .run();
  }

  const nextDoneSet = await getDoneSet(env.DB, account.id, tree.lessons.map((item) => item.id));
  const progress = progressSummary(tree, nextDoneSet);
  const nextStates = lessonStates(tree, nextDoneSet, access.course.sequential);
  const quizzes = await getLearnerAssessments(env.DB, slug, account.id, {
    sequential: Boolean(access.course.sequential),
  });
  const base = `/portal/courses/${encodeURIComponent(slug)}`;
  const nextTarget = nextStep(tree, { lessonId }, nextStates, quizzes, { base });
  const courseUrl = `${base}/`;
  const lessonUrl = `${courseUrl}lessons/${lessonId}/`;
  const targetUrl = done && nextTarget ? nextTarget.url : lessonUrl;
  const formUrl = `${lessonUrl}?saved=${done ? "done" : "not_done"}`;

  if (wantsJson(request)) {
    return jsonResponse({
      ok: true,
      done,
      progress,
      next_url: targetUrl,
      next_title: done && nextTarget ? nextTarget.title : null,
    });
  }
  return redirectResponse(formUrl, 303);
}
