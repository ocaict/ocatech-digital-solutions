import {
  key as answerKey, questions, meta, bandHeadings, bandReasons, systemPrompt, fallback,
} from "../generated/pretest-key.mjs";
import { config } from "../generated/chat-facts.mjs";
import { resolveGroqModel } from "../lib/groq-models.js";
import { consumeAiCall } from "../lib/ai-budget.js";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const DAILY_LIMIT = 40;
const CERTIFICATE = "certificate-in-computer-application";
const BANNED_REPLY = /₦|\bnaira\b|\b(?:fees?|prices?|pricing|discounts?|salar(?:y|ies)|placement|guarantee[ds]?)\b|\bjobs?\b/i;

const jsonResponse = (body, status = 200, extraHeaders = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders },
});

const badRequest = (message) => jsonResponse({ ok: false, message }, 400);

async function hashIp(request, salt) {
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown";
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${ip}`));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function overLimit(env, ipHash) {
  if (!env.DB) return false;
  const day = new Date().toISOString().slice(0, 10);
  const row = await env.DB.prepare("SELECT count FROM usage WHERE day = ? AND kind = ? AND ip_hash = ?")
    .bind(day, "pretest", ipHash).first();
  if (row && row.count >= DAILY_LIMIT) return true;
  await env.DB.prepare(`INSERT INTO usage (day, kind, ip_hash, count) VALUES (?, ?, ?, 1)
    ON CONFLICT(day, kind, ip_hash) DO UPDATE SET count = count + 1`)
    .bind(day, "pretest", ipHash).run();
  return false;
}

function cleanAnswers(raw) {
  if (!Array.isArray(raw) || raw.length > meta.questionCount) return null;
  const seen = new Map();
  for (const item of raw) {
    const id = typeof item?.id === "string" ? item.id : "";
    const choice = item?.choice;
    if (!Object.hasOwn(answerKey, id)) return null;
    if (!Number.isInteger(choice) || choice < 0 || choice >= questions[id].options.length) return null;
    if (!seen.has(id)) seen.set(id, choice);
  }
  return seen;
}

export function gradeAnswers(answers) {
  const total = meta.questionCount;
  const topics = Object.entries(meta.blueprint).map(([id, count]) => ({
    id,
    label: meta.topicLabels[id] || id,
    correct: 0,
    total: count,
  }));
  const byTopic = new Map(topics.map((topic) => [topic.id, topic]));
  let correct = 0;
  const review = [];
  for (const [id, choice] of answers) {
    const question = questions[id];
    const isCorrect = answerKey[id] === choice;
    if (isCorrect) {
      correct += 1;
      const topic = byTopic.get(question.topic);
      if (topic) topic.correct += 1;
    }
    review.push({
      id,
      prompt: question.prompt,
      choice,
      answer: answerKey[id],
      correct: isCorrect,
      explain: question.explain,
    });
  }
  const percent = Math.round((correct / total) * 100);
  const band = percent >= meta.passMark ? "ready" : percent >= 60 ? "close" : "not-yet";
  return { correct, total, percent, band, passed: percent >= meta.passMark, topics, review };
}

function weakestTopic(topics) {
  let weakest = topics[0];
  for (const topic of topics) {
    const ratio = topic.total ? topic.correct / topic.total : 0;
    const weakestRatio = weakest.total ? weakest.correct / weakest.total : 0;
    if (ratio < weakestRatio) weakest = topic;
  }
  return weakest.label;
}

function courseFor(slug) {
  if (!slug || !config.courseSlugs.includes(slug)) return null;
  const course = config.courseCatalog[slug];
  return { slug, title: course?.title || slug };
}

function fallbackNote(band, correct, courseTitle, weak) {
  return String(fallback[band] || fallback["not-yet"])
    .replaceAll("{correct}", String(correct))
    .replaceAll("{total}", String(meta.questionCount))
    .replaceAll("{course}", courseTitle)
    .replaceAll("{weak}", weak);
}

function whatsappUrl(percent) {
  const text = `Hello OCATECH, I took the computer skills check and scored ${percent}%. I would like advice on which course to start with.`;
  return `https://wa.me/${config.whatsappNumber}?text=${encodeURIComponent(text)}`;
}

