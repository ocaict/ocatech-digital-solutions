import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../functions/worker.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(root, "dist");

const legacyRedirects = [
  ["/learning-paths", "/paths/"],
  ["/student-portal", "/portal/"],
  ["/privacy-policy", "/privacy/"],
  ["/portal/admin", "/staff/"],
  ["/instructor/dashboard", "/staff/"],
];

const workerOnlyPrefixes = [
  "/api/",
  "/portal",
  "/online-classroom",
  "/learning-paths",
  "/student-portal",
  "/privacy-policy",
  "/instructor/meet",
  "/instructor/dashboard",
  "/courses/",
  "/webinar",
];

function configPatterns() {
  const config = JSON.parse(readFileSync(path.join(root, "wrangler.jsonc"), "utf8"));
  return config.assets.run_worker_first;
}

/** Match a Cloudflare asset routing pattern. Only a trailing * is a wildcard. */
function patternMatches(pattern, pathname) {
  if (pattern.endsWith("*")) return pathname.startsWith(pattern.slice(0, -1));
  return pattern === pathname;
}

/** Parse the local 301 rules from the source `_redirects` file. */
function trailingSlashRules() {
  const source = readFileSync(path.join(root, "_redirects"), "utf8");
  const rules = new Map();
  for (const line of source.split(/\r?\n/)) {
    const match = line.trim().match(/^(\/[^\s]*)\s+(\/[^\s]*)\s+301$/);
    if (match) rules.set(match[1], match[2]);
  }
  return rules;
}

test("old public paths redirect permanently to their current pages", async () => {
  for (const [from, to] of legacyRedirects) {
    for (const route of [from, `${from}/`]) {
      const response = await worker.fetch(new Request(`https://ict.ocatech.workers.dev${route}`), {}, {});

      assert.equal(response.status, 301, `${route} should be a permanent redirect`);
      assert.equal(new URL(response.headers.get("location")).pathname, to, `${route} should point to ${to}`);
      assert.equal(response.headers.get("cache-control"), "public, max-age=3600");
    }
  }
});

test("legacy redirects run through the Worker before static asset 404 handling", () => {
  const patterns = configPatterns();

  assert.ok(Array.isArray(patterns), "run_worker_first should list the redirect paths");
  for (const [from] of legacyRedirects) {
    assert.ok(
      patterns.some((pattern) => patternMatches(pattern, from)),
      `${from} should run the Worker first`,
    );
    assert.ok(
      patterns.some((pattern) => patternMatches(pattern, `${from}/`)),
      `${from}/ should run the Worker first`,
    );
  }
});

test("the student dashboard runs through the Worker for its session check", () => {
  const patterns = configPatterns();
  assert.ok(patterns.some((pattern) => patternMatches(pattern, "/portal")));
  assert.ok(patterns.some((pattern) => patternMatches(pattern, "/portal/login/")));
});

test("static pages do not run the Worker first, so cached assets and _redirects serve them", () => {
  const patterns = configPatterns();
  const staticPages = [
    "/",
    "/courses",
    "/apply",
    "/fees",
    "/verify",
    "/tutorials",
    "/services",
    "/about",
    "/contact",
    "/computer-skills-check",
    "/quote",
    "/prospectus",
    "/paths",
    "/corporate-training",
    "/privacy",
    "/refund-policy",
    "/terms",
    "/payment-success",
    "/success",
    "/meet",
    "/review",
  ];

  for (const route of staticPages) {
    const handledByWorker = patterns.some((pattern) => patternMatches(pattern, route));
    assert.equal(handledByWorker, false, `${route} should not run the Worker first`);
  }

  // Paths the Worker itself serves must keep running through it.
  for (const route of ["/api/apply", "/portal", "/portal/login/", "/online-classroom", "/learning-paths/", "/student-portal", "/privacy-policy", "/instructor/meet", "/instructor/dashboard", "/portal/admin/", "/courses/", "/webinar", "/webinar/"]) {
    const handledByWorker = patterns.some((pattern) => patternMatches(pattern, route));
    const workerOwned = workerOnlyPrefixes.some((prefix) =>
      route === prefix.replace(/\/$/, "") || route.startsWith(prefix),
    );
    assert.equal(handledByWorker, true, `${route} should run the Worker first`);
    assert.equal(workerOwned, true, `${route} should be a worker-owned path`);
  }
});

test("every top-level page without a trailing slash redirects with 301", () => {
  if (!existsSync(distDir)) {
    assert.fail("dist/ is missing. Run node tools/build.mjs before the tests.");
  }
  const rules = trailingSlashRules();
  const topLevelPages = readdirSync(distDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `/${entry.name}`)
    .filter((route) => existsSync(path.join(distDir, route, "index.html")))
    .filter((route) => !["/portal", "/portal/login", "/portal/admin", "/portal/activate", "/portal/reset"].includes(route));

  for (const route of topLevelPages) {
    assert.equal(rules.get(route), `${route}/`, `${route} needs a 301 redirect in _redirects`);
  }
});

test("worker-owned paths redirect without relying on _redirects", async () => {
  for (const route of ["/learning-paths", "/student-portal", "/privacy-policy", "/online-classroom", "/instructor/meet", "/portal/admin", "/instructor/dashboard"]) {
    const response = await worker.fetch(new Request(`https://ict.ocatech.workers.dev${route}`), {}, {});
    assert.equal(response.status, 301, `${route} should redirect`);
  }
});
