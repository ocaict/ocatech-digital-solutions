// POST /api/webinar/logout — Clear the attendee browser cookie without revoking registration.

import { jsonResponse } from "../../lib/auth.js";
import { clearWebinarCookie } from "../../lib/webinar.js";

export async function onRequestPost() {
  return jsonResponse(
    { ok: true },
    200,
    { "Set-Cookie": clearWebinarCookie() },
  );
}
