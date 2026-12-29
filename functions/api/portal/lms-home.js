// GET /api/portal/lms/home — My courses data for the /portal/ page.

import { jsonResponse } from "../../lib/auth.js";
import { getLmsHome, resolveLmsAccount } from "../../lib/lms.js";

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!env?.DB) return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);

  const account = await resolveLmsAccount(request, env);
  if (!account) return jsonResponse({ ok: false, message: "Unauthenticated" }, 401);
  if (account.status && account.status !== "active") {
    return jsonResponse({ ok: false, message: "Account disabled." }, 403);
  }

  const home = await getLmsHome(env.DB, account);
  return jsonResponse({ ok: true, ...home });
}
