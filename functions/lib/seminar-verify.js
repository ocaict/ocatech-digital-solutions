/**
 * Shared helpers for seminar/tutorial email verification.
 * Cloudflare owns auth/verification; Google Apps Script is used for email delivery only.
 */

export const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});

export async function hashIp(request, salt) {
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown";
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${ip}`));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Returns true when this caller has hit the daily cap for this action kind.
export async function overDailyLimit(env, ipHash, kind, max) {
  const day = new Date().toISOString().slice(0, 10);
  const row = await env.DB.prepare("SELECT count FROM usage WHERE day = ? AND kind = ? AND ip_hash = ?")
    .bind(day, kind, ipHash).first();
  if (row && row.count >= max) return true;
  await env.DB.prepare(`INSERT INTO usage (day, kind, ip_hash, count) VALUES (?, ?, ?, 1)
    ON CONFLICT(day, kind, ip_hash) DO UPDATE SET count = count + 1`)
    .bind(day, kind, ipHash).run();
  return false;
}

// Generate a secure random token and its SHA-256 hash for storage.
export async function makeToken() {
  const token = crypto.randomUUID();
  const buffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const hash = [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return { token, hash };
}

export function expiresInHours(hours) {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

export function originOf(request) {
  return new URL(request.url).origin;
}
