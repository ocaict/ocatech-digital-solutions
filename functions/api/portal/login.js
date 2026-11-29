import {
  jsonResponse,
  clean,
  normalizePhone,
  hashPin,
  generateToken,
  createSessionCookie,
  ensurePortalTables,
} from "./auth-helper.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Database is unavailable. Please try again later." }, 503);
  }

  await ensurePortalTables(env.DB);

  let body = {};
  try {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      body = await request.json().catch(() => ({}));
    } else {
      const formData = await request.formData();
      body = Object.fromEntries(formData.entries());
    }
  } catch {
    return jsonResponse({ ok: false, message: "Invalid login payload." }, 400);
  }

  const rawIdentifier = clean(body.identifier || body.phone || body.student_id, 80);
  const rawPin = clean(body.pin, 10);

  if (!rawIdentifier || !rawPin) {
    return jsonResponse({ ok: false, message: "Please provide your Phone Number (or Student ID) and PIN." }, 400);
  }

  const normalizedPhone = normalizePhone(rawIdentifier);
  const salt = env.IP_SALT || "ocatech-pin-salt-2026";
  const pinHash = await hashPin(rawPin, salt);

  // Rate limiting against brute-force guessing
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown";
  const ipBytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${ip}`));
  const ipHash = [...new Uint8Array(ipBytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const day = new Date().toISOString().slice(0, 10);

  try {
    const failRow = await env.DB.prepare("SELECT count FROM usage WHERE day = ? AND kind = 'portal_fail' AND ip_hash = ?")
      .bind(day, ipHash).first();
    if (failRow && failRow.count >= 6) {
      return jsonResponse({
        ok: false,
        message: "Too many failed login attempts. For security, please wait 15 minutes or reset your PIN via WhatsApp.",
      }, 429);
    }
  } catch {}

  const recordFailedAttempt = async () => {
    try {
      await env.DB.prepare(`INSERT INTO usage (day, kind, ip_hash, count) VALUES (?, 'portal_fail', ?, 1)
        ON CONFLICT(day, kind, ip_hash) DO UPDATE SET count = count + 1`)
        .bind(day, ipHash).run();
    } catch {}
  };

  try {
    // Look up by normalized phone OR by student_id
    const student = await env.DB.prepare(`
      SELECT student_id, name, phone, email, course_slug, course_title, pin_hash, total_fee, amount_paid, balance_due, batch_schedule, status, enrolled_at
      FROM students
      WHERE (phone = ? OR student_id = ?)
    `).bind(normalizedPhone, rawIdentifier).first();

    if (!student) {
      await recordFailedAttempt();
      return jsonResponse({
        ok: false,
        message: "No account found matching those details. Please check your phone number or contact center desk.",
      }, 401);
    }

    if (student.status === "suspended") {
      return jsonResponse({
        ok: false,
        message: "Your student portal account is currently suspended. Please visit center management.",
      }, 403);
    }

    // Verify PIN
    if (student.pin_hash !== pinHash) {
      await recordFailedAttempt();
      return jsonResponse({
        ok: false,
        message: "Incorrect PIN. Default PIN is the last 4 digits of your phone number, or click 'Forgot PIN' to reset via WhatsApp.",
      }, 401);
    }

    // Reset failed count on successful login
    await env.DB.prepare("DELETE FROM usage WHERE day = ? AND kind = 'portal_fail' AND ip_hash = ?")
      .bind(day, ipHash).run().catch(() => {});

    // Generate new session token (valid 30 days)
    const token = generateToken();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    await env.DB.prepare(`
      INSERT INTO portal_sessions (token, student_id, expires_at)
      VALUES (?, ?, ?)
    `).bind(token, student.student_id, expiresAt).run();

    const cookieHeader = createSessionCookie(token);

    return jsonResponse({
      ok: true,
      student: {
        student_id: student.student_id,
        name: student.name,
        course_title: student.course_title,
        course_slug: student.course_slug,
        balance_due: student.balance_due,
      },
    }, 200, { "Set-Cookie": cookieHeader });
  } catch (err) {
    console.error("Portal login error:", err);
    return jsonResponse({ ok: false, message: "A server error occurred during login. Please try again." }, 500);
  }
}
