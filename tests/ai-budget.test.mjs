import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { AI_DAILY_CAP, consumeAiCall } from "../functions/lib/ai-budget.js";
import { onRequestPost as chatPost } from "../functions/api/chat.js";
import { onRequestPost as pretestPost } from "../functions/api/pretest.js";
import { config } from "../functions/generated/chat-facts.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
const pool = JSON.parse(fs.readFileSync(path.join(root, "data/pretest.json"), "utf8"));

function freshEnv(extra = {}) {
  const DB = createD1();
  DB.exec(schemaSql);
  return { DB, IP_SALT: "test-salt", GROQ_API_KEY: "test-key", ...extra };
}

async function fillSharedBudget(env, count = AI_DAILY_CAP) {
  await env.DB.prepare(
    `INSERT INTO usage (day, kind, ip_hash, count) VALUES (?, 'ai', 'global', ?)
     ON CONFLICT(day, kind, ip_hash) DO UPDATE SET count = excluded.count`,
  ).bind(new Date().toISOString().slice(0, 10), count).run();
}

function chatRequest() {
  return new Request("https://ict.ocatech.workers.dev/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://ict.ocatech.workers.dev" },
    body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] }),
  });
}

function pretestRequest() {
  const answers = pool.questions.slice(0, 20).map((question) => ({ id: question.id, choice: question.answer }));
  return new Request("https://ict.ocatech.workers.dev/api/pretest", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://ict.ocatech.workers.dev",
      "cf-connecting-ip": "203.0.113.20",
    },
    body: JSON.stringify({ answers }),
  });
}

test("the shared AI counter stops at 80 calls a day and fails open without D1", async () => {
  assert.equal(AI_DAILY_CAP, 80);
  assert.equal(await consumeAiCall({}), true, "missing database must not block the feature");

  const env = freshEnv();
  for (let index = 0; index < AI_DAILY_CAP; index += 1) {
    assert.equal(await consumeAiCall(env), true, `call ${index + 1} should be allowed`);
  }
  assert.equal(await consumeAiCall(env), false, "call 81 should stop");

  const row = await env.DB.prepare(
    "SELECT count FROM usage WHERE day = ? AND kind = 'ai' AND ip_hash = 'global'",
  ).bind(new Date().toISOString().slice(0, 10)).first();
  assert.equal(row.count, AI_DAILY_CAP, "the counter must not go above the cap");
});

test("when the shared AI budget is full, chat returns the WhatsApp limit reply without calling Groq", async () => {
  const env = freshEnv();
  await fillSharedBudget(env);

  const original = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    throw new Error("should not call Groq");
  };
  try {
    const response = await chatPost({ request: chatRequest(), env });
    assert.equal(response.status, 429);
    const data = await response.json();
    assert.equal(data.ok, false);
    assert.equal(data.message, config.limit);
    assert.match(data.whatsappUrl, /^https:\/\/wa\.me\//);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = original;
  }
});

test("when the shared AI budget is full, the skills check still grades and uses the written fallback", async () => {
  const env = freshEnv();
  await fillSharedBudget(env);

  const original = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    throw new Error("should not call Groq");
  };
  try {
    const response = await pretestPost({ request: pretestRequest(), env });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.ok, true);
    assert.equal(data.correct, 20);
    assert.equal(data.feedback.source, "fallback");
    assert.ok(data.feedback.text.length > 40);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = original;
  }
});

test("chat and the skills check draw from the same daily counter", async () => {
  const env = freshEnv();
  await fillSharedBudget(env, AI_DAILY_CAP - 1);

  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify({ choices: [{ message: { content: "A useful reply." } }] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    const chat = await chatPost({ request: chatRequest(), env });
    assert.equal(chat.status, 200, "the last unit goes to chat");
    assert.equal((await chat.json()).reply, "A useful reply.");

    const pretest = await pretestPost({ request: pretestRequest(), env });
    assert.equal(pretest.status, 200);
    const pretestData = await pretest.json();
    assert.equal(pretestData.feedback.source, "fallback", "pretest must not spend a unit after the cap");
    assert.equal(calls, 1, "only chat reached Groq");
  } finally {
    globalThis.fetch = original;
  }
});
