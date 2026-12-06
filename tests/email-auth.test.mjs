import test from "node:test";
import assert from "node:assert/strict";

import {
  validatePassword,
  normalizeEmail,
  isValidEmail,
  generateRecoveryCode,
  normalizeRecoveryCode,
  consumeAuthToken,
  issueAuthToken,
} from "../functions/lib/auth.js";

/* ---------------------------------------------------------------- */
/* Email normalisation and validation                               */
/* ---------------------------------------------------------------- */

test("normalizeEmail trims, lowercases and caps the length", () => {
  assert.equal(normalizeEmail("  Ada@Example.COM "), "ada@example.com");
  assert.equal(normalizeEmail(null), "");
  assert.equal(normalizeEmail(undefined), "");
  assert.equal(normalizeEmail(`${"a".repeat(300)}@x.com`).length, 254);
});

test("isValidEmail accepts normal addresses and rejects malformed ones", () => {
  assert.equal(isValidEmail("ada@example.com"), true);
  assert.equal(isValidEmail("ada.lovelace+edu@sub.example.co.uk"), true);
  assert.equal(isValidEmail("ada@example"), false);
  assert.equal(isValidEmail("ada @example.com"), false);
  assert.equal(isValidEmail(""), false);
  assert.equal(isValidEmail("@example.com"), false);
});

test("email comparison is case-insensitive", () => {
  assert.equal(normalizeEmail("ADA@Example.com"), normalizeEmail("ada@example.COM"));
});

/* ---------------------------------------------------------------- */
/* Strong password policy (8+ chars, upper/lower/number/symbol)     */
/* ---------------------------------------------------------------- */

test("passwords shorter than 8 characters are rejected", () => {
  assert.match(validatePassword("short"), /at least 8/);
  assert.match(validatePassword("Ab1!xyz"), /at least 8/);
});

test("strong 8-character and longer passwords are accepted", () => {
  assert.equal(validatePassword("Mango@26"), "");
  assert.equal(validatePassword("Harbour!1"), "");
  assert.equal(validatePassword("Purple#Cactus26"), "");
});

test("passwords missing uppercase, lowercase, number, symbol, or with repeated runs are rejected", () => {
  assert.match(validatePassword("harbour!1"), /uppercase, lowercase, a number, and a symbol/);
  assert.match(validatePassword("HARBOUR!1"), /uppercase, lowercase, a number, and a symbol/);
  assert.match(validatePassword("Harbour!x"), /uppercase, lowercase, a number, and a symbol/);
  assert.match(validatePassword("Harbour12"), /uppercase, lowercase, a number, and a symbol/);
  assert.match(validatePassword("Harbour 12"), /uppercase, lowercase, a number, and a symbol/);
  assert.match(validatePassword("AAAAbb1!"), /four or more times/);
});

test("passwords longer than 128 characters are rejected", () => {
  assert.match(validatePassword(`Aa1!${"x".repeat(125)}`), /128/);
});

test("known-weak passwords are rejected regardless of case", () => {
  assert.match(validatePassword("Password1!"), /too common/);
  assert.match(validatePassword("Admin@123"), /too common/);
});

test("the email local part may not appear in the password", () => {
  assert.match(
    validatePassword("Ada.lovelace@26", { email: "ada.lovelace@example.com" }),
    /email address/,
  );
});

test("very short local parts are not enforced, to avoid false rejections", () => {
  assert.equal(validatePassword("Harbour!26", { email: "ad@example.com" }), "");
});

test("the centre name may not appear in the password", () => {
  assert.match(validatePassword("OcaTech@26"), /centre name/);
});

test("password validation never throws on odd input", () => {
  assert.doesNotThrow(() => validatePassword(undefined));
  assert.doesNotThrow(() => validatePassword(null));
  assert.doesNotThrow(() => validatePassword(12345));
});

/* ---------------------------------------------------------------- */
/* One-time activation codes                                         */
/* ---------------------------------------------------------------- */

