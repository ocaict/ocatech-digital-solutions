import { onRequestPost as applyPost } from "./api/apply.js";
import { onRequestPost as chatPost } from "./api/chat.js";
import { onRequestPost as trackPost } from "./api/track.js";
import { onRequestPost as verifyPost } from "./api/verify.js";
import { onRequestPost as pretestPost } from "./api/pretest.js";
import { onRequestPost as payInitPost } from "./api/pay/init.js";
import { onRequestGet as payVerifyGet } from "./api/pay/verify.js";
import { onRequestPost as payWebhookPost } from "./api/pay/webhook.js";
import { onRequestGet as payReceiptGet } from "./api/pay/receipt.js";
import { onRequestPost as seminarRegisterPost } from "./api/seminar/register.js";
import { onRequestPost as tutorialRegisterPost } from "./api/tutorial/register.js";
import { onRequestGet as verifyEmailGet } from "./api/verify-email.js";
import { onRequestPost as resendPost } from "./api/resend.js";
import { onRequestGet as webinarStatusGet } from "./api/webinar/status.js";
import { onRequestPost as webinarRegisterPost } from "./api/webinar/register.js";
import { onRequestPost as webinarVerifyCodePost } from "./api/webinar/verify-code.js";
import { onRequestPost as webinarBookPost } from "./api/webinar/book.js";
import { onRequestPost as webinarWaitlistPost } from "./api/webinar/waitlist.js";
import { onRequestPost as classCancelPost } from "./api/instructor/class/cancel.js";
import { onRequestPost as webinarLogoutPost } from "./api/webinar/logout.js";
import { onRequestPost as webinarJoinPost } from "./api/webinar/join.js";
import { onRequestPost as webinarRevokePost } from "./api/webinar/revoke.js";
import { onRequestPost as webinarPayInitPost } from "./api/webinar/pay/init.js";
import { onRequestPost as webinarPayClaimPost } from "./api/webinar/pay/claim.js";
import { onRequestPost as webinarPayWebhookPost } from "./api/webinar/pay/webhook.js";
import { onRequestGet as webinarPayVerifyGet } from "./api/webinar/pay/verify.js";
import { onRequestGet as webinarCalendarGet } from "./api/webinar/calendar.ics.js";
import { onRequestGet as webinarConfirmGet } from "./api/webinar/confirm.js";
import { onRequestGet as webinarUnsubscribeGet, onRequestPost as webinarUnsubscribePost } from "./api/webinar/unsubscribe.js";
import { onRequestPost as jaasTokenPost } from "./api/jaas/token.js";
import { onRequestGet as classStatusGet } from "./api/instructor/class/status.js";
import { onRequestPost as classStartPost } from "./api/instructor/class/start.js";
import { onRequestPost as classEndPost } from "./api/instructor/class/end.js";
import { onRequestPost as classSchedulePost } from "./api/instructor/class/schedule.js";
import { onRequestPost as classPublicSessionPost } from "./api/instructor/class/public-session.js";
import { onRequestPost as classPaymentSettingsPost } from "./api/instructor/class/payment-settings.js";
import { onRequestPost as classRemindPost } from "./api/instructor/class/remind.js";
import { onRequestGet as classAttendanceGet } from "./api/instructor/class/attendance.js";
import { onRequestGet as classPastSessionsGet } from "./api/instructor/class/past-sessions.js";
import { onRequestPost as classRegistrantPost } from "./api/instructor/class/registrant.js";
import { onRequestPost as classMarkPaidPost } from "./api/instructor/class/mark-paid.js";
import { onRequestPost as classMarkPaidBulkPost } from "./api/instructor/class/mark-paid-bulk.js";
import { onRequestPost as classRefundPost } from "./api/instructor/class/refund.js";
import { onRequestGet as classExportGet } from "./api/instructor/class/export.js";
import { onRequestPost as authLoginPost } from "./api/auth/login.js";
import { onRequestPost as authForgotPost } from "./api/auth/forgot.js";
import { onRequestPost as authResetPost } from "./api/auth/reset.js";
import { onRequestPost as authRegisterPost } from "./api/auth/register.js";
import { onRequestPost as authVerifyAccountPost } from "./api/auth/verify-account.js";
import { onRequestPost as authResendVerificationPost } from "./api/auth/resend-verification.js";
import { onRequestPost as authSendCompletionCodePost } from "./api/auth/send-completion-code.js";
import { onRequestPost as authCheckEmailPost } from "./api/auth/check-email.js";
import { onRequestPost as authCompleteRegistrationPost } from "./api/auth/complete-registration.js";
import { onRequestPost as portalLogoutPost } from "./api/portal/logout.js";
import { onRequestGet as portalMeGet } from "./api/portal/me.js";
import { onRequestGet as portalSessionGet } from "./api/portal/session.js";
import { onRequestPost as portalChangePasswordPost } from "./api/portal/change-password.js";
import { onRequestPost as portalPayBalancePost } from "./api/portal/pay-balance.js";
import { onRequestPost as portalSubmitProjectPost } from "./api/portal/submit-project.js";
import { onRequestPost as portalTopicProgressPost } from "./api/portal/topic-progress.js";
import { onRequestGet as portalAdminGet, onRequestPost as portalAdminPost } from "./api/portal/admin.js";
import { onRequestPost as staffInvitePost } from "./api/staff/invite.js";
import { onRequestGet as staffAcceptGet, onRequestPost as staffAcceptPost } from "./api/staff/accept.js";
import { onRequestGet as staffLmsGet, onRequestPost as staffLmsPost, onRequestExport as staffLmsExport } from "./api/staff/lms.js";
import { onRequestGet as staffLmsPreviewGet, onRequestQuizGet as staffLmsQuizPreviewGet } from "./api/staff/lms-preview.js";
import { onRequestGet as staffLmsLivePageGet } from "./api/staff/lms-live-page.js";
import { onRequestPost as portalUploadPost } from "./api/portal/upload.js";
import { onRequestGet as portalFilesGet } from "./api/portal/files.js";
import { onRequestGet as portalLmsHomeGet } from "./api/portal/lms-home.js";
import { onRequestGet as portalLmsPageGet, onRequestPostPay as portalLmsPayPost } from "./api/portal/lms-page.js";
import { onRequestPost as portalLmsProgressPost } from "./api/portal/lms-progress.js";
import { onRequestPost as portalLmsActivityPost } from "./api/portal/lms-activity.js";
import { onRequestPost as portalLmsNotePost } from "./api/portal/lms-note.js";
import { onRequestGet as portalLmsLiveGet, onRequestPost as portalLmsJoinPost } from "./api/portal/lms-live.js";
import { onRequestGetList as portalLmsLiveListGet, onRequestGetRoom as portalLmsRoomGet } from "./api/portal/lms-live-page.js";
import { resolveLmsAccount } from "./lib/lms.js";
import { isSameOrigin, verifyAdminSession } from "./lib/auth.js";
import { PORTAL_CSP } from "./lib/lms-player.js";
import {
  onRequestGet as accountPageGet,
  onRequestPostLogout as accountLogoutPost,
  onRequestPostProfile as accountProfilePost,
} from "./api/portal/account-page.js";
import { onRequestGet as certificatePrintGet } from "./api/portal/certificate-print.js";
import { onRequestPost as lmsProjectPost } from "./api/portal/lms-project.js";
import { onRequestGet as portalLmsQuizGet, onRequestPost as portalLmsQuizPost } from "./api/portal/lms-quiz.js";
import { renderCoursePage } from "./lib/course-page.js";
import { listVisibleCourses, getVisibleCourse, filterCatalogueHtml, patchCatalogueJsonLd, patchApplyCoursesHtml, patchHomeCoursesHtml, patchPretestCoursesHtml } from "./lib/public-courses.js";
import catalogueTemplate from "./generated/catalogue.mjs";
import applyTemplate from "./generated/apply.mjs";
import homeTemplate from "./generated/home.mjs";
import pretestTemplate from "./generated/pretest.mjs";
import { siteUrl as sitemapSiteUrl, staticPaths as sitemapStaticPaths } from "./generated/sitemap.mjs";
import { config as publicConfig } from "./generated/chat-facts.mjs";
import { onRequestGet as enrolGet, onRequestPost as enrolPost } from "./api/portal/enrol.js";
import { sendDailyPaymentDigest } from "./lib/payments.js";
import { autoEndStaleSessions } from "./lib/webinar.js";
/* Auto-reminders, nudge and summary emails disabled per owner request */

