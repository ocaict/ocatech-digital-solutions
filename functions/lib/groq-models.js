// Free Groq chat models offered in the admin dashboard.
//
// Only models on Groq's Free plan belong here. Paid Developer models,
// Enterprise-only models, classifiers, speech models and anything that needs
// a Groq console change are left out. The allowlist is also the server-side
// guard for the saved setting, so a tampered request cannot pick another model.

export const GROQ_CHAT_MODELS = Object.freeze([
  Object.freeze({ id: "openai/gpt-oss-120b", label: "GPT-OSS 120B" }),
  Object.freeze({ id: "openai/gpt-oss-20b", label: "GPT-OSS 20B" }),
  Object.freeze({ id: "qwen/qwen3.8-27b", label: "Qwen 3.8 27B" }),
]);

export const DEFAULT_GROQ_MODEL = GROQ_CHAT_MODELS[0].id;
export const GROQ_MODEL_SETTING = "groq_model";

export function isAllowedGroqModel(model) {
  return GROQ_CHAT_MODELS.some((item) => item.id === model);
}

export function groqModelLabel(model) {
  return GROQ_CHAT_MODELS.find((item) => item.id === model)?.label || model;
}

/** Read the admin-selected model. A missing table or row is treated as "not set". */
export async function getSavedGroqModel(db) {
  if (!db) return null;
  try {
    const row = await db
      .prepare("SELECT value FROM app_settings WHERE key = ?")
      .bind(GROQ_MODEL_SETTING)
      .first();
    return isAllowedGroqModel(row?.value) ? row.value : null;
  } catch {
    return null;
  }
}

/**
 * Order of preference:
 *   1. model saved by the owner in the admin dashboard
 *   2. GROQ_MODEL from the Worker environment, if it is still a free model
 *   3. the default free model
 *
 * The environment fallback keeps older deployments working before the
 * app_settings migration is applied.
 */
export async function resolveGroqModel(env) {
  const saved = await getSavedGroqModel(env?.DB);
  if (saved) return saved;
  const fromEnv = String(env?.GROQ_MODEL || "").trim();
  if (isAllowedGroqModel(fromEnv)) return fromEnv;
  return DEFAULT_GROQ_MODEL;
}
