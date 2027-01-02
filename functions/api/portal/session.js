// Light session check for the site header. Returns only whether the visitor
// is signed in and their display name. It never returns account details.
import { jsonResponse, getCookie, COOKIE_NAME } from "./auth-helper.js";
import { getAccountFromSession } from "../../lib/accounts.js";
import { getStudentFromSession, verifyAdminSession } from "../../lib/auth.js";

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!env.DB) return jsonResponse({ ok: true, signedIn: false }, 200);

  const token = getCookie(request, COOKIE_NAME);

  try {
    // Staff sign in with a separate cookie. Show their menu instead of "Sign in".
    const staff = await verifyAdminSession(env.DB, request);
    if (staff) {
      const isOwner = staff.role === "owner" || staff.role === "admin";
      const name = String(staff.name || "").trim() || (isOwner ? "Owner" : "Staff");
      return jsonResponse({
        ok: true,
        signedIn: true,
        staff: true,
        role: staff.role || "admin",
        name,
        email: String(staff.email || "").trim(),
        firstName: name.split(/\s+/)[0] || "",
      }, 200);
    }

    if (!token) return jsonResponse({ ok: true, signedIn: false }, 200);

    const [account, student] = await Promise.all([
      getAccountFromSession(env.DB, token),
      getStudentFromSession(env.DB, token),
    ]);
    if (!account && !student) return jsonResponse({ ok: true, signedIn: false }, 200);
    const name = String(account?.name || student?.name || "").trim();
    const email = String(account?.email || student?.email || "").trim();
    return jsonResponse({
      ok: true,
      signedIn: true,
      name,
      email,
      firstName: name.split(/\s+/)[0] || "",
    }, 200);
  } catch (error) {
    console.error("portal session check failed:", error);
    return jsonResponse({ ok: true, signedIn: false }, 200);
  }
}
