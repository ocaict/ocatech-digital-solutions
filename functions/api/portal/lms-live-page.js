// Learner pages for course live classes (Phase 3.5):
//   GET /portal/live/
//   GET /portal/courses/{slug}/live/{sessionId}/
// Worker-rendered, signed-in only, noindex.

import {
  getLiveSessionAccess,
  getLmsLiveList,
  resolveLmsAccount,
} from "../../lib/lms.js";
import {
  htmlResponse,
  redirectResponse,
  renderMessagePage,
} from "../../lib/lms-player.js";
import {
  liveCsp,
  livePermissionsPolicy,
  renderLiveListPage,
  renderRoomPage,
} from "../../lib/lms-live-html.js";

function signedOutRedirect(request) {
  const url = new URL(request.url);
  return redirectResponse(`/portal/login/?next=${encodeURIComponent(url.pathname + url.search)}`);
}

function messageFor(access, { forRoom = false, account = null } = {}) {
  if (access.reason === "disabled") {
    return htmlResponse(
      renderMessagePage({
        heading: "Account not active",
        text: "Your account is disabled. Please contact the centre for help.",
        account,
      }),
      403,
    );
  }
  if (access.reason === "not_enrolled") {
    return htmlResponse(
      renderMessagePage({
        heading: "Not enrolled",
        text: `You are not enrolled in ${access.title}. Enrol first, then come back to this course.`,
        courseTitle: access.title,
        courseSlug: access.slug,
        account,
      }),
      403,
    );
  }
  if (access.reason === "not_found") {
    return htmlResponse(
      renderMessagePage({
        heading: "Live class not found",
        text: "We could not find that live class in this course.",
        courseTitle: access.title || "",
        courseSlug: access.slug || "",
        account,
      }),
      404,
    );
  }
  if (access.reason === "unknown_course") {
    return htmlResponse(
      renderMessagePage({
        heading: "Course not found",
        text: "We could not find that course. Check the link or browse the courses page.",
        account,
      }),
      404,
    );
  }
  return htmlResponse(
    renderMessagePage({
      heading: forRoom ? "Class not open" : "Course not open yet",
      text: "This course is not published for learners yet. Please check back later.",
      courseTitle: access.title || "",
      courseSlug: access.slug || "",
      account,
    }),
    404,
  );
}

export async function onRequestGetList(context) {
  const { request, env } = context;
  if (!env?.DB) return htmlResponse("<h1>Service unavailable</h1>", 503);

  const account = await resolveLmsAccount(request, env);
  if (!account) return signedOutRedirect(request);
  if (account.status && account.status !== "active") {
    return htmlResponse(
      renderMessagePage({
        heading: "Account not active",
        text: "Your account is disabled. Please contact the centre for help.",
        account,
      }),
      403,
    );
  }

  const list = await getLmsLiveList(env.DB, account);
  return htmlResponse(renderLiveListPage({ ...list, account }));
}

export async function onRequestGetRoom(context) {
  const { request, env, params } = context;
  if (!env?.DB) return htmlResponse("<h1>Service unavailable</h1>", 503);

  const account = await resolveLmsAccount(request, env);
  if (!account) return signedOutRedirect(request);

  const slug = String(params?.slug || "").toLowerCase();
  const sessionId = Number(params?.sessionId || 0);
  const access = await getLiveSessionAccess(env.DB, account, slug, sessionId);

  if (!access.ok) {
    if (access.reason === "locked" && access.liveClass) {
      return htmlResponse(
        renderRoomPage({
          slug,
          courseTitle: access.title,
          liveClass: access.liveClass,
          env,
          account,
        }),
        200,
        {
          "Content-Security-Policy": liveCsp(env),
          "Permissions-Policy": livePermissionsPolicy(env),
        },
      );
    }
    return messageFor(access, { forRoom: true, account });
  }

  return htmlResponse(
    renderRoomPage({
      slug,
      courseTitle: access.title,
      liveClass: access.liveClass,
      env,
      account,
    }),
    200,
    {
      "Content-Security-Policy": liveCsp(env),
      "Permissions-Policy": livePermissionsPolicy(env),
    },
  );
}
