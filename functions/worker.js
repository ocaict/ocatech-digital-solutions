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
import { onRequestPost as webinarJoinPost } from "./api/webinar/join.js";
import { onRequestPost as webinarRevokePost } from "./api/webinar/revoke.js";
import { onRequestGet as webinarCalendarGet } from "./api/webinar/calendar.ics.js";
import { onRequestGet as webinarConfirmGet } from "./api/webinar/confirm.js";
import { onRequestGet as webinarUnsubscribeGet, onRequestPost as webinarUnsubscribePost } from "./api/webinar/unsubscribe.js";
import { onRequestPost as jaasTokenPost } from "./api/jaas/token.js";
import { onRequestGet as classStatusGet } from "./api/instructor/class/status.js";
import { onRequestPost as classStartPost } from "./api/instructor/class/start.js";
import { onRequestPost as classEndPost } from "./api/instructor/class/end.js";
import { onRequestPost as classSchedulePost } from "./api/instructor/class/schedule.js";
import { onRequestPost as classRemindPost } from "./api/instructor/class/remind.js";
import { onRequestGet as classAttendanceGet } from "./api/instructor/class/attendance.js";
import { onRequestGet as classPastSessionsGet } from "./api/instructor/class/past-sessions.js";
import { onRequestGet as classExportGet } from "./api/instructor/class/export.js";
import { onRequestPost as authLoginPost } from "./api/auth/login.js";
import { sendTransactionalEmail } from "./lib/email.js";
import { onRequestPost as authActivatePost } from "./api/auth/activate.js";
import { onRequestPost as authForgotPost } from "./api/auth/forgot.js";
import { onRequestPost as authResetPost } from "./api/auth/reset.js";
import { onRequestPost as portalLogoutPost } from "./api/portal/logout.js";
import { onRequestGet as portalMeGet } from "./api/portal/me.js";
import { onRequestPost as portalChangePasswordPost } from "./api/portal/change-password.js";
import { onRequestGet as portalMaterialsGet } from "./api/portal/materials.js";
import { onRequestPost as portalPayBalancePost } from "./api/portal/pay-balance.js";
import { onRequestPost as portalSubmitProjectPost } from "./api/portal/submit-project.js";
import { onRequestGet as portalAdminGet, onRequestPost as portalAdminPost } from "./api/portal/admin.js";
import { onRequestPost as portalUploadPost } from "./api/portal/upload.js";
import { onRequestGet as portalFilesGet } from "./api/portal/files.js";
import { isSameOrigin } from "./lib/auth.js";
import { sendDailyPaymentDigest } from "./lib/payments.js";
import { autoEndStaleSessions } from "./lib/webinar.js";
import { sendWebinarReminders } from "./lib/webinar-reminders.js";
import { sendNudgeEmails, sendSessionSummaries } from "./lib/webinar-followups.js";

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
    const pathname = new URL(request.url).pathname.replace(/\/+$/, "") || "/";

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
    if (pathname === "/api/webinar/join") return postOnly(request, env, ctx, webinarJoinPost);
    // NEW: Serve a simple HTML join page (GET only).
    // Used when a user navigates directly to the join URL (e.g. from a bookmark
    // or after a session ends). The page shows the join link status.
    if (pathname === "/api/webinar/join-page") {
      const token = request.url.searchParams.get("token") || "";
      if (!token) {
        return new Response(
          "<!DOCTYPE html><html><body><h1>Missing token</h1><p>Please use the join link from your registration email.</p><a href="/webinar/">Return to webinars</a></body></html>",
          { headers: { "Content-Type": "text/html; charset=utf-8" } }
        );
      }
      // Token received - show confirmation page.
      return new Response(
        "<!DOCTYPE html><html lang="en""><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1""><title>OCATECH Webinar Join</title><style>body{font-family:system-ui,sans-serif;background:#071125;color:#f4f7ff;margin:0;padding:2rem;line-height:1.6;}.max{max-width:66rem;margin:0 auto;}h1{color:#ff6600;border-bottom:1px solid #1e3358;padding-bottom:1rem;margin-bottom:1rem;}.status{border-radius:8px;padding:1.5rem;margin:1.5rem 0;}.live{background:#0d1a35;border:1px solid #1e3358;}.scheduled{background:#0d1a35;border:1px solid #2a4b6d;}.ended{background:#0d1a35;border:1px solid #3d2b2b;}.error{background:#0d1a35;border:1px solid #5c3131;}button{background:#ff6600;color:#071125;border:none;padding:0.6rem 1.2rem;border-radius:6px;font-weight:700;cursor:pointer;outline:none;}button:focus{outline:2px solid #071125;}a{color:#012D96;}.cta{margin-top:1rem;}</style></head><body><div class="max"><h1>OCATECH Webinar</h1><p>Join link received: <code>${token.substring(0, 8)}…</code></p><p>This page confirms your join link was received. Your personal link works for all OCATECH webinars.</p><a class="cta" href="/webinar/">Return to webinars</a></div></body></html>`,
        { headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
    }
    if (pathname === "/api/webinar/revoke") return postOnly(request, env, ctx, webinarRevokePost);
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
    if (pathname === "/api/instructor/class/schedule") return postOnly(request, env, ctx, classSchedulePost);
    if (pathname === "/api/instructor/class/remind") return postOnly(request, env, ctx, classRemindPost);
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
    if (pathname === "/api/auth/activate") return postOnly(request, env, ctx, authActivatePost);
    if (pathname === "/api/auth/forgot") return postOnly(request, env, ctx, authForgotPost);
    if (pathname === "/api/auth/reset") return postOnly(request, env, ctx, authResetPost);

    // Portal routes
    if (pathname === "/api/portal/logout") return postOnly(request, env, ctx, portalLogoutPost);
    if (pathname === "/api/portal/me") {
      return secure(await portalMeGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/portal/change-password") return postOnly(request, env, ctx, portalChangePasswordPost);
    if (pathname === "/api/portal/materials") {
      return secure(await portalMaterialsGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/portal/pay-balance") return postOnly(request, env, ctx, portalPayBalancePost);
    if (pathname === "/api/portal/submit-project") return postOnly(request, env, ctx, portalSubmitProjectPost);
    if (pathname === "/api/portal/upload") return postOnly(request, env, ctx, portalUploadPost);
    if (pathname.startsWith("/api/portal/files/")) {
      return secure(await portalFilesGet({ request, env, ctx, params: {} }));
    }
    if (pathname === "/api/portal/admin") {
      if (request.method === "POST") return secure(await portalAdminPost({ request, env, ctx, params: {} }));
      return secure(await portalAdminGet({ request, env, ctx, params: {} }));
    }

    if (pathname.startsWith("/api/")) return json({ ok: false, message: "Not found." }, 404);

    // The old classroom page is now the public webinar page.
    if (pathname === "/online-classroom") {
      return secure(new Response(null, {
        status: 301,
        headers: { Location: new URL("/webinar/", request.url).toString(), "Cache-Control": "public, max-age=3600" },
      }));
    }
    // The old dashboard linked to a page that was never built.
    if (pathname === "/instructor/meet") {
      return secure(new Response(null, {
        status: 301,
        headers: { Location: new URL("/instructor/dashboard/", request.url).toString(), "Cache-Control": "public, max-age=3600" },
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
        await sendWebinarReminders(env);
      } catch (error) {
        console.error("scheduled: webinar reminders failed", error);
      }
      try {
        await sendNudgeEmails(env);
      } catch (error) {
        console.error("scheduled: webinar nudge failed", error);
      }
      try {
        await sendSessionSummaries(env);
      } catch (error) {
        console.error("scheduled: webinar summary failed", error);
      }
      // NEW: Automated new-session email.
      // Send a "same link works" email to confirmed registrants,
      // capped at 20 per cron run to stay under the free Gmail daily budget.
      if (env.DB) {
        try {
          const confirmedRows = await env.DB.prepare(
            "SELECT id, email, name FROM webinar_registrations WHERE confirmed_at IS NOT NULL AND revoked_at IS NULL"
          )
            .all();
          const registrants = confirmedRows?.results || [];
          const MAX_PER_RUN = 20;
          const sendCount = Math.min(MAX_PER_RUN, registrants.length);
          if (sendCount > 0) {
            for (let i = 0; i < sendCount; i++) {
              const person = registrants[i];
              await sendTransactionalEmail(env, {
                to: person.email,
                subject: "New OCATECH webinar scheduled",
                text: `Hi ${person.name || "there"},\n\nA new OCATECH live webinar is scheduled.\n\nYour personal join link works for all our live webinars. No need to re-register.\n\nIf you no longer want these emails, please unsubscribe.\n\nSee you in the room!\n— OCATECH Digital Solutions`,
                fromName: "OCATECH Digital Solutions",
              }).catch(() => {}); // failures must not block the cron
            }
          }
        } catch (error) {
          console.error("webinar new-session email failed:", error);
        }
      }
      try {
        if (env.DB) await autoEndStaleSessions(env.DB);
      } catch (error) {
        console.error("scheduled: webinar cleanup failed", error);
      }
    })());
  },
};
