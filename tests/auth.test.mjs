import test from "node:test";
import assert from "node:assert/strict";

import {
  normalizePhone,
  hashPin,
  verifyPin,
  sha256Hex,
  timingSafeEqual,
  generateToken,
  tokenHash,
  isSameOrigin,
  clean,
  pinIterations,
} from "../functions/lib/auth.js";

const fakeRequest = (url, headers = {}) => ({
  url,
  headers: { get: (name) => headers[name] ?? null },
});

/* ---------------------------------------------------------------- */
/* Phone normalisation                                               */
/* ---------------------------------------------------------------- */

test("normalizePhone returns one canonical local form", () => {
  const expected = "08165321429";
  for (const input of [
    "08165321429",
    "0816 532 1429",
    "+2348165321429",
    "2348165321429",
    "8165321429",
    "234-816-532-1429",
  ]) {
    assert.equal(normalizePhone(input), expected, `failed for ${input}`);
  }
});

test("normalizePhone does not double-prefix an 11-digit number starting with 7 or 9", () => {
  assert.equal(normalizePhone("7032620862"), "07032620862");
  assert.equal(normalizePhone("9032620862"), "09032620862");
  // The old precedence bug turned an 11-digit value starting with 7 into 12 digits.
  assert.equal(normalizePhone("07032620862"), "07032620862");
});

test("normalizePhone returns empty string for junk", () => {
  assert.equal(normalizePhone(""), "");
  assert.equal(normalizePhone(null), "");
});

/* ---------------------------------------------------------------- */
/* Hashing                                                           */
/* ---------------------------------------------------------------- */

test("hashPin produces a self-describing PBKDF2 string with a unique salt", async () => {
  const a = await hashPin("1234");
  const b = await hashPin("1234");
  assert.match(a, /^pbkdf2-sha256\$\d+\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
  assert.notEqual(a, b, "salt must be per-user, so equal PINs must not collide");
  assert.ok(!a.includes("1234"), "the secret must not appear in the stored value");
});

test("verifyPin accepts the correct secret and rejects others", async () => {
  const stored = await hashPin("4821");
  assert.equal((await verifyPin("4821", stored)).ok, true);
  assert.equal((await verifyPin("4822", stored)).ok, false);
  assert.equal((await verifyPin("", stored)).ok, false);
});

test("verifyPin accepts a legacy sha256 hash and flags it for rehash", async () => {
  const pepper = "test-pepper";
  const legacy = await sha256Hex(`${pepper}:2468`);
  const good = await verifyPin("2468", legacy, { legacyPepper: pepper });
  assert.equal(good.ok, true);
  assert.equal(good.needsRehash, true);

  const bad = await verifyPin("2469", legacy, { legacyPepper: pepper });
  assert.equal(bad.ok, false);
});

test("verifyPin rejects malformed or empty stored values", async () => {
  for (const stored of ["", null, undefined, "not-a-hash", "pbkdf2-sha256$0$a$b", "pbkdf2-sha256$x$a$b"]) {
    const result = await verifyPin("1234", stored);
    assert.equal(result.ok, false, `should reject: ${String(stored)}`);
  }
});

test("verifyPin flags an outdated iteration count for rehash", async () => {
  const stored = await hashPin("1357", 1000);
  const result = await verifyPin("1357", stored, { iterations: 10000 });
  assert.equal(result.ok, true);
  assert.equal(result.needsRehash, true);
});

test("timingSafeEqual compares bytes correctly", () => {
  assert.equal(timingSafeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3])), true);
  assert.equal(timingSafeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4])), false);
  assert.equal(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3])), false);
});

/* ---------------------------------------------------------------- */
/* Sessions                                                          */
/* ---------------------------------------------------------------- */

test("session tokens are random and are not stored verbatim", async () => {
  const token = generateToken();
  assert.match(token, /^[0-9a-f]{64}$/);
  assert.notEqual(token, generateToken());

  const hashed = await tokenHash(token);
  assert.match(hashed, /^[0-9a-f]{64}$/);
  assert.notEqual(hashed, token);
  assert.equal(await tokenHash(token), hashed, "hashing must be deterministic");
});

/* ---------------------------------------------------------------- */
/* CSRF                                                              */
/* ---------------------------------------------------------------- */

test("isSameOrigin accepts same-origin requests", () => {
  assert.equal(
    isSameOrigin(fakeRequest("https://example.com/api/apply", { Origin: "https://example.com" })),
    true,
  );
  assert.equal(
    isSameOrigin(fakeRequest("https://example.com/api/apply", { "Sec-Fetch-Site": "same-origin" })),
    true,
  );
  assert.equal(isSameOrigin(fakeRequest("https://example.com/api/apply")), true);
});

test("isSameOrigin rejects cross-site requests", () => {
  assert.equal(
    isSameOrigin(fakeRequest("https://example.com/api/apply", { Origin: "https://evil.test" })),
    false,
  );
  assert.equal(
    isSameOrigin(fakeRequest("https://example.com/api/apply", { "Sec-Fetch-Site": "cross-site" })),
    false,
  );
});

test("hashing strength comes from PIN_ITERATIONS with a safe floor", async () => {
  // 10,000 is the measured ceiling on Workers Free, so it is also the default and floor.
  assert.equal(pinIterations({}), 10000);
  assert.equal(pinIterations({ PIN_ITERATIONS: "600000" }), 600000, "a paid plan can raise it");
  assert.equal(pinIterations({ PIN_ITERATIONS: "10" }), 10000, "nonsense values fall back, never weaken");
  assert.equal(pinIterations({ PIN_ITERATIONS: "abc" }), 10000);
});

test("a hash made at a lower count is upgraded on the next successful check", async () => {
  const stored = await hashPin("secret-password", 1000);
  const result = await verifyPin("secret-password", stored, { iterations: 600000 });
  assert.equal(result.ok, true);
  assert.equal(result.needsRehash, true, "login must rehash the row at the new strength");
});

/* ---------------------------------------------------------------- */
/* Input hygiene                                                     */
/* ---------------------------------------------------------------- */

test("clean strips newlines, trims and truncates", () => {
  assert.equal(clean("  Ada\r\nLovelace  ", 40), "Ada Lovelace");
  assert.equal(clean("abcdef", 3), "abc");
  assert.equal(clean(null), "");
});
