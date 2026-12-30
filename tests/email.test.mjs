import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import {
  canEmailOwner,
  canEmailStudents,
  hasAppsScriptEmail,
  hasVerifiedResendSender,
  sendTransactionalEmail,
} from "../functions/lib/email.js";
import { fulfilPayment } from "../functions/lib/payments.js";
import { onRequestPost as forgotPost } from "../functions/api/auth/forgot.js";
import { onRequestPost as applyPost } from "../functions/api/apply.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");

function freshEnv(extra = {}) {
  const DB = createD1();
  DB.exec(schemaSql);
  return {
    DB,
    IP_SALT: "test-salt",
    PIN_ITERATIONS: "1000",
    ...extra,
  };
}

test("email transport priority prefers verified Resend domain, then Apps Script, then sandbox owner alerts only", async () => {
  assert.equal(hasVerifiedResendSender({ RESEND_FROM: "OCATECH <onboarding@resend.dev>" }), false);
  assert.equal(hasVerifiedResendSender({ RESEND_FROM: "OCATECH <no-reply@ocatech.com.ng>" }), true);
  assert.equal(hasAppsScriptEmail({ APPS_SCRIPT_URL: "http://insecure.test/exec", APPS_SCRIPT_SECRET: "secret" }), false);
  assert.equal(hasAppsScriptEmail({ APPS_SCRIPT_URL: "https://script.google.com/macros/s/abc/exec", APPS_SCRIPT_SECRET: "secret" }), true);

  // Resend sandbox alone allows owner notices but blocks student emails.
  const sandboxEnv = { RESEND_API_KEY: "re_test", NOTIFY_EMAIL: "owner@example.com" };
  assert.equal(canEmailOwner(sandboxEnv), true);
  assert.equal(canEmailStudents(sandboxEnv), false);

  // Apps Script unlocks student emails without any Resend key.
  const scriptEnv = {
    APPS_SCRIPT_URL: "https://script.google.com/macros/s/abc/exec",
    APPS_SCRIPT_SECRET: "relay-secret-123",
    NOTIFY_EMAIL: "ocatechskill@gmail.com",
  };
  assert.equal(canEmailOwner(scriptEnv), true);
  assert.equal(canEmailStudents(scriptEnv), true);

  const calls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };

  try {
    // 1. Sandbox-only blocks student email cleanly without calling fetch.
    const blocked = await sendTransactionalEmail(sandboxEnv, {
      to: "student@example.com",
      subject: "Receipt",
      text: "Body",
    });
    assert.equal(blocked, false);
    assert.equal(calls.length, 0);

    // 2. Apps Script sends when RESEND_FROM is unverified/absent (even if RESEND_API_KEY is present).
    const okScript = await sendTransactionalEmail(
      { ...scriptEnv, RESEND_API_KEY: "re_test" },
      {
        to: "student@example.com",
        replyTo: "reply@example.com",
        fromName: "OCATECH Test",
        subject: "Receipt",
        text: "Hello student",
      },
    );
    assert.equal(okScript, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, scriptEnv.APPS_SCRIPT_URL);
    assert.equal(calls[0].init.redirect, "follow");
    assert.deepEqual(calls[0].body, {
      secret: "relay-secret-123",
      to: "student@example.com",
      subject: "Receipt",
      text: "Hello student",
      fromName: "OCATECH Test",
      replyTo: "reply@example.com",
    });

    // 3. The Apps Script relay stays first even when a verified Resend sender is set.
    const okRelayFirst = await sendTransactionalEmail(
      {
        ...scriptEnv,
        RESEND_API_KEY: "re_test",
        RESEND_FROM: "OCATECH <no-reply@ocatech.com.ng>",
      },
      {
        to: "student@example.com",
        subject: "Receipt",
        text: "Hello via relay",
      },
    );
    assert.equal(okRelayFirst, true);
    assert.equal(calls.length, 2);
    assert.equal(calls[1].url, scriptEnv.APPS_SCRIPT_URL);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Apps Script sends count once, Resend sends do not, and a failed owner alert falls back to Resend sandbox", async () => {
  const env = freshEnv({
    APPS_SCRIPT_URL: "https://script.google.com/macros/s/relay/exec",
    APPS_SCRIPT_SECRET: "relay-secret-123",
    RESEND_API_KEY: "re_test",
    RESEND_FROM: "OCATECH <onboarding@resend.dev>",
    NOTIFY_EMAIL: "owner@example.com",
  });
  const { relayUsedToday } = await import("../functions/lib/relay-budget.js");

  const calls = [];
  let failScripts = false;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    calls.push({ url: target, body: JSON.parse(init.body) });
    if (target === env.APPS_SCRIPT_URL) {
      return failScripts
        ? new Response(JSON.stringify({ ok: false, error: "relay down" }), { status: 200 })
        : new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    if (target === "https://api.resend.com/emails") {
      return new Response(JSON.stringify({ id: "email-test" }), { status: 200 });
    }
    throw new Error(`unexpected fetch: ${target}`);
  };

  try {
    // 1. Apps Script success uses the Gmail budget once.
    const scripted = await sendTransactionalEmail(env, {
      to: "owner@example.com",
      subject: "Owner alert",
      text: "Relay body",
      allowSandboxResend: true,
    });
    assert.equal(scripted, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, env.APPS_SCRIPT_URL);
    assert.equal(await relayUsedToday(env.DB), 1);

    // 2. The relay stays first with a verified Resend domain set. When the
    // relay fails, the verified Resend sender is the next route and does not
    // touch the Gmail budget.
    failScripts = true;
    const resendEnv = { ...env, RESEND_FROM: "OCATECH <no-reply@ocatech.com.ng>" };
    const viaResend = await sendTransactionalEmail(resendEnv, {
      to: "owner@example.com",
      subject: "Owner alert",
      text: "Resend body",
      allowSandboxResend: true,
    });
    assert.equal(viaResend, true);
    assert.equal(calls.length, 3, "one failed relay call and one verified Resend call");
    assert.equal(calls[1].url, env.APPS_SCRIPT_URL);
    assert.equal(calls[2].url, "https://api.resend.com/emails");
    assert.equal(calls[2].body.from, "OCATECH <no-reply@ocatech.com.ng>");
    assert.equal(await relayUsedToday(env.DB), 1, "the failed relay send and Resend fallback add no Gmail sends");

    // 3. Apps Script failure on an owner alert falls back to Resend's sandbox sender.
    const fallback = await sendTransactionalEmail(env, {
      to: "owner@example.com",
      subject: "Owner alert fallback",
      text: "Fallback body",
      from: "OCATECH Payments <onboarding@resend.dev>",
      allowSandboxResend: true,
    });
    assert.equal(fallback, true);
    assert.equal(calls.length, 5, "one failed relay call and one sandbox Resend call");
    assert.equal(calls[3].url, env.APPS_SCRIPT_URL);
    assert.equal(calls[4].url, "https://api.resend.com/emails");
    assert.match(calls[4].body.from, /onboarding@resend\.dev/);
    assert.equal(calls[4].body.to[0], "owner@example.com");
    assert.equal(await relayUsedToday(env.DB), 1, "the failed relay send and sandbox fallback add no Gmail sends");

    // 4. Student mail with no sandbox permission does not fall back.
    const noFallback = await sendTransactionalEmail(env, {
      to: "student@example.com",
      subject: "Receipt",
      text: "Receipt body",
    });
    assert.equal(noFallback, false);
    assert.equal(calls.length, 6, "only the failed relay call was made");
    assert.equal(calls[5].url, env.APPS_SCRIPT_URL);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("a failed owner alert from the apply form still reaches the owner through Resend sandbox", async () => {
  const env = freshEnv({
    APPS_SCRIPT_URL: "https://script.google.com/macros/s/relay/exec",
    APPS_SCRIPT_SECRET: "relay-secret-123",
    RESEND_API_KEY: "re_test",
    RESEND_FROM: "OCATECH <onboarding@resend.dev>",
    NOTIFY_EMAIL: "owner@example.com",
  });

  const calls = [];
  const origFetch = globalThis.fetch;
  const origError = console.error;
  console.error = () => {};
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    calls.push({ url: target, body: JSON.parse(init.body) });
    if (target === env.APPS_SCRIPT_URL) {
      return new Response(JSON.stringify({ ok: false, error: "relay down" }), { status: 200 });
    }
    if (target === "https://api.resend.com/emails") {
      return new Response(JSON.stringify({ id: "email-test" }), { status: 200 });
    }
    throw new Error(`unexpected fetch: ${target}`);
  };

  try {
    const response = await applyPost({
      request: new Request("https://example.test/api/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          type: "learn",
          name: "Amaka Eze",
          phone: "08165321429",
          email: "amaka@example.com",
          course: "digital-marketing",
          mode: "In person",
          start: "As soon as possible",
          consent: true,
        }),
      }),
      env,
    });
    assert.equal(response.status, 200);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, env.APPS_SCRIPT_URL);
    assert.equal(calls[1].url, "https://api.resend.com/emails");
    assert.equal(calls[1].body.to[0], "owner@example.com");
    assert.match(calls[1].body.subject, /Amaka Eze/);
    const { relayUsedToday } = await import("../functions/lib/relay-budget.js");
    assert.equal(await relayUsedToday(env.DB), 0, "sandbox fallback uses no Gmail sends");
  } finally {
    console.error = origError;
    globalThis.fetch = origFetch;
  }
});

