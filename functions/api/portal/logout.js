import {
  COOKIE_NAME,
  jsonResponse,
  getCookie,
  clearSessionCookie,
  tokenHash,
} from "./auth-helper.js";
import { deleteAccountSession } from "../../lib/accounts.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  const token = getCookie(request, COOKIE_NAME);
  if (token && env.DB) {
    try {
      await env.DB.prepare("DELETE FROM portal_sessions WHERE token = ?").bind(await tokenHash(token)).run();
    } catch (err) {
      console.error("Logout delete error:", err);
    }
    // Accounts sign in through account_sessions (migration 032).
    await deleteAccountSession(env.DB, token);
  }

  return jsonResponse({ ok: true, message: "Logged out successfully." }, 200, {
    "Set-Cookie": clearSessionCookie(),
  });
}