async function instructorNote({ env, correct, total, percent, topics, chosen, timedOut, weak }) {
  if (timedOut || !env.GROQ_API_KEY) return null;
  if (!(await consumeAiCall(env))) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const topicLines = topics.map((topic) => `${topic.label}: ${topic.correct} of ${topic.total} correct`).join("\n");
    const userMessage = `Student result\nScore: ${correct} of ${total} (${percent}%).\nChosen course: ${chosen ? chosen.title : "not chosen"}.\nWeakest topic: ${weak}.\nTopic results:\n${topicLines}`;
    const model = await resolveGroqModel(env);
    const response = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userMessage }],
        temperature: 0.55,
        max_tokens: 220,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!response.ok) return null;
    const payload = await response.json();
    const text = payload?.choices?.[0]?.message?.content?.trim();
    if (!text || text.length < 40 || text.length > 1400) return null;
    if (BANNED_REPLY.test(text)) return null;
    return text;
  } catch {
    return null;
  }
}

export async function onRequestPost(context) {
  const started = Date.now();
  const { request, env } = context;
  const log = (status) => console.log(JSON.stringify({ route: "pretest", status, ms: Date.now() - started }));

  let payload;
  try {
    payload = await request.json();
  } catch {
    log("invalid");
    return badRequest("Please send your answers as JSON.");
  }

  const answers = cleanAnswers(payload?.answers);
  if (!answers) {
    log("invalid");
    return badRequest("Some answers were not recognised. Please reload the page and try again.");
  }

  let courseSlug = null;
  if (payload?.course !== undefined && payload?.course !== null && payload?.course !== "") {
    if (typeof payload.course !== "string" || !config.courseSlugs.includes(payload.course)) {
      log("invalid");
      return badRequest("That course was not recognised. Please choose a course from the list.");
    }
    courseSlug = payload.course;
  }

  if (payload?.elapsedSeconds !== undefined) {
    const elapsed = payload.elapsedSeconds;
    if (!Number.isInteger(elapsed) || elapsed < 0 || elapsed > meta.timeLimitSeconds) {
      log("invalid");
      return badRequest("That attempt did not look valid. Please reload the page and try again.");
    }
  }

  const timedOut = payload?.timedOut === true;

  let limited = false;
  try {
    if (env.DB) limited = await overLimit(env, await hashIp(request, env.IP_SALT || "local"));
  } catch {
    log("rate-limit-error");
  }
  if (limited) {
    log("limit");
    return jsonResponse({
      ok: false,
      message: "You have reached today’s limit for the skills check. Please try again tomorrow.",
    }, 429);
  }

  const graded = gradeAnswers(answers);
  const chosen = courseFor(courseSlug);
  const recommendedSlug = graded.passed ? (chosen ? chosen.slug : null) : CERTIFICATE;
  const recommended = courseFor(recommendedSlug);
  const weak = weakestTopic(graded.topics);

  const note = await instructorNote({
    env,
    correct: graded.correct,
    total: graded.total,
    percent: graded.percent,
    topics: graded.topics,
    chosen,
    timedOut,
    weak,
  });

  const feedbackText = note || fallbackNote(graded.band, graded.correct, (recommended || chosen || { title: "Certificate in Computer Application" }).title, weak);

  log("ok");
  return jsonResponse({
    ok: true,
    correct: graded.correct,
    total: graded.total,
    percent: graded.percent,
    band: graded.band,
    bandHeading: bandHeadings[graded.band],
    bandReason: bandReasons[graded.band],
    passed: graded.passed,
    passMark: meta.passMark,
    topics: graded.topics,
    recommended,
    chosen,
    review: graded.review,
    timedOut,
    feedback: { text: feedbackText, source: note ? "ai" : "fallback" },
    whatsappUrl: whatsappUrl(graded.percent),
  });
}
