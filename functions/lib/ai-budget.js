// Shared daily budget for Groq calls made by public AI features.
//
// The free Groq plan allows about 100 requests per day per organization and
// model. Chat and the computer skills check share one key, so they must share
// one daily counter. A cap of 80 leaves a small margin below the provider
// limit. The counter lives in the existing `usage` table, so no migration is
// needed. If the table is unavailable, the call is allowed rather than
// breaking the feature.

export const AI_DAILY_CAP = 80;

const AI_KIND = "ai";
const AI_SCOPE = "global";

/**
 * Reserve one Groq call for today. Returns false when the shared daily cap is
 * already full. Missing tables and database errors fail open.
 */
export async function consumeAiCall(env) {
  const db = env?.DB;
  if (!db) return true;

  const day = new Date().toISOString().slice(0, 10);
  try {
    const row = await db
      .prepare(
        `INSERT INTO usage (day, kind, ip_hash, count)
         VALUES (?, ?, ?, 1)
         ON CONFLICT(day, kind, ip_hash) DO UPDATE SET count = count + 1
         WHERE count < ?
         RETURNING count`,
      )
      .bind(day, AI_KIND, AI_SCOPE, AI_DAILY_CAP)
      .first();
    return Boolean(row);
  } catch {
    return true;
  }
}