test("Apps Script URL with an account index is normalised before the request", async () => {
  const env = {
    APPS_SCRIPT_URL: "https://script.google.com/macros/u/2/s/abc/exec",
    APPS_SCRIPT_SECRET: "relay-secret-123",
  };
  let calledUrl = "";
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    calledUrl = String(url);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };

  try {
    const sent = await sendTransactionalEmail(env, {
      to: "student@example.com",
      subject: "Receipt",
      text: "Body",
    });
    assert.equal(sent, true);
    assert.equal(calledUrl, "https://script.google.com/macros/s/abc/exec");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Apps Script rejects bad secrets or non-JSON responses safely", async () => {
  const env = {
    APPS_SCRIPT_URL: "https://script.google.com/macros/s/abc/exec",
    APPS_SCRIPT_SECRET: "relay-secret-123",
  };
  const origFetch = globalThis.fetch;
  const origError = console.error;
  console.error = () => {};

  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), { status: 200 });
    assert.equal(await sendTransactionalEmail(env, { to: "a@example.com", subject: "Hi", text: "Test" }), false);

    globalThis.fetch = async () => new Response("<html>Google Sign In</html>", { status: 200 });
    assert.equal(await sendTransactionalEmail(env, { to: "a@example.com", subject: "Hi", text: "Test" }), false);
  } finally {
    console.error = origError;
    globalThis.fetch = origFetch;
  }
});