// Retired pages go straight to their current home in one hop. The same rules
// exist in _redirects for static asset serving; handling them here avoids a
// trailing-slash redirect in front of them when the Worker runs first.
const RETIRED_REDIRECTS = {
  "/fees": "/courses/",
  "/prospectus": "/courses/",
  "/quote": "/services/#quote",
  "/portal/activate": "/portal/reset/",
};

// Removed pages must return 404 directly, not a trailing-slash redirect.
const REMOVED_PREFIXES = [
  "/learning-paths",
  "/paths",
  "/student-portal",
  "/privacy-policy",
  "/portal/admin",
  "/instructor/",
  "/online-classroom",
  "/webinar",
  "/meet",
];

const SECURITY_HEADERS = {
  "Content-Security-Policy": "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "accelerometer=(), camera=(), geolocation=(), microphone=(), payment=(), usb=()",
};

function secure(response, extraHeaders = {}) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries({ ...SECURITY_HEADERS, ...extraHeaders })) {
    if (!headers.has(name)) headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function json(body, status = 200, extraHeaders = {}) {
  return secure(new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders },
  }));
}

async function postOnly(request, env, ctx, handler) {
  if (request.method !== "POST") {
    return json({ ok: false, message: "Use POST for this request." }, 405, { Allow: "POST" });
  }
  // CSRF: browsers send Origin / Sec-Fetch-Site; cross-site POSTs are refused.
  if (!isSameOrigin(request)) {
    return json({ ok: false, message: "Request blocked." }, 403);
  }
  return secure(await handler({ request, env, ctx, params: {} }));
}

