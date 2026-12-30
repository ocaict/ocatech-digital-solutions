import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createD1 } from "./helpers/d1.mjs";
import worker from "../functions/worker.js";
import { createAccountSession } from "../functions/lib/accounts.js";
import { createAdminSession } from "../functions/lib/auth.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(root, "dist");
const schemaSql = readFileSync(path.join(root, "db", "schema.sql"), "utf8");

const removedPaths = [
  "/paths", "/paths/",
  "/learning-paths", "/learning-paths/",
  "/student-portal", "/student-portal/",
  "/privacy-policy", "/privacy-policy/",
  "/portal/admin", "/portal/admin/",
  "/instructor/dashboard", "/instructor/dashboard/",
  "/instructor/meet", "/instructor/meet/",
  "/online-classroom", "/online-classroom/",
  "/webinar", "/webinar/",
  "/webinar/join", "/webinar/join/",
  "/meet", "/meet/",
];

const workerOnlyPrefixes = ["/api/", "/portal", "/courses/", "/staff"];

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

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  return {
    DB,
    ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
  };
}

test("old paths and pages are gone, with no redirects", async () => {
  for (const route of removedPaths) {
    const response = await worker.fetch(new Request(`https://ict.ocatech.workers.dev${route}`), freshEnv(), {});
    assert.equal(response.status, 404, `${route} should be a normal 404`);
    assert.equal(response.headers.get("location"), null, `${route} should not redirect`);
  }

  const redirectsFile = readFileSync(path.join(root, "_redirects"), "utf8");
  for (const word of ["webinar", "/meet", "/review"]) {
    assert.ok(!redirectsFile.includes(word), `_redirects should not mention ${word}`);
  }

  const sitemap = readFileSync(path.join(distDir, "sitemap.xml"), "utf8");
  for (const route of ["/webinar/", "/paths/", "/learning-paths", "/student-portal", "/privacy-policy", "/meet/", "/online-classroom"]) {
    assert.ok(!sitemap.includes(route), `sitemap should not list ${route}`);
  }
  assert.ok(!existsSync(path.join(distDir, "webinar")), "old webinar pages should not build");
  assert.ok(!existsSync(path.join(distDir, "meet")), "old meet page should not build");
});

test("the student dashboard runs through the Worker for its session check", () => {
  const patterns = configPatterns();
  assert.ok(patterns.some((pattern) => patternMatches(pattern, "/portal")));
  assert.ok(patterns.some((pattern) => patternMatches(pattern, "/portal/login/")));
  assert.ok(patterns.some((pattern) => patternMatches(pattern, "/staff")));
  assert.ok(patterns.some((pattern) => patternMatches(pattern, "/staff/")));
});

test("every route runs through the Worker first so the published catalogue stays live", () => {
  const patterns = configPatterns();
  assert.ok(patterns.includes("/*"), "run_worker_first should cover every route");

  for (const route of ["/api/apply", "/portal", "/portal/login/", "/courses", "/courses/", "/staff", "/staff/"]) {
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
    .filter((route) => !["/portal", "/portal/login", "/portal/admin", "/portal/reset"].includes(route));

  for (const route of topLevelPages) {
    assert.equal(rules.get(route), `${route}/`, `${route} needs a 301 redirect in _redirects`);
  }
});

test("retired quote and activation links redirect to their new homes", async () => {
  const rules = trailingSlashRules();
  assert.equal(rules.get("/quote"), "/services/#quote");
  assert.equal(rules.get("/quote/"), "/services/#quote");
  assert.equal(rules.get("/portal/activate"), "/portal/reset/");
  assert.equal(rules.get("/portal/activate/"), "/portal/reset/");
  assert.ok(!existsSync(path.join(distDir, "quote")), "quote page should not build");
  assert.ok(!existsSync(path.join(distDir, "portal", "activate")), "activate page should not build");

  // The Worker redirects directly, with no trailing-slash hop in front.
  const directTargets = {
    "/quote": "/services/#quote",
    "/quote/": "/services/#quote",
    "/portal/activate": "/portal/reset/",
    "/portal/activate/": "/portal/reset/",
    "/fees": "/courses/",
    "/fees/": "/courses/",
    "/prospectus": "/courses/",
    "/prospectus/": "/courses/",
  };
  const env = freshEnv();
  for (const [route, target] of Object.entries(directTargets)) {
    const res = await worker.fetch(new Request(`https://ict.ocatech.workers.dev${route}`), env, {});
    assert.equal(res.status, 301, `${route} should redirect with 301`);
    assert.equal(new URL(res.headers.get("location")).pathname + new URL(res.headers.get("location")).hash, target, `${route} should go straight to ${target}`);
  }
});

test("each role goes to its own area from the staff and sign-in pages", async () => {
  const env = freshEnv();
  env.DB.prepare("INSERT INTO accounts (id, email, name, password_hash, status, email_verified_at) VALUES (1, 'ada@example.com', 'Ada', 'h', 'active', datetime('now'))").run();
  env.DB.prepare("INSERT INTO staff (staff_id, name, email, role, active) VALUES ('STF-1', 'Owner', 'owner@example.com', 'owner', 1)").run();
  const learnerCookie = `__Host-ocatech_portal_session=${await createAccountSession(env.DB, 1)}`;
  const staffToken = await createAdminSession(env.DB, { role: "owner", staffId: "STF-1", actor: "Owner (owner)" });
  const staffCookie = `__Host-ocatech_admin_session=${staffToken}`;
  const get = (pathname, cookie = "") => new Request(`https://ict.ocatech.workers.dev${pathname}`, { headers: cookie ? { Cookie: cookie } : {} });
  const go = (pathname, cookie) => worker.fetch(get(pathname, cookie), env, {});

  // Guest: sign in first.
  let res = await go("/staff/");
  assert.equal(res.status, 302);
  assert.equal(new URL(res.headers.get("location")).pathname + new URL(res.headers.get("location")).search, "/portal/login/?next=%2Fstaff%2F");

  res = await go("/portal/");
  assert.equal(res.status, 302);
  assert.equal(new URL(res.headers.get("location")).pathname, "/portal/login/");

  // Learner: no staff area; sign-in page leads to the learning home.
  res = await go("/staff/", learnerCookie);
  assert.equal(res.status, 302);
  assert.equal(new URL(res.headers.get("location")).pathname, "/portal/");

  res = await go("/portal/login/", learnerCookie);
  assert.equal(res.status, 302);
  assert.equal(new URL(res.headers.get("location")).pathname, "/portal/");

  res = await go("/portal/login/?next=%2Fportal%2Fcourses%2F", learnerCookie);
  assert.equal(res.status, 302);
  assert.equal(new URL(res.headers.get("location")).pathname, "/portal/courses/");

  res = await go("/portal/login/?next=%2Fstaff%2F", learnerCookie);
  assert.equal(res.status, 302);
  assert.equal(new URL(res.headers.get("location")).pathname, "/portal/");

  // Staff: no learner pages; sign-in page leads to the staff area.
  res = await go("/portal/", staffCookie);
  assert.equal(res.status, 302);
  assert.equal(new URL(res.headers.get("location")).pathname, "/staff/");

  res = await go("/portal/profile/", staffCookie);
  assert.equal(res.status, 302);
  assert.equal(new URL(res.headers.get("location")).pathname, "/staff/");

  res = await go("/portal/login/", staffCookie);
  assert.equal(res.status, 302);
  assert.equal(new URL(res.headers.get("location")).pathname, "/staff/");
});
