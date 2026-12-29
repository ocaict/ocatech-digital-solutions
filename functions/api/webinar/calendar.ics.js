// GET /api/webinar/calendar.ics — Download the next scheduled webinar.
// Public and read-only. Returns no personal data.

import { buildWebinarIcs, currentWebinarSession, getWebinarSessionById } from "../../lib/webinar.js";
import { getClassCalendarSession } from "../../lib/lms.js";

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.DB) {
    return new Response("Calendar is unavailable right now.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const url = new URL(request.url);
  const requestedId = Number(url.searchParams.get("id") || 0);
  const classMode = url.searchParams.get("class") === "1";
  const classSlug = String(url.searchParams.get("slug") || "").toLowerCase();
  if (classMode && !/^[a-z0-9-]{2,80}$/.test(classSlug)) {
    return new Response("Class not found.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  let session = null;
  try {
    if (classMode) {
      session = Number.isSafeInteger(requestedId) && requestedId > 0
        ? await getClassCalendarSession(env.DB, classSlug, requestedId)
        : null;
    } else {
      session = Number.isSafeInteger(requestedId) && requestedId > 0
        ? await getWebinarSessionById(env.DB, requestedId)
        : await currentWebinarSession(env.DB);
    }
  } catch {
    session = null;
  }

  const origin = url.origin;
  const joinUrl = classMode ? `${origin}/portal/courses/${classSlug}/live/${Number(session?.id || 0)}/` : "";
  const ics = session && session.status === "scheduled" && !session.cancelled_at
    ? buildWebinarIcs(session, {
        origin,
        joinUrl,
        note: classMode
          ? `This is your OCATECH live class. Sign in with your account and open ${joinUrl} when the class starts.`
          : "",
      })
    : null;

  if (!ics) {
    return new Response("No webinar is scheduled right now.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  return new Response(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="ocatech-webinar.ics"',
      "Cache-Control": "no-store",
    },
  });
}
