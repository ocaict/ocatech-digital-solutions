// Saves one course topic tick for a signed-in student.
// A ticked topic has one row; unticking removes that row.

import { config } from "../../generated/chat-facts.mjs";
import {
  COOKIE_NAME,
  jsonResponse,
  getCookie,
  getStudentFromSession,
  clean,
} from "./auth-helper.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);
  }

  const token = getCookie(request, COOKIE_NAME);
  if (!token) {
    return jsonResponse({ ok: false, message: "Unauthenticated" }, 401);
  }

  const student = await getStudentFromSession(env.DB, token);
  if (!student) {
    return jsonResponse({ ok: false, message: "Session expired or invalid" }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, message: "Invalid request." }, 400);
  }

  const enrolmentId = clean(body?.enrolment_id, 60);
  const topicIndex = Number(body?.topic_index);
  const completed = body?.completed === true;
  if (!enrolmentId || !Number.isInteger(topicIndex) || topicIndex < 0) {
    return jsonResponse({ ok: false, message: "Invalid topic." }, 400);
  }

  // The enrolment must belong to this student.
  let enrolment = null;
  try {
    enrolment = await env.DB.prepare(
      "SELECT enrolment_id, course_slug FROM enrolments WHERE enrolment_id = ? AND student_id = ?",
    ).bind(enrolmentId, student.student_id).first();
  } catch {
    return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);
  }
  if (!enrolment) {
    return jsonResponse({ ok: false, message: "Course not found." }, 404);
  }

  const meta = config.courseCatalog ? config.courseCatalog[enrolment.course_slug] : null;
  const outcomes = Array.isArray(meta?.outcomes) ? meta.outcomes : [];
  const modules = Array.isArray(meta?.modules) ? meta.modules : [];
  const moduleTopicCount = modules.reduce(
    (total, item) => total + (Array.isArray(item?.topics) ? item.topics.length : 0),
    0,
  );
  const topicCount = moduleTopicCount > 0 ? moduleTopicCount : outcomes.length;
  if (topicCount === 0 || topicIndex >= topicCount) {
    return jsonResponse({ ok: false, message: "Invalid topic." }, 400);
  }

  try {
    if (completed) {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO topic_progress (student_id, enrolment_id, topic_index)
         VALUES (?, ?, ?)`,
      ).bind(student.student_id, enrolmentId, topicIndex).run();
    } else {
      await env.DB.prepare(
        `DELETE FROM topic_progress
         WHERE student_id = ? AND enrolment_id = ? AND topic_index = ?`,
      ).bind(student.student_id, enrolmentId, topicIndex).run();
    }
  } catch (error) {
    console.error("Topic progress save error:", error);
    return jsonResponse({ ok: false, message: "Could not save progress. Please try again." }, 500);
  }

  return jsonResponse({ ok: true });
}
