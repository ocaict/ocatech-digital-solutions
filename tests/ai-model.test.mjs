import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { onRequestGet as adminGet, onRequestPost as adminPost } from "../functions/api/portal/admin.js";
import { onRequestPost as chatPost } from "../functions/api/chat.js";
import { onRequestPost as pretestPost } from "../functions/api/pretest.js";
import { createAdminSession, ADMIN_COOKIE_NAME } from "../functions/lib/auth.js";
import {
  GROQ_CHAT_MODELS,
  DEFAULT_GROQ_MODEL,
  GROQ_MODEL_SETTING,
  isAllowedGroqModel,
  resolveGroqModel,
} from "../functions/lib/groq-models.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
const pool = JSON.parse(fs.readFileSync(path.join(root, "data/pretest.json"), "utf8"));

function freshEnv(extra = {}) {
  const DB = createD1();
  DB.exec(schemaSql);
  return { DB, IP_SALT: "test-salt", ADMIN_PASSWORD: "owner-secret-password", ...extra };
}

function adminPostAction(env, token, action, body) {
  return adminPost({
    request: new Request(`https://ict.ocatech.workers.dev/api/portal/admin?action=${action}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://ict.ocatech.workers.dev",
        ...(token ? { Cookie: `${ADMIN_COOKIE_NAME}=${token}` } : {}),
      },
      body: JSON.stringify(body),
    }),
    env,
  });
}

function adminGetAction(env, token, action) {
  return adminGet({
    request: new Request(`https://ict.ocatech.workers.dev/api/portal/admin?action=${action}`, {
      headers: token ? { Cookie: `${ADMIN_COOKIE_NAME}=${token}` } : {},
    }),
    env,
  });
}

