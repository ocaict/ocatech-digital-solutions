import {
  COOKIE_NAME,
  jsonResponse,
  getCookie,
  clearSessionCookie,
  tokenHash,
} from "./auth-helper.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  const token = getCookie(request, COOKIE_NAME);
  if (token && env.DB) {
    try {
      await env.DB.prepare("DELETE FROM portal_sessions WHERE token = ?").bind(await tokenHash(token)).run();
    } catch (err) {
      console.error("Logout delete error:", err);
    }
  }

  return jsonResponse({ ok: true, message: "Logged out successfully." }, 200, {
    "Set-Cookie": clearSessionCookie(),
  });
}
