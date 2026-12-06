// POST /api/track — anonymous click/event counter. No personal data stored.
// Body: { event: string, page: string }
// Events: whatsapp_click, call_click, apply_start, apply_submit, quote_submit, taster_submit, chat_open

const ALLOWED_EVENTS = new Set([
  "whatsapp_click", "call_click", "apply_start", "apply_submit",
  "quote_submit", "taster_submit", "chat_open",
]);

// A real visitor fires a handful of these per visit. The cap stops a script
// from writing thousands of rows a day while leaving normal traffic untouched.
const MAX_EVENTS_PER_DAY = 300;

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});

async function hashIp(request, salt) {
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown";
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${ip}`));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Returns true when this caller has already used its daily allowance.
async function overDailyLimit(env, ipHash) {
  const day = new Date().toISOString().slice(0, 10);
  const row = await env.DB.prepare("SELECT count FROM usage WHERE day = ? AND kind = ? AND ip_hash = ?")
    .bind(day, "track", ipHash).first();
  if (row && row.count >= MAX_EVENTS_PER_DAY) return true;
  await env.DB.prepare(`INSERT INTO usage (day, kind, ip_hash, count) VALUES (?, ?, ?, 1)
    ON CONFLICT(day, kind, ip_hash) DO UPDATE SET count = count + 1`)
    .bind(day, "track", ipHash).run();
  return false;
}

// Keep one row per page, not one per unique query string or trailing junk.
function normalisePage(value) {
  const raw = String(value || "/").trim();
  let path = raw;
  try {
    path = new URL(raw, "https://example.com").pathname;
  } catch {
    path = raw.split(/[?#]/)[0];
  }
  const clean = path.replace(/\/{2,}/g, "/").slice(0, 120);
  return clean.startsWith("/") ? clean || "/" : `/${clean}`;
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env.DB) return jsonResponse({ ok: true });

  let body = {};
  try {
    const ct = request.headers.get("content-type") || "";
    if (ct.includes("application/json")) {
      body = await request.json().catch(() => ({}));
    }
  } catch {}

  const event = String(body.event || "").slice(0, 60);
  const page = normalisePage(body.page);

  if (!ALLOWED_EVENTS.has(event)) return jsonResponse({ ok: true });

  try {
    const ipHash = await hashIp(request, env.IP_SALT || "local");
    if (await overDailyLimit(env, ipHash)) return jsonResponse({ ok: true });

    const day = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(`
      INSERT INTO events (day, event, page, count) VALUES (?, ?, ?, 1)
      ON CONFLICT(day, event, page) DO UPDATE SET count = count + 1
    `).bind(day, event, page).run();
  } catch (error) {
    // Analytics must never break the page or show an error to the visitor.
    console.error("track failed:", error);
  }

  return jsonResponse({ ok: true });
}