export default {
  async fetch(request, env, ctx) {
    const originalPathname = new URL(request.url).pathname;
    const pathname = originalPathname.replace(/\/+$/, "") || "/";

    if (pathname === "/api/apply") return postOnly(request, env, ctx, applyPost);
    if (pathname === "/api/chat") return postOnly(request, env, ctx, chatPost);
    if (pathname === "/api/track") return postOnly(request, env, ctx, trackPost);
    if (pathname === "/api/verify") return postOnly(request, env, ctx, verifyPost);
    if (pathname === "/api/pretest") return postOnly(request, env, ctx, pretestPost);
    if (pathname === "/api/pay/init") return postOnly(request, env, ctx, payInitPost);
    if (pathname === "/api/pay/webhook") {
      // Authenticated by HMAC signature, not by origin, so it bypasses postOnly.
      if (request.method !== "POST") return json({ ok: false }, 405, { Allow: "POST" });
      return secure(await payWebhookPost({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/pay/verify") {
      return secure(await payVerifyGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/pay/receipt") {
      return secure(await payReceiptGet({ request, env, ctx, params: {} }));
    }

    // Seminar / tutorial email verification
    if (pathname === "/api/seminar/register") return postOnly(request, env, ctx, seminarRegisterPost);
    if (pathname === "/api/tutorial/register") return postOnly(request, env, ctx, tutorialRegisterPost);
    if (pathname === "/api/verify-email") {
      if (request.method !== "GET") return json({ ok: false, message: "Use GET for this request." }, 405);
      return secure(await verifyEmailGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/resend") return postOnly(request, env, ctx, resendPost);
    if (pathname === "/api/jaas/token") return postOnly(request, env, ctx, jaasTokenPost);

    // Public webinar: announcement status, email registration, emailed join link
    if (pathname === "/api/webinar/status") {
      if (request.method !== "GET") return json({ ok: false, message: "Use GET for this request." }, 405);
      return secure(await webinarStatusGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/webinar/register") return postOnly(request, env, ctx, webinarRegisterPost);
    if (pathname === "/api/webinar/verify-code") return postOnly(request, env, ctx, webinarVerifyCodePost);
    if (pathname === "/api/webinar/book") return postOnly(request, env, ctx, webinarBookPost);
    if (pathname === "/api/webinar/waitlist") return postOnly(request, env, ctx, webinarWaitlistPost);
    if (pathname === "/api/webinar/logout") return postOnly(request, env, ctx, webinarLogoutPost);
    if (pathname === "/api/webinar/join") return postOnly(request, env, ctx, webinarJoinPost);
    if (pathname === "/api/webinar/revoke") return postOnly(request, env, ctx, webinarRevokePost);
    if (pathname === "/api/webinar/pay/init") return postOnly(request, env, ctx, webinarPayInitPost);
    if (pathname === "/api/webinar/pay/claim") return postOnly(request, env, ctx, webinarPayClaimPost);
    if (pathname === "/api/webinar/pay/webhook") return secure(await webinarPayWebhookPost({ request, env, ctx, params: {} }));
    if (pathname === "/api/webinar/pay/verify") return secure(await webinarPayVerifyGet({ request, env, ctx, params: {} }));
    if (pathname === "/api/webinar/calendar.ics") {
      if (request.method !== "GET") return json({ ok: false, message: "Use GET for this request." }, 405);
      return secure(await webinarCalendarGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/webinar/confirm") {
      if (request.method !== "GET") return json({ ok: false, message: "Use GET for this request." }, 405);
      return secure(await webinarConfirmGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/webinar/unsubscribe") {
      // Signed email links are the credential; mail clients may POST one-click
      // without an Origin header, so this route skips the same-origin guard.
      if (request.method === "POST") return secure(await webinarUnsubscribePost({ request, env, ctx, params: {} }));
      if (request.method === "GET") return secure(await webinarUnsubscribeGet({ request, env, ctx, params: {} }));
      return json({ ok: false, message: "Use GET or POST for this request." }, 405, { Allow: "GET, POST" });
    }
    if (pathname === "/api/instructor/class/status") {
      if (request.method !== "GET") return json({ ok: false, message: "Use GET for this request." }, 405);
      return secure(await classStatusGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/instructor/class/start") return postOnly(request, env, ctx, classStartPost);
    if (pathname === "/api/instructor/class/end") return postOnly(request, env, ctx, classEndPost);
    if (pathname === "/api/instructor/class/cancel") return postOnly(request, env, ctx, classCancelPost);
    if (pathname === "/api/instructor/class/schedule") return postOnly(request, env, ctx, classSchedulePost);
    if (pathname === "/api/instructor/class/public-session") return postOnly(request, env, ctx, classPublicSessionPost);
    if (pathname === "/api/instructor/class/payment-settings") return postOnly(request, env, ctx, classPaymentSettingsPost);
    if (pathname === "/api/instructor/class/remind") return postOnly(request, env, ctx, classRemindPost);
    if (pathname === "/api/instructor/class/registrant") return postOnly(request, env, ctx, classRegistrantPost);
    if (pathname === "/api/instructor/class/mark-paid") return postOnly(request, env, ctx, classMarkPaidPost);
    if (pathname === "/api/instructor/class/mark-paid-bulk") return postOnly(request, env, ctx, classMarkPaidBulkPost);
    if (pathname === "/api/instructor/class/refund") return postOnly(request, env, ctx, classRefundPost);
    if (pathname === "/api/instructor/class/attendance") {
      if (request.method !== "GET") return json({ ok: false, message: "Use GET for this request." }, 405);
      return secure(await classAttendanceGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/instructor/class/export") {
      if (request.method !== "GET") return json({ ok: false, message: "Use GET for this request." }, 405);
      return secure(await classExportGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/instructor/class/past-sessions") {
      if (request.method !== "GET") return json({ ok: false, message: "Use GET for this request." }, 405);
      return secure(await classPastSessionsGet({ request, env, ctx, params: {} }));
    }

    // Student auth
    if (pathname === "/api/auth/login") return postOnly(request, env, ctx, authLoginPost);
    if (pathname === "/api/auth/forgot") return postOnly(request, env, ctx, authForgotPost);
    if (pathname === "/api/auth/reset") return postOnly(request, env, ctx, authResetPost);
    if (pathname === "/api/auth/register") return postOnly(request, env, ctx, authRegisterPost);
    if (pathname === "/api/auth/verify-account") return postOnly(request, env, ctx, authVerifyAccountPost);
    if (pathname === "/api/auth/resend-verification") return postOnly(request, env, ctx, authResendVerificationPost);
    if (pathname === "/api/auth/send-completion-code") return postOnly(request, env, ctx, authSendCompletionCodePost);
    if (pathname === "/api/auth/check-email") return postOnly(request, env, ctx, authCheckEmailPost);
    if (pathname === "/api/auth/complete-registration") return postOnly(request, env, ctx, authCompleteRegistrationPost);

    // Staff invites (owner invites by email; invited staff set a password)
    if (pathname === "/api/staff/invite") return postOnly(request, env, ctx, staffInvitePost);
    if (pathname === "/api/staff/lms") {
      if (request.method === "POST") return postOnly(request, env, ctx, staffLmsPost);
      if (request.method !== "GET") return json({ ok: false, message: "Use GET or POST for this request." }, 405, { Allow: "GET, POST" });
      return secure(await staffLmsGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/staff/lms/export") {
      if (request.method !== "GET") return json({ ok: false, message: "Use GET for this request." }, 405, { Allow: "GET" });
      return secure(await staffLmsExport({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/staff/accept") {
      if (request.method === "POST") return postOnly(request, env, ctx, staffAcceptPost);
      if (request.method !== "GET") return json({ ok: false, message: "Use GET or POST for this request." }, 405, { Allow: "GET, POST" });
      return secure(await staffAcceptGet({ request, env, ctx, params: {} }));
    }

    // Portal routes
    if (pathname === "/api/portal/logout") return postOnly(request, env, ctx, portalLogoutPost);
    if (pathname === "/api/portal/me") {
      return secure(await portalMeGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/portal/session") {
      return secure(await portalSessionGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/portal/change-password") return postOnly(request, env, ctx, portalChangePasswordPost);
    if (pathname === "/api/portal/pay-balance") return postOnly(request, env, ctx, portalPayBalancePost);
    if (pathname === "/api/portal/submit-project") return postOnly(request, env, ctx, portalSubmitProjectPost);
    if (pathname === "/api/portal/topic-progress") return postOnly(request, env, ctx, portalTopicProgressPost);
    if (pathname === "/api/portal/upload") return postOnly(request, env, ctx, portalUploadPost);
    if (pathname.startsWith("/api/portal/files/")) {
      return secure(await portalFilesGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/portal/admin") {
      if (request.method === "POST") return secure(await portalAdminPost({ request, env, ctx, params: {} }));
      return secure(await portalAdminGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/portal/lms/home") {
      if (request.method !== "GET") return json({ ok: false, message: "Use GET for this request." }, 405, { Allow: "GET" });
      return secure(await portalLmsHomeGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/portal/lms/live") {
      if (request.method !== "GET") return json({ ok: false, message: "Use GET for this request." }, 405, { Allow: "GET" });
      return secure(await portalLmsLiveGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/portal/lms/join") return postOnly(request, env, ctx, portalLmsJoinPost);

    // Learner quiz and exam pages and forms (Phase 3.7).
    const lmsQuizMatch = pathname.match(/^\/portal\/courses\/([a-z0-9-]+)\/quizzes\/(\d+)(?:\/attempt\/(\d+))?$/);
    if (lmsQuizMatch) {
      const quizParams = { slug: lmsQuizMatch[1], id: lmsQuizMatch[2], attemptId: lmsQuizMatch[3] };
      if (request.method === "POST") {
        return secure(await portalLmsQuizPost({ request, env, ctx, params: quizParams }));
      }
      if (request.method === "GET" || request.method === "HEAD") {
        const account = await resolveLmsAccount(request, env);
        if (!account) {
          const search = new URL(request.url).search;
          return secure(new Response(null, {
            status: 302,
            headers: {
              Location: new URL(`/portal/login/?next=${encodeURIComponent(originalPathname + search)}`, request.url).toString(),
              "Cache-Control": "no-store",
            },
          }));
        }
        return secure(await portalLmsQuizGet({ request, env, ctx, params: quizParams }));
      }
      return secure(new Response(null, { status: 405, headers: { Allow: "GET, POST" } }));
    }

    // Learner final project form (moved from the old dashboard).
    const lmsProjectMatch = pathname.match(/^\/portal\/courses\/([a-z0-9-]+)\/project$/);
    if (lmsProjectMatch) {
      if (request.method !== "POST") {
        return secure(new Response(null, { status: 405, headers: { Allow: "POST" } }));
      }
      return secure(await lmsProjectPost({
        request, env, ctx,
        params: { slug: lmsProjectMatch[1] },
      }));
    }

    // Learner LMS pages and the mark-done form (Phase 3.3).
    const lmsProgressMatch = pathname.match(/^\/portal\/courses\/([a-z0-9-]+)\/lessons\/(\d+)\/progress$/);
    if (lmsProgressMatch) {
      if (request.method !== "POST") {
        return secure(new Response(null, { status: 405, headers: { Allow: "POST" } }));
      }
      return secure(await portalLmsProgressPost({
        request, env, ctx,
        params: { slug: lmsProgressMatch[1], lessonId: lmsProgressMatch[2] },
      }));
    }

    // Private lesson note form from the course player (Phase 6).
    const lmsNoteMatch = pathname.match(/^\/portal\/courses\/([a-z0-9-]+)\/lessons\/(\d+)\/note$/);
    if (lmsNoteMatch) {
      if (request.method !== "POST") {
        return secure(new Response(null, { status: 405, headers: { Allow: "POST" } }));
      }
      return secure(await portalLmsNotePost({
        request, env, ctx,
        params: { slug: lmsNoteMatch[1], lessonId: lmsNoteMatch[2] },
      }));
    }

    // Lesson activity ping from the course player (Phase 2).
    const lmsActivityMatch = pathname.match(/^\/portal\/courses\/([a-z0-9-]+)\/lessons\/(\d+)\/activity$/);
    if (lmsActivityMatch) {
      if (request.method !== "POST") {
        return secure(new Response(null, { status: 405, headers: { Allow: "POST" } }));
      }
      return secure(await portalLmsActivityPost({
        request, env, ctx,
        params: { slug: lmsActivityMatch[1], lessonId: lmsActivityMatch[2] },
      }));
    }

    if (pathname.startsWith("/api/")) return json({ ok: false, message: "Not found." }, 404);

    // One sign-in page for all roles. Signed-in visitors go to their own area.
    if ((pathname === "/portal/login" || pathname === "/portal/login/index.html") && (request.method === "GET" || request.method === "HEAD") && env?.DB) {
      const url = new URL(request.url);
      const rawNext = String(url.searchParams.get("next") || "");
      const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "";
      const staff = await verifyAdminSession(env.DB, request).catch(() => null);
      if (staff) {
        const target = /^\/staff(\/|$|\?)/.test(next) ? next : "/staff/";
        return secure(new Response(null, { status: 302, headers: { Location: new URL(target, request.url).toString(), "Cache-Control": "no-store" } }));
      }
      const account = await resolveLmsAccount(request, env);
      if (account) {
        const blocked = !next || /^\/staff(\/|$|\?)/.test(next) || /^\/portal\/(login|register|reset)/.test(next);
        const target = blocked ? "/portal/" : next;
        return secure(new Response(null, { status: 302, headers: { Location: new URL(target, request.url).toString(), "Cache-Control": "no-store" } }));
      }
    }

    // Staff area: staff stay; signed-in learners go to their account; guests sign in.
    if (pathname === "/staff" && (request.method === "GET" || request.method === "HEAD") && env?.DB) {
      const staff = await verifyAdminSession(env.DB, request).catch(() => null);
      if (!staff) {
        const account = await resolveLmsAccount(request, env);
        const target = account ? "/portal/" : `/portal/login/?next=${encodeURIComponent("/staff/")}`;
        return secure(new Response(null, { status: 302, headers: { Location: new URL(target, request.url).toString(), "Cache-Control": "no-store" } }));
      }
    }

    // Staff never use learner pages; they go to the staff area.
    if ((pathname === "/portal" || pathname.startsWith("/portal/")) && env?.DB) {
      const exempt = ["/portal/login", "/portal/login/index.html", "/portal/register", "/portal/reset", "/portal/complete-registration", "/portal/logout"];
      if (!exempt.includes(pathname)) {
        const staff = await verifyAdminSession(env.DB, request).catch(() => null);
        if (staff) {
          return secure(new Response(null, { status: 302, headers: { Location: new URL("/staff/", request.url).toString(), "Cache-Control": "no-store" } }));
        }
      }
    }

    // Retired pages: redirect straight to the current endpoint.
    if ((request.method === "GET" || request.method === "HEAD") && RETIRED_REDIRECTS[pathname]) {
      return secure(new Response(null, {
        status: 301,
        headers: {
          Location: new URL(RETIRED_REDIRECTS[pathname], request.url).toString(),
          "Cache-Control": "public, max-age=3600",
        },
      }));
    }

    // Sitemap: static pages plus published courses from D1 (catalogue and custom).
    if (pathname === "/sitemap.xml" && (request.method === "GET" || request.method === "HEAD") && env.DB) {
      const visible = await listVisibleCourses(env.DB);
      const base = String(sitemapSiteUrl || "https://ict.ocatech.workers.dev").replace(/\/$/, "");
      const paths = [...new Set([
        ...(Array.isArray(sitemapStaticPaths) ? sitemapStaticPaths : []),
        ...visible.map((course) => `/courses/${course.slug}/`),
      ])];
      const xmlEsc = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
      }[char]));
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((route) => `  <url><loc>${xmlEsc(base + (route === "/" ? "/" : route))}</loc></url>`).join("\n")}\n</urlset>\n`;
      return secure(new Response(request.method === "HEAD" ? null : xml, {
        status: 200,
        headers: {
          "Content-Type": "application/xml; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
        },
      }));
    }

    // Home page course grid: fill with published courses at request time.
    if ((pathname === "/" || pathname === "/index.html") && (request.method === "GET" || request.method === "HEAD") && env.DB) {
      const visible = await listVisibleCourses(env.DB);
      const html = patchHomeCoursesHtml(homeTemplate, visible, publicConfig.trackNames || {});
      return secure(new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=60",
          "Content-Security-Policy": PORTAL_CSP,
        },
      }));
    }

    // Public catalogue: show only published courses with published lessons,
    // and merge published custom courses into the same list.
    if ((pathname === "/courses" || pathname === "/courses/index.html") && (request.method === "GET" || request.method === "HEAD") && env.DB) {
      if (originalPathname === "/courses") {
        return secure(new Response(null, {
          status: 301,
          headers: { Location: new URL("/courses/", request.url).toString(), "Cache-Control": "public, max-age=3600" },
        }));
      }
      const visible = await listVisibleCourses(env.DB);
      const url = new URL(request.url);
      const catalogueHtml = filterCatalogueHtml(catalogueTemplate, visible, url.searchParams.get("q") || "", url.searchParams.get("track") || "");
      const html = patchCatalogueJsonLd(catalogueHtml, visible);
      return secure(new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=60",
          "Content-Security-Policy": PORTAL_CSP,
        },
      }));
    }

    // Apply form: list only published courses with a published lesson.
    if ((pathname === "/apply" || pathname === "/apply/index.html") && (request.method === "GET" || request.method === "HEAD") && env.DB) {
      if (originalPathname === "/apply") {
        return secure(new Response(null, {
          status: 301,
          headers: { Location: new URL("/apply/", request.url).toString(), "Cache-Control": "public, max-age=3600" },
        }));
      }
      const visible = await listVisibleCourses(env.DB);
      const html = patchApplyCoursesHtml(applyTemplate, visible);
      const applyCsp = publicConfig.flags.enableTurnstile
        ? PORTAL_CSP
          .replace("script-src 'self'", "script-src 'self' https://challenges.cloudflare.com")
          .replace("frame-src 'none'", "frame-src https://challenges.cloudflare.com")
        : PORTAL_CSP;
      return secure(new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=60",
          "Content-Security-Policy": applyCsp,
        },
      }));
    }

    // Computer skills check: show only published courses in the optional course choice.
    if ((pathname === "/computer-skills-check" || pathname === "/computer-skills-check/index.html") && (request.method === "GET" || request.method === "HEAD") && env.DB) {
      if (originalPathname === "/computer-skills-check") {
        return secure(new Response(null, {
          status: 301,
          headers: { Location: new URL("/computer-skills-check/", request.url).toString(), "Cache-Control": "public, max-age=3600" },
        }));
      }
      const visible = await listVisibleCourses(env.DB);
      const html = patchPretestCoursesHtml(pretestTemplate, visible);
      return secure(new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=60",
          "Content-Security-Policy": PORTAL_CSP,
        },
      }));
    }

    // Public course page. Only a published course with a published lesson is open.
    const publicCourseMatch = pathname.match(/^\/courses\/([a-z0-9-]+)$/);
    if (publicCourseMatch && (request.method === "GET" || request.method === "HEAD") && env.DB) {
      const slug = publicCourseMatch[1];
      const course = await getVisibleCourse(env.DB, slug);
      if (!course) {
        const missing = await env.ASSETS.fetch(new Request(new URL("/404.html", request.url), request)).catch(() => null);
        const body = missing ? await missing.text().catch(() => "") : "";
        return secure(new Response(body || "<!doctype html><html><body><h1>Page not found</h1></body></html>", {
          status: 404,
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": PORTAL_CSP },
        }));
      }
      const html = renderCoursePage({
        course,
        catalog: publicConfig.courseCatalog?.[slug] || {},
        trackNames: publicConfig.trackNames || {},
      });
      return secure(new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=60",
          "Content-Security-Policy": PORTAL_CSP,
        },
      }));
    }
    // trailing-slash redirect: permanent redirect from /route to /route/ for
    // directory-style pages. this replaces Cloudflare's default 307 temporary
    // redirect with a 301, and avoids an extra round-trip on mobile.
    // Use originalPathname so the redirect doesn't loop when pathname was
    // normalised (trailing slash stripped) at line 97.
    const removedPath = REMOVED_PREFIXES.some((prefix) => pathname === prefix.replace(/\/$/, "") || pathname.startsWith(prefix));
    if ((request.method === "GET" || request.method === "HEAD") && !removedPath) {
      if (!originalPathname.includes(".") && originalPathname !== "/sitemap.xml" && originalPathname !== "/robots.txt" && originalPathname !== "/404.html") {
        if (!originalPathname.endsWith("/")) {
          return secure(new Response(null, {
            status: 301,
            headers: { Location: new URL((originalPathname + "/"), request.url).toString(), "Cache-Control": "public, max-age=3600" },
          }));
        }
      }
    }

    // Staff host room for a course live class: /staff/live/{sessionId}/.
    const staffLiveMatch = pathname.match(/^\/staff\/live\/(\d+)$/);
    if (staffLiveMatch && (request.method === "GET" || request.method === "HEAD")) {
      return secure(await staffLmsLivePageGet({
        request, env, ctx,
        params: { sessionId: staffLiveMatch[1] },
      }));
    }

    // Learner live classes list and room page (Phase 3.5).
    if (pathname === "/portal/live" && (request.method === "GET" || request.method === "HEAD")) {
      return secure(await portalLmsLiveListGet({ request, env, ctx, params: {} }));
    }
    const lmsRoomMatch = pathname.match(/^\/portal\/courses\/([a-z0-9-]+)\/live\/(\d+)$/);
    if (lmsRoomMatch && (request.method === "GET" || request.method === "HEAD")) {
      const account = await resolveLmsAccount(request, env);
      if (!account) {
        const search = new URL(request.url).search;
        return secure(new Response(null, {
          status: 302,
          headers: {
            Location: new URL(`/portal/login/?next=${encodeURIComponent(originalPathname + search)}`, request.url).toString(),
            "Cache-Control": "no-store",
          },
        }));
      }
      return secure(await portalLmsRoomGet({
        request, env, ctx,
        params: { slug: lmsRoomMatch[1], sessionId: lmsRoomMatch[2] },
      }));
    }

    // Staff quiz preview: /staff/preview/{slug}/quizzes/{id}/.
    const lmsQuizPreviewMatch = pathname.match(/^\/staff\/preview\/([a-z0-9-]+)\/quizzes\/(\d+)$/);
    if (lmsQuizPreviewMatch && (request.method === "GET" || request.method === "HEAD")) {
      return secure(await staffLmsQuizPreviewGet({
        request, env, ctx,
        params: { slug: lmsQuizPreviewMatch[1], quizId: lmsQuizPreviewMatch[2] },
      }));
    }

    // Staff course preview: /staff/preview/{slug}/ and .../lessons/{id}/.
    const lmsPreviewMatch = pathname.match(/^\/staff\/preview\/([a-z0-9-]+)(?:\/lessons\/(\d+))?$/);
    if (lmsPreviewMatch && (request.method === "GET" || request.method === "HEAD")) {
      return secure(await staffLmsPreviewGet({
        request, env, ctx,
        params: { slug: lmsPreviewMatch[1], lessonId: lmsPreviewMatch[2] },
      }));
    }

    // Learner enrolment page: /portal/enrol/?course={slug}
    if (pathname === "/portal/enrol") {
      if (request.method === "POST") return secure(await enrolPost({ request, env, ctx, params: {} }));
      if (request.method === "GET" || request.method === "HEAD") return secure(await enrolGet({ request, env, ctx, params: {} }));
      return secure(new Response(null, { status: 405, headers: { Allow: "GET, POST" } }));
    }

    // Learner account pages: /portal/, /portal/courses/, /portal/certificates/ and /portal/profile/.
    const accountPages = {
      "/portal": "home",
      "/portal/index.html": "home",
      "/portal/courses": "courses",
      "/portal/quizzes": "quizzes",
      "/portal/certificates": "certificates",
      "/portal/profile": "profile",
    };
    if (accountPages[pathname] && (request.method === "GET" || request.method === "HEAD")) {
      return secure(await accountPageGet({ request, env, ctx, params: { page: accountPages[pathname] } }));
    }
    if (pathname === "/portal/profile") {
      return postOnly(request, env, ctx, accountProfilePost);
    }
    if (pathname === "/portal/logout") {
      return postOnly(request, env, ctx, accountLogoutPost);
    }

    const certPrintMatch = pathname.match(/^\/portal\/certificates\/([A-Za-z0-9-]+)\/print$/);
    if (certPrintMatch && (request.method === "GET" || request.method === "HEAD")) {
      return secure(await certificatePrintGet({ request, env, ctx, params: { code: certPrintMatch[1] } }));
    }

    // Pay the full outstanding balance of one course (works without JS).
    const lmsPayMatch = pathname.match(/^\/portal\/courses\/([a-z0-9-]+)\/pay$/);
    if (lmsPayMatch) {
      if (request.method !== "POST") return secure(new Response(null, { status: 405, headers: { Allow: "POST" } }));
      return secure(await portalLmsPayPost({ request, env, ctx, params: { slug: lmsPayMatch[1] } }));
    }

    // Learner LMS pages: /portal/courses/{slug}/ and .../lessons/{id}/.
    const lmsLessonMatch = pathname.match(/^\/portal\/courses\/([a-z0-9-]+)\/lessons\/(\d+)$/);
    const lmsCourseMatch = pathname.match(/^\/portal\/courses\/([a-z0-9-]+)$/);
    if ((lmsLessonMatch || lmsCourseMatch) && (request.method === "GET" || request.method === "HEAD")) {
      const account = await resolveLmsAccount(request, env);
      if (!account) {
        const search = new URL(request.url).search;
        return secure(new Response(null, {
          status: 302,
          headers: {
            Location: new URL(`/portal/login/?next=${encodeURIComponent(originalPathname + search)}`, request.url).toString(),
            "Cache-Control": "no-store",
          },
        }));
      }
      return secure(await portalLmsPageGet({
        request, env, ctx,
        params: lmsLessonMatch
          ? { slug: lmsLessonMatch[1], lessonId: lmsLessonMatch[2] }
          : { slug: lmsCourseMatch[1] },
      }));
    }

    return env.ASSETS.fetch(request);
  },

  async scheduled(event, env, ctx) {
    // The payment digest is idempotent, so it is safe on either cron. Reminders
    // and stale-session cleanup run on the five-minute trigger.
    ctx.waitUntil((async () => {
      try {
        await sendDailyPaymentDigest(env);
      } catch (error) {
        console.error("scheduled: payment digest failed", error);
      }
      
      try {
        if (env.DB) await autoEndStaleSessions(env.DB);
      } catch (error) {
        console.error("scheduled: webinar cleanup failed", error);
      }
    })());
  },
};
