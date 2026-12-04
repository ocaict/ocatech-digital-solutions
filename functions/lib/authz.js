// Authorization. One decision function, called per request and per resource.
// Rules are additive and deny by default: an unknown action or resource type is refused.

const STUDENT_SELF_ACTIONS = new Set(["read", "update-own-profile", "read-own-files"]);

/**
 * @param {{ type: "student"|"staff", id?: string } | null} actor
 * @param {string} action
 * @param {{ type: string, id?: string, studentId?: string }} resource
 */
export function can(actor, action, resource = {}) {
  if (!actor || !actor.type || actor.type === "anon") return false;

  // Staff (verified through Cloudflare Access) may operate on any resource.
  if (actor.type === "staff") return true;

  if (actor.type !== "student") return false;

  // A student may only ever touch their own records.
  const ownerId = resource.studentId ?? (resource.type === "student" ? resource.id : undefined);
  if (!ownerId || ownerId !== actor.id) return false;

  return STUDENT_SELF_ACTIONS.has(action);
}

export function actorFromStudent(student) {
  return student ? { type: "student", id: student.student_id } : null;
}

export function actorFromStaff(email) {
  return email ? { type: "staff", id: email } : null;
}
