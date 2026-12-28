// Staff invites: one-time email links that let a new staff member set a password.
//
// The owner creates the staff row (role owner, desk or instructor) and sends the
// invite. Invited staff stay active = 0 with an empty password_hash until they
// open the link and set a password. Tokens are stored hashed, like account and
// session tokens.

import { generateToken, tokenHash } from "./auth.js";

export const STAFF_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Next staff ID, e.g. STF-003. Shared by invite and direct creation. */
export async function nextStaffId(db) {
  const row = await db
    .prepare(
      `INSERT INTO counters (name, value) VALUES ('staff_id', 1)
       ON CONFLICT(name) DO UPDATE SET value = value + 1
       RETURNING value`,
    )
    .first();
  const value = Number(row?.value);
  if (!Number.isFinite(value) || value < 1) throw new Error("staff id counter unavailable");
  return `STF-${String(value).padStart(3, "0")}`;
}

/** Create a fresh invite token. Earlier unused invites for the same person stop working. */
export async function issueStaffInvite(db, staffId) {
  const token = generateToken();
  const digest = await tokenHash(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + STAFF_INVITE_TTL_MS).toISOString();

  await db
    .prepare("DELETE FROM staff_invites WHERE staff_id = ? AND used_at IS NULL")
    .bind(staffId)
    .run();

  await db
    .prepare("INSERT INTO staff_invites (staff_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(staffId, digest, expiresAt, now.toISOString())
    .run();

  return { token, expiresAt };
}

/**
 * Look up a valid, unused, unexpired invite. Returns the invite and staff row,
 * or null. A staff row that already has a password cannot be claimed again.
 */
export async function findStaffInvite(db, token) {
  const raw = String(token || "").trim();
  if (!db || !/^[0-9a-f]{64}$/i.test(raw)) return null;

  const digest = await tokenHash(raw);
  const row = await db
    .prepare(
      `SELECT i.id AS invite_id, i.expires_at, s.staff_id, s.name, s.email, s.role, s.active, s.password_hash
       FROM staff_invites i
       JOIN staff s ON s.staff_id = i.staff_id
       WHERE i.token_hash = ? AND i.used_at IS NULL`,
    )
    .bind(digest)
    .first()
    .catch(() => null);
  if (!row) return null;
  if (new Date(row.expires_at) < new Date()) return null;
  if (row.password_hash) return null;
  return row;
}

/** Mark the invite used, set the password and activate the staff row. */
export async function acceptStaffInvite(db, token, passwordHash) {
  const invite = await findStaffInvite(db, token);
  if (!invite) return null;

  const claimed = await db
    .prepare("UPDATE staff_invites SET used_at = datetime('now') WHERE id = ? AND used_at IS NULL")
    .bind(invite.invite_id)
    .run();
  if (Number(claimed?.meta?.changes || 0) !== 1) return null;

  await db.batch([
    db
      .prepare("UPDATE staff SET password_hash = ?, active = 1 WHERE staff_id = ?")
      .bind(passwordHash, invite.staff_id),
    db.prepare("DELETE FROM staff_invites WHERE staff_id = ? AND used_at IS NULL").bind(invite.staff_id),
    db.prepare("DELETE FROM portal_admin_sessions WHERE staff_id = ?").bind(invite.staff_id),
  ]);

  return {
    staff_id: invite.staff_id,
    name: invite.name,
    email: invite.email,
    role: invite.role,
    active: 1,
  };
}

export async function revokeStaffInvites(db, staffId) {
  if (!db || !staffId) return;
  try {
    await db.prepare("DELETE FROM staff_invites WHERE staff_id = ? AND used_at IS NULL").bind(staffId).run();
  } catch (error) {
    console.error("staff invite revoke failed:", error);
  }
}
