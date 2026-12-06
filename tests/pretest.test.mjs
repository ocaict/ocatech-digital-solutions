import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { onRequestPost, gradeAnswers } from "../functions/api/pretest.js";
import { key, meta } from "../functions/generated/pretest-key.mjs";
import { drawQuestions, formatClock } from "../assets/js/pretest.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pool = JSON.parse(fs.readFileSync(path.join(root, "data/pretest.json"), "utf8"));
const schemaSql = fs.readFileSync(path.join(root, "db/schema.sql"), "utf8");

function mulberry32(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function freshEnv(extra = {}) {
  const DB = createD1();
  DB.exec(schemaSql);
  return { DB, IP_SALT: "test-salt", ...extra };
}

function correctAnswers() {
  return pool.questions.map((question) => ({ id: question.id, choice: question.answer }));
}

function answersFor(correctCount) {
  return correctAnswers().slice(0, correctCount);
}

function request(body, ip = "203.0.113.7") {
  return new Request("https://ict.ocatech.workers.dev/api/pretest", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://ict.ocatech.workers.dev",
      "cf-connecting-ip": ip,
    },
    body: JSON.stringify(body),
  });
}

async function post(body, env = freshEnv(), ip) {
  const response = await onRequestPost({ request: request(body, ip), env });
  return { status: response.status, body: await response.json() };
}

function stubGroq(reply) {
  const original = globalThis.fetch;
  globalThis.fetch = async () => (typeof reply === "function" ? reply() : new Response(JSON.stringify({
    choices: [{ message: { content: reply } }],
  }), { status: 200, headers: { "Content-Type": "application/json" } }));
  return () => { globalThis.fetch = original; };
}

const GOOD_NOTE = "You scored well on computer basics and mouse work, but shortcuts need a little more practice. Start the course you chose and keep a short list of the three shortcuts you use most, then try them without looking. Bring your questions to the first class, where an instructor will help you fill the small gaps. You are ready to begin.";

test("pool is valid and complete", () => {
  assert.equal(pool.questions.length, 60);
  assert.equal(pool.questionCount, 25);
  assert.equal(pool.timeLimitSeconds, 1500);
  assert.equal(pool.passMark, 80);
  assert.equal(Object.values(pool.blueprint).reduce((sum, n) => sum + n, 0), 25);
  const ids = new Set();
  for (const question of pool.questions) {
    assert.ok(!ids.has(question.id), `${question.id} is duplicated`);
    ids.add(question.id);
    assert.equal(question.options.length, 4);
    assert.equal(new Set(question.options).size, 4);
    assert.ok(Number.isInteger(question.answer) && question.answer >= 0 && question.answer <= 3);
    assert.ok(question.explain.length > 20);
  }
  assert.equal(Object.keys(key).length, 60);
});

test("draw takes 25 unique questions and respects the blueprint", () => {
  const drawn = drawQuestions(pool, mulberry32(7));
  assert.equal(drawn.length, 25);
  assert.equal(new Set(drawn.map((question) => question.id)).size, 25);
  const counts = {};
  for (const question of drawn) counts[question.topic] = (counts[question.topic] || 0) + 1;
  assert.deepEqual(counts, pool.blueprint);
  for (const question of drawn) {
    assert.deepEqual([...question.order].sort(), [0, 1, 2, 3]);
  }
});

test("draws differ between attempts but repeat with the same random sequence", () => {
  const first = drawQuestions(pool, mulberry32(1)).map((question) => question.id).join(",");
  const second = drawQuestions(pool, mulberry32(2)).map((question) => question.id).join(",");
  const repeat = drawQuestions(pool, mulberry32(1)).map((question) => question.id).join(",");
  assert.notEqual(first, second);
  assert.equal(first, repeat);
});

test("draws keep a mix of easy and medium questions", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const drawn = drawQuestions(pool, mulberry32(seed));
    const easy = drawn.filter((question) => question.level === "easy").length;
    assert.ok(easy >= 13 && easy <= 22, `seed ${seed} gave ${easy} easy questions`);
  }
});

test("grading passes at exactly 80 percent and fails one mark below", async () => {
  const passed = await post({ answers: answersFor(20) });
  assert.equal(passed.status, 200);
  assert.equal(passed.body.ok, true);
  assert.equal(passed.body.correct, 20);
  assert.equal(passed.body.total, 25);
  assert.equal(passed.body.percent, 80);
  assert.equal(passed.body.passed, true);
  assert.equal(passed.body.band, "ready");
  assert.equal(passed.body.passMark, 80);

  const failed = await post({ answers: answersFor(19) });
  assert.equal(failed.body.percent, 76);
  assert.equal(failed.body.passed, false);
  assert.equal(failed.body.band, "close");
  assert.equal(failed.body.recommended.slug, "certificate-in-computer-application");
});

test("the band changes wording only, never the mark", async () => {
  const middle = await post({ answers: answersFor(15) });
  assert.equal(middle.body.passed, false);
  assert.equal(middle.body.band, "close");
  assert.equal(middle.body.bandHeading, "You are close, and a foundation course will get you there");

  const low = await post({ answers: [] });
  assert.equal(low.body.correct, 0);
  assert.equal(low.body.percent, 0);
  assert.equal(low.body.band, "not-yet");
  assert.equal(low.body.passed, false);
});

