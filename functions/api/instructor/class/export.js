// GET /api/instructor/class/export — Download registrations or attendance as CSV.
// Staff only. Uses the signed-in staff cookie, so the dashboard can link to it.

import { verifyAdminSession } from "../../../lib/auth.js";
import { currentWebinarSession } from "../../../lib/webinar.js";

function cell(value) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

function csv(rows) {
  // The BOM helps Excel read accented names correctly.
  return `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}

function csvResponse(filename, body) {
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.DB) {
    return new Response("Database unavailable.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const session = await verifyAdminSession(env.DB, request);
  if (!session) {
    return new Response("Staff sign-in required.", {
      status: 401,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "WWW-Authenticate": "Cookie" },
    });
  }

  const url = new URL(request.url);
  const type = url.searchParams.get("type") === "attendance" ? "attendance" : "registrations";

  try {
    if (type === "attendance") {
      let target = null;
      const sessionId = Number(url.searchParams.get("session") || 0);
      if (Number.isInteger(sessionId) && sessionId > 0) {
        target = await env.DB.prepare(
          "SELECT id, title, started_at FROM webinar_sessions WHERE id = ?",
        )
          .bind(sessionId)
          .first();
      }
      if (!target) target = await currentWebinarSession(env.DB);

      if (!target?.id) {
        return csvResponse("ocatech-attendance.csv", csv([["name", "email", "joined_at"]]));
      }

      const rows = await env.DB.prepare(
        `SELECT name, email, joined_at FROM webinar_attendance
         WHERE session_id = ? ORDER BY joined_at ASC`,
      )
        .bind(target.id)
        .all();

      const body = csv([
        ["name", "email", "joined_at"],
        ...(rows.results || []).map((row) => [row.name || "", row.email || "", row.joined_at || ""]),
      ]);
      return csvResponse(`ocatech-attendance-${target.id}.csv`, body);
    }

    const current = await currentWebinarSession(env.DB).catch(() => null);
    const currentId = Number(current?.id || 0);
    const rows = await env.DB.prepare(
      `SELECT r.name, r.email, r.created_at, r.confirmed_at, r.unsubscribed_at,
              r.last_joined_at, r.revoked_at,
              b.created_at AS booked_at, b.verified_at AS seat_verified_at,
              b.is_paid AS seat_paid, b.paid_at AS seat_paid_at
       FROM webinar_registrations r
       LEFT JOIN webinar_bookings b
         ON b.registration_id = r.id AND b.session_id = ?
       ORDER BY r.created_at DESC`,
    )
      .bind(currentId)
      .all();

    const body = csv([
      ["name", "email", "registered_at", "confirmed", "unsubscribed", "last_joined_at", "link_revoked", "booked_for_current_webinar", "seat_verified", "seat_paid", "seat_paid_at"],
      ...(rows.results || []).map((row) => [
        row.name || "",
        row.email || "",
        row.created_at || "",
        row.confirmed_at ? "yes" : "no",
        row.unsubscribed_at ? "yes" : "no",
        row.last_joined_at || "",
        row.revoked_at ? "yes" : "no",
        row.booked_at ? "yes" : "no",
        row.seat_verified_at ? "yes" : "no",
        Number(row.seat_paid || 0) === 1 ? "yes" : "no",
        row.seat_paid_at || "",
      ]),
    ]);
    return csvResponse("ocatech-registrations.csv", body);
  } catch (error) {
    console.error("webinar export failed:", error);
    return new Response("Could not build the export.", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
}
