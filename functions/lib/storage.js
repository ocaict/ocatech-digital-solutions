export function submissionObjectKey(url, studentId) {
  const prefix = "/api/portal/files/";
  if (typeof url !== "string" || !url.startsWith(prefix)) return null;

  const encodedKey = url.slice(prefix.length);
  if (!encodedKey || encodedKey.includes("?") || encodedKey.includes("#")) return null;

  let key;
  try {
    key = decodeURIComponent(encodedKey);
  } catch {
    return null;
  }

  if (
    !key.startsWith(`submissions/${studentId}/`) ||
    key.split("/").some((part) => !part || part === "." || part === "..") ||
    key.includes("\\")
  ) {
    return null;
  }
  return key;
}

export async function isRegisteredSubmission(db, key, studentId, enrolmentId) {
  if (!key) return false;
  const object = await db.prepare(
    `SELECT 1 AS found FROM storage_objects
     WHERE object_key = ? AND purpose = 'submissions' AND student_id = ? AND status = 'active'
       AND (linked_type IS NULL OR (linked_type = 'project_submission' AND linked_id = ?))`,
  ).bind(key, studentId, enrolmentId).first();
  return Boolean(object);
}
