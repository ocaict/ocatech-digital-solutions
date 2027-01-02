// GET /staff/live/{sessionId}/ — staff host room for a course live class.
// Only the owner or an instructor can open it. The page loads the Jitsi room
// and calls the staff host-class action to start and moderate the class.

import { verifyAdminSession } from "../../lib/auth.js";
import { canBuildCourses, getLiveSessionContext } from "../../lib/lms-staff.js";
import { getWebinarSessionById } from "../../lib/webinar.js";
import { formatWhen } from "../../lib/lms.js";
import {
  htmlResponse,
  redirectResponse,
  renderMessagePage,
} from "../../lib/lms-player.js";
import { liveCsp, livePermissionsPolicy, renderStaffRoomPage } from "../../lib/lms-live-html.js";

export async function onRequestGet(context) {
  const { request, env, params } = context;
  if (!env?.DB) return htmlResponse("<h1>Service unavailable</h1>", 503);

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    const url = new URL(request.url);
    return redirectResponse(`/portal/login/?next=${encodeURIComponent(url.pathname + url.search)}`);
  }
  if (!canBuildCourses(session)) {
    return htmlResponse(
      renderMessagePage({
        heading: "Staff only",
        text: "Only the owner or an instructor can start and host a live class.",
      }),
      403,
    );
  }

  const sessionId = Number(params?.sessionId || 0);
  const row = Number.isSafeInteger(sessionId) && sessionId > 0
    ? await getWebinarSessionById(env.DB, sessionId).catch(() => null)
    : null;
  if (!row) {
    return htmlResponse(
      renderMessagePage({
        heading: "Live class not found",
        text: "We could not find that live class.",
      }),
      404,
    );
  }

  const lessonContext = await getLiveSessionContext(env.DB, sessionId).catch(() => null);
  const state = row.cancelled_at
    ? "cancelled"
    : row.status === "ended"
      ? "ended"
      : row.status === "live"
        ? "live"
        : "scheduled";

  return htmlResponse(
    renderStaffRoomPage({
      sessionId,
      title: row.title || "Live class",
      courseSlug: lessonContext?.courseSlug || "",
      courseTitle: lessonContext?.courseTitle || "",
      when: formatWhen(row.scheduled_at),
      state,
      env,
    }),
    200,
    {
      "Content-Security-Policy": liveCsp(env),
      "Permissions-Policy": livePermissionsPolicy(env, { allowDisplayCapture: true }),
    },
  );
}
