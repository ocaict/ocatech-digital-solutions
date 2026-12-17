import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../functions/worker.js";

const legacyRedirects = [
  ["/learning-paths", "/paths/"],
  ["/student-portal", "/portal/"],
  ["/privacy-policy", "/privacy/"],
];

test("old public paths redirect permanently to their current pages", async () => {
  for (const [from, to] of legacyRedirects) {
    for (const path of [from, `${from}/`]) {
      const response = await worker.fetch(new Request(`https://ict.ocatech.workers.dev${path}`), {}, {});

      assert.equal(response.status, 301, `${path} should be a permanent redirect`);
      assert.equal(new URL(response.headers.get("location")).pathname, to, `${path} should point to ${to}`);
      assert.equal(response.headers.get("cache-control"), "public, max-age=3600");
    }
  }
});

test("legacy redirects run through the Worker before static asset 404 handling", () => {
  const config = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  const patterns = config.assets.run_worker_first;

  assert.ok(Array.isArray(patterns), "run_worker_first should list the redirect paths");
  for (const [from] of legacyRedirects) {
    assert.ok(patterns.includes(from), `${from} should run the Worker first`);
    assert.ok(patterns.includes(`${from}/*`), `${from}/* should run the Worker first`);
  }
});

test("the student dashboard runs through the Worker for its session check", () => {
  const config = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  assert.ok(config.assets.run_worker_first.includes("/portal"));
  assert.ok(config.assets.run_worker_first.includes("/portal/*"));
});