async function saveSetting(env, model) {
  await env.DB.prepare(
    "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).bind(GROQ_MODEL_SETTING, model).run();
}

test("the built admin page exposes the owner model dropdown", () => {
  const adminHtml = fs.readFileSync(path.join(root, "dist", "portal", "admin", "index.html"), "utf8");
  assert.match(adminHtml, /id="admin-tab-ai"/);
  assert.match(adminHtml, /id="admin-panel-ai"/);
  assert.match(adminHtml, /id="ai-model-select"/);
  assert.match(adminHtml, /id="ai-model-submit"/);
  const adminJs = fs.readFileSync(path.join(root, "assets", "js", "portal-admin.js"), "utf8");
  assert.match(adminJs, /action=update-ai-model/);
  assert.match(adminJs, /action=ai-settings/);
});

test("the allowlist holds only the free Groq chat models", () => {
  const ids = GROQ_CHAT_MODELS.map((model) => model.id);
  assert.deepEqual(ids, ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"]);
  assert.equal(DEFAULT_GROQ_MODEL, "openai/gpt-oss-120b");
  assert.equal(isAllowedGroqModel("openai/gpt-oss-120b"), true);
  assert.equal(isAllowedGroqModel("llama-3.3-70b-versatile"), false, "retired enterprise model is rejected");
  assert.equal(isAllowedGroqModel("whisper-large-v3"), false, "speech model is rejected");
  assert.equal(isAllowedGroqModel("some/paid-model"), false);
});

test("model resolution prefers the saved choice, then a free env model, then the default", async () => {
  const env = freshEnv({ GROQ_MODEL: "llama-3.3-70b-versatile" });
  assert.equal(await resolveGroqModel(env), "openai/gpt-oss-120b");

  env.GROQ_MODEL = "openai/gpt-oss-20b";
  assert.equal(await resolveGroqModel(env), "openai/gpt-oss-20b");

  await saveSetting(env, "qwen/qwen3.8-27b");
  assert.equal(await resolveGroqModel(env), "qwen/qwen3.8-27b");

  await saveSetting(env, "some/paid-model");
  assert.equal(await resolveGroqModel(env), "openai/gpt-oss-20b", "a bad saved value falls back safely");
});

test("owner sees the free models and can save one; desk staff cannot", async () => {
  const env = freshEnv();
  const ownerToken = await createAdminSession(env.DB, { role: "owner", actor: "Owner" });
  const deskToken = await createAdminSession(env.DB, { role: "desk", actor: "Desk" });

  const unauth = await adminGetAction(env, "", "ai-settings");
  assert.equal(unauth.status, 401);

  const deskGet = await adminGetAction(env, deskToken, "ai-settings");
  assert.equal(deskGet.status, 403);
  const deskPost = await adminPostAction(env, deskToken, "update-ai-model", { model: "openai/gpt-oss-20b" });
  assert.equal(deskPost.status, 403);

  const settingsRes = await adminGetAction(env, ownerToken, "ai-settings");
  assert.equal(settingsRes.status, 200);
  const settings = await settingsRes.json();
  assert.equal(settings.ok, true);
  assert.equal(settings.current, "openai/gpt-oss-120b");
  assert.deepEqual(settings.models.map((model) => model.id), GROQ_CHAT_MODELS.map((model) => model.id));

  const bad = await adminPostAction(env, ownerToken, "update-ai-model", { model: "llama-3.3-70b-versatile" });
  assert.equal(bad.status, 400);
  assert.match((await bad.json()).message, /free Groq models/i);

  const saved = await adminPostAction(env, ownerToken, "update-ai-model", { model: "openai/gpt-oss-20b" });
  assert.equal(saved.status, 200);
  const savedBody = await saved.json();
  assert.equal(savedBody.model, "openai/gpt-oss-20b");
  assert.match(savedBody.message, /GPT-OSS 20B/);

  const row = await env.DB.prepare("SELECT value FROM app_settings WHERE key = ?").bind(GROQ_MODEL_SETTING).first();
  assert.equal(row.value, "openai/gpt-oss-20b");

  const after = await (await adminGetAction(env, ownerToken, "ai-settings")).json();
  assert.equal(after.current, "openai/gpt-oss-20b");

  const auditRow = await env.DB.prepare(
    "SELECT actor, detail FROM admin_audit WHERE action = 'update-ai-model' AND target = ?",
  ).bind("openai/gpt-oss-20b").first();
  assert.ok(auditRow, "model changes should be audited");
  assert.equal(auditRow.actor, "Owner");
  assert.match(auditRow.detail, /openai\/gpt-oss-20b/);
});

test("chat sends the saved model to Groq", async () => {
  const env = freshEnv({ GROQ_API_KEY: "test-key", GROQ_MODEL: "llama-3.3-70b-versatile" });
  await saveSetting(env, "qwen/qwen3.8-27b");

  const original = globalThis.fetch;
  let sentModel = null;
  globalThis.fetch = async (_url, init) => {
    sentModel = JSON.parse(init.body).model;
    return new Response(JSON.stringify({
      choices: [{ message: { content: "Hello from the saved model." } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    const response = await chatPost({
      request: new Request("https://ict.ocatech.workers.dev/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://ict.ocatech.workers.dev" },
        body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] }),
      }),
      env,
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.reply, "Hello from the saved model.");
    assert.equal(sentModel, "qwen/qwen3.8-27b");
  } finally {
    globalThis.fetch = original;
  }
});

test("pretest sends the saved model to Groq", async () => {
  const env = freshEnv({ GROQ_API_KEY: "test-key", GROQ_MODEL: "llama-3.3-70b-versatile" });
  await saveSetting(env, "openai/gpt-oss-20b");

  const original = globalThis.fetch;
  let sentModel = null;
  const note = "You scored well on computer basics and mouse work, but shortcuts need a little more practice. Start the course you chose and keep a short list of the three shortcuts you use most, then try them without looking. Bring your questions to the first class, where an instructor will help you fill the small gaps. You are ready to begin.";
  globalThis.fetch = async (_url, init) => {
    sentModel = JSON.parse(init.body).model;
    return new Response(JSON.stringify({
      choices: [{ message: { content: note } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    const answers = pool.questions.slice(0, 20).map((question) => ({ id: question.id, choice: question.answer }));
    const response = await pretestPost({
      request: new Request("https://ict.ocatech.workers.dev/api/pretest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://ict.ocatech.workers.dev",
          "cf-connecting-ip": "203.0.113.9",
        },
        body: JSON.stringify({ answers }),
      }),
      env,
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.feedback.source, "ai");
    assert.equal(sentModel, "openai/gpt-oss-20b");
  } finally {
    globalThis.fetch = original;
  }
});
