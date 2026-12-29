// POST /portal/courses/{slug}/project — submit or resubmit the final project.
// Plain form POST, works without JavaScript. Redirects back to the Final project tab.

import { isSameOrigin } from "../../lib/auth.js";
import { clean } from "../../lib/auth.js";
import { getLmsAccess, resolveLmsAccount } from "../../lib/lms.js";
import { redirectResponse } from "../../lib/lms-player.js";

export async function onRequestPost(context) {
  const { request, env, params } = context;
  if (!env?.DB) return new Response("Storage unavailable", { status: 503 });
  if (!isSameOrigin(request)) return new Response("Request blocked", { status: 403 });

  const slug = String(params?.slug || "").toLowerCase();
  const back = `/portal/courses/${encodeURIComponent(slug)}/?tab=project`;
  const account = await resolveLmsAccount(request, env);
  if (!account) return redirectResponse(`/portal/login/?next=${encodeURIComponent(back)}`);

  const access = await getLmsAccess(env.DB, account, slug);
  if (!access.ok) return redirectResponse(`/portal/courses/${encodeURIComponent(slug)}/`);
  if (access.enrolment.status !== "active") return redirectResponse(`${back}&error=project_closed`, 303);

  let form;
  try {
    form = await request.formData();
  } catch {
    return redirectResponse(`${back}&error=project_missing`, 303);
  }

  const enrolmentId = clean(form.get("enrolment_id"), 80);
  if (enrolmentId && enrolmentId !== access.enrolment.enrolment_id) {
    return redirectResponse(`${back}&error=project_missing`, 303);
  }
  const title = clean(form.get("project_title"), 120);
  const link = clean(form.get("project_link"), 400);
  const storedUrl = clean(form.get("project_url"), 400);
  const notes = clean(form.get("notes"), 500);
  const url = link || storedUrl || "";
  const validUrl = /^https?:\/\/[^\s]+$/i.test(url) || url.startsWith("/api/portal/files/");

  if (title.length < 3 || !validUrl) {
    return redirectResponse(`${back}&error=project_missing`, 303);
  }

  try {
    await env.DB.prepare(
      `INSERT INTO project_submissions (student_id, enrolment_id, project_title, project_url, notes, status, submitted_at)
       VALUES (?, ?, ?, ?, ?, 'pending', datetime('now'))
       ON CONFLICT(enrolment_id) DO UPDATE SET
         project_title = excluded.project_title,
         project_url = excluded.project_url,
         notes = excluded.notes,
         status = 'pending',
         submitted_at = datetime('now')`,
    )
      .bind(access.enrolment.student_id, access.enrolment.enrolment_id, title, url, notes || null)
      .run();
  } catch (error) {
    console.error("LMS project submit failed:", error);
    return redirectResponse(`${back}&error=project_missing`, 303);
  }
  return redirectResponse(`${back}&saved=project_saved`, 303);
}
