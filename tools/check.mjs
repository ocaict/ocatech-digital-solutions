import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { home, services as serviceCopy } from "../content/site.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const site = JSON.parse(fs.readFileSync(path.join(root, "data/site.json"), "utf8"));
const courses = JSON.parse(fs.readFileSync(path.join(root, "data/courses.json"), "utf8")).courses;
const errors = [];
const notes = [];
const fail = (message) => errors.push(message);
const note = (message) => notes.push(message);

function walk(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function relative(file) {
  return path.relative(dist, file).split(path.sep).join("/");
}

function routeFor(rel) {
  if (rel === "index.html") return "/";
  if (rel.endsWith("/index.html")) return `/${rel.slice(0, -"index.html".length)}`;
  return `/${rel}`;
}

function matches(tag, attribute, value) {
  return new RegExp(`${attribute}\\s*=\\s*["']${value}["']`, "i").test(tag);
}

function metaTag(tags, key) {
  return tags.find((tag) => tag.includes(`="${key}"`) || tag.includes(`='${key}'`));
}

function resolveTarget(pathname) {
  let clean;
  try {
    clean = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (!clean.startsWith("/")) return null;
  let target;
  if (clean === "/") target = path.join(dist, "index.html");
  else {
    const safe = path.normalize(clean).replace(/^([/\\]|\.\.[/\\])+/, "");
    target = path.extname(safe)
      ? path.join(dist, safe)
      : path.join(dist, safe, "index.html");
  }
  if (target !== dist && !target.startsWith(`${dist}${path.sep}`)) return null;
  return target;
}

if (!fs.existsSync(dist)) {
  console.error("dist/ does not exist. Run node tools/build.mjs first.");
  process.exit(1);
}

const workerSource = path.join(root, "functions", "worker.js");
if (!fs.existsSync(workerSource)) fail("functions/worker.js is missing.");
else {
  const source = fs.readFileSync(workerSource, "utf8");
  if (!source.includes('"/api/apply"')) fail("Worker does not route /api/apply.");
  if (!source.includes('"/api/chat"')) fail("Worker does not route /api/chat.");
  if (!source.includes("env.ASSETS.fetch(request)")) fail("Worker does not pass other requests to static assets.");
}

const wranglerConfig = path.join(root, "wrangler.jsonc");
if (!fs.existsSync(wranglerConfig)) fail("wrangler.jsonc is missing.");
else {
  const config = fs.readFileSync(wranglerConfig, "utf8");
  if (!/"name"\s*:\s*"ict"/.test(config)) fail('wrangler.jsonc: Worker name should be "ict".');
  if (!/"main"\s*:\s*"\.\/functions\/worker\.js"/.test(config)) fail("wrangler.jsonc: main should point to functions/worker.js.");
  const workerFirst = (config.match(/"run_worker_first"\s*:\s*\[([^\]]*)\]/) || [])[1] || "";
  const runsAll = workerFirst.includes('"/*"') || workerFirst.includes("'/*'");
  if (!runsAll) {
    for (const required of ["/api/*", "/portal", "/staff", "/courses*"]) {
      if (!workerFirst.includes(`"${required}"`)) {
        fail(`wrangler.jsonc: run_worker_first must include ${required}.`);
      }
    }
  }
  if (!/"d1_databases"\s*:\s*\[/.test(config)) fail('wrangler.jsonc: d1_databases is missing.');
  if (!/"binding"\s*:\s*"DB"/.test(config)) fail('wrangler.jsonc: D1 binding should be "DB".');
  if (!/"database_name"\s*:\s*"OCATECH_DB"/i.test(config)) fail('wrangler.jsonc: D1 database name should be "OCATECH_DB".');
  if (/PASTE-THE-DATABASE-ID-HERE/.test(config)) fail("wrangler.jsonc: replace the D1 database ID placeholder.");
}

for (const file of ["assets/js/picker.js", "assets/js/chat.js", "assets/js/form.js"]) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  if (!/https?:\/\/wa\.me|dataset\.whatsapp/.test(source)) continue;
  if (!/\.target\s*=\s*["']_blank/.test(source)) fail(`${file}: dynamic WhatsApp link without target="_blank".`);
  if (!/\.rel\s*=\s*["']noopener noreferrer/.test(source)) fail(`${file}: dynamic WhatsApp link without rel="noopener noreferrer".`);
}

const allFiles = walk(dist);
const htmlFiles = allFiles.filter((file) => file.endsWith(".html")).sort();
const headers = fs.existsSync(path.join(dist, "_headers")) ? fs.readFileSync(path.join(dist, "_headers"), "utf8") : "";
const sitemap = fs.existsSync(path.join(dist, "sitemap.xml")) ? fs.readFileSync(path.join(dist, "sitemap.xml"), "utf8") : "";
const robots = fs.existsSync(path.join(dist, "robots.txt")) ? fs.readFileSync(path.join(dist, "robots.txt"), "utf8") : "";
const courseSlugs = new Set(courses.map((course) => course.slug));
const routes = new Set(htmlFiles.map((file) => routeFor(relative(file))));

if (courses.length !== 17) fail(`Expected 17 courses, found ${courses.length}.`);
for (const course of courses) {
  if (course.modules === undefined) continue;
  if (!Array.isArray(course.modules)) {
    fail(`${course.slug}: modules must be an array.`);
    continue;
  }
  course.modules.forEach((item, idx) => {
    const where = `${course.slug} module ${idx + 1}`;
    if (!item || typeof item !== "object") {
      fail(`${where}: module must be an object.`);
      return;
    }
    if (!Number.isInteger(item.week) || item.week < 1) fail(`${where}: week must be a positive whole number.`);
    if (typeof item.title !== "string" || !item.title.trim()) fail(`${where}: title is required.`);
    if (typeof item.lab !== "string" || !item.lab.trim()) fail(`${where}: lab is required.`);
    if (!Array.isArray(item.topics) || item.topics.length === 0 || item.topics.some((topic) => typeof topic !== "string" || !topic.trim())) {
      fail(`${where}: topics must be a non-empty list of text.`);
    }
  });
}

const expectedNavTop = ["Courses", "Tutorials", "Services", "About", "Contact"];
const requiredFooterLinks = [
  "/courses/", "/computer-skills-check/", "/tutorials/",
  "/services/", "/services/#quote", "/corporate-training/", "/verify/",
  "/about/", "/contact/",
];
for (const rel of ["index.html", "courses/full-stack-web-development/index.html"]) {
  const file = path.join(dist, rel);
  if (!fs.existsSync(file)) continue;
  const html = fs.readFileSync(file, "utf8");
  const headerHtml = html.match(/<header class="site-header">[\s\S]*?<\/header>/i)?.[0] || "";
  const navHtml = headerHtml.match(/<nav id="site-nav"[^>]*>([\s\S]*?)<\/nav>/i)?.[1] || "";
  if (!navHtml) {
    fail(`${rel}: header is missing #site-nav.`);
  } else {
    const topLevel = [...navHtml.matchAll(/<a class="nav-direct"[^>]*>([^<]+)<\/a>|<summary class="nav-trigger"><span>([^<]+)<\/span>/g)]
      .map((match) => (match[1] || match[2]).replace(/&amp;/g, "&"));
    if (topLevel.join("|") !== expectedNavTop.join("|")) {
      fail(`${rel}: header top-level items are ${topLevel.join(", ")}; expected ${expectedNavTop.join(", ")}.`);
    }
    if (/wa\.me|whatsapp/i.test(navHtml)) fail(`${rel}: WhatsApp link should not be inside #site-nav.`);
    const actions = navHtml.match(/<div class="nav-actions">([\s\S]*?)<\/div>/i)?.[1] || "";
    if (!actions.includes('href="/portal/login/"') || !actions.includes('href="/apply/"')) {
      fail(`${rel}: header utility actions must include Portal and Apply.`);
    }
  }
  if (!/class="header-wa"[^>]*href="https:\/\/wa\.me\//.test(headerHtml)) {
    fail(`${rel}: header is missing the mobile WhatsApp link.`);
  }
  const footerHtml = html.match(/<footer class="site-footer">[\s\S]*?<\/footer>/i)?.[0] || "";
  if (!footerHtml) fail(`${rel}: footer is missing.`);
  for (const href of requiredFooterLinks) {
    if (!footerHtml.includes(`href="${href}"`)) fail(`${rel}: footer is missing ${href}.`);
  }
}

const pretestPublic = path.join(dist, "assets/pretest-data.json");
if (!fs.existsSync(pretestPublic)) fail("assets/pretest-data.json is missing. Run node tools/build.mjs.");
else {
  let publicPool = null;
  try { publicPool = JSON.parse(fs.readFileSync(pretestPublic, "utf8")); } catch { fail("assets/pretest-data.json is not valid JSON."); }
  if (publicPool) {
    if (!Array.isArray(publicPool.questions) || publicPool.questions.length !== 60) fail("pretest-data.json should hold 60 questions.");
    else {
      const sourcePool = JSON.parse(fs.readFileSync(path.join(root, "data/pretest.json"), "utf8"));
      const sourceIds = sourcePool.questions.map((question) => question.id).sort().join(",");
      const publicIds = publicPool.questions.map((question) => question.id).sort().join(",");
      if (sourceIds !== publicIds) fail("pretest-data.json ids do not match data/pretest.json.");
      for (const question of publicPool.questions) {
        if (Object.hasOwn(question, "answer") || Object.hasOwn(question, "explain")) fail(`pretest-data.json leaks the key for ${question.id}.`);
        if (!Array.isArray(question.options) || question.options.length !== 4) fail(`pretest-data.json: ${question.id} needs four options.`);
      }
    }
  }
}
if (!headers.includes("Content-Security-Policy")) fail("_headers has no Content-Security-Policy.");
if (!headers.includes("X-Content-Type-Options: nosniff")) fail("_headers is missing nosniff.");
if (!headers.includes("Referrer-Policy: strict-origin-when-cross-origin")) fail("_headers is missing Referrer-Policy.");
if (!headers.includes("X-Frame-Options: DENY")) fail("_headers is missing X-Frame-Options.");
if (!headers.includes("Permissions-Policy")) fail("_headers is missing Permissions-Policy.");
if (!headers.includes("Cache-Control: public, max-age=31536000, immutable")) fail("_headers is missing immutable asset caching.");
if (headers.includes("challenges.cloudflare.com") && !site.flags.enableTurnstile) fail("Turnstile is allowed in CSP but disabled in site.json.");
if (site.flags.enableTurnstile) {
  const siteKey = site.turnstile?.siteKey || "";
  if (!siteKey) fail("Turnstile is enabled but data/site.json has no turnstile.siteKey.");
  for (const rel of ["apply/index.html", "services/index.html", "corporate-training/index.html", "contact/index.html"]) {
    const file = path.join(dist, rel);
    if (!fs.existsSync(file)) {
      fail(`Turnstile is enabled but ${rel} is missing.`);
      continue;
    }
    const html = fs.readFileSync(file, "utf8");
    if (!html.includes('class="cf-turnstile"')) fail(`Turnstile is enabled but ${rel} has no widget.`);
    else if (siteKey && !html.includes(`data-sitekey="${siteKey}"`)) fail(`Turnstile is enabled but ${rel} uses a different site key.`);
  }
  const applySource = fs.readFileSync(path.join(root, "functions/api/apply.js"), "utf8");
  if (!applySource.includes("TURNSTILE_SECRET") || !applySource.includes("siteverify") || !applySource.includes("turnstileToken")) {
    fail("Turnstile is enabled but functions/api/apply.js does not verify the token.");
  }
  const formSource = fs.readFileSync(path.join(root, "assets/js/form.js"), "utf8");
  if (!formSource.includes("cf-turnstile-response")) fail("Turnstile is enabled but assets/js/form.js does not send the token.");
  note("Turnstile is enabled. Set TURNSTILE_SECRET in the Worker variables before deploy.");
}
if (!robots.includes("Sitemap:")) fail("robots.txt has no sitemap line.");

for (const route of ["/", "/courses/", "/services/", "/about/", "/apply/", "/contact/", "/computer-skills-check/", "/privacy/", "/refund-policy/", "/terms/", "/success/", "/404.html", ...[...courseSlugs].map((slug) => `/courses/${slug}/`)]) {
  if (!routes.has(route)) fail(`Missing page: ${route}`);
}

const titles = new Map();
const descriptions = new Map();

for (const file of htmlFiles) {
  const rel = relative(file);
  const route = routeFor(rel);
  const html = fs.readFileSync(file, "utf8");
  const metaTags = [...html.matchAll(/<meta\b[^>]*>/gi)].map((match) => match[0]);

  if ((html.match(/<title\b/gi) || []).length !== 1) fail(`${rel}: expected one title.`);
  if ((html.match(/<h1\b/gi) || []).length !== 1) fail(`${rel}: expected one H1.`);
  if (!metaTag(metaTags, "description")) fail(`${rel}: missing meta description.`);
  if (html.includes('action="/api/apply"')) {
    if (!html.includes('name="policy_version"')) fail(`${rel}: apply form is missing policy_version.`);
    if (!/<script[^>]+src="\/assets\/form\.[^"]+\.js"/.test(html)) fail(`${rel}: apply form is missing its form script.`);
  }

  const canonicalTag = html.match(/<link\b[^>]*\brel=["']canonical["'][^>]*>/i)?.[0];
  if (!canonicalTag) fail(`${rel}: missing canonical link.`);
  else {
    const href = canonicalTag.match(/\bhref\s*=\s*["']([^"']*)["']/i)?.[1];
    if (!href) fail(`${rel}: canonical has no href.`);
    else {
      let parsed;
      try { parsed = new URL(href); } catch { fail(`${rel}: canonical is not a valid URL.`); }
      if (parsed && parsed.pathname !== route) fail(`${rel}: canonical path ${parsed.pathname} does not match ${route}.`);
      if (/REPLACE-WITH/i.test(href)) note("Update siteUrl in data/site.json after the first deploy.");
    }
  }

  for (const key of ["og:title", "og:description", "og:url", "og:image", "twitter:card", "twitter:title", "twitter:description", "twitter:image"]) {
    if (!metaTag(metaTags, key)) fail(`${rel}: missing ${key} tag.`);
  }

  const robotsTag = metaTag(metaTags, "robots") || "";
  const noindex = /noindex/i.test(robotsTag);
  const isPrivate = route === "/404.html" || route === "/success/" || route === "/payment-success/" || route === "/portal/" || route === "/portal/login/" || route === "/portal/reset/" || route === "/portal/register/" || route === "/portal/complete-registration/" || route === "/staff/" || route === "/staff/accept/";
  if (isPrivate && !noindex) fail(`${rel}: should be noindex.`);
  if (!isPrivate && noindex) fail(`${rel}: should not be noindex.`);

  const ldScripts = [...html.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  if (ldScripts.length === 0 && route !== "/services/" && route !== "/about/" && route !== "/contact/" && route !== "/privacy/") note(`${rel}: no structured data.`);
  for (const match of ldScripts) {
    try { JSON.parse(match[1]); } catch { fail(`${rel}: invalid JSON-LD.`); }
    const hash = crypto.createHash("sha256").update(match[1]).digest("base64");
    if (!headers.includes(`'sha256-${hash}'`)) fail(`${rel}: JSON-LD is missing its CSP hash.`);
  }

  if (/<script\b(?![^>]*\bsrc=)(?![^>]*\btype=["']application\/ld\+json["'])[^>]*>/i.test(html)) fail(`${rel}: inline script found.`);
  if (/<[^>]*\sstyle\s*=/i.test(html)) fail(`${rel}: inline style found.`);
  if (/javascript:/i.test(html)) fail(`${rel}: javascript: URL found.`);
  if (/\son(?:click|load|error|mouseover|focus)\s*=/i.test(html)) fail(`${rel}: inline event handler found.`);

  const visible = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:amp|quot|lt|gt|nbsp|#39);/g, " ")
    .replace(/\s+/g, " ");

  if (/\b(?:null|undefined|NaN)\b/i.test(visible)) fail(`${rel}: leaked null, undefined or NaN in visible text.`);
  if (/\[[^\]]{1,80}\]|\{[^{}]{1,80}\}|\bTODO\b|\bFIXME\b|lorem ipsum|REPLACE-WITH/i.test(visible)) fail(`${rel}: placeholder text found.`);
  if (!site.flags.showFees && /₦|\bNGN\b/.test(html)) fail(`${rel}: fee shown while showFees is false.`);
  if (!site.flags.showTestimonials && visible.includes("What students say")) fail(`${rel}: testimonials shown while hidden.`);
  if (!site.flags.showFounder && visible.includes("Founder & Director")) fail(`${rel}: founder shown while hidden.`);

  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = match[0];
    if (!/\balt\s*=/.test(tag)) fail(`${rel}: image without alt text.`);
    if (!/\bwidth\s*=/.test(tag) || !/\bheight\s*=/.test(tag)) fail(`${rel}: image without width and height.`);
  }

  for (const match of html.matchAll(/<a\b[^>]*\bhref="https?:\/\/[^"]+"[^>]*>/gi)) {
    const tag = match[0];
    if (!/\btarget="_blank"/i.test(tag)) fail(`${rel}: external link without target="_blank".`);
    const linkRel = tag.match(/\brel="([^"]*)"/i)?.[1] || "";
    if (!/\bnoopener\b/i.test(linkRel) || !/\bnoreferrer\b/i.test(linkRel)) fail(`${rel}: external link without rel="noopener noreferrer".`);
  }

  const refs = [];
  for (const pattern of [/\bhref\s*=\s*["']([^"']*)["']/gi, /\bsrc\s*=\s*["']([^"']*)["']/gi, /\bposter\s*=\s*["']([^"']*)["']/gi, /\bdata-src\s*=\s*["']([^"']*)["']/gi]) {
    for (const match of html.matchAll(pattern)) refs.push(match[1]);
  }
  for (const match of html.matchAll(/\bsrcset\s*=\s*["']([^"']*)["']/gi)) {
    for (const candidate of match[1].split(",")) refs.push(candidate.trim().split(/\s+/)[0]);
  }

  for (const ref of refs) {
    if (!ref || ref.startsWith("#") || ref.startsWith("mailto:") || ref.startsWith("tel:") || ref.startsWith("data:")) continue;
    if (/^https?:\/\//i.test(ref)) {
      let parsed;
      try { parsed = new URL(ref); } catch { continue; }
      if (parsed.host === "wa.me" || parsed.host === "www.wa.me") continue;
      if (!parsed.pathname.startsWith("/assets/")) continue;
      refs.push(parsed.pathname);
      continue;
    }
    if (ref.startsWith("//")) {
      fail(`${rel}: protocol-relative URL ${ref}`);
      continue;
    }
    const pathname = ref.split(/[?#]/)[0];
    if (!pathname || pathname.startsWith("/api/")) continue;
    // Worker-rendered private learner pages are not files in dist/.
    if (["/portal/", "/portal/courses/", "/portal/certificates/", "/portal/profile/", "/portal/live/", "/portal/enrol/"].includes(pathname)) continue;
    const target = resolveTarget(pathname);
    if (!target || !fs.existsSync(target)) fail(`${rel}: broken local reference ${ref}`);
  }

  const title = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim();
  const description = metaTag(metaTags, "description")?.match(/\bcontent\s*=\s*["']([^"']*)["']/i)?.[1]?.trim();
  if (title) {
    if (titles.has(title)) fail(`Duplicate title on ${rel} and ${titles.get(title)}.`);
    titles.set(title, rel);
  }
  if (description) {
    if (descriptions.has(description)) fail(`Duplicate description on ${rel} and ${descriptions.get(description)}.`);
    descriptions.set(description, rel);
  }

  const bytes = fs.statSync(file).size;
  // /staff/ is a private JavaScript app that holds the records and live-class tools.
  const htmlLimitKB = route === "/staff/" ? 100 : 60;
  if (bytes > htmlLimitKB * 1024) fail(`${rel}: HTML is ${Math.round(bytes / 1024)} KB (limit ${htmlLimitKB} KB).`);
}

const sitemapPaths = [...sitemap.matchAll(/<loc>([\s\S]*?)<\/loc>/g)].map((match) => {
  try { return new URL(match[1].trim()).pathname; } catch { fail("Sitemap has an invalid URL."); return null; }
}).filter(Boolean);
if (sitemapPaths.length !== new Set(sitemapPaths).size) fail("Sitemap has duplicate URLs.");
for (const route of sitemapPaths) {
  const courseMatch = route.match(/^\/courses\/([a-z0-9-]+)\/$/);
  if (courseMatch) {
    if (!courseSlugs.has(courseMatch[1])) fail(`Sitemap lists unknown course ${route}.`);
    continue;
  }
  if (!routes.has(route)) fail(`Sitemap lists missing page ${route}.`);
}
for (const file of htmlFiles) {
  const route = routeFor(relative(file));
  const html = fs.readFileSync(file, "utf8");
  const noindex = /<meta\b[^>]*\bname=["']robots["'][^>]*\bcontent=["']noindex/i.test(html);
  const isCoursePage = /^\/courses\/[a-z0-9-]+\/$/.test(route);
  if (!noindex && !isCoursePage && !sitemapPaths.includes(route)) fail(`${route}: indexable page missing from sitemap.`);
}

for (const course of courses) {
  for (const slug of course.nextSteps || []) if (!courseSlugs.has(slug)) fail(`${course.slug}: nextSteps references unknown slug ${slug}.`);
}
for (const slug of site.leadCourses || []) if (!courseSlugs.has(slug)) fail(`leadCourses: unknown slug ${slug}.`);
for (const choice of home.picker.choices || []) {
  for (const slug of choice[1] || []) if (!courseSlugs.has(slug)) fail(`Picker choice ${choice[0]}: unknown slug ${slug}.`);
}
const serviceSlugs = new Set(site.services.map((service) => service.slug));
for (const slug of Object.keys(serviceCopy.items)) if (!serviceSlugs.has(slug)) fail(`Service copy references unknown slug ${slug}.`);

const cssFiles = allFiles.filter((file) => file.endsWith(".css"));
const jsFiles = allFiles.filter((file) => file.endsWith(".js"));
const definedCssVars = new Set(
  cssFiles.flatMap((file) => [...fs.readFileSync(file, "utf8").matchAll(/--([a-z0-9-]+)\s*:/gi)].map((match) => match[1])),
);
for (const file of cssFiles) {
  const source = fs.readFileSync(file, "utf8");
  const size = zlib.gzipSync(source, { level: 9 }).length;
  if (size > 40 * 1024) fail(`${relative(file)}: compressed CSS is ${Math.round(size / 1024)} KB (limit 40 KB).`);
  // Catch token typos such as --brand-orange when only --orange exists. A
  // var() with a fallback is allowed, because the fallback keeps it working.
  for (const match of source.matchAll(/var\(\s*--([a-z0-9-]+)\s*(,)?/gi)) {
    if (!definedCssVars.has(match[1]) && !match[2]) {
      fail(`${relative(file)}: undefined CSS variable --${match[1]} used without a fallback.`);
    }
  }
}
for (const file of jsFiles) {
  const size = zlib.gzipSync(fs.readFileSync(file), { level: 9 }).length;
  if (size > 40 * 1024) fail(`${relative(file)}: compressed JS is ${Math.round(size / 1024)} KB (limit 40 KB).`);
}
const video = path.join(dist, "assets/video/ict-training.mp4");
if (fs.existsSync(video)) {
  const size = fs.statSync(video).size;
  if (size > 10 * 1024 * 1024) fail(`Video is ${(size / 1024 / 1024).toFixed(1)} MB (limit 10 MB).`);
  if (size > 25 * 1024 * 1024) fail("Video exceeds the Cloudflare Pages file limit.");
} else fail("Video is missing from dist/assets/video/.");

const homeHtml = fs.readFileSync(path.join(dist, "index.html"), "utf8");
const videos = htmlFiles.flatMap((file) => {
  const html = fs.readFileSync(file, "utf8");
  return [...html.matchAll(/<video\b[^>]*>/gi)].map(([tag]) => ({ file: relative(file), tag }));
});
for (const { file, tag } of videos) {
  if (/\bautoplay\b/i.test(tag)) fail(`${file}: video autoplays; background videos are not allowed.`);
}
if (videos.some(({ file, tag }) => file === "index.html" && /hero-video/i.test(tag))) fail("Home page still has a background video.");
if (!/<link rel="preload"[^>]*href="\/assets\/img\/instructor-guide-960\.webp"[^>]*fetchpriority="high"/.test(homeHtml)) fail("Home page is missing the high-priority instructor-guide image preload.");
if (!/<img\b[^>]*class="hero-instructor-img"[^>]*fetchpriority="high"/.test(homeHtml)) fail("Instructor-guide hero image is missing fetchpriority=high.");

const secretPatterns = [
  /(?:GROQ_API_KEY|RESEND_API_KEY|TURNSTILE_SECRET|APPS_SCRIPT_SECRET)\s*[=:]\s*["']?[A-Za-z0-9_\-]{12,}/,
  /sk-[A-Za-z0-9_\-]{16,}/,
  /re_[A-Za-z0-9]{16,}/,
];
for (const file of allFiles.filter((item) => /\.(?:html|css|js|json|xml|txt)$/i.test(item))) {
  const contents = fs.readFileSync(file, "utf8");
  for (const pattern of secretPatterns) if (pattern.test(contents)) fail(`${relative(file)}: possible secret found.`);
}

const mojibakePattern = /\u00e2[\u0080-\u00bf\u0152-\u0161\u0178\u017d-\u017e\u0192\u02c6\u02dc\u2013-\u203a\u20ac\u2122]|\u00c2[\u0080-\u00bf]|\u00f0\u0178|\ufffd/;
const sourceTextExtensions = /\.(?:html|css|js|mjs|json|xml|txt)$/i;
const mojibakeFiles = new Set([
  ...allFiles.filter((item) => sourceTextExtensions.test(item)),
  ...["assets", "content", "data", "functions"].flatMap((dir) => walk(path.join(root, dir))),
]);
for (const file of mojibakeFiles) {
  if (!sourceTextExtensions.test(file)) continue;
  const contents = fs.readFileSync(file, "utf8");
  if (mojibakePattern.test(contents)) {
    const label = file.startsWith(dist) ? relative(file) : path.relative(root, file).split(path.sep).join("/");
    fail(`${label}: possible text encoding damage (mojibake) found.`);
  }
}

if (errors.length) {
  console.error(`Check failed with ${errors.length} issue${errors.length === 1 ? "" : "s"}:`);
  for (const error of errors.slice(0, 60)) console.error(`- ${error}`);
  if (errors.length > 60) console.error(`- ...and ${errors.length - 60} more`);
  process.exit(1);
}

console.log(`Checked ${htmlFiles.length} pages, ${cssFiles.length} CSS files and ${jsFiles.length} JS files.`);
for (const item of new Set(notes)) console.log(`Note: ${item}`);
