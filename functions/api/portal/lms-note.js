// POST /portal/courses/{slug}/lessons/{id}/note — save or clear a private
// note for one lesson. Works as a plain HTML form (303 redirect) and as a
// fetch call (JSON reply). Only the signed-in learner can read the note.

import { isSameOrigin, jsonResponse } from "../../lib/auth.js";
import {
  getCourseTree,
  getDoneSet,
  getLmsAccess,
  getLessonDetail,
  lessonStates,
  resolveLmsAccount,
} from "../../lib/lms.js";
import { htmlResponse, redirectResponse, renderMessagePage } from "../../lib/lms-player.js";

const MAX_NOTE = 2000;

function wantsJson(request) {
  return (request.headers.get("Accept") || "").includes("application/json");
}

function errorReply(request, status, message, { slug = "", title = "" } = {}) {
  if (wantsJson(request)) return jsonResponse({ ok: false, message }, status);
  const html = renderMessagePage({ heading: "Could not save", text: message, courseTitle: title, courseSlug: slug });
  return htmlResponse(html, status);
}

async function readNote(request) {
  const raw = await request.text();
  if (raw.length > 12000) return null;
  const contentType = (request.headers.get("Content-Type") || "").toLowerCase();
  if (contentType.includes("application/json")) {
    try {
      const body = JSON.parse(raw || "{}");
      if (!body || typeof body !== "object" || typeof body.note !== "string") return null;
      return body.note;
    } catch {
      return null;
    }
  }
  const value = new URLSearchParams(raw).get("note");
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

  const rawNote = await readNote(request);
  if (rawNote === null) return errorReply(request, 400, "Write a note first.", { slug, title: access.title });
  // Keep line breaks, drop leading and trailing spaces.
  const note = rawNote.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim();
  if (note.length > MAX_NOTE) {
    return errorReply(request, 400, `Keep the note under ${MAX_NOTE} characters.`, { slug, title: access.title });
  }

  if (!note) {
    await env.DB.prepare("DELETE FROM lms_notes WHERE account_id = ? AND lesson_id = ?")
      .bind(account.id, lessonId)
      .run();
  } else {
    await env.DB.prepare(
      `INSERT INTO lms_notes (account_id, lesson_id, note, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(account_id, lesson_id) DO UPDATE SET
         note = excluded.note,
         updated_at = datetime('now')`,
    )
      .bind(account.id, lessonId, note)
      .run();
  }

  if (wantsJson(request)) return jsonResponse({ ok: true, note, cleared: !note });
  const lessonUrl = `/portal/courses/${encodeURIComponent(slug)}/lessons/${lessonId}/`;
  return redirectResponse(`${lessonUrl}?saved=${note ? "note" : "note_cleared"}`, 303);
}