test("a passed student is sent to the course they chose", async () => {
  const result = await post({ answers: answersFor(22), course: "graphic-design" });
  assert.equal(result.body.passed, true);
  assert.equal(result.body.recommended.slug, "graphic-design");
  assert.equal(result.body.recommended.title, "Graphic Design");
  assert.equal(result.body.chosen.slug, "graphic-design");
});

test("a passed student with no course chosen gets no forced recommendation", async () => {
  const result = await post({ answers: answersFor(22) });
  assert.equal(result.body.recommended, null);
  assert.equal(result.body.chosen, null);
});

test("topic counts add up to 25 and missing answers count wrong", async () => {
  const partial = await post({ answers: answersFor(10) });
  assert.equal(partial.body.topics.reduce((sum, topic) => sum + topic.total, 0), 25);
  assert.equal(partial.body.topics.reduce((sum, topic) => sum + topic.correct, 0), 10);
  assert.equal(partial.body.review.length, 10);
  const explained = partial.body.review[0];
  assert.ok(explained.explain.length > 20);
  assert.ok(Number.isInteger(explained.answer));
});

test("bad payloads are rejected without a stack trace", async () => {
  assert.equal((await post({ answers: "nope" })).status, 400);
  assert.equal((await post({ answers: [{ id: "not-a-question", choice: 0 }] })).status, 400);
  assert.equal((await post({ answers: [{ id: "basics-01", choice: 9 }] })).status, 400);
  assert.equal((await post({ answers: Array.from({ length: 26 }, (_, i) => ({ id: "basics-01", choice: i })) })).status, 400);
  assert.equal((await post({ answers: [], course: "not-a-course" })).status, 400);
  assert.equal((await post({ answers: [], elapsedSeconds: 1501 })).status, 400);
  const body = await post({ answers: "nope" });
  assert.ok(!/at .*\.js:\d+/.test(JSON.stringify(body.body)));
});

test("duplicate answers keep the first choice", async () => {
  const question = pool.questions[0];
  const wrong = (question.answer + 1) % 4;
  const result = await post({ answers: [
    { id: question.id, choice: question.answer },
    { id: question.id, choice: wrong },
  ] });
  assert.equal(result.body.correct, 1);
});

test("answers are graded against the original option index, not the shown order", async () => {
  const drawn = drawQuestions(pool, mulberry32(11));
  const answers = drawn.slice(0, 25).map((question) => ({
    id: question.id,
    choice: question.answer,
  }));
  const result = await post({ answers });
  assert.equal(result.body.correct, 25);
  assert.equal(result.body.percent, 100);
});

test("an AI note is used when Groq answers", async () => {
  const restore = stubGroq(GOOD_NOTE);
  try {
    const result = await post({ answers: answersFor(20), course: "graphic-design" }, freshEnv({ GROQ_API_KEY: "test-key" }));
    assert.equal(result.body.feedback.source, "ai");
    assert.equal(result.body.feedback.text, GOOD_NOTE);
  } finally {
    restore();
  }
});

test("a slow or broken Groq call falls back without failing the result", async () => {
  const cases = [
    async () => { throw new Error("network down"); },
    async () => new Response("nope", { status: 500 }),
    async () => new Response(JSON.stringify({ choices: [{ message: { content: "" } }] }), { status: 200 }),
    async () => new Response(JSON.stringify({ choices: [{ message: { content: "Ask about our fees and 100% job placement." } }] }), { status: 200 }),
  ];
  for (const handler of cases) {
    const restore = stubGroq(handler);
    try {
      const result = await post({ answers: answersFor(20) }, freshEnv({ GROQ_API_KEY: "test-key" }));
      assert.equal(result.status, 200);
      assert.equal(result.body.ok, true);
      assert.equal(result.body.feedback.source, "fallback");
      assert.ok(result.body.feedback.text.length > 40);
    } finally {
      restore();
    }
  }
});

test("a submission cut off by the clock skips the AI note", async () => {
  let called = false;
  const restore = stubGroq(() => {
    called = true;
    return new Response(JSON.stringify({ choices: [{ message: { content: GOOD_NOTE } }] }), { status: 200 });
  });
  try {
    const result = await post({ answers: answersFor(18), timedOut: true }, freshEnv({ GROQ_API_KEY: "test-key" }));
    assert.equal(called, false);
    assert.equal(result.body.timedOut, true);
    assert.equal(result.body.feedback.source, "fallback");
  } finally {
    restore();
  }
});

test("the daily limit stops the 41st attempt", async () => {
  const env = freshEnv();
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const result = await post({ answers: [] }, env);
    assert.equal(result.status, 200, `attempt ${attempt + 1}`);
  }
  const blocked = await post({ answers: [] }, env);
  assert.equal(blocked.status, 429);
  assert.match(blocked.body.message, /today/i);
});

test("the client never ships the answer key or explanations", () => {
  const publicFile = path.join(root, "dist/assets/pretest-data.json");
  if (!fs.existsSync(publicFile)) return;
  const publicPool = JSON.parse(fs.readFileSync(publicFile, "utf8"));
  for (const question of publicPool.questions) {
    assert.ok(!Object.hasOwn(question, "answer"));
    assert.ok(!Object.hasOwn(question, "explain"));
  }
});

test("clock formatting is stable", () => {
  assert.equal(formatClock(1500 * 1000), "25:00");
  assert.equal(formatClock(61 * 1000), "1:01");
  assert.equal(formatClock(0), "0:00");
  assert.equal(formatClock(-5000), "0:00");
});
