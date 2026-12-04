import test from "node:test";
import assert from "node:assert/strict";

import { verifyWebhookSignature } from "../functions/lib/payments.js";
import { hmacSha512Hex, generateNumericCode } from "../functions/lib/auth.js";

const SECRET = "sk_test_example_secret";

test("webhook signature accepts the exact body and secret", async () => {
  const body = JSON.stringify({ event: "charge.success", data: { reference: "OCA-1" } });
  const signature = await hmacSha512Hex(SECRET, body);
  assert.equal(await verifyWebhookSignature(body, signature, SECRET), true);
});

test("webhook signature rejects a modified body", async () => {
  const body = JSON.stringify({ event: "charge.success", data: { reference: "OCA-1", amount: 100 } });
  const signature = await hmacSha512Hex(SECRET, body);
  const tampered = body.replace("100", "1");
  assert.equal(await verifyWebhookSignature(tampered, signature, SECRET), false);
});

test("webhook signature rejects a wrong secret, a missing signature and a missing secret", async () => {
  const body = "{}";
  const signature = await hmacSha512Hex(SECRET, body);
  assert.equal(await verifyWebhookSignature(body, signature, "sk_other"), false);
  assert.equal(await verifyWebhookSignature(body, "", SECRET), false);
  assert.equal(await verifyWebhookSignature(body, signature, ""), false);
});

test("webhook signature is case-insensitive about hex encoding", async () => {
  const body = '{"event":"charge.success"}';
  const signature = await hmacSha512Hex(SECRET, body);
  assert.equal(await verifyWebhookSignature(body, signature.toUpperCase(), SECRET), true);
});

test("generateNumericCode returns the requested number of digits", () => {
  for (const length of [4, 6]) {
    for (let i = 0; i < 20; i += 1) {
      const code = generateNumericCode(length);
      assert.match(code, new RegExp(`^\\d{${length}}$`));
    }
  }
});

test("generateNumericCode is not trivially predictable", () => {
  const codes = new Set(Array.from({ length: 50 }, () => generateNumericCode(6)));
  assert.ok(codes.size > 40, "50 draws should almost never collide");
});