test("payment fulfilment, password reset, and apply form all send via Apps Script without Resend", async () => {
  const env = freshEnv({
    APPS_SCRIPT_URL: "https://script.google.com/macros/s/live-relay/exec",
    APPS_SCRIPT_SECRET: "super-long-relay-secret",
    NOTIFY_EMAIL: "ocatechskill@gmail.com",
  });

  env.DB.prepare(`
    INSERT INTO payments
      (reference, name, phone, email, course, course_slug, total_fee,
       amount_paid, balance_due, plan, status)
    VALUES ('OCA-GS-1', 'Chinedu Okafor', '2348165321429', 'chinedu@example.com',
            'Web Development', 'web-development', 100000, 50000, 50000, 'half', 'pending')
  `).run();

  const sentPayloads = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url) === env.APPS_SCRIPT_URL) {
      sentPayloads.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    throw new Error(`unexpected fetch: ${url}`);
  };

  try {
    // 1. Fulfil payment -> sends owner alert + student receipt with account setup link via Apps Script.
    const payRes = await fulfilPayment(env, {
      reference: "OCA-GS-1",
      channel: "transfer",
      paidAt: new Date().toISOString(),
      amountKobo: 50000 * 100,
      currency: "NGN",
    });
    assert.equal(payRes.ok, true);
    assert.equal(sentPayloads.length, 2);
    assert.equal(sentPayloads[0].to, "ocatechskill@gmail.com");
    assert.equal(sentPayloads[1].to, "chinedu@example.com");
    assert.match(sentPayloads[1].text, /\/portal\/register\//);

    // 2. Self-service password reset -> sends reset link and code via Apps Script.
    const forgotRes = await forgotPost({
      request: new Request("https://example.test/api/auth/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "chinedu@example.com" }),
      }),
      env,
    });
    assert.equal(forgotRes.status, 200);
    const forgotJson = await forgotRes.json();
    assert.equal(forgotJson.emailEnabled, true);
    assert.equal(sentPayloads.length, 3);
    assert.equal(sentPayloads[2].to, "chinedu@example.com");
    assert.match(sentPayloads[2].text, /\/portal\/reset\//);

    // 3. Apply form -> sends owner notification via Apps Script.
    const applyRes = await applyPost({
      request: new Request("https://example.test/api/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          type: "learn",
          name: "Amaka Eze",
          phone: "08165321429",
          email: "amaka@example.com",
          course: "digital-marketing",
          mode: "In person",
          start: "As soon as possible",
          consent: true,
        }),
      }),
      env,
    });
    assert.equal(applyRes.status, 200);
    assert.equal(sentPayloads.length, 4);
    assert.equal(sentPayloads[3].to, "ocatechskill@gmail.com");
    assert.equal(sentPayloads[3].replyTo, "amaka@example.com");
    assert.match(sentPayloads[3].subject, /Amaka Eze/);
  } finally {
    globalThis.fetch = origFetch;
  }
});
