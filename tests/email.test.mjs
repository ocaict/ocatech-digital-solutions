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

    // 3. Verified custom-domain Resend takes priority over Apps Script.
    const okResend = await sendTransactionalEmail(
      {
        ...scriptEnv,
        RESEND_API_KEY: "re_test",
        RESEND_FROM: "OCATECH <no-reply@ocatech.com.ng>",
      },
      {
        to: "student@example.com",
        subject: "Receipt",
        text: "Hello via domain",
      },
    );
    assert.equal(okResend, true);
    assert.equal(calls.length, 2);
    assert.equal(calls[1].url, "https://api.resend.com/emails");
    assert.equal(calls[1].body.from, "OCATECH <no-reply@ocatech.com.ng>");
  } finally {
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
    // 1. Fulfil payment -> sends owner alert + student receipt with activation code via Apps Script.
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
    assert.match(sentPayloads[1].text, /\/portal\/activate\//);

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
