// GET /api/webinar/calendar.ics — Download the next scheduled webinar.
// Public and read-only. Returns no personal data.

import { buildWebinarIcs, currentWebinarSession } from "../../lib/webinar.js";

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.DB) {
    return new Response("Calendar is unavailable right now.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  let session = null;
  try {
    session = await currentWebinarSession(env.DB);
  } catch {
    session = null;
  }

  const origin = new URL(request.url).origin;
  const ics = session && session.status === "scheduled"
    ? buildWebinarIcs(session, { origin })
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