test("recovery codes use two groups of five unambiguous characters", () => {
  const code = generateRecoveryCode(2, 5);
  assert.match(code, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  assert.ok(!/[IO01]/.test(code), "codes omit I, O, 0 and 1");
});

test("recovery codes are not trivially predictable", () => {
  const codes = new Set(Array.from({ length: 500 }, () => generateRecoveryCode(2, 5)));
  assert.ok(codes.size > 495, `expected near-unique codes, got ${codes.size}`);
});

test("normalizeRecoveryCode strips dashes, spaces and case", () => {
  assert.equal(normalizeRecoveryCode("abcde-fghjk"), "ABCDEFGHJK");
  assert.equal(normalizeRecoveryCode("ABCDE FGHJK"), "ABCDEFGHJK");
  assert.equal(normalizeRecoveryCode("  ab-cd-ef  "), "ABCDEF");
  assert.equal(normalizeRecoveryCode(null), "");
});

/* ---------------------------------------------------------------- */
/* Token storage                                                     */
/* ---------------------------------------------------------------- */

function makeTokenDb() {
  const rows = [];
  let nextId = 1;

  const db = {
    prepare(sql) {
      const statement = {
        params: [],
        bind(...values) {
          statement.params = values;
          return statement;
        },
        async run() {
          if (/^DELETE FROM auth_tokens/i.test(sql)) {
            const [studentId, kind] = statement.params;
            for (let i = rows.length - 1; i >= 0; i -= 1) {
              if (rows[i].student_id === studentId && rows[i].kind === kind && !rows[i].used_at) {
                rows.splice(i, 1);
              }
            }
            return { meta: { changes: 1 } };
          }
          if (/^INSERT INTO auth_tokens/i.test(sql)) {
            const [studentId, kind, tokenHash, expiresAt] = statement.params;
            rows.push({
              id: nextId++,
              student_id: studentId,
              kind,
              token_hash: tokenHash,
              expires_at: expiresAt,
              used_at: null,
            });
            return { meta: { changes: 1 } };
          }
          if (/^UPDATE auth_tokens SET used_at/i.test(sql)) {
            const [id] = statement.params;
            const row = rows.find((r) => r.id === id);
            if (!row || row.used_at) return { meta: { changes: 0 } };
            row.used_at = new Date().toISOString();
            return { meta: { changes: 1 } };
          }
          // Housekeeping statements are irrelevant to these tests.
          return { meta: { changes: 0 } };
        },
        async first() {
          if (/^SELECT id, student_id, kind, expires_at FROM auth_tokens/i.test(sql)) {
            const [hash] = statement.params;
            const row = rows.find((r) => r.token_hash === hash && !r.used_at);
            return row ? { ...row } : null;
          }
          throw new Error(`unexpected select: ${sql}`);
        },
      };
      return statement;
    },
  };

  return { db, rows };
}

test("issuing a token stores only its hash, never the code", async () => {
  const { db, rows } = makeTokenDb();
  const issued = await issueAuthToken(db, "OCA-2026-001", "activate", 60_000);

  assert.equal(rows.length, 1);
  assert.notEqual(rows[0].token_hash, issued.code);
  assert.ok(!rows[0].token_hash.includes(issued.code.replace("-", "")));
  assert.equal(rows[0].student_id, "OCA-2026-001");
  assert.equal(rows[0].kind, "activate");
});

test("a valid code can be redeemed exactly once", async () => {
  const { db } = makeTokenDb();
  const issued = await issueAuthToken(db, "OCA-2026-002", "activate", 60_000);

  const first = await consumeAuthToken(db, issued.code, ["activate"]);
  assert.ok(first);
  assert.equal(first.student_id, "OCA-2026-002");

  const second = await consumeAuthToken(db, issued.code, ["activate"]);
  assert.equal(second, null, "replay must fail");
});

test("a code is rejected for the wrong student", async () => {
  const { db } = makeTokenDb();
  const issued = await issueAuthToken(db, "OCA-2026-003", "reset", 60_000);

  const wrong = await consumeAuthToken(db, issued.code, ["reset"], "OCA-2026-999");
  assert.equal(wrong, null);
});

test("a code is rejected for the wrong purpose", async () => {
  const { db } = makeTokenDb();
  const issued = await issueAuthToken(db, "OCA-2026-004", "activate", 60_000);

  const wrongKind = await consumeAuthToken(db, issued.code, ["reset"]);
  assert.equal(wrongKind, null);
});

test("an expired code is rejected", async () => {
  const { db } = makeTokenDb();
  const issued = await issueAuthToken(db, "OCA-2026-005", "activate", -1000);

  const result = await consumeAuthToken(db, issued.code, ["activate"]);
  assert.equal(result, null);
});

test("issuing a second code invalidates the first", async () => {
  const { db } = makeTokenDb();
  const first = await issueAuthToken(db, "OCA-2026-006", "activate", 60_000);
  const second = await issueAuthToken(db, "OCA-2026-006", "activate", 60_000);

  assert.equal(await consumeAuthToken(db, first.code, ["activate"]), null);
  assert.ok(await consumeAuthToken(db, second.code, ["activate"]));
});

test("short or empty codes are rejected without a database call", async () => {
  const { db } = makeTokenDb();
  assert.equal(await consumeAuthToken(db, "", ["activate"]), null);
  assert.equal(await consumeAuthToken(db, "ABC", ["activate"]), null);
  assert.equal(await consumeAuthToken(db, null, ["activate"]), null);
});
