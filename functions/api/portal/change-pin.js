import {
  COOKIE_NAME,
  jsonResponse,
  clean,
  hashPin,
  getCookie,
  getStudentFromSession,
} from "./auth-helper.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, message: "Storage unavailable." }, 503);
  }

  const token = getCookie(request, COOKIE_NAME);
  if (!token) {
    return jsonResponse({ ok: false, message: "Unauthenticated" }, 401);
  }

  const student = await getStudentFromSession(env.DB, token);
  if (!student) {
    return jsonResponse({ ok: false, message: "Session expired or invalid" }, 401);
  }

  let body = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {
    return jsonResponse({ ok: false, message: "Invalid payload." }, 400);
  }

  const currentPin = clean(body.currentPin, 10);
  const newPin = clean(body.newPin, 10);

  if (!newPin || !/^\d{4,6}$/.test(newPin)) {
    return jsonResponse({ ok: false, message: "New PIN must be 4 to 6 numbers." }, 400);
  }

  const salt = env.IP_SALT || "ocatech-pin-salt-2026";
  const currentHash = await hashPin(currentPin, salt);

  // Verify current PIN
  const row = await env.DB.prepare("SELECT pin_hash FROM students WHERE student_id = ?")
    .bind(student.student_id).first();

  if (!row || row.pin_hash !== currentHash) {
    return jsonResponse({ ok: false, message: "Your current PIN was incorrect." }, 400);
  }

  const newHash = await hashPin(newPin, salt);
  await env.DB.prepare("UPDATE students SET pin_hash = ? WHERE student_id = ?")
    .bind(newHash, student.student_id).run();

  return jsonResponse({ ok: true, message: "PIN changed successfully." });
}
