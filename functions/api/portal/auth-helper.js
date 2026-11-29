export const COOKIE_NAME = "ocatech_portal_session";
export const ADMIN_COOKIE_NAME = "ocatech_admin_session";
export const SESSION_DAYS = 30;

export const jsonResponse = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  },
});

export const clean = (val, max = 200) => String(val || "").replace(/[\r\n]+/g, " ").trim().slice(0, max);

export function normalizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("234") && digits.length === 13) {
    return "0" + digits.slice(3);
  }
  if (digits.length === 10 && digits.startsWith("8") || digits.startsWith("7") || digits.startsWith("9")) {
    return "0" + digits;
  }
  return digits;
}

export async function hashPin(pin, salt = "ocatech-pin-salt-2026") {
  const cleanPin = String(pin || "").trim();
  const enc = new TextEncoder();
  const data = enc.encode(`${salt}:${cleanPin}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function generateToken() {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function getCookie(request, name) {
  const cookieStr = request.headers.get("Cookie") || "";
  const match = cookieStr.match(new RegExp(`(^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : null;
}

export function createSessionCookie(token, days = SESSION_DAYS) {
  const maxAge = days * 24 * 60 * 60;
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax; Secure`;
}

export function clearSessionCookie() {
  return `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure`;
}

export function createAdminCookie(token, days = 7) {
  const maxAge = days * 24 * 60 * 60;
  return `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax; Secure`;
}

export function clearAdminCookie() {
  return `${ADMIN_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure`;
}

export async function ensurePortalTables(db) {
  if (!db) return;
  try {
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS students (
        student_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL UNIQUE,
        email TEXT,
        course_slug TEXT NOT NULL,
        course_title TEXT NOT NULL,
        pin_hash TEXT NOT NULL,
        total_fee INTEGER NOT NULL,
        amount_paid INTEGER NOT NULL DEFAULT 0,
        balance_due INTEGER NOT NULL DEFAULT 0,
        batch_schedule TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
        notes TEXT
      );
    `).run();

    await db.prepare(`
      CREATE TABLE IF NOT EXISTS materials (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        course_slug TEXT NOT NULL,
        week_num INTEGER NOT NULL DEFAULT 1,
        title TEXT NOT NULL,
        description TEXT,
        download_url TEXT NOT NULL,
        file_type TEXT DEFAULT 'pdf',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `).run();

    await db.prepare(`
      CREATE TABLE IF NOT EXISTS portal_sessions (
        token TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        expires_at TEXT NOT NULL,
        FOREIGN KEY (student_id) REFERENCES students(student_id) ON DELETE CASCADE
      );
    `).run();

    await db.prepare(`
      CREATE TABLE IF NOT EXISTS portal_admin_sessions (
        token TEXT PRIMARY KEY,
        role TEXT NOT NULL DEFAULT 'admin',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        expires_at TEXT NOT NULL
      );
    `).run();

    await db.prepare(`
      CREATE TABLE IF NOT EXISTS attendance (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id TEXT NOT NULL,
        date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'present',
        recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(student_id, date)
      );
    `).run();

    await db.prepare(`
      CREATE TABLE IF NOT EXISTS project_submissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id TEXT NOT NULL UNIQUE,
        project_title TEXT NOT NULL,
        project_url TEXT NOT NULL,
        notes TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        trainer_feedback TEXT,
        submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
        reviewed_at TEXT
      );
    `).run();
  } catch (err) {
    console.error("D1 portal schema setup error:", err);
  }
}

export async function getStudentFromSession(db, token) {
  if (!db || !token) return null;
  try {
    const session = await db.prepare(`
      SELECT student_id, expires_at FROM portal_sessions WHERE token = ?
    `).bind(token).first();

    if (!session) return null;
    if (new Date(session.expires_at) < new Date()) {
      await db.prepare("DELETE FROM portal_sessions WHERE token = ?").bind(token).run();
      return null;
    }

    const student = await db.prepare(`
      SELECT student_id, name, phone, email, course_slug, course_title, total_fee, amount_paid, balance_due, batch_schedule, status, enrolled_at
      FROM students WHERE student_id = ?
    `).bind(session.student_id).first();

    return student || null;
  } catch (err) {
    console.error("Error retrieving student session:", err);
    return null;
  }
}
