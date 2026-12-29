// Course live class join and state poll (Phase 3.5).
// POST /api/portal/lms/join  body { course, session }
// GET  /api/portal/lms/live?course={slug}&session={id}
//
// Access follows course enrolment (same rule as lessons). No public webinar
// booking or payment is needed. Joins are recorded in webinar_attendance.

import { clean, jsonResponse, isSameOrigin } from "../../lib/auth.js";
import { hashIp, overDailyLimit } from "../../lib/seminar-verify.js";
import {
  getLiveSessionAccess,
  resolveLmsAccount,
} from "../../lib/lms.js";
import {
  ensureAccountWebinarRegistration,
  jaasMissing,
  jaasReady,
  mintWebinarJwt,
} from "../../lib/webinar.js";

const JOIN_DAILY_LIMIT = 120;

async function readJsonBody(request, limit = 2000) {
  const raw = await request.text();
  if (raw.length > limit) return null;
  if (!raw) return {};
  try {
    const body = JSON.parse(raw);
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

function accessError(access) {
  if (access.reason === "signed_out") {
    return jsonResponse({ ok: false, message: "Sign in to your account to join this class." }, 401);
  }
  if (access.reason === "disabled") {
    return jsonResponse({ ok: false, message: "Your account is disabled. Please contact the centre for help." }, 403);
  }
  if (access.reason === "not_enrolled") {
    return jsonResponse({ ok: false, message: "You are not enrolled in this course." }, 403);
  }
  if (access.reason === "locked") {
    return jsonResponse({ ok: false, message: "This class is locked. Finish the earlier lessons first." }, 403);
  }
  return jsonResponse({ ok: false, message: "This live class was not found for your course." }, 404);
}

function stateReply(liveClass) {
  return jsonResponse({
    ok: true,
    status: liveClass.state,
    title: liveClass.title,
    when: liveClass.when,
    session_id: liveClass.session_id,
    room_url: liveClass.room_url,
  });
}

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!env?.DB) return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);

  const account = await resolveLmsAccount(request, env);
  if (!account) return jsonResponse({ ok: false, message: "Sign in to your account." }, 401);
  if (account.status && account.status !== "active") {
    return jsonResponse({ ok: false, message: "Your account is disabled." }, 403);
  }

  const url = new URL(request.url);
  const slug = clean(url.searchParams.get("course"), 80).toLowerCase();
  const sessionId = Number.parseInt(url.searchParams.get("session") || "", 10);
  if (!slug || !Number.isSafeInteger(sessionId) || sessionId <= 0) {
    return jsonResponse({ ok: false, message: "Live class not found." }, 404);
  }

  try {
    const access = await getLiveSessionAccess(env.DB, account, slug, sessionId);
    if (!access.ok) return accessError(access);
    return stateReply(access.liveClass);
  } catch (error) {
    console.error("lms live state failed:", error);
    return jsonResponse({ ok: false, message: "Could not check the class right now." }, 500);
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env?.DB) return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);
  if (!isSameOrigin(request)) return jsonResponse({ ok: false, message: "Request blocked." }, 403);

  const body = await readJsonBody(request);
  if (!body) return jsonResponse({ ok: false, message: "Invalid request body." }, 400);

  const slug = clean(body.course || body.slug, 80).toLowerCase();
  const sessionId = Number.parseInt(body.session ?? body.session_id ?? "", 10);
  if (!slug || !Number.isSafeInteger(sessionId) || sessionId <= 0) {
    return jsonResponse({ ok: false, message: "Live class not found." }, 404);
  }

  const account = await resolveLmsAccount(request, env);
  if (!account) return jsonResponse({ ok: false, message: "Sign in to your account to join this class." }, 401);
  if (account.status && account.status !== "active") {
    return jsonResponse({ ok: false, message: "Your account is disabled. Please contact the centre for help." }, 403);
  }

  try {
    const access = await getLiveSessionAccess(env.DB, account, slug, sessionId);
    if (!access.ok) return accessError(access);
    const liveClass = access.liveClass;
    if (liveClass.state !== "live") return stateReply(liveClass);

    const ipHash = await hashIp(request, env.IP_SALT || "local");
    let limited = false;
    try {
      limited = await overDailyLimit(env, ipHash, "lms_live_join", JOIN_DAILY_LIMIT);
    } catch {}
    if (limited) {
      return jsonResponse({ ok: false, message: "Too many join attempts today. Please try again tomorrow." }, 429);
    }

    if (!jaasReady(env)) {
      return jsonResponse(
        { ok: false, message: `The live room is not set up yet. Missing: ${jaasMissing(env).join(", ")}. Please contact the centre on WhatsApp.` },
        503,
      );
    }

    const registration = await ensureAccountWebinarRegistration(env.DB, account);
    if (!registration) {
      return jsonResponse(
        { ok: false, message: "Your account cannot join this live class. Please contact the centre for help." },
        403,
      );
    }

    const name = registration.name || account.name || "";
    const email = registration.email || account.email || "";
    const seat = await mintWebinarJwt(env, { name, email, role: "participant" });

    try {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO webinar_attendance (session_id, registration_id, email, name)
         VALUES (?, ?, ?, ?)`,
      )
        .bind(liveClass.session_id, registration.id, email, name)
        .run();
      await env.DB.prepare("UPDATE webinar_registrations SET last_joined_at = datetime('now') WHERE id = ?")
        .bind(registration.id)
        .run();
      await env.DB.prepare("UPDATE webinar_sessions SET last_activity_at = datetime('now') WHERE id = ?")
        .bind(liveClass.session_id)
        .run();
    } catch (error) {
      console.error("lms live attendance failed:", error);
      // Attendance is useful but must never block joining.
    }

    return jsonResponse({
      ok: true,
      status: "live",
      token: seat.token,
      domain: seat.domain,
      room: seat.room,
      name,
      title: liveClass.title,
      sessionId: liveClass.session_id,
      expiresIn: seat.expiresIn,
    });
  } catch (error) {
    console.error("lms live join failed:", error);
    return jsonResponse({ ok: false, message: "Could not open the room. Please try again." }, 500);
  }
}
