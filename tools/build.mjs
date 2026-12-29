import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { esc, json, page, wa, header, footer } from "../templates/layout.mjs";
import { generateSvgQr } from "./qr.mjs";

const formatPaymentMethods = (methods) => {
  const list = (Array.isArray(methods) ? methods : []).map((m) => String(m || '').trim()).filter(Boolean);
  if (!list.length) return 'the payment options listed by OCATECH';
  const joined = list.join(', ');
  return /at the center/i.test(joined) ? joined : joined + ' at the center';
};
import {
  shared, home, coursesPage, pathsPage, courseTemplate, services, about,
  apply as applyCopy, quote as quoteCopy, corporate, contact, faq, homeFaqCount, privacy, refundPolicy, terms, notFound, chat, pretest, webinar, instructorDashboard, meetRoom,
} from "../content/site.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const readJSON = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const site = readJSON("data/site.json");
const courseFile = readJSON("data/courses.json");
const courseData = courseFile.courses;
const bundleData = Array.isArray(courseFile.bundles) ? courseFile.bundles : [];
const courseBySlug = new Map(courseData.map((course) => [course.slug, course]));
const bundleBySlug = new Map(bundleData.map((bundle) => [bundle.slug, bundle]));
const bundleOnlineAvailable = (bundle) => {
  const slugs = Array.isArray(bundle?.courseSlugs) ? bundle.courseSlugs : [];
  const courses = slugs.map((slug) => courseBySlug.get(slug)).filter(Boolean);
  return slugs.length > 0 && courses.length === slugs.length && courses.every((course) => course.onlineAvailable === true);
};
const sharedCopy = { ...shared, chat };
const trackById = new Map(site.tracks.map((track) => [track.id, track]));
const serviceBySlug = new Map(site.services.map((service) => [service.slug, service]));
const tutorialData = readJSON("data/tutorials.json");
const tutorials = tutorialData.tutorials;
const tutorialBySlug = new Map(tutorials.map((t) => [t.slug, t]));
const pretestData = readJSON("data/pretest.json");

function validatePretest(pool) {
  const problems = [];
  if (!Number.isInteger(pool.passMark) || pool.passMark < 0 || pool.passMark > 100) problems.push("passMark must be a whole number from 0 to 100.");
  if (pool.questionCount !== 25) problems.push("questionCount must be 25.");
  if (pool.timeLimitSeconds !== 1500) problems.push("timeLimitSeconds must be 1500.");
  const blueprint = pool.blueprint || {};
  const blueprintTotal = Object.values(blueprint).reduce((sum, n) => sum + n, 0);
  if (blueprintTotal !== pool.questionCount) problems.push(`blueprint sums to ${blueprintTotal}, not ${pool.questionCount}.`);
  const ids = new Set();
  const perTopic = {};
  for (const question of pool.questions || []) {
    const where = question.id || "(missing id)";
    if (!question.id || ids.has(question.id)) problems.push(`${where}: id is missing or duplicated.`);
    ids.add(question.id);
    perTopic[question.topic] = (perTopic[question.topic] || 0) + 1;
    if (!(question.topic in blueprint)) problems.push(`${where}: topic ${question.topic} is not in the blueprint.`);
    if (!question.prompt || typeof question.prompt !== "string") problems.push(`${where}: prompt is missing.`);
    if (!["easy", "medium"].includes(question.level)) problems.push(`${where}: level must be easy or medium.`);
    if (!Array.isArray(question.options) || question.options.length !== 4) problems.push(`${where}: needs exactly four options.`);
    else {
      if (new Set(question.options).size !== 4) problems.push(`${where}: options must be different from each other.`);
      if (question.options.some((option) => typeof option !== "string" || !option.trim())) problems.push(`${where}: options must be non-empty text.`);
    }
    if (!Number.isInteger(question.answer) || question.answer < 0 || question.answer > 3) problems.push(`${where}: answer must be 0 to 3.`);
    if (!question.explain || typeof question.explain !== "string") problems.push(`${where}: explanation is missing.`);
  }
  for (const [topic, share] of Object.entries(blueprint)) {
    const available = perTopic[topic] || 0;
    if (!Number.isInteger(share) || share < 1) problems.push(`blueprint.${topic}: share must be a positive whole number.`);
    if (available < share * 2) problems.push(`${topic}: only ${available} questions, need at least ${share * 2}.`);
  }
  const topics = new Set((pool.questions || []).map((question) => question.topic));
  for (const topic of topics) if (!(topic in blueprint)) problems.push(`Topic ${topic} has questions but no blueprint share.`);
  if (problems.length) {
    throw new Error(`data/pretest.json has problems:\n- ${problems.join("\n- ")}`);
  }
}

validatePretest(pretestData);

const formatNaira = (num) => Number(num || 0).toLocaleString("en-NG");

const write = (file, contents) => {
  const target = path.join(dist, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, contents, "utf8");
};

const hashFile = (file) => crypto.createHash("sha256").update(fs.readFileSync(path.join(root, file))).digest("hex").slice(0, 12);

function copyHashed(source, label) {
  const ext = path.extname(source);
  const base = path.basename(source, ext);
  const hash = hashFile(source);
  const target = `assets/${base}.${hash}${ext}`;
  fs.mkdirSync(path.join(dist, path.dirname(target)), { recursive: true });
  fs.copyFileSync(path.join(root, source), path.join(dist, target));
  return `/${target}`;
}

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

const assets = {
  css: copyHashed("assets/css/styles.css"),
  main: copyHashed("assets/js/main.js"),
  picker: copyHashed("assets/js/picker.js"),
  form: copyHashed("assets/js/form.js"),
  chat: copyHashed("assets/js/chat.js"),
  receipt: copyHashed("assets/js/receipt.js"),
  portalLogin: copyHashed("assets/js/portal-login.js"),
  portalActivate: copyHashed("assets/js/portal-activate.js"),
  portalReset: copyHashed("assets/js/portal-reset.js"),
  portalRegister: copyHashed("assets/js/portal-register.js"),
  portalAdmin: copyHashed("assets/js/portal-admin.js"),
  staffAccept: copyHashed("assets/js/staff-accept.js"),
  staffLms: copyHashed("assets/js/staff-lms.js"),
  lmsPlayer: copyHashed("assets/js/lms-player.js"),
  lmsLive: copyHashed("assets/js/lms-live.js"),
  lmsAccount: copyHashed("assets/js/lms-account.js"),
  pretest: copyHashed("assets/js/pretest.js"),
  webinar: copyHashed("assets/js/webinar.js"),
  webinarJoin: copyHashed("assets/js/webinar-join.js"),
  meetInit: copyHashed("assets/js/meet-init.js"),
  instructorDashboard: copyHashed("assets/js/instructor-dashboard.js"),
  verify: copyHashed("assets/js/verify.js"),
  font: "/assets/fonts/figtree-latin.woff2",
};

for (const folder of ["img", "fonts", "video"]) {
  fs.cpSync(path.join(root, "assets", folder), path.join(dist, "assets", folder), { recursive: true });
}

// Server-rendered learner pages in functions/lib/lms-player.js reuse the site
// header, footer and hashed asset URLs through this generated module.
fs.writeFileSync(
  path.join(root, "functions", "generated", "lms-shell.mjs"),
  `// Generated by tools/build.mjs. Do not edit.\nexport const CSS = ${JSON.stringify(assets.css)};\nexport const MAIN = ${JSON.stringify(assets.main)};\nexport const LMS_JS = ${JSON.stringify(assets.lmsPlayer)};\nexport const LIVE_JS = ${JSON.stringify(assets.lmsLive)};\nexport const ACCOUNT_JS = ${JSON.stringify(assets.lmsAccount)};\nexport const HEADER = ${JSON.stringify(header(site, sharedCopy, assets, "/portal/"))};\nexport const FOOTER = ${JSON.stringify(footer(site, sharedCopy))};\n`,
  "utf8",
);
fs.copyFileSync(path.join(root, "_redirects"), path.join(dist, "_redirects"));

const urls = {
  home: site.siteUrl.replace(/\/$/, ""),
  for(pathname = "/") {
    return new URL(pathname, `${this.home}/`).href;
  },
};

const whatsapp = (text) => `https://wa.me/${site.contact.whatsapp.number}?text=${encodeURIComponent(text)}`;
const TURNSTILE_FORM_PAGES = new Set(["apply/index.html", "quote/index.html", "corporate-training/index.html", "contact/index.html"]);
const turnstileSiteKey = site.flags.enableTurnstile ? String(site.turnstile?.siteKey || "").trim() : "";
const turnstileWidget = () => turnstileSiteKey
  ? `<div class="cf-turnstile" data-sitekey="${esc(turnstileSiteKey)}" data-theme="dark" data-action="apply"></div>`
  : "";
const formScripts = () => turnstileSiteKey
  ? [assets.form, "https://challenges.cloudflare.com/turnstile/v0/api.js"]
  : [assets.form];
const titleFor = (title) => `${title} | OCATECH`;
const trackName = (id) => trackById.get(id)?.name || id;

const svgIcons = {
  arrowRight: `<svg class="icon-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`,
  arrowNe: `<svg class="icon-arrow-ne" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>`,
  clock: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  pin: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
  grad: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>`,
  laptop: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="2" y1="20" x2="22" y2="20"/></svg>`,
  award: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></svg>`,
  card: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>`,
  checkCircle: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
  globe: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`,
  bot: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4"/><line x1="8" y1="16" x2="8.01" y2="16"/><line x1="16" y1="16" x2="16.01" y2="16"/></svg>`,
  "bar-chart": `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
  palette: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>`,
  "trending-up": `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>`,
  tool: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`,
};

function faqJsonLd(items, url) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${url}#faq`,
    mainEntity: items.map(([question, answer]) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };
}

function breadcrumbJsonLd(items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, url], index) => ({
      "@type": "ListItem", position: index + 1, name, item: url,
    })),
  };
}

function videoObjectJsonLd(t, url) {
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: t.title,
    description: t.summary,
    thumbnailUrl: [
      `https://i.ytimg.com/vi/${t.youtubeId}/hqdefault.jpg`,
    ],
    uploadDate: `${t.published}T08:00:00+01:00`,
    duration: t.duration ? `PT${parseInt(t.duration, 10)}M` : "PT15M",
    contentUrl: `https://www.youtube.com/watch?v=${t.youtubeId}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${t.youtubeId}`,
    publisher: {
      "@type": "EducationalOrganization",
      name: site.brand.name,
      url: urls.home,
      logo: {
        "@type": "ImageObject",
        url: urls.for("/assets/img/logo-480.webp"),
      },
    },
  };
}

const organization = {
  "@type": "EducationalOrganization",
  "@id": `${urls.home}/#organization`,
  name: site.brand.name,
  alternateName: site.brand.shortName,
  url: urls.home,
  slogan: site.brand.tagline,
  email: site.contact.email,
  telephone: site.contact.phones.map((phone) => phone.e164),
  address: {
    "@type": "PostalAddress",
    streetAddress: site.contact.addressLine,
    addressLocality: site.contact.city,
    addressRegion: site.contact.state,
    addressCountry: site.contact.country,
  },
  areaServed: site.areasServed,
  ...(Object.values(site.contact.social).filter(Boolean).length ? { sameAs: Object.values(site.contact.social).filter(Boolean) } : {}),
};

function homeJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      organization,
      {
        "@type": "LocalBusiness",
        "@id": `${urls.home}/#business`,
        name: site.brand.name,
        description: site.brand.descriptor,
        url: urls.home,
        telephone: site.contact.phones.map((phone) => phone.e164),
        email: site.contact.email,
        address: organization.address,
        areaServed: site.areasServed,
        image: urls.for("/assets/img/share-card.png"),
        ...(site.contact.openingHoursSchema ? { openingHours: site.contact.openingHoursSchema } : {}),
      },
    ],
  };
}

function courseJsonLd(course) {
  const url = urls.for(`/courses/${course.slug}/`);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Course",
        "@id": `${url}#course`,
        name: course.title,
        description: course.summary,
        url,
        provider: { "@type": "EducationalOrganization", name: site.brand.name, url: urls.home },
        courseLevel: course.level,
        courseMode: course.onlineAvailable ? ["Onsite", "Online"] : ["Onsite"],
        ...(Array.isArray(course.modules) && course.modules.length
          ? {
              syllabusSections: course.modules.map((item) => ({
                "@type": "Syllabus",
                name: item.title,
                ...(item.lab ? { description: item.lab } : {}),
              })),
            }
          : {}),
        inLanguage: "en",
      },
      breadcrumbJsonLd([["Home", urls.home], ["Courses", urls.for("/courses/")], [course.title, url]]),
    ],
  };
}

function renderFaq(items) {
  return `<div class="faq-list">${items.map(([question, answer]) => `<details class="faq-item" name="faq">
<summary>${esc(question)}</summary>
<p>${esc(answer)}</p>
</details>`).join("")}</div>`;
}

function renderBreadcrumbs(items) {
  const sep = `<span class="breadcrumb-sep" aria-hidden="true">/</span>`;
  const crumbs = items.map(([label, href], i) => {
    const last = i === items.length - 1;
    return last
      ? `<li class="breadcrumb-item" aria-current="page">${esc(label)}</li>`
      : `<li class="breadcrumb-item"><a href="${esc(href)}">${esc(label)}</a>${sep}</li>`;
  }).join("");
  return `<nav class="breadcrumbs-nav wrap" aria-label="Breadcrumb"><ol class="breadcrumb-list">${crumbs}</ol></nav>`;
}

function renderPickerFallback() {
  return `<noscript><ul class="plain-list">${site.tracks.map((track) => `<li><a href="/courses/?track=${esc(track.id)}">${esc(track.name)}</a></li>`).join("")}</ul></noscript>`;
}

function courseCard(course, lead = false) {
  const track = trackById.get(course.track);
  const url = `/courses/${course.slug}/`;
  const formatNaira = (num) => Number(num || 0).toLocaleString("en-NG");
  const outcomes = (course.outcomes || []).slice(0, 3);
  const outcomesHtml = outcomes.map((o) => `<li><span class="outcome-check" aria-hidden="true">&#x2713;</span> ${esc(o)}</li>`).join("");

  const priceHtml = `<span class="price-current">₦${formatNaira(course.fee)}</span>`;

  return `<article class="course-card${lead ? " course-card-lead" : ""}" data-course-track="${esc(course.track)}">
<div class="course-card-media">
  <img src="${esc(course.image)}" width="600" height="340" alt="${esc(course.title)}" loading="lazy">
</div>
<div class="course-card-body">
  <div class="course-card-meta">
    <span class="course-card-track">${esc(trackName(course.track))}</span>
    ${course.duration ? `<span class="course-duration-badge" title="Duration"><span aria-hidden="true">${svgIcons.clock}</span> ${esc(course.duration)}</span>` : ""}
  </div>
  <h3 class="course-card-title"><a class="course-card-link" href="${url}">${esc(course.title)}</a></h3>
  <p class="course-card-desc">${esc(course.subtitle)}</p>
  <ul class="course-card-outcomes" aria-label="Key outcomes">
    ${outcomesHtml}
  </ul>
  <div class="course-card-pricing-wrap">
    <div class="course-card-pricing">
      ${priceHtml}
    </div>
  </div>
  <div class="course-card-cta-row">
    <a class="button button-card-enrol" href="/apply/?course=${esc(course.slug)}">Enrol</a>
    <a class="button-card-details" href="${url}">Details <span class="arrow" aria-hidden="true">${svgIcons.arrowNe}</span></a>
  </div>
</div>
</article>`;
}

function renderHome() {
  const lead = site.leadCourses.map((slug) => courseBySlug.get(slug)).filter(Boolean);
  const serviceIcons = {
    "software-installation": "/assets/img/service-software.svg",
    "cctv-installation": "/assets/img/service-cctv.svg",
    "solar-installation": "/assets/img/service-solar.svg",
  };

  const serviceList = Object.entries(home.services.items).map(([slug, item]) => {
    const iconSrc = serviceIcons[slug] || "/assets/img/service-software.svg";
    return `
      <li class="home-service-item">
        <div class="service-item-icon-wrap" aria-hidden="true">
          <img class="service-item-icon" src="${iconSrc}" width="56" height="56" alt="" loading="lazy">
        </div>
        <div class="service-item-body">
          <h3>${esc(item.name)}</h3>
          <p>${esc(item.text)}</p>
          <a class="service-item-link" href="/quote/?service=${esc(slug)}">${esc(sharedCopy.buttons.quote)} ${svgIcons.arrowRight}</a>
        </div>
      </li>`;
  }).join("");
  const why = home.why.items.filter(([,], index) => index !== 2 || site.flags.showServicesClaim).map(([term, text]) => `<li><strong>${esc(term)}</strong> ${esc(text)}</li>`).join("");
  const testimonialItems = site.flags.showTestimonials && Array.isArray(site.testimonials) ? site.testimonials.filter((item) => item && item.quote && item.name) : [];
  const testimonials = testimonialItems.length
    ? `<section class="section testimonials-section" aria-labelledby="testimonials"><div class="wrap">
<h2 id="testimonials" class="testimonials-heading">${esc(home.testimonials.heading)}</h2>
<div class="testimonial-grid">
${testimonialItems.map((item) => {
  const course = item.course ? courseBySlug.get(item.course) : null;
  const courseName = course ? course.title : item.course;
  const alt = `${item.name}${courseName ? `, ${courseName}` : ""}`;
  const courseHtml = course
    ? `<a class="testimonial-course" href="/courses/${esc(course.slug)}/">${esc(courseName)}</a>`
    : courseName ? `<span class="testimonial-course">${esc(courseName)}</span>` : "";
  return `  <figure class="testimonial-card">
    <div class="testimonial-avatar">
      <img src="${esc(item.image)}" width="200" height="200" alt="${esc(alt)}" loading="lazy" decoding="async">
    </div>
    <blockquote class="testimonial-text"><p>“${esc(item.quote)}”</p></blockquote>
    <figcaption class="testimonial-footer">
      <span class="testimonial-name">${esc(item.name)}</span>
      ${courseHtml}
    </figcaption>
  </figure>`;
}).join("\n")}
</div>
</div></section>`
    : "";
  const inner = `<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-text">
      <p class="hero-kicker">${esc(site.brand.descriptor)}</p>
      <h1>${esc(home.h1)}</h1>
      <p class="hero-copy">${esc(home.subheading)}</p>
      <div class="hero-actions">
        <a class="button" href="/courses/">Explore Courses</a>
        <a class="button button-wa" href="${esc(whatsapp(sharedCopy.whatsappPresets.general))}">Chat on WhatsApp</a>
      </div>
    </div>
    <div class="hero-instructor-wrap">
      <img class="hero-instructor-img"
        src="/assets/img/instructor-guide-960.webp"
        srcset="/assets/img/instructor-guide-480.webp 480w, /assets/img/instructor-guide-960.webp 960w, /assets/img/instructor-guide-1600.webp 1600w"
        sizes="(min-width: 900px) 380px, calc(100vw - 2rem)"
        width="960" height="1440" fetchpriority="high" loading="eager" decoding="async"
        alt="OCATECH instructor guiding students in digital skills training">
      <div class="hero-instructor-badge">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
        <span>Practical, hands-on training</span>
      </div>
    </div>
  </div>
</section>
<section class="section picker-section" aria-labelledby="picker-heading">
<div class="wrap">
<h2 id="picker-heading">${esc(home.picker.heading)}</h2>
<p>${esc(home.picker.helper)}</p>
<div id="skill-picker" class="picker" data-src="/assets/js/picker-data.json"></div>
${renderPickerFallback()}
<div id="picker-result" class="picker-result" aria-live="polite">${esc(home.picker.empty)}</div>
</div>
</section>
<section class="section facts-strip" aria-label="Key facts"><div class="wrap"><ul>${home.facts.map((fact) => `<li>${esc(fact)}</li>`).join("")}</ul></div></section>
<section class="section" aria-labelledby="lead-heading"><div class="wrap">
<h2 id="lead-heading">${esc(home.leadCourses.heading)}</h2>
<p>${esc(home.leadCourses.intro)}</p>
<div class="lead-grid">${lead.map((course) => courseCard(course, true)).join("")}</div>
<p><a class="text-link" href="/courses/">${esc(sharedCopy.buttons.allCourses)}</a></p>
<p>Not sure where to start? <a class="text-link" href="/computer-skills-check/">Take the free computer skills check</a> and get a course suggestion in 25 minutes.</p>
</div></section>
<section class="section section-alt" aria-labelledby="how-heading"><div class="wrap">
<h2 id="how-heading">${esc(home.how.heading)}</h2>
<ol class="steps">${home.how.steps.map(([term, text]) => `<li><strong>${esc(term)}</strong> ${esc(text)}</li>`).join("")}</ol>
</div></section>
<section class="section home-paths-cta" aria-labelledby="paths-heading"><div class="wrap">
  <div class="paths-cta-card">
    <div class="paths-cta-text">
      <span class="path-badge">${esc(home.pathsCta.badge)}</span>
      <h2 id="paths-heading">${esc(home.pathsCta.heading)}</h2>
      <p>${esc(home.pathsCta.text)}</p>
      <div class="hero-actions">
        <a class="button" href="/paths/">${esc(home.pathsCta.button)} ${svgIcons.arrowRight}</a>
        <a class="button button-wa" href="${esc(whatsapp(sharedCopy.whatsappPresets.general))}">${esc(sharedCopy.buttons.whatsapp)}</a>
      </div>
    </div>
    <div class="paths-cta-chips-grid" aria-hidden="true">
      <div class="paths-pill-item"><span class="pill-icon">${svgIcons.globe}</span><span>Web Development</span></div>
      <div class="paths-pill-item"><span class="pill-icon">${svgIcons.bot}</span><span>Artificial Intelligence</span></div>
      <div class="paths-pill-item"><span class="pill-icon">${svgIcons["bar-chart"]}</span><span>Data Analytics</span></div>
      <div class="paths-pill-item"><span class="pill-icon">${svgIcons.palette}</span><span>Design &amp; Media</span></div>
      <div class="paths-pill-item"><span class="pill-icon">${svgIcons["trending-up"]}</span><span>Business Growth</span></div>
      <div class="paths-pill-item"><span class="pill-icon">${svgIcons.tool}</span><span>Hardware &amp; IT</span></div>
    </div>
  </div>
</div></section>
<section class="section section-alt home-services-section" aria-labelledby="services-heading">
  <div class="wrap">
    <div class="home-services-grid">
      <div class="home-services-left">
        <div class="section-title-wrap">
          <span class="path-badge">Our services</span>
          <h2 id="services-heading">${esc(home.services.heading)}</h2>
          <p class="section-subtitle">${esc(home.services.intro)}</p>
        </div>
        
        <figure class="home-services-media">
          <img src="/assets/img/services-showcase-960.webp"
               srcset="/assets/img/services-showcase-480.webp 480w, /assets/img/services-showcase-960.webp 960w, /assets/img/services-showcase.webp 1376w"
               sizes="(min-width: 860px) 480px, 100vw"
               width="960" height="536"
               loading="lazy"
               alt="OCATECH technical installations: CCTV surveillance, solar power inverters, and computer software setup in Onitsha">
          <figcaption class="home-services-badge">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
            <span>On-site setup by our team · Onitsha &amp; nearby towns</span>
          </figcaption>
        </figure>
      </div>

      <div class="home-services-right">
        <ul class="home-services-list">
          ${serviceList}
        </ul>
        <div class="home-services-actions">
          <a class="button button-quiet" href="/services/">${esc(home.services.link)} ${svgIcons.arrowRight}</a>
          <a class="button button-wa" href="${esc(whatsapp(sharedCopy.whatsappPresets.service.replace("{service}", "a technical service")))}">
            Chat on WhatsApp
          </a>
        </div>
      </div>
    </div>
  </div>
</section>
<section class="section" aria-labelledby="why-heading"><div class="wrap">
<h2 id="why-heading">${esc(home.why.heading)}</h2>
<ul class="why-list">${why}</ul>
</div></section>
${testimonials}
<section class="section" aria-labelledby="home-faq-heading"><div class="wrap">
<h2 id="home-faq-heading">${esc(home.questions.heading)}</h2>
${renderFaq(faq.slice(0, homeFaqCount))}
</div></section>
<section class="section section-alt closing"><div class="wrap">
<h2>${esc(home.closing.heading)}</h2>
<p>${esc(home.closing.text)}</p>
<div class="hero-actions">
<a class="button button-wa" href="${esc(whatsapp(sharedCopy.whatsappPresets.general))}">${esc(sharedCopy.buttons.whatsapp)}</a>
<a class="button" href="/apply/">${esc(sharedCopy.buttons.applyNow)}</a>
</div>
</div></section>`;
  return {
    title: home.seoTitle,
    description: home.seoDescription,
    canonical: urls.home + "/",
    inner,
    jsonLd: [homeJsonLd(), faqJsonLd(faq.slice(0, homeFaqCount), urls.for("/"))],
    extraScripts: [assets.picker],
    extraHead: `<link rel="preload" as="image" href="/assets/img/instructor-guide-960.webp" imagesrcset="/assets/img/instructor-guide-480.webp 480w, /assets/img/instructor-guide-960.webp 960w, /assets/img/instructor-guide-1600.webp 1600w" imagesizes="(min-width: 900px) 380px, calc(100vw - 2rem)" fetchpriority="high">`,
  };
}

function renderCourses() {
  const tracks = [{ id: "all", name: "All" }, ...site.tracks];
  const params = new URLSearchParams();
  const filters = tracks.map((track) => {
    params.set("track", track.id);
    const href = track.id === "all" ? "/courses/" : `/courses/?${params.toString()}`;
    return `<a class="filter-link" data-track-filter="${esc(track.id)}" href="${esc(href)}">${esc(track.name)}</a>`;
  }).join("");
  const cards = courseData.map((course) => courseCard(course)).join("");
  const inner = `<section class="page-head wrap">
<h1>${esc(coursesPage.h1)}</h1>
<p>${esc(coursesPage.intro)}</p>
<p>Not sure which course fits? <a class="text-link" href="/computer-skills-check/">Take the free computer skills check</a> for a suggestion.</p>
<p>Training a whole team? <a class="text-link" href="/corporate-training/">See corporate training</a> for staff cohorts at our lab or live online.</p>
<div class="courses-paths-banner">
  <div class="banner-text">
    <strong>Not sure what order to take?</strong>
    <p>See how our courses build on each other from beginner to advanced.</p>
  </div>
  <div class="banner-actions">
    <a class="button button-small button-quiet" href="/paths/">See learning paths ${svgIcons.arrowRight}</a>
    <a class="button button-small button-outline" href="/prospectus/">Print Prospectus (A4)</a>
  </div>
</div>
</section>
<section class="section"><div class="wrap">
<nav class="filters" aria-label="Filter courses by track">${filters}</nav>
<div id="course-list" class="course-grid">${cards}</div>
<p>${esc(coursesPage.empty)} <a class="text-link" href="${esc(whatsapp(sharedCopy.whatsappPresets.general))}">${esc(sharedCopy.buttons.whatsapp)}</a> and tell us your goal.</p>
</div></section>`;
  const jsonLd = [
    breadcrumbJsonLd([["Home", urls.home], ["Courses", urls.for("/courses/")]]),
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: coursesPage.seoTitle,
      description: coursesPage.seoDescription,
      url: urls.for("/courses/"),
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: courseData.length,
        itemListElement: courseData.map((course, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: course.title,
          url: urls.for(`/courses/${course.slug}/`),
        })),
      },
    },
  ];
  return { title: coursesPage.seoTitle, description: coursesPage.seoDescription, canonical: urls.for("/courses/"), inner, jsonLd };
}

function renderPaths() {
  const stepLabels = ["Foundation", "Core skill", "Specialisation", "Expansion", "Capstone"];

  const pathCards = site.paths.map((path) => {
    const meta = pathsPage.meta[path.id] || {};
    const courses = path.courses.map((slug) => courseBySlug.get(slug)).filter(Boolean);
    const startCourse = courses[0];
    const bundle = bundleBySlug.get(path.id);
    const applyUrl = bundle ? `/apply/?bundle=${esc(bundle.slug)}` : `/apply/?course=${esc(startCourse?.slug || "")}`;
    const applyLabel = bundle ? "Apply for bundle" : "Apply for step 1";
    const waUrl = whatsapp(`Hello OCATECH, I want to learn more about the ${path.name} learning path.`);

    const steps = courses.map((course, idx) => {
      const stepName = stepLabels[idx] || `Step 0${idx + 1}`;
      const formatNaira = (num) => Number(num || 0).toLocaleString("en-NG");
      return `<li class="roadmap-step"><div class="step-marker" aria-hidden="true"><span class="step-num">0${idx + 1}</span>${idx < courses.length - 1 ? '<span class="step-line"></span>' : ""}</div><div class="step-body"><div class="step-header"><span class="step-stage-tag">${esc(stepName)}</span><span class="step-level-tag">${esc(course.level)}</span></div><h3 class="step-title"><a href="/courses/${esc(course.slug)}/">${esc(course.title)}</a></h3><p class="step-desc">${esc(course.summary || course.subtitle)}</p><div class="step-footer"><span class="step-fee">₦${formatNaira(course.fee)}</span><a class="step-link" href="/courses/${esc(course.slug)}/">Course details ${svgIcons.arrowRight}</a></div></div></li>`;
    }).join("");

    return `<article class="path-card" id="${esc(path.id)}" data-category="${esc(meta.category || 'all')}"><header class="path-card-header"><div class="path-badge-strip"><span class="path-category-pill">${esc(meta.badge || "Learning path")}</span><span class="path-level-pill">${courses.length} courses in order</span></div><div class="path-title-wrap"><span class="path-icon" aria-hidden="true">${svgIcons[meta.icon] || svgIcons.globe}</span><div><h2 class="path-title">${esc(path.name)}</h2><p class="path-tagline">${esc(meta.tagline || "")}</p></div></div><p class="path-description">${esc(meta.description || "")}</p><div class="path-outcomes"><div class="outcome-item"><span class="outcome-label">Good for:</span><span class="outcome-value">${esc(meta.targetRoles || "Students & staff")}</span></div><div class="outcome-item"><span class="outcome-label">What you get:</span><span class="outcome-value">${esc(meta.outcome || "")}</span></div></div></header>${meta.pricing ? `<div class="path-pricing-note">${meta.pricing.note}</div>` : ''}<div class="path-roadmap-wrap"><h3 class="roadmap-heading">Course order:</h3><ol class="roadmap-list">${steps}</ol></div><footer class="path-card-actions"><div class="path-actions-left"><a class="button button-small" href="${applyUrl}">${applyLabel} ${svgIcons.arrowRight}</a><a class="button button-small button-wa" href="${esc(waUrl)}">Ask on WhatsApp</a></div><span class="path-admissions-note">${esc(meta.duration || "Start any time · Learn at your pace")}</span></footer></article>`;
  }).join("");

  const howPoints = (pathsPage.howItWorks.points || []).map(([title, desc], idx) => `
    <div class="path-how-card">
      <span class="how-num">0${idx + 1}</span>
      <h3>${esc(title)}</h3>
      <p>${esc(desc)}</p>
    </div>`).join("");

  const inner = `${renderBreadcrumbs([["Home", "/"], ["Paths", "/paths/"]])}<section class="paths-hero">
  <div class="wrap">
    <div class="paths-hero-content">
      <div class="paths-kicker-badge">
        <span class="pulse-dot" aria-hidden="true"></span>
        <span>${esc(pathsPage.kicker)}</span>
      </div>
      <h1>${esc(pathsPage.h1)}</h1>
      <p class="paths-hero-lead">${esc(pathsPage.lead)}</p>
      
      <div class="paths-hero-trust" aria-label="Key highlights">
        <span class="trust-pill"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg> 6 clear tracks</span>
        <span class="trust-pill"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg> Beginner friendly</span>
        <span class="trust-pill"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg> Certificate of completion</span>
      </div>
    </div>
  </div>
</section>

<section class="section paths-main-section">
  <div class="wrap">
    <div class="paths-intro-bar">
      <div>
        <p class="hero-kicker">Course tracks</p>
        <h2>Choose a learning path</h2>
        <p class="section-subtitle">Each path puts the beginner course first and builds step by step.</p>
      </div>
    </div>

    <div class="paths-grid">
      ${pathCards}
    </div>
  </div>
</section>

<section class="section section-alt paths-how-section">
  <div class="wrap">
    <div class="section-title-wrap text-center">
      <p class="hero-kicker">How it works</p>
      <h2>${esc(pathsPage.howItWorks.heading)}</h2>
      <p class="section-subtitle">Learn one step at a time with an instructor beside you.</p>
    </div>
    <div class="paths-how-grid">
      ${howPoints}
    </div>
  </div>
</section>

<section class="section paths-advisory-section">
  <div class="wrap">
    <div class="paths-advisory-box">
      <div class="paths-advisory-text">
        <span class="path-badge">Need advice?</span>
        <h2>${esc(pathsPage.advisory.heading)}</h2>
        <p>${esc(pathsPage.advisory.text)}</p>
      </div>
      <div class="paths-advisory-actions">
        <a class="button button-wa" href="${esc(whatsapp(sharedCopy.whatsappPresets.general))}">${esc(pathsPage.advisory.whatsappBtn)}</a>
        <a class="button button-quiet" href="/apply/">${esc(pathsPage.advisory.applyBtn)} &rarr;</a>
      </div>
    </div>
  </div>
</section>`;

  return {
    title: pathsPage.seoTitle,
    description: pathsPage.seoDescription,
    canonical: urls.for("/paths/"),
    inner,
    jsonLd: [
      breadcrumbJsonLd([["Home", urls.home], ["Paths", urls.for("/paths/")]]),
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: pathsPage.seoTitle,
        description: pathsPage.seoDescription,
        url: urls.for("/paths/"),
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: site.paths.length,
          itemListElement: site.paths.map((path, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: path.name,
            url: `${urls.for("/paths/")}#${path.id}`,
          })),
        },
      },
    ],
  };
}

function renderCourse(course) {
  const track = trackById.get(course.track);
  const online = course.onlineAvailable === true;
  const formatNaira = (num) => Number(num || 0).toLocaleString("en-NG");
  const payFaq = faq.find(([q]) => q === "How can I pay?");
  const courseFaq = [
    [courseTemplate.qExperience, course.prerequisites],
    [courseTemplate.qOnline, online ? courseTemplate.aOnline : courseTemplate.aInPerson],
    [courseTemplate.qEnd, courseTemplate.aEnd],
    ...(payFaq ? [payFaq] : []),
  ];
  const next = course.nextSteps.map((slug) => courseBySlug.get(slug)).filter(Boolean)
    .map((item) => `<li><a href="/courses/${esc(item.slug)}/">${esc(item.title)}</a></li>`).join("");

  const heroPricingHtml = `<div class="hero-pricing">
        <span class="price-val">₦${formatNaira(course.fee)}</span>
      </div>`;

  const modules = Array.isArray(course.modules)
    ? course.modules.filter((item) => item && item.title && Array.isArray(item.topics) && item.topics.length)
    : [];
  const modulesHtml = modules.length
    ? `<section class="course-modules" aria-labelledby="modules-heading">
<h2 id="modules-heading">${esc(courseTemplate.modules)}</h2>
<div class="modules-list">
  ${modules.map((item, idx) => `
  <details class="module-card"${idx === 0 ? " open" : ""}>
    <summary class="module-summary">
      <span class="module-num">${item.week ? `Week ${esc(String(item.week))}` : String(idx + 1).padStart(2, "0")}</span>
      <span class="module-title">${esc(item.title)}</span>
    </summary>
    <div class="module-body">
      ${item.lab ? `<p class="module-lab"><strong>Lab:</strong> ${esc(item.lab)}</p>` : ""}
      <ul class="module-topics">
        ${item.topics.map((topic) => `<li>${esc(topic)}</li>`).join("\n        ")}
      </ul>
    </div>
  </details>`).join("")}
</div>
</section>`
    : "";

  const inner = `<article>
${renderBreadcrumbs([["Home", "/"], ["Courses", "/courses/"], [course.title, `/courses/${course.slug}/`]])}
<header class="page-head wrap">
<span class="course-track-pill">${esc(trackName(course.track))}</span>
<h1>${esc(course.title)}</h1>
<p class="course-subtitle">${esc(course.subtitle)}</p>
<p class="course-lead-copy">${esc(course.summary)}</p>
<div class="course-hero-bar">
  ${heroPricingHtml}
  <div class="hero-actions">
    <a class="button" href="/apply/?course=${esc(course.slug)}">${esc(sharedCopy.buttons.applyCourse)}</a>
    <a class="button button-wa" href="${esc(whatsapp(sharedCopy.whatsappPresets.course.replace("{course}", course.title)))}">${esc(sharedCopy.buttons.whatsapp)}</a>
  </div>
</div>
</header>

<section class="section" aria-labelledby="specs-heading">
<div class="wrap">
<h2 id="specs-heading">Course details</h2>
<div class="specs-grid">
  <div class="spec-card">
    <span class="spec-icon" aria-hidden="true">${svgIcons.clock}</span>
    <div class="spec-info">
      <h3>Duration &amp; Schedule</h3>
      <p>${esc(course.duration || "Flexible pace")} · Weekdays &amp; weekends</p>
    </div>
  </div>
  <div class="spec-card">
    <span class="spec-icon" aria-hidden="true">${svgIcons.pin}</span>
    <div class="spec-info">
      <h3>Training Format</h3>
      <p>${online ? "In person in Onitsha or live online" : "In person at our Onitsha center"}</p>
    </div>
  </div>
  <div class="spec-card">
    <span class="spec-icon" aria-hidden="true">${svgIcons.grad}</span>
    <div class="spec-info">
      <h3>Skill Level</h3>
      <p>${esc(course.level)} · Practical hands-on training</p>
    </div>
  </div>
  <div class="spec-card">
    <span class="spec-icon" aria-hidden="true">${svgIcons.laptop}</span>
    <div class="spec-info">
      <h3>Equipment &amp; Facilities</h3>
      <p>Computers provided for practical classes · Stable power supply</p>
    </div>
  </div>
  <div class="spec-card">
    <span class="spec-icon" aria-hidden="true">${svgIcons.award}</span>
    <div class="spec-info">
      <h3>Certification</h3>
      <p>${esc(site.offer.certificate)}</p>
    </div>
  </div>
  <div class="spec-card">
    <span class="spec-icon" aria-hidden="true">${svgIcons.card}</span>
    <div class="spec-info">
      <h3>Tuition &amp; Plans</h3>
      <p>₦${formatNaira(course.fee)} · Installment plans available</p>
    </div>
  </div>
</div>
</div>
</section>

<section class="section section-alt" aria-labelledby="curriculum-heading">
<div class="wrap">
<h2 id="curriculum-heading">${esc(courseTemplate.outcomes)}</h2>
<div class="curriculum-grid">
  ${course.outcomes.map((item, idx) => `
  <div class="curriculum-card">
    <span class="curriculum-num">${String(idx + 1).padStart(2, "0")}</span>
    <p>${esc(item)}</p>
  </div>`).join("")}
</div>
${modulesHtml}
${modules.length ? "" : `<div class="syllabus-download-banner">
  <div class="syllabus-banner-info">
    <span class="syllabus-badge">${svgIcons.award} Course outline</span>
    <h3>Want the full weekly topic list?</h3>
    <p>Message us on WhatsApp for the weekly class schedule and topic breakdown.</p>
  </div>
  <div class="syllabus-banner-action">
    <a class="button button-wa" href="${esc(whatsapp(sharedCopy.whatsappPresets.course.replace("{course}", course.title)))}">${esc(sharedCopy.buttons.whatsapp)}</a>
  </div>
</div>`}
</div>
</section>

<section class="section" aria-labelledby="tools-heading">
<div class="wrap">
<h2 id="tools-heading">${esc(courseTemplate.tools)}</h2>
<div class="tools-pills-wrap">
  ${course.tools.map((item) => `<span class="tool-badge">${esc(item)}</span>`).join("")}
</div>
</div>
</section>

<section class="section section-alt" aria-labelledby="project-heading">
<div class="wrap">
<h2 id="project-heading">${esc(courseTemplate.finalProject)}</h2>
<div class="capstone-card">
  <span class="capstone-badge">Course project</span>
  <p class="capstone-desc">${esc(course.finalProject)}</p>
</div>
</div>
</section>

<section class="section" aria-labelledby="audience-heading">
<div class="wrap two-col-info">
  <div class="info-card">
    <h2 id="audience-heading">${esc(courseTemplate.whoFor)}</h2>
    <p>${esc(course.whoFor)}</p>
  </div>
  <div class="info-card">
    <h2>${esc(courseTemplate.prerequisites)}</h2>
    <p>${esc(course.prerequisites)}</p>
    ${course.note ? `<p class="note">${esc(course.note)}</p>` : ""}
  </div>
</div>
</section>

<section class="section section-alt" aria-labelledby="tuition-heading">
<div class="wrap">
  <div class="section-head text-center">
    <span class="eyebrow">Tuition &amp; installments</span>
    <h2 id="tuition-heading">Fee &amp; payment options</h2>
    <p class="tuition-lead">Pay the full fee once, or split it into two equal payments.</p>
  </div>

  ${site.flags.showFees && course.fee ? `
  <div class="installments-grid">
    <div class="installment-plan-card">
      <div>
        <span class="plan-tier-badge">Option 1 · Full payment</span>
        <h3 class="plan-title">Full tuition</h3>
        <p class="plan-desc">Pay once when you register and settle your fees in full from day one.</p>
      </div>
      <div class="plan-price-wrap">
        <span class="plan-price">₦${formatNaira(course.fee)}</span>
      </div>
      <ul class="plan-perks-list">
        <li><span class="check-mark">&#x2713;</span> Full course access &amp; lab computer</li>
        <li><span class="check-mark">&#x2713;</span> In-person instructor support</li>
        <li><span class="check-mark">&#x2713;</span> Stable power supply during classes</li>
        <li><span class="check-mark">&#x2713;</span> Certificate of completion</li>
      </ul>
      <a class="button button-block" href="/apply/?course=${esc(course.slug)}">${esc(sharedCopy.buttons.applyCourse)}</a>
    </div>

    <div class="installment-plan-card featured-plan">
      <div>
        <span class="plan-tier-badge">Option 2 · 2-part split</span>
        <h3 class="plan-title">50 / 50 installment</h3>
        <p class="plan-desc">Start with a 50% first payment, then pay the remaining balance halfway through.</p>
      </div>
      <div class="plan-price-wrap">
        <span class="plan-price">₦${formatNaira(Math.round(course.fee * 0.5))} <span class="plan-price-period">to start</span></span>
        <span class="plan-split-sub">Then ₦${formatNaira(course.fee - Math.round(course.fee * 0.5))} mid-course</span>
      </div>
      <ul class="plan-perks-list">
        <li><span class="check-mark">&#x2713;</span> Start classes with 50% deposit</li>
        <li><span class="check-mark">&#x2713;</span> Pay the rest halfway through</li>
        <li><span class="check-mark">&#x2713;</span> Full access to computers &amp; tools</li>
        <li><span class="check-mark">&#x2713;</span> Certificate upon full completion</li>
      </ul>
      <a class="button button-block" href="/apply/?course=${esc(course.slug)}">Apply with 2 payments ${svgIcons.arrowRight}</a>
    </div>
  </div>
  <p class="tuition-note tuition-deposit-note">You can also reserve a seat with a ₦10,000 seat reservation deposit. It counts toward your tuition and is non-refundable. <a href="/refund-policy/">Read the refund policy</a>.</p>
  ` : `
  <div class="tuition-card">
    <div class="tuition-content">
      <h2 id="tuition-heading">Tuition &amp; Enrolment</h2>
      <p class="tuition-lead">Learn practical computer and tech skills with an instructor in Onitsha.</p>
      <p class="tuition-note">${esc(site.offer.feeNote)} Payment methods: ${site.offer.paymentMethods.join(", ")}.</p>
    </div>
    <div class="tuition-actions">
      <a class="button" href="/apply/?course=${esc(course.slug)}">${esc(sharedCopy.buttons.applyCourse)}</a>
      <a class="button button-wa" href="${esc(whatsapp(sharedCopy.whatsappPresets.course.replace("{course}", course.title)))}">${esc(sharedCopy.buttons.whatsapp)}</a>
    </div>
  </div>
  `}

  <div class="tuition-footer-note">
    <p class="tuition-note">${svgIcons.card} Accepted payment methods: ${site.offer.paymentMethods.join(", ")}.</p>
    <a class="button button-wa" href="${esc(whatsapp(sharedCopy.whatsappPresets.course.replace("{course}", course.title)))}">${esc(sharedCopy.buttons.whatsapp)}</a>
  </div>
</div>
</section>

${next ? `<section class="section"><div class="wrap"><h2>${esc(courseTemplate.nextSteps)}</h2><ul class="plain-list">${next}</ul></div></section>` : ""}

<section class="section section-alt" aria-labelledby="faq-heading">
<div class="wrap">
<h2 id="faq-heading">${esc(courseTemplate.questions)}</h2>
${renderFaq(courseFaq)}
</div>
</section>

<section class="section closing"><div class="wrap">
<h2>${esc(courseTemplate.closing.replace("{course}", course.shortName || course.title))}</h2>
<div class="hero-actions">
<a class="button" href="/apply/?course=${esc(course.slug)}">${esc(sharedCopy.buttons.applyCourse)}</a>
<a class="button button-wa" href="${esc(whatsapp(sharedCopy.whatsappPresets.course.replace("{course}", course.title)))}">${esc(sharedCopy.buttons.whatsapp)}</a>
</div>
<p><a class="text-link" href="/courses/">${esc(sharedCopy.buttons.allCourses)}</a></p>
</div></section>
</article>`;
  return {
    title: course.seoTitle,
    description: course.metaDescription,
    canonical: urls.for(`/courses/${course.slug}/`),
    inner,
    jsonLd: [courseJsonLd(course), faqJsonLd(courseFaq, urls.for(`/courses/${course.slug}/`))],
  };
}

function renderServices() {
  const serviceIcons = {
    "software-installation": '<img src="/assets/img/service-software.svg" width="40" height="40" alt="" class="service-img-icon">',
    "cctv-installation": '<img src="/assets/img/service-cctv.svg" width="40" height="40" alt="" class="service-img-icon">',
    "solar-installation": '<img src="/assets/img/service-solar.svg" width="40" height="40" alt="" class="service-img-icon">',
    "networking-installation": '<img src="/assets/img/service-network.svg" width="40" height="40" alt="" class="service-img-icon">',
  };
  const fallbackIcon = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
  const checkIcon = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

  const cards = Object.entries(services.items).map(([slug, item]) => {
    const icon = serviceIcons[slug] || fallbackIcon;
    const waText = sharedCopy.whatsappPresets.service.replace("{service}", item.name);
    const waUrl = whatsapp(waText);
    const highlights = (item.highlights || []).map((pt) => `<li><span class="service-check" aria-hidden="true">${checkIcon}</span><span>${esc(pt)}</span></li>`).join("");

    return `
    <article class="service-card" id="service-${esc(slug)}">
      <div class="service-card-top">
        <span class="service-icon" aria-hidden="true">${icon}</span>
        <span class="service-tag">${esc(item.tag || "Installation")}</span>
      </div>
      <h2 class="service-title">${esc(item.name)}</h2>
      <p class="service-text">${esc(item.text)}</p>
      ${highlights ? `<ul class="service-highlights">${highlights}</ul>` : ""}
      <div class="service-card-actions">
        <a class="button button-small" href="/quote/?service=${esc(slug)}">${esc(sharedCopy.buttons.quote)}</a>
        <a class="service-wa-link" href="${esc(waUrl)}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M11.998 2C6.472 2 2 6.481 2 12.015a10.02 10.02 0 0 0 1.401 5.146L2 22l4.998-1.313A9.956 9.956 0 0 0 12 22c5.514 0 10-4.481 10-10.015S17.514 2 11.998 2z" fill-rule="evenodd" clip-rule="evenodd"/></svg>
          Ask on WhatsApp
        </a>
      </div>
    </article>`;
  }).join("");

  const processSteps = (services.process || []).map(([title, desc], idx) => `
    <div class="service-process-card">
      <span class="process-num">0${idx + 1}</span>
      <h3>${esc(title)}</h3>
      <p>${esc(desc)}</p>
    </div>`).join("");

  const inner = `${renderBreadcrumbs([["Home", "/"], ["Services", "/services/"]])}<section class="services-hero">
  <div class="wrap">
    <div class="services-hero-content">
      <div class="services-kicker-badge">
        <span class="pulse-dot" aria-hidden="true"></span>
        <span>On-site installation</span>
      </div>
      <h1>${esc(services.h1)}</h1>
      <p class="services-lead">${esc(services.intro)}</p>
      <div class="services-trust-strip">
        <span class="trust-pill"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg> Onitsha · Nkpor · Obosi · Awka</span>
        <span class="trust-pill"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg> Homes &amp; Businesses</span>
        <span class="trust-pill"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg> Tested before handover</span>
      </div>
    </div>
  </div>
</section>

<section class="section" aria-labelledby="services-list-heading">
  <div class="wrap">
    <div class="section-title-wrap">
      <p class="hero-kicker">What we install</p>
      <h2 id="services-list-heading">Available installation services</h2>
      <p class="section-subtitle">Neat setup tested on site before handover.</p>
    </div>
    <div class="services-grid">${cards}</div>
  </div>
</section>

<section class="section section-alt" aria-labelledby="service-process-heading">
  <div class="wrap">
    <div class="section-title-wrap text-center">
      <p class="hero-kicker">How It Works</p>
      <h2 id="service-process-heading">${esc(services.processHeading)}</h2>
      <p class="section-subtitle">${esc(services.processIntro)}</p>
    </div>
    <div class="service-process-grid">${processSteps}</div>
  </div>
</section>

<section class="section section-alt" aria-labelledby="services-team-heading">
  <div class="wrap">
    <div class="section-title-wrap">
      <h2 id="services-team-heading">We can also train your staff</h2>
      <p class="section-subtitle">The team that installs your systems also teaches them. Train a group at our Onitsha lab or live online, with a written plan and a certificate each person can verify.</p>
      <div class="hero-actions">
        <a class="button" href="/corporate-training/">See corporate training ${svgIcons.arrowRight}</a>
      </div>
    </div>
  </div>
</section>

<section class="section closing" aria-labelledby="services-closing-heading">
  <div class="wrap service-closing-wrap">
    <div>
      <h2 id="services-closing-heading">${esc(services.closing.heading)}</h2>
      <p>${esc(services.closing.text)}</p>
    </div>
    <div class="hero-actions">
      <a class="button" href="/quote/">${esc(sharedCopy.buttons.quote)}</a>
      <a class="button button-wa" href="${esc(whatsapp(sharedCopy.whatsappPresets.general))}">${esc(sharedCopy.buttons.whatsapp)}</a>
    </div>
  </div>
</section>`;
  return { title: services.seoTitle, description: services.seoDescription, canonical: urls.for("/services/"), inner, jsonLd: [breadcrumbJsonLd([["Home", urls.home], ["Services", urls.for("/services/")]])] };
}

function renderAbout() {
  const founder = site.flags.showFounder ? `<p>${esc(site.brand.founder.title)}: ${esc(site.brand.founder.name)}.</p>` : "";
  const pillarIcons = [
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>',
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  ];
  const checkIcon = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

  const pillars = about.pillars.map((item, idx) => {
    const icon = pillarIcons[idx] || pillarIcons[0];
    const points = (item.points || []).map((pt) => `<li><span class="pillar-check" aria-hidden="true">${checkIcon}</span><span>${esc(pt)}</span></li>`).join("");
    return `
    <article class="pillar-card">
      <div class="pillar-card-top">
        <span class="pillar-icon" aria-hidden="true">${icon}</span>
        <span class="pillar-tag">${esc(item.tag || "Core")}</span>
      </div>
      <h3>${esc(item.title)}</h3>
      <p class="pillar-text">${esc(item.text)}</p>
      ${points ? `<ul class="pillar-points">${points}</ul>` : ""}
    </article>`;
  }).join("");

  const approach = about.approach.map(([title, text], idx) => `
    <div class="approach-grid-card">
      <span class="approach-num">${String(idx + 1).padStart(2, "0")}</span>
      <h3>${esc(title)}</h3>
      <p>${esc(text)}</p>
    </div>`).join("");

  const inner = `<section class="about-hero-section">
  <div class="wrap about-hero-grid">
    <div class="about-hero-text">
      <div class="about-kicker-badge">
        <span class="pulse-dot" aria-hidden="true"></span>
        <span>${esc(site.brand.descriptor)}</span>
      </div>
      <h1>${esc(about.h1)}</h1>
      <p class="about-lead">${esc(about.who)}${site.flags.showServicesClaim ? esc(about.onePlaceClaim) : "."}</p>
      <div class="hero-actions">
        <a class="button" href="/courses/">${esc(sharedCopy.buttons.allCourses)}</a>
        <a class="button button-wa" href="${esc(whatsapp(sharedCopy.whatsappPresets.general))}">${esc(sharedCopy.buttons.whatsapp)}</a>
      </div>
      <div class="about-hero-trust" aria-label="Key highlights">
        <span class="trust-pill"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg> Registered BN 9677251</span>
        <span class="trust-pill"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg> Mon–Sat 8AM–6PM</span>
        <span class="trust-pill"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg> Stable Power Supply</span>
      </div>
    </div>
    <div class="about-hero-media-wrap">
      <figure class="about-hero-media">
        <img src="/assets/img/training-960.webp" srcset="/assets/img/training-480.webp 480w, /assets/img/training-960.webp 960w, /assets/img/training-1600.webp 1600w" sizes="(min-width: 820px) 520px, 100vw" width="960" height="540" alt="Students learning practical digital skills at OCATECH Digital Solutions in Onitsha">
        <figcaption class="hero-media-badge">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>
          <span><strong>62 New Market Road, Onitsha</strong> · Beside Glo Office &amp; Mr. Bigg’s</span>
        </figcaption>
      </figure>
    </div>
  </div>
</section>

<section class="section" aria-labelledby="pillars-heading">
  <div class="wrap">
    <div class="section-title-wrap text-center">
      <p class="hero-kicker">How we work</p>
      <h2 id="pillars-heading">Mission, vision &amp; results</h2>
      <p class="section-subtitle">Practical computer training and technical setup at 62 New Market Road.</p>
    </div>
    <div class="pillars-grid">${pillars}</div>
  </div>
</section>

<section class="section" aria-labelledby="approach-heading">
  <div class="wrap">
    <div class="section-title-wrap">
      <h2 id="approach-heading">${esc(about.approachHeading)}</h2>
      <p class="section-subtitle">${esc(about.approachIntro)}</p>
    </div>
    <div class="approach-grid">${approach}</div>
  </div>
</section>

<section class="section section-alt" aria-labelledby="inside-about-heading">
  <div class="wrap">
    <div class="section-title-wrap text-center">
      <h2 id="inside-about-heading">Inside our Onitsha center</h2>
      <p class="section-subtitle">Desktop computers and steady power are ready for every class.</p>
    </div>
    <div class="about-video-wrap">
      <video class="center-video" controls playsinline preload="none" poster="/assets/img/video-poster.webp"><source src="/assets/video/ict-training.mp4" type="video/mp4"><p>Video tour of our Onitsha training center.</p></video>
      <p class="video-transcript-note">Can’t play the video? <a class="text-link" href="${esc(whatsapp(sharedCopy.whatsappPresets.general))}">Message us on WhatsApp</a> to visit the center.</p>
    </div>
  </div>
</section>

<section class="section closing" aria-labelledby="about-visit-heading">
  <div class="wrap about-closing">
    <div>
      <h2 id="about-visit-heading">Visit us in Onitsha</h2>
      <p>${esc(site.contact.addressLine)}, ${esc(site.contact.city)}, ${esc(site.contact.state)}.</p>
      ${site.contact.landmarkOrDirections ? `<p class="contact-muted">${esc(site.contact.landmarkOrDirections)}</p>` : ""}
      ${site.contact.hours ? `<p class="contact-hours">Open ${esc(site.contact.hours)}.</p>` : ""}
      ${founder}
    </div>
    <div class="hero-actions">
      <a class="button" href="/apply/">${esc(sharedCopy.buttons.applyNow)}</a>
      ${site.contact.googleMapsUrl ? `<a class="button button-quiet" href="${esc(site.contact.googleMapsUrl)}">Get directions ${svgIcons.arrowNe}</a>` : ""}
    </div>
  </div>
</section>`;
  return { title: about.seoTitle, description: about.seoDescription, canonical: urls.for("/about/"), inner, jsonLd: [] };
}

function renderApply() {
  const bundleOptions = bundleData.length
    ? `<optgroup label="Learning path bundles">${bundleData.map((bundle) => `<option value="${esc(bundle.slug)}" data-fee="${Number(bundle.fee) || 0}" data-online="${bundleOnlineAvailable(bundle) ? "true" : "false"}" data-bundle="true" data-title="${esc(bundle.title)}">${esc(bundle.title)} — ₦${formatNaira(bundle.fee)}</option>`).join("")}</optgroup>`
    : "";
  const groups = site.tracks.map((track) => `<optgroup label="${esc(track.name)}">${courseData.filter((course) => course.track === track.id).map((course) => `<option value="${esc(course.slug)}" data-fee="${course.fee || 0}" data-online="${course.onlineAvailable ? "true" : "false"}" data-title="${esc(course.title)}">${esc(course.title)} — ₦${formatNaira(course.fee)}</option>`).join("")}</optgroup>`).join("") + bundleOptions;

  const checkIcon = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  const benefitsList = (applyCopy.benefits || []).map(([title, desc]) => `
    <li>
      <span class="apply-benefit-check" aria-hidden="true">${checkIcon}</span>
      <div>
        <strong>${esc(title)}</strong>
        <p>${esc(desc)}</p>
      </div>
    </li>`).join("");

  const inner = `<section class="apply-hero-section">
  <div class="wrap">
    <div class="apply-hero-text">
      <div class="apply-kicker-badge">
        <span class="pulse-dot" aria-hidden="true"></span>
        <span>Admissions &amp; Enrolment</span>
      </div>
      <h1>${esc(applyCopy.h1)}</h1>
      <p class="apply-hero-lead">${esc(applyCopy.intro)}</p>
    </div>
  </div>
</section>

<section class="section apply-main-section">
  <div class="wrap apply-layout-grid">
    
    <aside class="apply-benefits-col" aria-label="Why choose OCATECH">
      <div class="apply-benefits-card">
        <p class="hero-kicker">Why OCATECH</p>
        <h2 class="apply-benefits-title">What you get when you join</h2>
        <ul class="apply-benefits-list">
          ${benefitsList}
        </ul>
        <div class="apply-wa-direct">
          <p class="apply-wa-direct-label">Need quick answers?</p>
          <a class="button button-wa button-full" href="${esc(whatsapp(sharedCopy.whatsappPresets.general))}">
            ${esc(sharedCopy.buttons.whatsapp)}
          </a>
        </div>
      </div>
    </aside>

    <div class="apply-form-col">
      <div class="apply-card">
        <form id="apply-form" action="/api/apply" method="post" data-success="/success/" data-whatsapp="${esc(whatsapp(sharedCopy.whatsappPresets.general))}" data-messages="${esc(json(applyCopy.messages))}">
          <div id="form-errors" class="form-errors" role="alert" hidden></div>
          <input type="hidden" name="type" value="learn">

          <div class="form-grid">
            <div class="form-row-2">
              <p class="form-field">
                <label for="name">${esc(applyCopy.fields.name)} <span class="req">*</span></label>
                <input id="name" name="name" type="text" autocomplete="name" placeholder="e.g. Chukwuma Okoye" required minlength="2" maxlength="80">
              </p>
              <p class="form-field">
                <label for="phone">${esc(applyCopy.fields.phone)} <span class="req">*</span></label>
                <input id="phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" placeholder="e.g. 0816 532 1429" required>
              </p>
            </div>

            <p class="form-field">
              <label for="email"><span id="email-label">Email address</span> <span class="req" id="email-req-star">*</span></label>
              <input id="email" name="email" type="email" autocomplete="email" placeholder="e.g. yourname@example.com" required>
              <span class="field-hint" id="email-hint">Used for your payment receipt and student portal sign-in.</span>
            </p>

            <p class="form-field">
              <label for="course">${esc(applyCopy.fields.course)} <span class="req">*</span></label>
              <select id="course" name="course" required>
                <option value="" disabled selected>Select a course...</option>
                ${groups}
              </select>
              <span class="field-hint hidden" id="bundle-payment-note">Bundle payment is arranged at the center desk. Submit your application and we will contact you to confirm your place.</span>
            </p>

            <fieldset class="form-fieldset">
              <legend>${esc(applyCopy.mode.legend)} <span class="req">*</span></legend>
              <div class="mode-chips">
                <label class="chip-label">
                  <input type="radio" name="mode" value="In person" checked>
                  <span class="chip-pill">${esc(applyCopy.mode.inPerson)}</span>
                </label>
                <label class="chip-label">
                  <input type="radio" name="mode" value="Online">
                  <span class="chip-pill">${esc(applyCopy.mode.online)}</span>
                </label>
              </div>
              <span class="field-hint" id="mode-hint" data-default="${esc(applyCopy.mode.hint)}" data-in-person-only="${esc(applyCopy.mode.inPersonOnly)}">${esc(applyCopy.mode.hint)}</span>
            </fieldset>

            <p class="form-field">
              <label for="message">${esc(applyCopy.fields.message)}</label>
              <textarea id="message" name="message" rows="3" maxlength="600" placeholder="Any specific questions, requirements or additional details..."></textarea>
              <span class="counter" id="message-count" aria-live="polite">0/600</span>
            </p>

            <fieldset class="form-fieldset payment-fieldset">
              <legend>Payment Preference <span class="req">*</span></legend>
              <div class="payment-method-grid">
                <label class="pay-option-card">
                  <input type="radio" name="payment_method" value="paystack" checked>
                  <div class="pay-option-content">
                    <div class="pay-option-header">
                      <strong>Pay Online with Paystack</strong>
                      <span class="pay-badge-secure">Instant · Card · Transfer · USSD</span>
                    </div>
                    <p class="pay-option-desc">Secure immediate enrolment. Choose full tuition or an installment plan below:</p>
                    <div class="installment-chips" id="installment-options">
                      <label class="inst-chip">
                        <input type="radio" name="payment_plan" value="half" checked>
                        <span>50% 1st Installment</span>
                      </label>
                      <label class="inst-chip">
                        <input type="radio" name="payment_plan" value="deposit">
                        <span>₦10,000 Seat Deposit</span>
                      </label>
                      <label class="inst-chip">
                        <input type="radio" name="payment_plan" value="full">
                        <span>Full Tuition</span>
                      </label>
                    </div>
                    <div class="pay-amount-preview" id="pay-amount-preview">
                      <span class="preview-label">Amount to pay today:</span>
                      <strong class="preview-amount" id="pay-amount-display">Select a course to view fee</strong>
                      <span class="preview-balance" id="pay-balance-display"></span>
                    </div>
                  </div>
                </label>

                <label class="pay-option-card">
                  <input type="radio" name="payment_method" value="in_person">
                  <div class="pay-option-content">
                    <div class="pay-option-header">
                      <strong>Pay Later / In Person / Center Transfer</strong>
                    </div>
                    <p class="pay-option-desc">Submit your application now and pay at our center desk (62 New Market Road, Onitsha) via POS, cash, or direct bank transfer before class begins.</p>
                  </div>
                </label>
              </div>
            </fieldset>

            <p class="honeypot" aria-hidden="true">
              <label for="website">Website</label>
              <input id="website" name="website" type="text" tabindex="-1" autocomplete="off">
            </p>
            <input type="hidden" name="sourcePage" id="source-page" value="">
            <input type="hidden" name="utm_source" value="">
            <input type="hidden" name="utm_medium" value="">
            <input type="hidden" name="utm_campaign" value="">
            <input type="hidden" name="referrer" value="">
            <input type="hidden" name="policy_version" value="${esc(privacy.effectiveDate || "2026-12-05")}">

            <p class="consent">
              <label>
                <input type="checkbox" name="consent" value="true" required>
                <span>${esc(applyCopy.fields.consent)} <a href="/privacy/">Privacy Policy</a></span>
              </label>
            </p>

            ${turnstileWidget()}
            <button class="button button-full" type="submit">${esc(sharedCopy.buttons.send)} ${svgIcons.arrowRight}</button>
          </div>
        </form>
      </div>
    </div>

  </div>
</section>`;
  return {
    title: applyCopy.seoTitle,
    description: applyCopy.seoDescription,
    canonical: urls.for("/apply/"),
    inner,
    jsonLd: [],
    extraScripts: formScripts(),
  };
}

function renderQuote() {
  const serviceOptions = site.services.map((service) => `<option value="${esc(service.slug)}">${esc(service.name)}</option>`).join("");
  const propertyOptions = (quoteCopy.propertyTypes || []).map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join("");

  const checkIcon = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  const benefitsList = (quoteCopy.benefits || []).map(([title, desc]) => `
    <li>
      <span class="apply-benefit-check" aria-hidden="true">${checkIcon}</span>
      <div>
        <strong>${esc(title)}</strong>
        <p>${esc(desc)}</p>
      </div>
    </li>`).join("");

  const inner = `<section class="apply-hero-section">
  <div class="wrap">
    <div class="apply-hero-text">
      <div class="apply-kicker-badge">
        <span class="pulse-dot" aria-hidden="true"></span>
        <span>Technical Services &amp; Installations</span>
      </div>
      <h1>${esc(quoteCopy.h1)}</h1>
      <p class="apply-hero-lead">${esc(quoteCopy.intro)}</p>
    </div>
  </div>
</section>

<section class="section apply-main-section">
  <div class="wrap apply-layout-grid">
    
    <aside class="apply-benefits-col" aria-label="Why choose OCATECH for installations">
      <div class="apply-benefits-card">
        <h2 class="apply-benefits-title">What you get</h2>
        <ul class="apply-benefits-list">
          ${benefitsList}
        </ul>
        <div class="apply-wa-direct">
          <p class="apply-wa-direct-label">Prefer WhatsApp?</p>
          <a class="button button-wa button-full" href="${esc(whatsapp(sharedCopy.whatsappPresets.service.replace("{service}", "a technical service")))}">
            Chat on WhatsApp
          </a>
        </div>
      </div>
    </aside>

    <div class="apply-form-col">
      <div class="apply-card">
        <form id="apply-form" action="/api/apply" method="post" data-success="/success/" data-whatsapp="${esc(whatsapp(sharedCopy.whatsappPresets.service.replace("{service}", "a technical service")))}" data-messages="${esc(json(quoteCopy.messages))}">
          <div id="form-errors" class="form-errors" role="alert" hidden></div>
          <input type="hidden" name="type" value="service">

          <div class="form-grid">
            <div class="form-row-2">
              <p class="form-field">
                <label for="name">${esc(quoteCopy.fields.name)} <span class="req">*</span></label>
                <input id="name" name="name" type="text" autocomplete="name" placeholder="e.g. Obinna Emeka / Swift Logistics" required minlength="2" maxlength="80">
              </p>
              <p class="form-field">
                <label for="phone">${esc(quoteCopy.fields.phone)} <span class="req">*</span></label>
                <input id="phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" placeholder="e.g. 0816 532 1429" required>
              </p>
            </div>

            <p class="form-field">
              <label for="email">${esc(quoteCopy.fields.email)}</label>
              <input id="email" name="email" type="email" autocomplete="email" placeholder="e.g. company@example.com">
            </p>

            <div class="form-row-2">
              <p class="form-field">
                <label for="service">${esc(quoteCopy.fields.service)} <span class="req">*</span></label>
                <select id="service" name="service" required>
                  <option value="" disabled selected>Select a service...</option>
                  ${serviceOptions}
                  <option value="custom-setup">Multiple / Custom Setup</option>
                </select>
              </p>
              <p class="form-field">
                <label for="property_type">${esc(quoteCopy.fields.propertyType)}</label>
                <select id="property_type" name="property_type">
                  <option value="" disabled selected>Select property type</option>
                  ${propertyOptions}
                </select>
              </p>
            </div>

            <p class="form-field">
              <label for="location">${esc(quoteCopy.fields.location)} <span class="req">*</span></label>
              <input id="location" name="location" type="text" placeholder="e.g. 62 New Market Road, Onitsha / Nkpor / Awka" required>
            </p>

            <p class="form-field">
              <label for="message">${esc(quoteCopy.fields.message)}</label>
              <textarea id="message" name="message" rows="4" maxlength="600" placeholder="Tell us more about the project, building size, number of CCTV cameras or inverter load required..."></textarea>
              <span class="counter" id="message-count" aria-live="polite">0/600</span>
            </p>

            <p class="honeypot" aria-hidden="true">
              <label for="website">Website</label>
              <input id="website" name="website" type="text" tabindex="-1" autocomplete="off">
            </p>
            <input type="hidden" name="sourcePage" id="source-page" value="">
            <input type="hidden" name="utm_source" value="">
            <input type="hidden" name="utm_medium" value="">
            <input type="hidden" name="utm_campaign" value="">
            <input type="hidden" name="referrer" value="">
            <input type="hidden" name="policy_version" value="${esc(privacy.effectiveDate || "2026-12-05")}">

            <p class="consent">
              <label>
                <input type="checkbox" name="consent" value="true" required>
                <span>${esc(quoteCopy.fields.consent)} <a href="/privacy/">Privacy Policy</a></span>
              </label>
            </p>

            ${turnstileWidget()}
            <button class="button button-full" type="submit">Send quote request ${svgIcons.arrowRight}</button>
            <p class="form-guarantee-note">We check the job before giving a final price.</p>
          </div>
        </form>
      </div>
    </div>

  </div>
</section>`;
  return {
    title: quoteCopy.seoTitle,
    description: quoteCopy.seoDescription,
    canonical: urls.for("/quote/"),
    inner,
    jsonLd: [],
    extraScripts: formScripts(),
  };
}

function renderCorporateTraining() {
  const pageUrl = urls.for("/corporate-training/");
  const waUrl = whatsapp(sharedCopy.whatsappPresets.team);
  const checkIcon = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

  const trustPills = corporate.trust.map((item) => `<span class="trust-pill"><span aria-hidden="true">${checkIcon}</span> ${esc(item)}</span>`).join("");

  const audienceCards = corporate.audiences.items.map(([tag, title, text]) => `
    <article class="service-card">
      <span class="service-tag">${esc(tag)}</span>
      <h3 class="service-title">${esc(title)}</h3>
      <p class="service-text">${esc(text)}</p>
    </article>`).join("");

  const subjectCards = corporate.subjects.items.map(([title, text]) => `
    <article class="service-card">
      <h3 class="service-title">${esc(title)}</h3>
      <p class="service-text">${esc(text)}</p>
    </article>`).join("");

  const steps = corporate.steps.items.map(([title, text], idx) => `
    <div class="service-process-card">
      <span class="process-num">0${idx + 1}</span>
      <h3>${esc(title)}</h3>
      <p>${esc(text)}</p>
    </div>`).join("");

  const deliveryItems = [corporate.delivery.center, corporate.delivery.online];
  if (site.flags.showCorporateOnsite) deliveryItems.splice(1, 0, corporate.delivery.onsite);
  const deliveryCards = deliveryItems.map(([title, text]) => `
    <article class="service-card">
      <h3 class="service-title">${esc(title)}</h3>
      <p class="service-text">${esc(text)}</p>
    </article>`).join("");

  const faqs = [...corporate.faq, site.flags.showCorporateOnsite ? corporate.faqOnsite : corporate.faqSmall];

  const benefitsList = corporate.form.benefits.map(([title, desc]) => `
    <li>
      <span class="apply-benefit-check" aria-hidden="true">${checkIcon}</span>
      <div>
        <strong>${esc(title)}</strong>
        <p>${esc(desc)}</p>
      </div>
    </li>`).join("");

  const teamSizeOptions = corporate.form.teamSizes.map((value) => `<option value="${esc(value)}">${esc(value)}</option>`).join("");
  const topicOptions = corporate.form.topics.map((value) => `<option value="${esc(value)}">${esc(value)}</option>`).join("");
  const modeOptions = corporate.form.modes.map(([value, label]) => `<option value="${esc(value)}">${esc(label)}</option>`).join("");

  const inner = `${renderBreadcrumbs([["Home", "/"], ["Corporate training", "/corporate-training/"]])}<section class="services-hero">
  <div class="wrap">
    <div class="services-hero-content">
      <div class="services-kicker-badge">
        <span class="pulse-dot" aria-hidden="true"></span>
        <span>${esc(corporate.kicker)}</span>
      </div>
      <h1>${esc(corporate.h1)}</h1>
      <p class="services-lead">${esc(corporate.intro)}</p>
      <div class="hero-actions">
        <a class="button" href="#corporate-form">${esc(corporate.buttons.quote)}</a>
        <a class="button button-wa" href="${esc(waUrl)}">${esc(corporate.buttons.whatsapp)}</a>
      </div>
      <div class="services-trust-strip" aria-label="Key facts">${trustPills}</div>
    </div>
  </div>
</section>

<section class="section" aria-labelledby="corp-audiences-heading">
  <div class="wrap">
    <div class="section-title-wrap">
      <h2 id="corp-audiences-heading">${esc(corporate.audiences.heading)}</h2>
      <p class="section-subtitle">${esc(corporate.audiences.intro)}</p>
    </div>
    <div class="services-grid corp-audiences">${audienceCards}</div>
  </div>
</section>

<section class="section section-alt" aria-labelledby="corp-subjects-heading">
  <div class="wrap">
    <div class="section-title-wrap">
      <h2 id="corp-subjects-heading">${esc(corporate.subjects.heading)}</h2>
      <p class="section-subtitle">${esc(corporate.subjects.intro)}</p>
    </div>
    <div class="services-grid">${subjectCards}</div>
    <p class="corp-note">${esc(corporate.subjects.note)} <a class="text-link" href="/courses/">${esc(corporate.buttons.courses)}</a></p>
  </div>
</section>

<section class="section" aria-labelledby="corp-steps-heading">
  <div class="wrap">
    <div class="section-title-wrap">
      <h2 id="corp-steps-heading">${esc(corporate.steps.heading)}</h2>
    </div>
    <div class="service-process-grid">${steps}</div>
  </div>
</section>

<section class="section section-alt" aria-labelledby="corp-delivery-heading">
  <div class="wrap">
    <div class="section-title-wrap">
      <h2 id="corp-delivery-heading">${esc(corporate.delivery.heading)}</h2>
      <p class="section-subtitle">${esc(corporate.delivery.intro)}</p>
    </div>
    <div class="services-grid">${deliveryCards}</div>
    <div class="corp-pricing">
      <h3>${esc(corporate.pricing.heading)}</h3>
      <p>${esc(corporate.pricing.text)}</p>
    </div>
  </div>
</section>

<section class="section" aria-labelledby="corp-faq-heading">
  <div class="wrap">
    <div class="section-title-wrap">
      <h2 id="corp-faq-heading">${esc(corporate.faqHeading)}</h2>
    </div>
    ${renderFaq(faqs)}
  </div>
</section>

<section class="section apply-main-section" id="corporate-form" aria-labelledby="corp-form-heading">
  <div class="wrap apply-layout-grid">

    <aside class="apply-benefits-col" aria-label="What your organisation gets">
      <div class="apply-benefits-card">
        <h2 class="apply-benefits-title">What you get</h2>
        <ul class="apply-benefits-list">${benefitsList}</ul>
        <div class="apply-wa-direct">
          <p class="apply-wa-direct-label">Prefer WhatsApp?</p>
          <a class="button button-wa button-full" href="${esc(waUrl)}">${esc(corporate.buttons.whatsapp)}</a>
        </div>
      </div>
    </aside>

    <div class="apply-form-col">
      <div class="apply-card">
        <h2 id="corp-form-heading">${esc(corporate.form.heading)}</h2>
        <p class="corp-form-intro">${esc(corporate.form.intro)}</p>
        <form id="apply-form" action="/api/apply" method="post" data-success="/success/" data-whatsapp="${esc(waUrl)}" data-messages="${esc(json(corporate.form.messages))}">
          <div id="form-errors" class="form-errors" role="alert" hidden></div>
          <input type="hidden" name="type" value="team">

          <div class="form-grid">
            <div class="form-row-2">
              <p class="form-field">
                <label for="name">${esc(corporate.form.fields.name)} <span class="req">*</span></label>
                <input id="name" name="name" type="text" autocomplete="name" placeholder="e.g. Obinna Emeka" required minlength="2" maxlength="80">
              </p>
              <p class="form-field">
                <label for="organisation">${esc(corporate.form.fields.organisation)} <span class="req">*</span></label>
                <input id="organisation" name="organisation" type="text" autocomplete="organization" placeholder="e.g. Your company or school" required minlength="2" maxlength="120">
              </p>
            </div>

            <div class="form-row-2">
              <p class="form-field">
                <label for="phone">${esc(corporate.form.fields.phone)} <span class="req">*</span></label>
                <input id="phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" placeholder="e.g. 0816 532 1429" required>
              </p>
              <p class="form-field">
                <label for="email">${esc(corporate.form.fields.email)}</label>
                <input id="email" name="email" type="email" autocomplete="email" placeholder="e.g. name@company.com">
              </p>
            </div>

            <div class="form-row-2">
              <p class="form-field">
                <label for="team_size">${esc(corporate.form.fields.teamSize)} <span class="req">*</span></label>
                <select id="team_size" name="team_size" required>
                  <option value="" disabled selected>Select team size</option>
                  ${teamSizeOptions}
                </select>
              </p>
              <p class="form-field">
                <label for="topic">${esc(corporate.form.fields.topic)} <span class="req">*</span></label>
                <select id="topic" name="topic" required>
                  <option value="" disabled selected>Select a subject</option>
                  ${topicOptions}
                </select>
              </p>
            </div>

            <div class="form-row-2">
              <p class="form-field">
                <label for="mode">Preferred format</label>
                <select id="mode" name="mode">
                  <option value="" selected>No preference</option>
                  ${modeOptions}
                </select>
              </p>
              <p class="form-field">
                <label for="location">${esc(corporate.form.fields.location)}</label>
                <input id="location" name="location" type="text" placeholder="e.g. Onitsha, Nkpor, Awka">
              </p>
            </div>

            <p class="form-field">
              <label for="message">${esc(corporate.form.fields.message)}</label>
              <textarea id="message" name="message" rows="4" maxlength="600" placeholder="Tell us what staff should be able to do after the training."></textarea>
              <span class="counter" id="message-count" aria-live="polite">0/600</span>
            </p>

            <p class="honeypot" aria-hidden="true">
              <label for="website">Website</label>
              <input id="website" name="website" type="text" tabindex="-1" autocomplete="off">
            </p>
            <input type="hidden" name="sourcePage" id="source-page" value="">
            <input type="hidden" name="utm_source" value="">
            <input type="hidden" name="utm_medium" value="">
            <input type="hidden" name="utm_campaign" value="">
            <input type="hidden" name="referrer" value="">
            <input type="hidden" name="policy_version" value="${esc(privacy.effectiveDate || "2026-12-05")}">

            <p class="consent">
              <label>
                <input type="checkbox" name="consent" value="true" required>
                <span>${esc(corporate.form.fields.consent)} <a href="/privacy/">Privacy policy</a></span>
              </label>
            </p>

            ${turnstileWidget()}
            <button class="button button-full" type="submit">${esc(corporate.form.submit)} ${svgIcons.arrowRight}</button>
            <p class="form-guarantee-note">${esc(corporate.form.note)}</p>
          </div>
        </form>
      </div>
    </div>

  </div>
</section>`;

  return {
    title: corporate.seoTitle,
    description: corporate.seoDescription,
    canonical: pageUrl,
    inner,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Service",
        "@id": `${pageUrl}#service`,
        name: "Corporate ICT training",
        serviceType: "Corporate ICT and AI training",
        description: corporate.seoDescription,
        url: pageUrl,
        provider: { "@id": `${urls.home}/#organization` },
        areaServed: site.areasServed,
      },
      faqJsonLd(faqs, pageUrl),
      breadcrumbJsonLd([["Home", urls.home], ["Corporate training", pageUrl]]),
    ],
    extraScripts: formScripts(),
  };
}

function renderContact() {
  const mapQuery = encodeURIComponent(`${site.contact.addressLine}, ${site.contact.city}, ${site.contact.state}, ${site.contact.country}`);
  const mapEmbedUrl = `https://www.google.com/maps?q=${mapQuery}&output=embed`;
  const inner = `<section class="page-head wrap">
  <h1>${esc(contact.h1)}</h1>
  <p class="course-lead-copy">${esc(contact.intro)}</p>
</section>

<section class="section contact-visual-section" aria-label="Our training center">
  <div class="wrap">
    <figure class="contact-hero-media">
      <img src="/assets/img/training-lab-960.webp" srcset="/assets/img/training-lab-480.webp 480w, /assets/img/training-lab-960.webp 960w, /assets/img/training-lab-1600.webp 1600w" sizes="(min-width: 960px) 920px, 100vw" width="960" height="540" loading="lazy" alt="OCATECH Digital Solutions training center in Onitsha">
      <figcaption>Inside our Onitsha training center at ${esc(site.contact.addressLine)}.</figcaption>
    </figure>
  </div>
</section>

<section class="section" aria-labelledby="contact-details-heading">
  <div class="wrap contact-split">
    <div class="contact-info-panel">
      <h2 id="contact-details-heading">Reach us directly</h2>
      <p class="contact-panel-intro">The quickest way to get an answer is on WhatsApp or by calling our desk during opening hours.</p>

      <div class="contact-item-list">
        <div class="contact-item">
          <span class="contact-item-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
          </span>
          <div>
            <h3>Visit the center</h3>
            <p>${esc(site.contact.addressLine)}, ${esc(site.contact.city)}, ${esc(site.contact.state)}</p>
            ${site.contact.landmarkOrDirections ? `<p class="contact-muted">${esc(site.contact.landmarkOrDirections)}</p>` : ""}
            ${site.contact.hours ? `<p class="contact-hours">Open ${esc(site.contact.hours)}.</p>` : ""}
          </div>
        </div>

        <div class="contact-item">
          <span class="contact-item-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
          </span>
          <div>
            <h3>Phone &amp; WhatsApp</h3>
            <ul class="contact-phones">
              ${site.contact.phones.map((phone) => `<li><a href="tel:${esc(phone.e164)}">${esc(phone.display)}</a></li>`).join("")}
            </ul>
            <p class="contact-wa-wrap"><a class="button button-small button-wa" href="${esc(whatsapp(sharedCopy.whatsappPresets.general))}">${esc(sharedCopy.buttons.whatsapp)}</a></p>
          </div>
        </div>

        <div class="contact-item">
          <span class="contact-item-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
          </span>
          <div>
            <h3>Email</h3>
            <p><a href="mailto:${esc(site.contact.email)}">${esc(site.contact.email)}</a></p>
          </div>
        </div>
      </div>
    </div>

    <div class="contact-form-card">
      <h2>Have a question? Let’s talk</h2>
      <p class="contact-panel-intro">Send a quick note and our team will reply on WhatsApp or call you back.</p>
      <form class="contact-quick-form" id="apply-form" action="/api/apply" method="post" data-success="/success/" data-whatsapp="${esc(whatsapp(sharedCopy.whatsappPresets.general))}" data-messages="${esc(json(contact.messages))}">
        <div id="form-errors" class="form-errors" role="alert" hidden></div>
        <input type="hidden" name="type" value="learn">
        <input type="hidden" name="course" value="not-sure-yet">
        <input type="hidden" name="sourcePage" id="source-page" value="/contact/">
        <input type="hidden" name="utm_source" value="">
        <input type="hidden" name="utm_medium" value="">
        <input type="hidden" name="utm_campaign" value="">
        <input type="hidden" name="referrer" value="">
        <input type="hidden" name="policy_version" value="${esc(privacy.effectiveDate || "2026-12-05")}">
        <p class="honeypot" aria-hidden="true"><label>Leave this blank <input type="text" name="website" tabindex="-1" autocomplete="off"></label></p>
        <p><label for="contact-name">Your name *</label><input id="contact-name" type="text" name="name" required minlength="2" maxlength="80" autocomplete="name" placeholder="Enter your full name"></p>
        <div class="contact-form-row">
          <p><label for="contact-phone">Phone / WhatsApp *</label><input id="contact-phone" type="tel" name="phone" required autocomplete="tel" placeholder="e.g. 0816 532 1429"></p>
          <p><label for="contact-email">Email (optional)</label><input id="contact-email" type="email" name="email" autocomplete="email" placeholder="you@example.com"></p>
        </div>
        <p><label for="contact-message">How can we help? *</label><textarea id="contact-message" name="message" required maxlength="600" placeholder="Ask about a course, schedule, fees or installation service..."></textarea></p>
        <p class="consent"><label><input type="checkbox" name="consent" value="true" required><span>I agree that OCATECH can contact me about this enquiry.</span></label></p>
        ${turnstileWidget()}
        <p><button class="button contact-submit-btn" type="submit">Send message</button></p>
      </form>
    </div>
  </div>
</section>

<section class="section section-alt" aria-labelledby="map-heading">
  <div class="wrap">
    <div class="map-header">
      <div>
        <h2 id="map-heading">Find us on the map</h2>
        <p class="contact-muted">${esc(site.contact.addressLine)}, ${esc(site.contact.city)} — ${esc(site.contact.landmarkOrDirections)}</p>
      </div>
      ${site.contact.googleMapsUrl ? `<a class="button button-quiet" href="${esc(site.contact.googleMapsUrl)}">Open in Google Maps ${svgIcons.arrowNe}</a>` : ""}
    </div>
    <div class="map-embed-wrap">
      <iframe
        title="Map showing OCATECH Digital Solutions at 62 New Market Road, Onitsha"
        src="${esc(mapEmbedUrl)}"
        loading="lazy"
        referrerpolicy="no-referrer-when-downgrade"
        allowfullscreen>
      </iframe>
    </div>
  </div>
</section>`;
  return { title: contact.seoTitle, description: contact.seoDescription, canonical: urls.for("/contact/"), inner, jsonLd: [], extraScripts: formScripts() };
}

function renderPrivacy() {
  const inner = `${renderBreadcrumbs([["Home", "/"], ["Privacy policy", "/privacy/"]])}
<section class="page-head wrap">
  <h1>${esc(privacy.h1)}</h1>
  <p class="course-lead-copy">Effective ${esc(privacy.effectiveDate || "2026-12-05")}</p>
</section>
<section class="section"><div class="wrap prose">${privacy.sections.map(([heading, text]) => `<section><h2>${esc(heading)}</h2><p>${esc(text)}</p></section>`).join("")}</div></section>`;
  return {
    title: privacy.seoTitle,
    description: privacy.seoDescription,
    canonical: urls.for("/privacy/"),
    inner,
    jsonLd: [breadcrumbJsonLd([["Home", urls.home], ["Privacy policy", urls.for("/privacy/")]])],
  };
}

function renderRefundPolicy() {
  const inner = `${renderBreadcrumbs([["Home", "/"], ["Refund policy", "/refund-policy/"]])}
<section class="page-head wrap"><h1>${esc(refundPolicy.h1)}</h1></section>
<section class="section"><div class="wrap prose">${refundPolicy.sections.map(([heading, text]) => `<section><h2>${esc(heading)}</h2><p>${esc(text)}</p></section>`).join("")}</div></section>`;
  return {
    title: refundPolicy.seoTitle,
    description: refundPolicy.seoDescription,
    canonical: urls.for("/refund-policy/"),
    inner,
    jsonLd: [breadcrumbJsonLd([["Home", urls.home], ["Refund policy", urls.for("/refund-policy/")]])],
  };
}

function renderTerms() {
  const inner = `${renderBreadcrumbs([["Home", "/"], ["Terms of enrolment", "/terms/"]])}
<section class="page-head wrap"><h1>${esc(terms.h1)}</h1></section>
<section class="section"><div class="wrap prose">${terms.sections.map(([heading, text]) => `<section><h2>${esc(heading)}</h2><p>${esc(text)}</p></section>`).join("")}</div></section>`;
  return {
    title: terms.seoTitle,
    description: terms.seoDescription,
    canonical: urls.for("/terms/"),
    inner,
    jsonLd: [breadcrumbJsonLd([["Home", urls.home], ["Terms of enrolment", urls.for("/terms/")]])],
  };
}

function render404() {
  const inner = `<section class="page-head wrap"><h1>${esc(notFound.h1)}</h1><p>${esc(notFound.text)}</p>
<ul class="plain-list"><li><a href="/courses/">Courses</a></li><li><a href="/services/">Services</a></li><li><a href="/contact/">Contact</a></li><li><a href="${esc(whatsapp(sharedCopy.whatsappPresets.general))}">${esc(sharedCopy.buttons.whatsapp)}</a></li></ul></section>`;
  return { title: "Page not found | OCATECH", description: "The page you wanted could not be found.", canonical: urls.for("/404.html"), inner, jsonLd: [], noindex: true };
}

function renderSuccess() {
  const inner = `<section class="page-head wrap"><h1>${esc(applyCopy.messages.success)}</h1><p>${esc(applyCopy.messages.successText)}</p>
<a class="button button-wa" href="${esc(whatsapp(sharedCopy.whatsappPresets.general))}">${esc(sharedCopy.buttons.continue)}</a>
<p><a class="text-link" href="/">Back to home</a></p></section>`;
  return { title: "Details received | OCATECH", description: "Your details have been received.", canonical: urls.for("/success/"), inner, jsonLd: [], noindex: true };
}

function renderPaymentSuccess() {
  const inner = `<section class="page-head wrap text-center payment-success-hero">
  <div class="payment-success-badge" aria-hidden="true">${svgIcons.checkCircle}</div>
  <span class="eyebrow">Payment Confirmed</span>
  <h1>Welcome to OCATECH Digital Solutions</h1>
  <p class="section-lead">Your payment is confirmed. Your seat is booked.</p>
</section>

<section class="section">
  <div class="wrap receipt-wrap">
    <div class="receipt-card" id="receipt-card">
      <div class="receipt-header">
        <div>
          <h2 class="receipt-title">Official Payment Receipt</h2>
          <p class="receipt-subtitle">OCATECH Digital Solutions · 62 New Market Road, Onitsha</p>
        </div>
        <span class="receipt-status-pill" id="rec-status-pill">Payment Confirmed</span>
      </div>

      <div class="receipt-grid" id="receipt-details">
        <div class="receipt-item">
          <span class="receipt-label">Payment Reference</span>
          <strong class="receipt-val" id="rec-ref">Loading...</strong>
        </div>
        <div class="receipt-item">
          <span class="receipt-label">Student Name</span>
          <strong class="receipt-val" id="rec-name">Loading...</strong>
        </div>
        <div class="receipt-item">
          <span class="receipt-label">Course Enrolled</span>
          <strong class="receipt-val" id="rec-course">Loading...</strong>
        </div>
        <div class="receipt-item">
          <span class="receipt-label">Learning Mode</span>
          <strong class="receipt-val" id="rec-mode">Loading...</strong>
        </div>
        <div class="receipt-item">
          <span class="receipt-label">Payment Plan</span>
          <strong class="receipt-val" id="rec-plan">Loading...</strong>
        </div>
        <div class="receipt-item">
          <span class="receipt-label">Amount Paid</span>
          <strong class="receipt-val receipt-val-highlight" id="rec-amount">Loading...</strong>
        </div>
        <div class="receipt-item">
          <span class="receipt-label">Balance Remaining</span>
          <strong class="receipt-val" id="rec-balance">Loading...</strong>
        </div>
        <div class="receipt-item">
          <span class="receipt-label">Assigned Student ID</span>
          <strong class="receipt-val" id="rec-student-id">Creating…</strong>
        </div>
      </div>

      <div class="receipt-instructions">
        <h3>Next Steps for Your First Class</h3>
        <ul>
          <li id="rec-next-location"><strong>Location:</strong> 62 New Market Road, Onitsha (Beside Glo Office and Mr. Bigg’s at Ogbommanu).</li>
          <li id="rec-next-bring"><strong>What to bring:</strong> Pen and notebook. Desktop computers with uninterrupted power are provided for all classes.</li>
          <li><strong>Class hours:</strong> Monday to Saturday, 8:00 AM – 6:00 PM. Morning and afternoon batches available.</li>
        </ul>
      </div>

      <div class="receipt-actions">
        <a class="button" href="/portal/login/">
          Sign In to Student Portal
        </a>
        <a class="button button-wa" id="wa-confirm-btn" href="https://wa.me/${esc(site.contact.whatsapp.number)}" target="_blank" rel="noopener noreferrer">
          Notify Admissions on WhatsApp <span class="sr-only">(opens in a new tab)</span>
        </a>
        <button class="button button-quiet" type="button" id="print-receipt-btn">
          Print / Save Receipt
        </button>
        <p><a class="text-link" href="/">Return to Homepage</a></p>
      </div>
    </div>
  </div>
</section>`;

  return {
    title: "Payment Confirmed | OCATECH Digital Solutions",
    description: "Official payment receipt and enrolment voucher for OCATECH Digital Solutions.",
    canonical: urls.for("/payment-success/"),
    inner,
    jsonLd: [],
    noindex: true,
    extraScripts: [assets.receipt],
  };
}

function renderPortalLogin() {
  const inner = `${renderBreadcrumbs([["Home", "/"], ["My account", "/portal/login/"]])}
<section class="page-head wrap text-center portal-hero">
  <span class="eyebrow">My account</span>
  <h1>Sign in to your account</h1>
  <p class="section-lead">See your courses, webinars and fee balance in one place.</p>
</section>

<section class="section">
  <div class="wrap portal-wrap">
    <div class="portal-card" id="login-card">
      <div id="login-error-msg" class="alert-box alert-error hidden" role="alert"></div>

      <form id="portal-login-form" class="portal-form">
        <div class="form-group">
          <label for="login-identifier">Email address</label>
          <input type="text" id="login-identifier" name="identifier" placeholder="you@example.com" autocomplete="username" inputmode="email" required>
          <small class="form-help">Use the email address you signed up with, or the one you gave at the centre.</small>
        </div>

        <div class="form-group">
          <label for="login-secret">Password</label>
          <input type="password" id="login-secret" name="secret" autocomplete="current-password" placeholder="Enter your password" required>
          <small class="form-help">Use the password you chose when you created your account.</small>
        </div>

        <button type="submit" id="login-submit-btn" class="button button-full">
          Sign in
        </button>
      </form>

      <div class="portal-card-footer">
        <p>New here? <a href="/portal/register/" class="text-link">Create an account</a>. It is free and takes a minute.</p>
        <p>Forgot your password? <a href="/portal/reset/" class="text-link">Reset it by email</a>.</p>
      </div>
    </div>
  </div>
</section>`;

  return {
    title: "Sign in to your account | OCATECH Digital Solutions",
    description: "Sign in to your OCATECH account to see your courses, live webinars and fee balance, or to download your class materials.",
    canonical: urls.for("/portal/login/"),
    inner,
    jsonLd: [breadcrumbJsonLd([["Home", urls.home], ["My account", urls.for("/portal/login/")]])],
    extraScripts: [assets.portalLogin],
    extraHead: `<link rel="manifest" href="/manifest.json"><meta name="theme-color" content="#012d96">`,
    noindex: true,
  };
}

function renderPortalRegister() {
  const inner = `${renderBreadcrumbs([["Home", "/"], ["My account", "/portal/login/"], ["Create account", "/portal/register/"]])}
<section class="page-head wrap text-center portal-hero">
  <span class="eyebrow">Create account</span>
  <h1>Create your OCATECH account</h1>
  <p class="section-lead">Use one account for live webinars and, when you enrol, for your courses and materials.</p>
</section>

<section class="section">
  <div class="wrap portal-wrap">
    <div class="portal-card" id="register-card">
      <div id="register-error-msg" class="alert-box alert-error hidden" role="alert"></div>

      <form id="portal-register-form" class="portal-form" novalidate>
        <div class="form-group">
          <label for="register-name">Full name</label>
          <input type="text" id="register-name" name="name" placeholder="Your full name" autocomplete="name" maxlength="80" required>
        </div>

        <div class="form-group">
          <label for="register-email">Email address</label>
          <input type="email" id="register-email" name="email" placeholder="you@example.com" autocomplete="email" inputmode="email" required>
          <small class="form-help">We send a 6-digit code to this address. Use an address you can open now.</small>
        </div>

        <div class="form-group">
          <label for="register-phone">Phone number (optional)</label>
          <input type="tel" id="register-phone" name="phone" placeholder="0801 234 5678" autocomplete="tel" inputmode="tel">
          <small class="form-help">You can leave this blank.</small>
        </div>

        <div class="form-group">
          <label for="register-password">Password</label>
          <input type="password" id="register-password" name="password" autocomplete="new-password" minlength="8" placeholder="8+ chars (Aa1!)" required>
          <small class="form-help">At least 8 characters, including uppercase, lowercase, a number, and a symbol (like !@#$).</small>
        </div>

        <div class="form-group">
          <label for="register-confirm">Confirm password</label>
          <input type="password" id="register-confirm" name="confirm" autocomplete="new-password" minlength="8" placeholder="Type it again" required>
        </div>

        <p class="honeypot" aria-hidden="true"><label for="register-website">Website</label><input id="register-website" name="website" type="text" tabindex="-1" autocomplete="off"></p>

        <button type="submit" id="register-submit-btn" class="button button-full">
          Create account
        </button>
      </form>

      <div class="portal-card-footer">
        <p>Already have an account? <a href="/portal/login/" class="text-link">Sign in</a></p>
      </div>
    </div>

    <div class="portal-card hidden" id="verify-card">
      <h2 class="portal-card-heading">Check your email</h2>
      <p class="text-muted">Enter the 6-digit code we sent to <strong id="verify-email-shown"></strong>. The code expires in 15 minutes.</p>
      <div id="verify-msg" class="alert-box hidden" role="status"></div>
      <div id="verify-error-msg" class="alert-box alert-error hidden" role="alert"></div>

      <form id="portal-verify-form" class="portal-form" novalidate>
        <div class="form-group">
          <label for="verify-code">6-digit code</label>
          <input type="text" id="verify-code" name="code" placeholder="123456" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]*" maxlength="6" required>
        </div>

        <button type="submit" id="verify-submit-btn" class="button button-full">
          Confirm email
        </button>
      </form>

      <div class="portal-card-footer">
        <p>No email yet? Check your spam folder. <button type="button" id="resend-code-btn" class="button button-small button-outline">Resend code</button></p>
        <p>Wrong email address? <button type="button" id="change-email-btn" class="text-link">Use a different email</button></p>
        <p>Already have an account? <a href="/portal/login/" class="text-link">Sign in</a></p>
      </div>
    </div>
  </div>
</section>`;

  return {
    title: "Create your account | OCATECH Digital Solutions",
    description: "Create a free OCATECH account with your email address. Use it for live webinars and, when you enrol, for your courses and materials.",
    canonical: urls.for("/portal/register/"),
    inner,
    jsonLd: [breadcrumbJsonLd([["Home", urls.home], ["My account", urls.for("/portal/login/")], ["Create account", urls.for("/portal/register/")]])],
    extraScripts: [assets.portalRegister],
    noindex: true,
  };
}

function renderPortalActivate() {
  const inner = `${renderBreadcrumbs([["Home", "/"], ["Student portal", "/portal/login/"], ["Activate", "/portal/activate/"]])}
<section class="page-head wrap text-center portal-hero">
  <span class="eyebrow">Account setup</span>
  <h1>Activate your account</h1>
  <p class="section-lead">Use the activation code the centre gave you to set your password and open your portal.</p>
</section>

<section class="section">
  <div class="wrap portal-wrap">
    <div class="portal-card">
      <div id="activate-error-msg" class="alert-box alert-error hidden" role="alert"></div>

      <form id="portal-activate-form" class="portal-form">
        <div class="form-group">
          <label for="activate-email">Email address</label>
          <input type="email" id="activate-email" name="email" placeholder="you@example.com" autocomplete="email" required>
          <small class="form-help">The email registered for you at OCATECH.</small>
        </div>

        <div class="form-group">
          <label for="activate-code">Activation code</label>
          <input type="text" id="activate-code" name="code" placeholder="ABCDE-FGHJK" autocomplete="one-time-code" spellcheck="false" autocapitalize="characters" required>
          <small class="form-help">Looks like ABCDE-FGHJK. Ask the desk or message us on WhatsApp if you do not have one.</small>
        </div>

        <div class="form-group">
          <label for="activate-password">New password</label>
          <input type="password" id="activate-password" name="password" autocomplete="new-password" minlength="8" placeholder="8+ chars (Aa1!)" required>
          <small class="form-help">At least 8 characters, including uppercase, lowercase, a number, and a symbol (like !@#$).</small>
        </div>

        <div class="form-group">
          <label for="activate-confirm">Confirm password</label>
          <input type="password" id="activate-confirm" name="confirm" autocomplete="new-password" minlength="8" placeholder="Type it again" required>
        </div>

        <button type="submit" id="activate-submit-btn" class="button button-full">
          Activate and sign in
        </button>
      </form>

      <div class="portal-card-footer">
        <p>Already activated? <a href="/portal/login/" class="text-link">Sign in</a></p>
      </div>
    </div>
  </div>
</section>`;

  return {
    title: "Activate your student account | OCATECH Digital Solutions",
    description: "Activate your OCATECH student portal account with the code from the centre and set your password.",
    canonical: urls.for("/portal/activate/"),
    inner,
    jsonLd: [breadcrumbJsonLd([["Home", urls.home], ["Student portal", urls.for("/portal/login/")], ["Activate", urls.for("/portal/activate/")]])],
    extraScripts: [assets.portalActivate],
    noindex: true,
  };
}

function renderPortalReset() {
  const inner = `${renderBreadcrumbs([["Home", "/"], ["Student portal", "/portal/login/"], ["Reset password", "/portal/reset/"]])}
<section class="page-head wrap text-center portal-hero">
  <span class="eyebrow">Password help</span>
  <h1>Reset your password</h1>
  <p class="section-lead">Request a reset code by email, then use it to choose a new password.</p>
</section>

<section class="section">
  <div class="wrap portal-wrap">
    <div class="portal-card">
      <h2 class="portal-card-heading">1. Get a reset code by email</h2>
      <div id="forgot-msg" class="alert-box hidden" role="alert"></div>
      <form id="portal-forgot-form" class="portal-form">
        <div class="form-group">
          <label for="forgot-email">Email address</label>
          <input type="email" id="forgot-email" name="email" placeholder="you@example.com" autocomplete="email" required>
          <small class="form-help">Enter the email address on your OCATECH account.</small>
        </div>
        <button type="submit" id="forgot-submit-btn" class="button button-full">Send reset email</button>
      </form>
    </div>

    <div class="portal-card">
      <h2 class="portal-card-heading">2. Set your new password</h2>
      <div id="reset-error-msg" class="alert-box alert-error hidden" role="alert"></div>
      <form id="portal-reset-form" class="portal-form">
        <div class="form-group">
          <label for="reset-email">Email address</label>
          <input type="email" id="reset-email" name="email" placeholder="you@example.com" autocomplete="email" required>
        </div>
        <div class="form-group">
          <label for="reset-code">Reset code</label>
          <input type="text" id="reset-code" name="code" placeholder="ABCDE-FGHJK" autocomplete="one-time-code" spellcheck="false" autocapitalize="characters" required>
        </div>
        <div class="form-group">
          <label for="reset-password">New password</label>
          <input type="password" id="reset-password" name="password" autocomplete="new-password" minlength="8" placeholder="8+ chars (Aa1!)" required>
          <small class="form-help">At least 8 characters, including uppercase, lowercase, a number, and a symbol (like !@#$).</small>
        </div>
        <div class="form-group">
          <label for="reset-confirm">Confirm new password</label>
          <input type="password" id="reset-confirm" name="confirm" autocomplete="new-password" minlength="8" placeholder="Type it again" required>
        </div>
        <button type="submit" id="reset-submit-btn" class="button button-full">Update password and sign in</button>
      </form>

      <div class="portal-card-footer">
        <p><a href="/portal/login/" class="text-link">Back to sign in</a></p>
      </div>
    </div>
  </div>
</section>`;

  return {
    title: "Reset Student Password | OCATECH Digital Solutions",
    description: "Request a reset code and choose a new password for your OCATECH Student Portal account.",
    canonical: urls.for("/portal/reset/"),
    inner,
    jsonLd: [breadcrumbJsonLd([["Home", urls.home], ["Student portal", urls.for("/portal/login/")], ["Reset password", urls.for("/portal/reset/")]])],
    extraScripts: [assets.portalReset],
    noindex: true,
  };
}

function renderPortalDashboard() {
  const inner = `<section class="page-head wrap portal-hero">
  <div class="portal-head-row">
    <div>
      <span class="eyebrow">OCATECH account</span>
      <h1 id="student-name">My account</h1>
      <p class="section-lead" id="student-course">Loading your account…</p>
    </div>
    <div class="portal-head-actions">
      <span id="student-id-badge" class="badge-student-id">Loading ID…</span>
      <span id="student-status-badge" class="student-badge badge-active">Active</span>
      <button type="button" id="view-id-card-btn" class="button button-small button-outline">Student ID card</button>
      <button type="button" id="portal-logout-btn" class="button button-small button-quiet">Sign out</button>
    </div>
  </div>
</section>

<section class="section">
  <div class="wrap portal-wrap">
    <div id="portal-loading" class="text-center py-8">
      <p class="text-lead">Loading your dashboard details…</p>
    </div>

    <div id="member-home" class="hidden">
      <div class="portal-section-card hidden" id="member-lms-card">
        <h2 class="portal-card-heading">My courses</h2>
        <p class="text-muted" id="member-lms-next" hidden></p>
        <ul class="lms-course-list" id="member-lms-courses" aria-label="My courses"></ul>
      </div>

      <div class="portal-section-card">
        <h2 class="portal-card-heading">Welcome to your OCATECH account</h2>
        <p class="text-muted">Use this account for live webinars. When you enrol for a course, your courses, materials and fee balance will appear here too.</p>
        <p><a class="button button-small" href="/webinar/">See live webinars</a> <a class="button button-small button-outline" href="/courses/">Browse courses</a></p>
      </div>

      <div class="portal-section-card">
        <h2 class="portal-card-heading">My webinars</h2>
        <p class="text-muted">Webinars booked on your account email.</p>
        <ul id="member-webinars-list" class="materials-grid" aria-label="My webinars"></ul>
      </div>

      <div class="portal-section-card">
        <h2 class="portal-card-heading">Change password</h2>
        <div id="member-password-msg" class="alert-box hidden" role="alert"></div>
        <form id="member-password-form" class="portal-form">
          <div class="form-group">
            <label for="member-password-current">Current password</label>
            <input type="password" id="member-password-current" autocomplete="current-password" required>
          </div>
          <div class="form-group">
            <label for="member-password-new">New password</label>
            <input type="password" id="member-password-new" autocomplete="new-password" minlength="8" required>
            <small class="form-help">At least 8 characters, including uppercase, lowercase, a number, and a symbol (like !@#$).</small>
          </div>
          <div class="form-group">
            <label for="member-password-confirm">Confirm new password</label>
            <input type="password" id="member-password-confirm" autocomplete="new-password" minlength="8" required>
          </div>
          <button type="submit" id="member-password-submit" class="button button-small">Update password</button>
        </form>
      </div>
    </div>

    <div id="portal-dashboard-content" class="hidden">
      <div class="portal-section-card hidden" id="dashboard-lms-card">
        <h2 class="portal-card-heading">My courses</h2>
        <p class="text-muted" id="dashboard-lms-next" hidden></p>
        <ul class="lms-course-list" id="dashboard-lms-courses" aria-label="My courses"></ul>
      </div>

      <div class="portal-banner">
        <div class="portal-banner-icon" aria-hidden="true">${svgIcons.clock}</div>
        <div>
          <strong>Class Schedule &amp; Timetable:</strong>
          <span id="student-batch">Loading schedule…</span>
          <span class="portal-banner-sub">· Center lab open Mon–Sat 8:00 AM – 6:00 PM</span>
        </div>
      </div>

      <div class="portal-section-card">
        <h2 class="portal-card-heading">My webinars</h2>
        <p class="text-muted">Webinars booked on your account email.</p>
        <ul id="account-webinars-list" class="materials-grid" aria-label="My webinars"></ul>
      </div>

      <div class="portal-section-card">
        <div class="portal-card-header-flex">
          <div>
            <h2 class="portal-card-heading">My Courses</h2>
            <p class="text-muted">Every course on your student account, with its own fee balance.</p>
          </div>
        </div>
        <div id="enrolments-list" class="enrolment-grid">
          <p class="text-muted">Loading your courses…</p>
        </div>
      </div>

      <div class="portal-section-card">
        <h2 class="portal-card-heading">Tuition &amp; Fees Breakdown</h2>
        <div class="metrics-grid">
          <div class="metric-card">
            <span class="metric-label">Total Course Fee</span>
            <strong class="metric-val" id="metric-total-fee">₦0</strong>
          </div>
          <div class="metric-card">
            <span class="metric-label">Amount Paid</span>
            <strong class="metric-val metric-val-highlight" id="metric-amount-paid">₦0</strong>
          </div>
          <div class="metric-card">
            <span class="metric-label">Balance Remaining</span>
            <strong class="metric-val" id="metric-balance-due">₦0</strong>
          </div>
          <div class="metric-card metric-interactive" id="metric-attendance-card" role="button" tabindex="0" title="Click to view detailed attendance history">
            <span class="metric-label">Lab Attendance</span>
            <strong class="metric-val" id="metric-attendance">—</strong>
            <small class="text-muted" id="metric-attendance-sub">Roll-call begins Day 1</small>
            <span class="metric-link-text">View History</span>
          </div>
        </div>

        <div id="balance-notice" class="portal-balance-alert hidden">
          <p>You have an outstanding tuition balance. You can clear your balance online right now via Paystack or at the center desk (Cash/POS).</p>
          <div class="portal-balance-actions">
            <button type="button" id="pay-balance-btn" class="button button-pay">Pay Remaining Balance via Paystack</button>
          </div>
        </div>

        <div id="paid-full-badge" class="alert-box alert-success hidden">
          <strong>Paid in full:</strong> Your fees for this course are cleared.
        </div>

        <div class="portal-fee-actions">
          <button type="button" id="view-statement-btn" class="button button-quiet button-small">
            View fee statement
          </button>
        </div>
      </div>

      <!-- Printable Statement of Account Sheet -->
      <div id="statement-modal" class="statement-modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="stmt-title">
        <div class="statement-sheet">
          <div class="statement-sheet-actions no-print">
            <button type="button" id="print-sheet-btn" class="button button-small">Print / Save as PDF</button>
            <button type="button" id="close-sheet-btn" class="button button-quiet button-small">Close</button>
          </div>

          <div class="statement-header">
            <div class="statement-brand-row">
              <div>
                <h2 class="statement-org-name">OCATECH DIGITAL SOLUTIONS</h2>
                <p class="statement-org-sub">ICT Hub &amp; Practical Computer Training Center · Reg. BN 9677251</p>
                <p class="statement-org-contact">62 New Market Road, Onitsha, Anambra State · Phone: 0816 532 1429</p>
              </div>
              <div class="statement-badge-seal" aria-hidden="true">OFFICIAL</div>
            </div>
            <div class="statement-divider"></div>
            <h3 id="stmt-title" class="statement-doc-title">STUDENT FEE STATEMENT &amp; RECEIPT</h3>
          </div>

          <div class="statement-meta-grid">
            <div>
              <span class="stmt-lbl">Student Name:</span>
              <strong id="stmt-name" class="stmt-val">—</strong>
            </div>
            <div>
              <span class="stmt-lbl">Student ID:</span>
              <strong id="stmt-id" class="stmt-val">—</strong>
            </div>
            <div>
              <span class="stmt-lbl">Enrolled Program:</span>
              <strong id="stmt-course" class="stmt-val">—</strong>
            </div>
            <div>
              <span class="stmt-lbl">Class Batch:</span>
              <strong id="stmt-batch" class="stmt-val">—</strong>
            </div>
            <div>
              <span class="stmt-lbl">Phone Number:</span>
              <strong id="stmt-phone" class="stmt-val">—</strong>
            </div>
            <div>
              <span class="stmt-lbl">Enrolment Date:</span>
              <strong id="stmt-date" class="stmt-val">—</strong>
            </div>
          </div>

          <div class="statement-summary-box">
            <div class="stmt-summary-item">
              <span>Total Course Tuition:</span>
              <strong id="stmt-total">₦0</strong>
            </div>
            <div class="stmt-summary-item">
              <span>Total Paid to Date:</span>
              <strong id="stmt-paid">₦0</strong>
            </div>
            <div class="stmt-summary-item stmt-highlight">
              <span>Balance Remaining:</span>
              <strong id="stmt-balance">₦0</strong>
            </div>
            <div class="stmt-summary-item">
              <span>Account Status:</span>
              <strong id="stmt-status-pill" class="stmt-status">—</strong>
            </div>
          </div>

          <div class="statement-table-wrap">
            <h4 class="statement-table-heading">Payment history</h4>
            <table class="statement-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Reference</th>
                  <th scope="col">Channel / Method</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Balance</th>
                </tr>
              </thead>
              <tbody id="stmt-payments-body">
                <tr><td colspan="5" class="text-center py-2">No payment transactions recorded yet.</td></tr>
              </tbody>
            </table>
          </div>

          <div class="statement-footer">
            <div class="statement-stamp-block">
              <div class="statement-stamp">
                <span class="stamp-company">OCATECH DIGITAL SOLUTIONS</span>
                <span class="stamp-verified">OFFICIALLY VERIFIED</span>
                <span class="stamp-loc">ONITSHA CENTER</span>
              </div>
              <p class="statement-disclaimer">Official fee statement. Verifiable online at https://ict.ocatech.workers.dev/verify/.</p>
            </div>
          </div>
        </div>
      </div>

      <div class="portal-section-card hidden" id="live-class-card">
        <div class="portal-card-header-flex">
          <div>
            <h2 class="portal-card-heading">Live classes</h2>
            <p class="text-muted">Join your live class when your instructor shares the link here.</p>
          </div>
        </div>
        <ul id="live-class-list" class="materials-grid" aria-label="Live class links"></ul>
      </div>

      <div class="portal-section-card">
        <div class="portal-card-header-flex">
          <div>
            <h2 class="portal-card-heading">Class materials</h2>
            <p class="text-muted">Download notes, practice files, and guides for your course.</p>
          </div>
        </div>

        <div id="materials-empty" class="materials-empty-box">
          <p>Your instructor will post notes and practice files here as classes go on.</p>
          <p class="text-muted">Computers with all needed programs are always ready for you in the training room.</p>
        </div>

        <ul id="materials-list" class="materials-grid hidden" aria-label="Course materials list"></ul>
      </div>

      <div class="portal-section-card" id="learning-path-card">
        <div class="portal-card-header-flex">
          <div>
            <h2 class="portal-card-heading">Your learning path</h2>
            <p class="text-muted" id="learning-path-hint">Pick a course to see its software and topics. Each course keeps its own progress.</p>
          </div>
          <div class="learning-picker" id="learning-picker-wrap">
            <label for="learning-course-select">Course to view</label>
            <select id="learning-course-select"></select>
          </div>
        </div>
        <p class="learning-path-status" id="learning-path-status" aria-live="polite"></p>
      </div>

      <!-- Essential Course Software & Developer Toolkit -->
      <div class="portal-section-card" id="software-toolkit-section">
        <div class="portal-card-header-flex">
          <div>
            <h2 class="portal-card-heading">Software for class</h2>
            <p class="text-muted">Official download links for programs used in your practical classes.</p>
          </div>
          <span class="badge-count" id="software-count-badge">Official links</span>
        </div>

        <div class="software-grid" id="software-list">
          <!-- Dynamically populated based on enrolled course -->
        </div>

        <div class="software-lab-note">
          <p><strong>Need help installing?</strong> Our training computers already have these tools installed, and your instructor at 62 New Market Road can install them on your laptop for free.</p>
        </div>
      </div>

      <!-- Curriculum Syllabus & Learning Roadmap -->
      <div class="portal-section-card" id="syllabus-section">
        <div class="portal-card-header-flex">
          <div>
            <h2 class="portal-card-heading">Course topics</h2>
            <p class="text-muted">Tick off topics as you cover them in class.</p>
            <p class="portal-small-note" id="syllabus-save-note" role="status">Progress is saved to your student account.</p>
          </div>
          <div class="syllabus-progress-badge" id="syllabus-progress-pill">0 / 0 Completed (0%)</div>
        </div>

        <div class="syllabus-meta-row" id="syllabus-meta-row">
          <div class="syllabus-meta-item">
            <span class="stmt-lbl">COURSE DURATION</span>
            <span class="stmt-val" id="syllabus-duration">—</span>
          </div>
          <div class="syllabus-meta-item">
            <span class="stmt-lbl">SKILL LEVEL</span>
            <span class="stmt-val" id="syllabus-level">—</span>
          </div>
          <div class="syllabus-meta-item">
            <span class="stmt-lbl">PRIMARY TOOLS TAUGHT</span>
            <div id="syllabus-tools-wrap" class="syllabus-tools-pills"></div>
          </div>
        </div>

        <div>
          <h3 class="syllabus-subhead">Topics covered</h3>
          <ul id="syllabus-outcomes-list" class="syllabus-checklist" aria-label="Course learning milestones">
            <li class="syllabus-empty-item">Loading curriculum topics…</li>
          </ul>
        </div>

        <div class="capstone-defense-card" id="capstone-box">
          <div class="capstone-icon" aria-hidden="true">${svgIcons.award}</div>
          <div class="capstone-content">
            <h4 class="capstone-title">Final class project</h4>
            <p id="capstone-project-text" class="capstone-desc">Your practical project for this course appears below.</p>
            <p class="capstone-requirement-note">Complete and present this project to your instructor at 62 New Market Road to earn your certificate.</p>
          </div>
        </div>

        <!-- Capstone Project Defense Submission Box -->
        <div class="portal-submission-wrap" id="project-submission-wrap">
          <div class="portal-card-header-flex">
            <div>
              <h4 class="subhead-title">Submit your project</h4>
              <p class="text-muted">Paste a link to your work (GitHub, Figma, Google Drive, or live website), or upload a file below.</p>
            </div>
            <div id="sub-status-badge" class="sub-status-pill sub-status-unsubmitted">Not Submitted</div>
          </div>

          <div id="sub-feedback-box" class="alert-box alert-success hidden"></div>

          <form id="project-submit-form" class="project-submit-grid">
            <div id="project-submit-msg" class="alert-box hidden" role="alert"></div>
            <div class="form-group" id="sub-course-group">
              <label for="sub-course-select">Course *</label>
              <select id="sub-course-select" required></select>
            </div>
            <div class="form-group">
              <label for="sub-project-title">Project title *</label>
              <input type="text" id="sub-project-title" placeholder="e.g. Shop website or monthly sales sheet" required maxlength="120">
            </div>
            <div class="form-group">
              <div class="upload-mode-tabs" role="tablist" aria-label="Deliverable source">
                <button type="button" class="upload-tab-btn active" id="sub-tab-url" data-tab="url" role="tab" aria-selected="true">Share project link</button>
                <button type="button" class="upload-tab-btn" id="sub-tab-file" data-tab="file" role="tab" aria-selected="false">Upload file</button>
              </div>
            </div>
            <!-- URL mode -->
            <div class="form-group" id="sub-url-mode">
              <label for="sub-project-url">Project link (https://) *</label>
              <input type="url" id="sub-project-url" placeholder="https://github.com/... or https://figma.com/..." maxlength="400">
            </div>
            <!-- File upload mode -->
            <div class="form-group hidden" id="sub-file-mode">
              <label for="sub-file">Upload file (PDF, DOCX, XLSX, PPTX, PNG, JPG — max 4 MB)</label>
              <div class="upload-file-area" id="sub-file-drop">
                <input type="file" id="sub-file" accept=".pdf,.docx,.xlsx,.pptx,.png,.jpg,.jpeg" class="sr-only" aria-label="Choose assignment file to upload">
                <p>Click to choose file or drag and drop here</p>
                <div class="upload-file-name hidden" id="sub-file-name"></div>
                <div class="upload-progress hidden" id="sub-upload-progress"><div class="upload-progress-bar" id="sub-progress-bar"></div></div>
                <div class="upload-status-text hidden" id="sub-upload-status"></div>
              </div>
            </div>
            <div class="form-group form-col-full">
              <label for="sub-project-notes">Notes for your instructor</label>
              <textarea id="sub-project-notes" rows="2" placeholder="Describe what you built and share any login details if needed." maxlength="500"></textarea>
            </div>
            <div class="form-group-btn">
              <button type="submit" id="submit-project-btn" class="button button-small">Submit project</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Virtual Student ID Card Modal -->
      <div id="id-card-modal" class="statement-modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="id-card-title">
        <div class="id-card-modal-sheet">
          <div class="id-card-modal-actions no-print">
            <button type="button" id="print-id-card-btn" class="button button-small">Print / Save ID Card</button>
            <button type="button" id="close-id-card-btn" class="button button-quiet button-small">Close</button>
          </div>

          <div class="student-id-card" id="student-id-card-element">
            <div class="id-card-top-bar">
              <div class="id-brand-wrap">
                <span class="id-brand-logo-text">OCATECH</span>
                <span class="id-brand-sub">DIGITAL SOLUTIONS</span>
              </div>
              <div class="id-badge-pill" id="id-card-title">STUDENT ID</div>
            </div>

            <div class="id-card-body">
              <div class="id-avatar-wrap">
                <div class="id-avatar-circle" id="id-avatar-circle">ST</div>
                <span class="id-verified-chip">STUDENT ID</span>
              </div>

              <div class="id-info-col">
                <h3 class="id-student-name" id="id-card-name">Student Full Name</h3>
                <div class="id-field">
                  <span class="id-lbl">STUDENT ID</span>
                  <span class="id-val text-cyan" id="id-card-number">OCA-2026-000</span>
                </div>
                <div class="id-field">
                  <span class="id-lbl">COURSE</span>
                  <span class="id-val" id="id-card-course">Course Name</span>
                </div>
                <div class="id-field-row">
                  <div class="id-field">
                    <span class="id-lbl">BATCH</span>
                    <span class="id-val" id="id-card-batch">Regular</span>
                  </div>
                  <div class="id-field">
                    <span class="id-lbl">ACADEMIC SESSION</span>
                    <span class="id-val">2026</span>
                  </div>
                </div>
              </div>

              <div class="id-qr-col">
                <div class="id-qr-frame" id="id-qr-container">
                  <!-- SVG QR Code rendered by JS -->
                </div>
                <span class="id-qr-sub" id="id-qr-label">Student QR</span>
              </div>
            </div>

            <div class="id-card-footer">
              <span>62 New Market Road, Onitsha · Tel: 0816 532 1429</span>
              <span class="id-footer-right">ICT Hub &amp; Training Center</span>
            </div>
          </div>

          <div class="id-verify-link-wrap no-print" id="id-card-verify-wrap">
            <span class="text-muted">Verify a certificate code:</span>
            <a id="id-card-verify-link" class="id-verify-anchor" target="_blank" rel="noopener noreferrer" href="/verify/">https://ict.ocatech.workers.dev/verify/</a>
            <p id="id-card-verify-note" class="portal-small-note">Use this page to verify a course certificate code.</p>
          </div>
        </div>
      </div>

      <!-- Attendance History Modal -->
      <div id="attendance-modal" class="statement-modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="att-modal-title">
        <div class="attendance-log-sheet">
          <div class="modal-head-row">
            <h3 id="att-modal-title" class="modal-head-title">Lab Attendance Record</h3>
            <button type="button" id="close-att-modal-btn" class="button button-quiet button-small">Close</button>
          </div>
          <div class="form-group">
            <label for="att-course-select">Course</label>
            <select id="att-course-select"></select>
          </div>
          <div class="statement-summary-box">
            <div class="stmt-summary-item">
              <span>Classes Held:</span>
              <strong id="att-total-classes">0</strong>
            </div>
            <div class="stmt-summary-item">
              <span>Classes Attended:</span>
              <strong id="att-attended-classes">0</strong>
            </div>
            <div class="stmt-summary-item stmt-highlight">
              <span>Attendance Rate:</span>
              <strong id="att-rate-pct">—</strong>
            </div>
          </div>
          <div class="attendance-visualisations">
            <canvas id="attendance-sparkline-canvas" width="120" height="30" aria-label="Attendance trend sparkline" class="attendance-sparkline"></canvas>
            <div class="attendance-progress">
              <div class="progress-bar-wrapper">
                <svg width="100%" height="12" viewBox="0 0 100 12" class="progress-bg">
                  <rect width="100" height="12" rx="6" ry="6" fill="#1e2e4b"/>
                  <rect id="attendance-progress-bar" width="0" height="12" rx="6" ry="6" fill="#00d4aa"/>
                </svg>
              </div>
              <div class="progress-percentage" id="attendance-percentage-display">—%</div>
            </div>
            <div class="attendance-streak" id="attendance-streak-display" hidden>
              <span class="streak-badge" id="attendance-streak-badge">0 day streak</span>
            </div>
          </div>
          <div class="statement-table-wrap">
            <h4 class="statement-table-heading">Roll-Call Log</h4>
            <table class="attendance-log-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody id="att-log-body">
                <tr><td colspan="2" class="text-center py-2">No roll-call sessions recorded yet.</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="portal-section-card" id="cert-status-wrap">
        <div class="cert-card cert-card-pending">
          <div class="cert-icon" aria-hidden="true">${svgIcons.award}</div>
          <div>
            <h3>Certificate progress</h3>
            <p>Finish your class practicals and final project to receive your verifiable OCATECH certificate.</p>
          </div>
        </div>
      </div>

      <div class="portal-section-card">
        <h2 class="portal-card-heading">Security &amp; password</h2>
        <div>
          <form id="change-password-form" class="password-form-grid">
            <div id="password-msg-box" class="alert-box hidden" role="alert"></div>
            <div class="form-group">
              <label for="password-current">Current password</label>
              <input type="password" id="password-current" autocomplete="current-password" placeholder="Your current password" required>
            </div>
            <div class="form-group">
              <label for="password-new">New password</label>
              <input type="password" id="password-new" autocomplete="new-password" minlength="8" placeholder="8+ chars (Aa1!)" required>
            </div>
            <div class="form-group">
              <label for="password-confirm">Confirm new password</label>
              <input type="password" id="password-confirm" autocomplete="new-password" minlength="8" placeholder="Type it again" required>
            </div>
            <div class="form-group-btn">
              <button type="submit" id="password-submit-btn" class="button button-quiet">Update password</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </div>
</section>`;

  return {
    title: "Student Dashboard | OCATECH Digital Solutions",
    description: "Official OCATECH student learning portal: study materials, fees status, and verifiable certifications.",
    canonical: urls.for("/portal/"),
    inner,
    jsonLd: [],
    noindex: true,
    extraScripts: [assets.portalDashboard],
    extraHead: `<link rel="manifest" href="/manifest.json"><meta name="theme-color" content="#012d96">`,
  };
}

function renderStaffAccept() {
  const inner = `${renderBreadcrumbs([["Home", "/"], ["Staff sign in", "/portal/login/"], ["Staff invite", "/staff/accept/"]])}
<section class="page-head wrap portal-hero">
  <div class="portal-head-row">
    <div>
      <span class="eyebrow">Staff invite</span>
      <h1>Set your staff password</h1>
      <p class="section-lead">Choose a password for your OCATECH staff account. Then sign in with your email and password.</p>
    </div>
  </div>
</section>

<section class="section">
  <div class="wrap portal-wrap">
    <div class="portal-card">
      <div id="staff-accept-msg" class="alert-box hidden" role="alert"></div>
      <form id="staff-accept-form" class="portal-form" method="post" action="/api/staff/accept">
        <input type="hidden" id="staff-accept-token" name="token">
        <p id="staff-accept-for" class="text-muted hidden"></p>
        <div class="form-group">
          <label for="staff-accept-password">New password</label>
          <input type="password" id="staff-accept-password" name="password" autocomplete="new-password" minlength="8" required>
          <small class="form-help">At least 8 characters with uppercase, lowercase, a number and a symbol (for example !@#$).</small>
        </div>
        <div class="form-group">
          <label for="staff-accept-confirm">Confirm password</label>
          <input type="password" id="staff-accept-confirm" autocomplete="new-password" minlength="8" required>
        </div>
        <button type="submit" id="staff-accept-submit" class="button button-full">Set password</button>
      </form>
      <div class="portal-card-footer">
        <p>Already set your password? <a href="/portal/login/" class="text-link">Sign in</a></p>
        <p class="text-muted">This link works once and expires after 7 days. Ask the centre owner for a new one if it has expired.</p>
      </div>
    </div>
  </div>
</section>`;

  return {
    title: "Staff invite | OCATECH Digital Solutions",
    description: "Set your password for the OCATECH staff area from your invite link.",
    canonical: urls.for("/staff/accept/"),
    inner,
    jsonLd: [breadcrumbJsonLd([["Home", urls.home], ["Staff sign in", urls.for("/portal/login/")], ["Staff invite", urls.for("/staff/accept/")]])],
    noindex: true,
    extraScripts: [assets.staffAccept],
  };
}

function renderPortalAdmin() {
  const courseOptions = courseData.map((c) => `<option value="${esc(c.slug)}" data-fee="${Number(c.fee) || 0}">${esc(c.title)} (₦${formatNaira(c.fee)})</option>`).join("");

  const inner = `<section class="page-head wrap portal-hero">
  <div class="portal-head-row">
    <div>
      <span class="eyebrow">Staff area</span>
      <h1>Staff dashboard</h1>
      <p class="section-lead">Students, payments, attendance and live classes in one place.</p>
      <noscript><p class="text-muted">Turn on JavaScript to use the staff area. <a href="/portal/login/">Sign in</a></p></noscript>
    </div>
    <div class="portal-head-actions">
      <span id="admin-actor-badge" class="badge-count hidden"></span>
      <button type="button" id="admin-logout-btn" class="button button-small button-quiet hidden">Sign out</button>
    </div>
  </div>
</section>

<section class="section">
  <div class="wrap portal-wrap">
    <div id="admin-dashboard-section" class="hidden">
      <div class="metrics-grid admin-metrics-grid">
        <div class="metric-card">
          <span class="metric-label">Total Tuition Billed</span>
          <strong class="metric-val" id="admin-metric-billed">₦0</strong>
        </div>
        <div class="metric-card">
          <span class="metric-label">Total Collected to Date</span>
          <strong class="metric-val metric-val-highlight" id="admin-metric-collected">₦0</strong>
        </div>
        <div class="metric-card">
          <span class="metric-label">Outstanding Balances</span>
          <strong class="metric-val text-orange" id="admin-metric-outstanding">₦0</strong>
        </div>
        <div class="metric-card">
          <span class="metric-label">Active / Graduated</span>
          <strong class="metric-val" id="admin-metric-counts">0 / 0</strong>
        </div>
      </div>

      <div class="admin-tabs" role="tablist" aria-label="Admin sections">
        <button type="button" class="admin-tab active" id="admin-tab-students" role="tab" aria-selected="true" aria-controls="admin-panel-students" data-admin-tab="students">Students</button>
        <button type="button" class="admin-tab" id="admin-tab-courses" role="tab" aria-selected="false" aria-controls="admin-panel-courses" data-admin-tab="courses">Courses</button>
        <button type="button" class="admin-tab" id="admin-tab-enquiries" role="tab" aria-selected="false" aria-controls="admin-panel-enquiries" data-admin-tab="enquiries">Enquiries <span class="badge-count" id="admin-leads-count">0</span></button>
        <button type="button" class="admin-tab" id="admin-tab-classes" role="tab" aria-selected="false" aria-controls="admin-panel-classes" data-admin-tab="classes">Classes</button>
        <button type="button" class="admin-tab" id="admin-tab-attendance" role="tab" aria-selected="false" aria-controls="admin-panel-attendance" data-admin-tab="attendance">Attendance</button>
        <button type="button" class="admin-tab" id="admin-tab-live" role="tab" aria-selected="false" aria-controls="admin-panel-live" data-admin-tab="live">Live classes</button>
        <button type="button" class="admin-tab" id="admin-tab-projects" role="tab" aria-selected="false" aria-controls="admin-panel-projects" data-admin-tab="projects">Projects</button>
        <button type="button" class="admin-tab hidden" id="admin-tab-ai" role="tab" aria-selected="false" aria-controls="admin-panel-ai" data-admin-tab="ai">AI model</button>
        <button type="button" class="admin-tab hidden" id="admin-tab-staff" role="tab" aria-selected="false" aria-controls="admin-panel-staff" data-admin-tab="staff">Staff</button>
      </div>

      <div id="admin-panel-students" class="admin-tab-panel" role="tabpanel" aria-labelledby="admin-tab-students" data-admin-panel="students">
      <div class="portal-section-card">
        <h2 class="portal-card-heading">Register walk-in student</h2>
        <p class="text-muted">Add a student who paid at the front desk. This creates their Student ID and one-time activation code.</p>
        <div id="walkin-msg" class="alert-box hidden" role="alert"></div>

        <form id="walkin-form" class="admin-form-grid">
          <div class="form-group">
            <label for="walkin-name">Student Full Name *</label>
            <input type="text" id="walkin-name" placeholder="e.g. Emeka Okafor" required>
          </div>
          <div class="form-group">
            <label for="walkin-phone">Phone Number *</label>
            <input type="tel" id="walkin-phone" placeholder="e.g. 08165321429" required>
          </div>
          <div class="form-group">
            <label for="walkin-email">Email address</label>
            <input type="email" id="walkin-email" placeholder="student@example.com" autocomplete="email" required>
            <small class="form-help">This is the student’s sign-in name. Check it carefully.</small>
          </div>
          <div class="form-group">
            <label for="walkin-course">Enrolled Course *</label>
            <select id="walkin-course" required>
              ${courseOptions}
            </select>
          </div>
          <div class="form-group">
            <label for="walkin-batch">Batch Schedule</label>
            <select id="walkin-batch">
              <option value="Morning (9:00 AM – 12:00 PM)">Morning (9:00 AM – 12:00 PM)</option>
              <option value="Afternoon (1:00 PM – 4:00 PM)">Afternoon (1:00 PM – 4:00 PM)</option>
              <option value="Evening (4:00 PM – 6:00 PM)">Evening (4:00 PM – 6:00 PM)</option>
              <option value="Weekend (Saturdays 9:00 AM – 4:00 PM)">Weekend (Saturdays 9:00 AM – 4:00 PM)</option>
            </select>
          </div>
          <div class="form-group">
            <label for="walkin-paid">Amount Paid Today (₦)</label>
            <input type="number" id="walkin-paid" min="0" step="500" placeholder="e.g. 30000">
          </div>
          <div class="form-group">
            <label for="walkin-channel">Payment Method</label>
            <select id="walkin-channel">
              <option value="cash_at_center">Cash at Center Desk</option>
              <option value="pos_at_center">POS Terminal at Center</option>
              <option value="bank_transfer">Bank Transfer</option>
            </select>
          </div>
          <div class="form-group-btn">
            <button type="submit" id="walkin-submit-btn" class="button">Register Walk-In Student</button>
          </div>
        </form>
      </div>

      <div class="portal-section-card">
        <div id="auth-status-banner" class="alert-box hidden" role="status"></div>
        <div class="portal-card-header-flex">
          <div>
            <h2 class="portal-card-heading">Students</h2>
            <p class="text-muted">Find a student to record a payment, send a sign-in or reset code, edit details, or issue a certificate.</p>
          </div>
          <div class="admin-dir-actions">
            <span id="student-count-badge" class="badge-count">0 Students</span>
            <button type="button" id="export-csv-btn" class="button button-small button-outline">Export Roster (CSV)</button>
            <button type="button" id="refresh-students-btn" class="button button-small button-quiet">Refresh</button>
          </div>
        </div>

        <div class="admin-search-bar">
          <input type="search" id="admin-search-input" placeholder="Search by name, phone number, or Student ID…">
        </div>

        <div id="admin-receipt-alert" class="receipt-success-banner hidden">
          <div>
            <h3 class="receipt-success-title">Payment Recorded Successfully</h3>
            <p id="admin-receipt-text">Details…</p>
          </div>
          <div class="receipt-btn-group">
            <button type="button" class="button button-small" id="quick-print-receipt">Print Fee Statement</button>
            <a class="button button-small button-wa" id="quick-wa-receipt" target="_blank" rel="noopener noreferrer">Send WhatsApp Receipt</a>
            <button type="button" class="button button-quiet button-small" id="dismiss-receipt-btn">Dismiss</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">Student</th>
                <th scope="col">Course &amp; Batch</th>
                <th scope="col">Paid / Total</th>
                <th scope="col">Balance</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody id="students-table-body">
              <tr><td colspan="7" class="text-center py-4">Loading student records…</td></tr>
            </tbody>
          </table>
        </div>
      </div>
      </div>

      <div id="admin-panel-enquiries" class="admin-tab-panel hidden" role="tabpanel" aria-labelledby="admin-tab-enquiries" data-admin-panel="enquiries">
        <div class="portal-section-card">
          <div class="portal-card-header-flex">
            <div>
              <h2 class="portal-card-heading">New enquiries and quotes</h2>
              <p class="text-muted">Follow up course applications, service quote requests and corporate training enquiries.</p>
            </div>
            <button type="button" id="refresh-leads-btn" class="button button-small button-quiet">Refresh Enquiries</button>
          </div>
          <div id="leads-msg" class="alert-box hidden" role="alert"></div>
          <div class="instructor-filter-tabs" id="lead-status-tabs" role="group" aria-label="Filter enquiries by status">
            <button type="button" class="filter-tab active" data-lead-status="all" aria-pressed="true">All (<span data-lead-count="all">0</span>)</button>
            <button type="button" class="filter-tab" data-lead-status="new" aria-pressed="false">New (<span data-lead-count="new">0</span>)</button>
            <button type="button" class="filter-tab" data-lead-status="contacted" aria-pressed="false">Contacted (<span data-lead-count="contacted">0</span>)</button>
            <button type="button" class="filter-tab" data-lead-status="enrolled" aria-pressed="false">Enrolled (<span data-lead-count="enrolled">0</span>)</button>
          </div>
          <div class="admin-lead-filters">
            <input type="search" id="lead-search-input" placeholder="Search name, phone, email or course…" aria-label="Search enquiries">
            <select id="lead-type-filter" aria-label="Filter enquiries by type">
              <option value="">All enquiry types</option>
              <option value="learn">Course applications</option>
              <option value="service">Service quotes</option>
              <option value="team">Corporate training</option>
            </select>
          </div>
          <div class="table-responsive">
            <table class="admin-table leads-table">
              <thead>
                <tr>
                  <th scope="col">Received</th>
                  <th scope="col">Person</th>
                  <th scope="col">Request</th>
                  <th scope="col">Details</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody id="leads-table-body">
                <tr><td colspan="6" class="text-center py-4">Loading enquiries…</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div id="admin-panel-classes" class="admin-tab-panel hidden" role="tabpanel" aria-labelledby="admin-tab-classes" data-admin-panel="classes">
      <div class="portal-section-card">
        <h2 class="portal-card-heading">Add class materials</h2>
        <p class="text-muted">Share notes, practice files, live class links, or recorded videos with students.</p>
        <div id="mat-msg" class="alert-box hidden" role="alert"></div>

        <form id="mat-form" class="admin-form-grid">
          <div class="form-group">
            <label for="mat-course">Select course *</label>
            <select id="mat-course" required>
              ${courseOptions}
            </select>
          </div>
          <div class="form-group">
            <label for="mat-week">Week number *</label>
            <input type="number" id="mat-week" min="1" max="52" value="1" required>
          </div>
          <div class="form-group">
            <label for="mat-title">Title *</label>
            <input type="text" id="mat-title" placeholder="e.g. Week 1 live class or notes" required>
          </div>
          <div class="form-group">
            <label for="mat-type">Resource type</label>
            <select id="mat-type">
              <option value="pdf">PDF Document / Slides</option>
              <option value="zip">ZIP Practice Project / Code</option>
              <option value="software">Software Setup Tool</option>
              <option value="link">Reference Guide / Link</option>
              <option value="live">Live class link</option>
              <option value="video">Recorded video</option>
            </select>
          </div>
          <!-- Upload mode toggle -->
          <div class="form-group form-col-full">
            <div class="upload-mode-tabs" role="tablist" aria-label="Resource source">
              <button type="button" class="upload-tab-btn active" id="mat-tab-url" data-tab="url" role="tab" aria-selected="true">Paste External Link</button>
              <button type="button" class="upload-tab-btn" id="mat-tab-file" data-tab="file" role="tab" aria-selected="false">Upload PDF / File</button>
            </div>
          </div>
          <!-- URL mode (default) -->
          <div class="form-group form-col-full" id="mat-url-mode">
            <label for="mat-url">Resource link *</label>
            <input type="url" id="mat-url" placeholder="https://meet.example.com/... or https://drive.google.com/...">
          </div>
          <!-- File upload mode -->
          <div class="form-group form-col-full hidden" id="mat-file-mode">
            <label for="mat-file">Upload File (PDF, ZIP, DOCX, XLSX, PPTX, TXT, CSV, PNG, JPG — max 4 MB)</label>
            <div class="upload-file-area" id="mat-file-drop">
              <input type="file" id="mat-file" accept=".pdf,.zip,.docx,.xlsx,.pptx,.txt,.csv,.png,.jpg,.jpeg" class="sr-only" aria-label="Choose files to upload" multiple>
              <p>Click to choose files or drag and drop here (select multiple)</p>
              <div class="upload-file-name hidden" id="mat-file-name"></div>
              <div class="upload-progress hidden" id="mat-upload-progress"><div class="upload-progress-bar" id="mat-progress-bar"></div></div>
              <div class="upload-status-text hidden" id="mat-upload-status"></div>
            </div>
          </div>
          <div class="form-group form-col-full">
            <label for="mat-desc">Description / Instructions</label>
            <textarea id="mat-desc" rows="2" placeholder="Short note on what students should practice with this file…"></textarea>
          </div>
          <div class="form-group-btn">
            <button type="submit" id="mat-submit-btn" class="button">Save material</button>
          </div>
        </form>
      </div>

      <!-- Class WhatsApp notice -->
      <div class="portal-section-card">
        <h2 class="portal-card-heading">Class WhatsApp notice</h2>
        <p class="text-muted">Prepare a message and copy phone numbers for a class batch.</p>

        <div class="admin-form-grid">
          <div class="form-group">
            <label for="broadcast-batch">Student group</label>
            <select id="broadcast-batch">
              <option value="all">All Enrolled Students</option>
              <option value="Morning (9:00 AM – 12:00 PM)">Morning Batch (9AM–12PM)</option>
              <option value="Afternoon (1:00 PM – 4:00 PM)">Afternoon Batch (1PM–4PM)</option>
              <option value="Evening (4:00 PM – 6:00 PM)">Evening Batch (4PM–6PM)</option>
              <option value="Weekend (Saturdays 9:00 AM – 4:00 PM)">Weekend Batch (Saturdays)</option>
            </select>
          </div>
          <div class="form-group">
            <label for="broadcast-prefix">Announcement Heading</label>
            <input type="text" id="broadcast-prefix" value="Notice from OCATECH Digital Solutions">
          </div>
          <div class="form-group form-col-full">
            <label for="broadcast-body">Announcement Message *</label>
            <textarea id="broadcast-body" rows="3" placeholder="Type announcement message to broadcast to class…"></textarea>
          </div>
          <div class="form-group form-col-full broadcast-actions-row">
            <button type="button" id="copy-broadcast-phones-btn" class="button button-small">Copy Phone Numbers for Broadcast</button>
            <button type="button" id="copy-broadcast-text-btn" class="button button-small button-outline">Copy Formatted Text</button>
            <span id="broadcast-result-badge" class="badge-count hidden">Copied!</span>
          </div>
        </div>
      </div>
      </div>

      <div id="admin-panel-courses" class="admin-tab-panel hidden" role="tabpanel" aria-labelledby="admin-tab-courses" data-admin-panel="courses">
        <div class="portal-section-card">
          <h3 class="portal-card-heading">Create a new course</h3>
          <p class="text-muted">Add a course and set its price. It starts as a draft. Then add modules, lessons and live classes.</p>
          <form id="lms-create-course-form" class="admin-form-grid">
            <div class="form-group">
              <label for="lms-new-course-title">Course title *</label>
              <input type="text" id="lms-new-course-title" maxlength="120" required placeholder="e.g. Certificate in Computer">
            </div>
            <div class="form-group">
              <label for="lms-new-course-fee">Price in naira (₦) *</label>
              <input type="number" id="lms-new-course-fee" min="0" max="100000000" step="500" required placeholder="e.g. 30000">
            </div>
            <div class="form-group">
              <label for="lms-new-course-delivery">Delivery</label>
              <select id="lms-new-course-delivery">
                <option value="hybrid">Hybrid (lessons and live classes)</option>
                <option value="self_paced">Self-paced (lessons only)</option>
                <option value="live">Live classes</option>
              </select>
            </div>
            <div class="form-group form-col-full">
              <label for="lms-new-course-summary">Short summary</label>
              <textarea id="lms-new-course-summary" rows="2" maxlength="600" placeholder="What learners will gain from this course."></textarea>
            </div>
            <div class="form-group-btn">
              <button type="submit" id="lms-create-course-submit" class="button">Create course</button>
            </div>
          </form>
        </div>
        <div class="portal-section-card">
          <h2 class="portal-card-heading">Course builder</h2>
          <p class="text-muted">Pick a course from the catalogue or a course you created, then add modules, lessons and live classes. Nothing shows to learners until you publish it.</p>
          <div id="lms-msg" class="alert-box hidden" role="alert"></div>
          <div class="lms-builder-toolbar">
            <div class="form-group">
              <label for="lms-course-select">Course</label>
              <select id="lms-course-select"><option value="">Loading courses…</option></select>
            </div>
            <div class="lms-subtabs" role="tablist" aria-label="Course tools">
              <button type="button" class="lms-subtab active" id="lms-subtab-builder" data-lms-view="builder" role="tab" aria-selected="true">Builder</button>
              <button type="button" class="lms-subtab" id="lms-subtab-classes" data-lms-view="classes" role="tab" aria-selected="false">Classes and groups</button>
              <button type="button" class="lms-subtab" id="lms-subtab-reports" data-lms-view="reports" role="tab" aria-selected="false">Reports</button>
            </div>
          </div>
          <p id="lms-preview-link-wrap" class="hidden"><a id="lms-preview-link" class="button button-small button-outline" href="#" target="_blank" rel="noopener noreferrer">View as learner</a></p>
        </div>

        <div id="lms-view-builder" data-lms-panel="builder">
          <div id="lms-course-settings" class="portal-section-card hidden">
            <h3 class="portal-card-heading">Course settings</h3>
            <form id="lms-settings-form" class="admin-form-grid">
              <div class="form-group">
                <label for="lms-course-title">Course title</label>
                <input type="text" id="lms-course-title" maxlength="120" placeholder="Course title">
                <small class="form-help">You can change the title of a course you created in the builder. Catalogue titles stay as set in the course data.</small>
              </div>
              <div class="form-group">
                <label for="lms-fee">Price in naira (₦) *</label>
                <input type="number" id="lms-fee" min="0" max="100000000" step="500" required>
                <small class="form-help">This price is shown to learners and used for enrolment fees.</small>
              </div>
              <div class="form-group">
                <label for="lms-delivery">Delivery</label>
                <select id="lms-delivery">
                  <option value="self_paced">Self-paced (lessons only)</option>
                  <option value="live">Live classes</option>
                  <option value="hybrid">Hybrid (lessons and live classes)</option>
                </select>
              </div>
              <div class="form-group">
                <label for="lms-sequential">Lesson order</label>
                <select id="lms-sequential">
                  <option value="0">Open (any lesson in any order)</option>
                  <option value="1">Sequential (finish the earlier lesson first)</option>
                </select>
              </div>
              <div class="form-group form-col-full">
                <label for="lms-certificate-rule">Certificate note for learners (optional)</label>
                <input type="text" id="lms-certificate-rule" maxlength="500" placeholder="e.g. All lessons done and final project approved">
                <small class="form-help">Shown on the course page above the certificate checklist.</small>
              </div>
              <fieldset class="form-group form-col-full lms-rule-fieldset">
                <legend>Certificate rule</legend>
                <p class="form-help">Staff can issue a certificate only when every ticked check passes. Live attendance is never required.</p>
                <label class="lms-check-label" for="lms-require-lessons"><input type="checkbox" id="lms-require-lessons" checked> All lessons done</label>
                <label class="lms-check-label" for="lms-require-project"><input type="checkbox" id="lms-require-project"> Final project approved</label>
                <label class="lms-check-label" for="lms-require-fees"><input type="checkbox" id="lms-require-fees"> Fees paid in full</label>
                <label class="lms-check-label lms-check-disabled" for="lms-require-exam"><input type="checkbox" id="lms-require-exam" disabled> Exam passed (arrives with quizzes in Phase 3.7)</label>
              </fieldset>
              <div class="form-group form-col-full">
                <h4 class="lms-form-subhead">Final project</h4>
              </div>
              <div class="form-group form-col-full">
                <label for="lms-project-title">Project title (optional)</label>
                <input type="text" id="lms-project-title" maxlength="120" placeholder="e.g. Build a customer record sheet">
              </div>
              <div class="form-group form-col-full">
                <label for="lms-project-instructions">Project instructions</label>
                <textarea id="lms-project-instructions" rows="4" maxlength="2000" placeholder="Plain paragraphs and lists, no HTML."></textarea>
              </div>
              <div class="form-group">
                <label for="lms-project-due-date">Due date (optional)</label>
                <input type="date" id="lms-project-due-date">
              </div>
              <div class="form-group">
                <label class="lms-check-label" for="lms-project-published"><input type="checkbox" id="lms-project-published"> Show project to learners</label>
              </div>
              <div class="form-group form-col-full">
                <label for="lms-summary">Course summary</label>
                <textarea id="lms-summary" rows="2" maxlength="600"></textarea>
              </div>
              <div class="form-group form-col-full">
                <label class="lms-check-label" for="lms-published"><input type="checkbox" id="lms-published"> Publish this course for enrolled learners</label>
                <small class="form-help">Publish a module and at least one lesson or live class first.</small>
              </div>
              <div class="form-group-btn">
                <button type="submit" id="lms-settings-submit" class="button">Save course settings</button>
              </div>
            </form>
          </div>

          <div id="lms-modules-wrap" class="hidden">
            <div class="portal-section-card">
              <h3 class="portal-card-heading">Add a module</h3>
              <form id="lms-add-module-form" class="admin-form-grid">
                <div class="form-group">
                  <label for="lms-new-module-title">Module title</label>
                  <input type="text" id="lms-new-module-title" maxlength="160" required placeholder="e.g. Week 1: Computer basics">
                </div>
                <div class="form-group-btn">
                  <button type="submit" class="button button-small">Add module</button>
                </div>
              </form>
            </div>
            <div id="lms-modules"></div>
          </div>
        </div>

        <div id="lms-view-classes" class="hidden" data-lms-panel="classes">
          <div class="portal-section-card">
            <h3 class="portal-card-heading">Class groups</h3>
            <p class="text-muted">A group is one class or cohort. Set a teacher, start date, schedule and capacity, then put learners in it.</p>
            <form id="lms-group-form" class="admin-form-grid">
              <input type="hidden" id="lms-group-id">
              <div class="form-group">
                <label for="lms-group-name">Group name *</label>
                <input type="text" id="lms-group-name" maxlength="120" required placeholder="e.g. Morning batch">
              </div>
              <div class="form-group">
                <label for="lms-group-start">Start date</label>
                <input type="date" id="lms-group-start">
              </div>
              <div class="form-group">
                <label for="lms-group-schedule">Schedule</label>
                <input type="text" id="lms-group-schedule" maxlength="200" placeholder="e.g. Mondays and Wednesdays, 9am">
              </div>
              <div class="form-group">
                <label for="lms-group-instructor">Instructor</label>
                <select id="lms-group-instructor"><option value="">Not assigned</option></select>
              </div>
              <div class="form-group">
                <label for="lms-group-mode">Mode</label>
                <input type="text" id="lms-group-mode" maxlength="60" placeholder="e.g. In person or online">
              </div>
              <div class="form-group">
                <label for="lms-group-capacity">Capacity</label>
                <input type="number" id="lms-group-capacity" min="0" step="1" placeholder="e.g. 20">
              </div>
              <div class="form-group">
                <label for="lms-group-status">Status</label>
                <select id="lms-group-status">
                  <option value="planned">Planned</option>
                  <option value="active" selected>Active</option>
                  <option value="finished">Finished</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div class="form-group-btn">
                <button type="submit" id="lms-group-submit" class="button">Save group</button>
                <button type="button" id="lms-group-cancel" class="button button-quiet button-small hidden">Cancel edit</button>
              </div>
            </form>
          </div>
          <div id="lms-groups-list"></div>
          <div id="lms-assign-card" class="portal-section-card hidden">
            <h3 class="portal-card-heading" id="lms-assign-title">Assign learners</h3>
            <p class="text-muted">Tick the learners in this group. Save puts them in the group and takes unticked learners out of it.</p>
            <div id="lms-assign-learners" class="lms-assign-list"></div>
            <div class="lms-inline-actions">
              <button type="button" id="lms-assign-save" class="button button-small">Save group members</button>
              <button type="button" id="lms-assign-cancel" class="button button-quiet button-small">Close</button>
            </div>
          </div>
          <div class="portal-section-card">
            <h3 class="portal-card-heading">Live classes</h3>
            <p class="text-muted">Live classes are optional. Add one to a module or as an extra class for the whole course or one group. Only one live class can run at a time. Only the owner or an instructor can schedule, start or cancel a class.</p>
            <div id="lms-class-msg" class="alert-box hidden" role="alert"></div>
            <form id="lms-class-form" class="admin-form-grid">
              <input type="hidden" id="lms-class-id">
              <input type="hidden" id="lms-class-source">
              <div class="form-group">
                <label for="lms-class-title">Class title *</label>
                <input type="text" id="lms-class-title" maxlength="120" required placeholder="e.g. Live intro to Windows">
              </div>
              <div class="form-group">
                <label for="lms-class-when">Date and time *</label>
                <input type="datetime-local" id="lms-class-when" required>
              </div>
              <div class="form-group">
                <label for="lms-class-duration">Duration in minutes</label>
                <input type="number" id="lms-class-duration" min="15" max="480" step="5" value="60">
              </div>
              <div class="form-group">
                <label for="lms-class-module">Add to a module (optional)</label>
                <select id="lms-class-module"><option value="">Extra class (not in lesson order)</option></select>
                <small class="form-help">Pick a module to make this a live lesson in the lesson order.</small>
              </div>
              <div class="form-group">
                <label for="lms-class-group">Group (optional, extra classes only)</label>
                <select id="lms-class-group"><option value="">Whole course</option></select>
              </div>
              <div class="form-group">
                <label for="lms-class-published">Visible to learners</label>
                <select id="lms-class-published">
                  <option value="1" selected>Yes</option>
                  <option value="0">No (draft)</option>
                </select>
              </div>
              <div class="form-group-btn">
                <button type="submit" id="lms-class-submit" class="button">Schedule live class</button>
                <button type="button" id="lms-class-cancel" class="button button-quiet button-small hidden">Cancel edit</button>
              </div>
            </form>
            <div id="lms-live-list"></div>
          </div>
          <div class="portal-section-card">
            <h3 class="portal-card-heading">Live class attendance</h3>
            <p class="text-muted">Mark attendance by hand for a live lesson or extra class. Online joins from the live class room are shown beside it.</p>
            <div class="lms-builder-toolbar">
              <div class="form-group">
                <label for="lms-att-select">Live class</label>
                <select id="lms-att-select"><option value="">No live classes yet</option></select>
              </div>
              <div class="form-group-btn">
                <button type="button" id="lms-att-load" class="button button-small button-outline">Load attendance</button>
              </div>
            </div>
            <div id="lms-att-body"></div>
            <div id="lms-att-actions" class="lms-inline-actions hidden">
              <button type="button" id="lms-att-save" class="button button-small">Save attendance</button>
            </div>
          </div>
        </div>

        <div id="lms-view-reports" class="hidden" data-lms-panel="reports">
          <div class="portal-section-card">
            <h3 class="portal-card-heading">Course report</h3>
            <p class="text-muted">Enrolments, fees and the next live class for this course. Quiz and exam pass rates arrive with quizzes in Phase 3.7.</p>
            <div id="lms-report-body"><p class="text-muted">Open a course to see its report.</p></div>
            <div id="lms-report-readiness" class="lms-report-section"></div>
            <div id="lms-report-projects" class="lms-report-section"></div>
            <p><a id="lms-report-export" class="button button-small button-outline hidden" href="/api/staff/lms/export" download>Download CSV</a></p>
          </div>
        </div>
      </div>

      <div id="admin-panel-attendance" class="admin-tab-panel hidden" role="tabpanel" aria-labelledby="admin-tab-attendance" data-admin-panel="attendance">
      <div class="portal-section-card">
        <div class="portal-card-header-flex">
          <div>
            <h2 class="portal-card-heading">Daily attendance</h2>
            <p class="text-muted">Mark who is in class at 62 New Market Road.</p>
          </div>
          <div class="admin-dir-actions">
            <span id="att-summary-pill" class="badge-count">0 Present · 0 Absent</span>
          </div>
        </div>

        <div class="attendance-filter-bar">
          <div class="form-group">
            <label for="att-date-input">Class Date</label>
            <input type="date" id="att-date-input">
          </div>
          <div class="form-group">
            <label for="att-batch-filter">Filter by Batch</label>
            <select id="att-batch-filter">
              <option value="">All Active Batches</option>
              <option value="Morning (9:00 AM – 12:00 PM)">Morning (9:00 AM – 12:00 PM)</option>
              <option value="Afternoon (1:00 PM – 4:00 PM)">Afternoon (1:00 PM – 4:00 PM)</option>
              <option value="Evening (4:00 PM – 6:00 PM)">Evening (4:00 PM – 6:00 PM)</option>
              <option value="Weekend (Saturdays 9:00 AM – 4:00 PM)">Weekend (Saturdays 9:00 AM – 4:00 PM)</option>
            </select>
          </div>
          <div class="form-group-btn">
            <button type="button" id="load-attendance-btn" class="button button-small button-quiet">Reload Register</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">Student Name</th>
                <th scope="col">Course &amp; Batch</th>
                <th scope="col">Status</th>
                <th scope="col">Roll-Call Action</th>
              </tr>
            </thead>
            <tbody id="attendance-table-body">
              <tr><td colspan="5" class="text-center py-4">Click "Reload Register" or select a date to take attendance.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
      </div>

      <div id="admin-panel-projects" class="admin-tab-panel hidden" role="tabpanel" aria-labelledby="admin-tab-projects" data-admin-panel="projects">
      <div class="portal-section-card">
        <div class="portal-card-header-flex">
          <div>
            <h2 class="portal-card-heading">Student projects</h2>
            <p class="text-muted">Check finished projects submitted by students before issuing certificates.</p>
          </div>
          <button type="button" id="refresh-projects-btn" class="button button-small button-quiet">Refresh Submissions</button>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th scope="col">Student</th>
                <th scope="col">Course</th>
                <th scope="col">Project file or link</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody id="projects-table-body">
              <tr><td colspan="5" class="text-center py-4">Loading project submissions…</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      </div>

      <div id="admin-panel-ai" class="admin-tab-panel hidden" role="tabpanel" aria-labelledby="admin-tab-ai" data-admin-panel="ai"><div class="portal-section-card"><h2 class="portal-card-heading">AI model</h2><div id="ai-model-msg" class="alert-box hidden" role="alert"></div><form id="ai-model-form" class="admin-form-grid"><div class="form-group form-col-full"><label for="ai-model-select">Free Groq model</label><select id="ai-model-select" required></select><small class="form-help">Only free Groq chat models are listed. Paid and enterprise models are hidden.</small></div><div class="form-group-btn"><button type="submit" id="ai-model-submit" class="button">Save model</button></div></form></div></div>

      <div id="admin-panel-staff" class="admin-tab-panel hidden" role="tabpanel" aria-labelledby="admin-tab-staff" data-admin-panel="staff">
      <!-- Section 7: Staff Accounts & Audit Log (Owner Only) -->
      <div id="admin-staff-card" class="portal-section-card hidden">
        <h2 class="portal-card-heading">Staff accounts and activity log</h2>
        <p class="text-muted">Invite staff by email. They set their own password from the link. Choose Desk, Instructor or Owner. Every action is recorded under their name.</p>
        <div id="staff-msg" class="alert-box hidden" role="alert"></div>
        <div id="staff-invite-link-box" class="alert-box hidden" role="status"></div>

        <form id="staff-create-form" class="admin-form-grid">
          <div class="form-group">
            <label for="staff-name">Staff Full Name *</label>
            <input type="text" id="staff-name" placeholder="e.g. Adaobi Nwosu" required>
          </div>
          <div class="form-group">
            <label for="staff-email">Staff Email *</label>
            <input type="email" id="staff-email" placeholder="ada@ocatech.com.ng" autocomplete="email" required>
          </div>
          <div class="form-group">
            <label for="staff-role">Role</label>
            <select id="staff-role">
              <option value="desk">Desk (Students, payments, attendance, materials)</option>
              <option value="instructor">Instructor (Attendance, projects, live classes)</option>
              <option value="owner">Owner (Full access: refunds, waivers, staff)</option>
            </select>
          </div>
          <div class="form-group-btn">
            <button type="submit" id="staff-create-btn" class="button">Send invite email</button>
          </div>
        </form>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th scope="col">Staff Member</th>
                <th scope="col">Role</th>
                <th scope="col">Status</th>
                <th scope="col">Last Sign-In</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody id="staff-table-body">
              <tr><td colspan="5" class="text-center py-4">Loading staff accounts…</td></tr>
            </tbody>
          </table>
        </div>

        <div class="portal-card-header-flex">
          <h3 class="modal-head-title">Recent staff activity</h3>
          <button type="button" id="refresh-audit-btn" class="button button-small button-quiet">Refresh Log</button>
        </div>
        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Actor</th>
                <th scope="col">Action</th>
                <th scope="col">Target</th>
              </tr>
            </thead>
            <tbody id="audit-table-body">
              <tr><td colspan="4" class="text-center py-4">Loading recent activity…</td></tr>
            </tbody>
          </table>
        </div>
      </div>
      </div>

      <div id="admin-panel-live" class="admin-tab-panel hidden" role="tabpanel" aria-labelledby="admin-tab-live" data-admin-panel="live">
        ${renderLiveClassPanel()}
      </div>

      <div id="statement-modal" class="statement-modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="stmt-title">
        <div class="statement-sheet">
          <div class="statement-sheet-actions no-print">
            <button type="button" id="print-sheet-btn" class="button button-small">Print / Save as PDF</button>
            <button type="button" id="close-sheet-btn" class="button button-quiet button-small">Close</button>
          </div>

          <div class="statement-header">
            <div class="statement-brand-row">
              <div>
                <h2 class="statement-org-name">OCATECH DIGITAL SOLUTIONS</h2>
                <p class="statement-org-sub">ICT Hub &amp; Practical Computer Training Center · Reg. BN 9677251</p>
                <p class="statement-org-contact">62 New Market Road, Onitsha, Anambra State · Phone: 0816 532 1429</p>
              </div>
              <div class="statement-badge-seal" aria-hidden="true">OFFICIAL</div>
            </div>
            <div class="statement-divider"></div>
            <h3 id="stmt-title" class="statement-doc-title">STUDENT FEE STATEMENT &amp; RECEIPT</h3>
          </div>

          <div class="statement-meta-grid">
            <div>
              <span class="stmt-lbl">Student Name:</span>
              <strong id="stmt-name" class="stmt-val">—</strong>
            </div>
            <div>
              <span class="stmt-lbl">Student ID:</span>
              <strong id="stmt-id" class="stmt-val">—</strong>
            </div>
            <div>
              <span class="stmt-lbl">Enrolled Program:</span>
              <strong id="stmt-course" class="stmt-val">—</strong>
            </div>
            <div>
              <span class="stmt-lbl">Class Batch:</span>
              <strong id="stmt-batch" class="stmt-val">—</strong>
            </div>
            <div>
              <span class="stmt-lbl">Phone Number:</span>
              <strong id="stmt-phone" class="stmt-val">—</strong>
            </div>
            <div>
              <span class="stmt-lbl">Enrolment Date:</span>
              <strong id="stmt-date" class="stmt-val">—</strong>
            </div>
          </div>

          <div class="statement-summary-box">
            <div class="stmt-summary-item">
              <span>Total Course Tuition:</span>
              <strong id="stmt-total">₦0</strong>
            </div>
            <div class="stmt-summary-item">
              <span>Total Paid to Date:</span>
              <strong id="stmt-paid">₦0</strong>
            </div>
            <div class="stmt-summary-item stmt-highlight">
              <span>Balance Remaining:</span>
              <strong id="stmt-balance">₦0</strong>
            </div>
            <div class="stmt-summary-item">
              <span>Account Status:</span>
              <strong id="stmt-status-pill" class="stmt-status">—</strong>
            </div>
          </div>

          <div class="statement-table-wrap">
            <h4 class="statement-table-heading">Payment history</h4>
            <table class="statement-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Reference</th>
                  <th scope="col">Channel / Method</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Balance</th>
                </tr>
              </thead>
              <tbody id="stmt-payments-body">
                <tr><td colspan="5" class="text-center py-2">No payment transactions recorded yet.</td></tr>
              </tbody>
            </table>
          </div>

          <div class="statement-footer">
            <div class="statement-stamp-block">
              <div class="statement-stamp">
                <span class="stamp-company">OCATECH DIGITAL SOLUTIONS</span>
                <span class="stamp-verified">OFFICIALLY VERIFIED</span>
                <span class="stamp-loc">ONITSHA CENTER</span>
              </div>
              <p class="statement-disclaimer">Official fee statement. Verifiable online at https://ict.ocatech.workers.dev/verify/.</p>
            </div>
          </div>
        </div>
      </div>

      <div id="edit-student-modal" class="statement-modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="edit-student-title">
        <div class="admin-edit-modal-sheet">
          <div class="modal-head-row">
            <h3 id="edit-student-title" class="modal-head-title">Edit Student Record</h3>
            <button type="button" id="close-edit-modal-btn" class="button button-quiet button-small">Close</button>
          </div>
          <div id="edit-student-msg" class="alert-box hidden" role="alert"></div>
          <form id="edit-student-form" class="admin-form-grid">
            <input type="hidden" id="edit-student-id">
            <div class="form-group form-col-full">
              <label for="edit-student-name">Full Name *</label>
              <input type="text" id="edit-student-name" required>
            </div>
            <div class="form-group">
              <label for="edit-student-phone">Phone Number *</label>
              <input type="tel" id="edit-student-phone" required>
            </div>
            <div class="form-group">
              <label for="edit-student-email">Email address</label>
              <input type="email" id="edit-student-email" autocomplete="email" required>
              <small class="form-help">Changing this signs the student out and needs a new activation code.</small>
            </div>
            <div class="form-group form-col-full">
              <p class="form-help"><strong>Course, batch and fee are managed separately.</strong> Use the <strong>Courses</strong> button on the student row to add a course, change its batch or edit its agreed fee. This form only changes the student’s contact details.</p>
            </div>
            <div class="form-group form-col-full modal-action-row">
              <button type="submit" id="save-edit-btn" class="button button-small">Save Changes</button>
              <button type="button" id="cancel-edit-btn" class="button button-quiet button-small">Cancel</button>
            </div>
          </form>
          <div id="admin-ndpa-box" class="admin-ndpa-box">
            <p class="form-help"><strong>Data Rights (NDPA):</strong> Export all stored records for this student, or permanently erase personal details while keeping legally required fee ledger entries.</p>
            <div class="modal-action-row">
              <button type="button" id="export-student-json-btn" class="button button-outline button-small">Export Student JSON</button>
              <button type="button" id="erase-student-btn" class="button button-quiet button-small">Erase personal data (owner only)</button>
            </div>
          </div>
        </div>
      </div>

      <div id="courses-modal" class="statement-modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="courses-modal-title">
        <div class="admin-edit-modal-sheet courses-modal-sheet">
          <div class="modal-head-row">
            <div>
              <h3 id="courses-modal-title" class="modal-head-title">Manage Courses</h3>
              <p id="courses-modal-sub" class="text-muted">Each course has its own fee, batch and balance.</p>
            </div>
            <button type="button" id="close-courses-modal-btn" class="button button-quiet button-small">Close</button>
          </div>

          <div id="courses-modal-msg" class="alert-box hidden" role="alert"></div>
          <div id="courses-modal-list" class="courses-modal-list">
            <p class="text-muted">Loading courses…</p>
          </div>

          <form id="course-form" class="admin-form-grid">
            <input type="hidden" id="course-form-enrolment-id">
            <div class="form-group">
              <label for="course-form-slug">Course *</label>
              <select id="course-form-slug" required>
                ${courseOptions}
              </select>
            </div>
            <div class="form-group">
              <label for="course-form-fee">Agreed Total Tuition (₦) *</label>
              <input type="number" id="course-form-fee" min="0" step="500" required>
            </div>
            <div class="form-group">
              <label for="course-form-batch">Class Batch</label>
              <select id="course-form-batch">
                <option value="">Assign later</option>
                <option value="Morning (9:00 AM – 12:00 PM)">Morning (9:00 AM – 12:00 PM)</option>
                <option value="Afternoon (1:00 PM – 4:00 PM)">Afternoon (1:00 PM – 4:00 PM)</option>
                <option value="Evening (4:00 PM – 6:00 PM)">Evening (4:00 PM – 6:00 PM)</option>
                <option value="Weekend (Saturdays 9:00 AM – 4:00 PM)">Weekend (Saturdays 9:00 AM – 4:00 PM)</option>
              </select>
            </div>
            <div class="form-group hidden" id="course-form-status-group">
              <label for="course-form-status">Status</label>
              <select id="course-form-status">
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="withdrawn">Withdrawn</option>
                <option value="transferred">Transferred</option>
              </select>
            </div>
            <div class="form-group-btn">
              <button type="submit" id="course-form-submit" class="button">Add course</button>
              <button type="button" id="course-form-cancel" class="button button-quiet hidden">Cancel edit</button>
            </div>
          </form>
        </div>
      </div>

      <div id="deskpay-modal" class="statement-modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="deskpay-title">
        <div class="admin-edit-modal-sheet">
          <div class="modal-head-row">
            <div>
              <h3 id="deskpay-title" class="modal-head-title">Record desk payment</h3>
              <p id="deskpay-student" class="text-muted"></p>
            </div>
            <button type="button" id="close-deskpay-btn" class="button button-quiet button-small">Close</button>
          </div>

          <div id="deskpay-msg" class="alert-box hidden" role="alert"></div>

          <form id="deskpay-form" class="admin-form-grid">
            <input type="hidden" id="deskpay-student-id">
            <div class="form-group form-col-full">
              <label for="deskpay-course">Course *</label>
              <select id="deskpay-course" required></select>
              <small class="form-help" id="deskpay-balance-hint"></small>
            </div>
            <div class="form-group">
              <label for="deskpay-amount">Amount paid (₦) *</label>
              <input type="number" id="deskpay-amount" min="1" step="1" inputmode="numeric" required>
            </div>
            <div class="form-group">
              <label for="deskpay-channel">Payment method *</label>
              <select id="deskpay-channel" required>
                <option value="cash_at_center">Cash at center desk</option>
                <option value="pos_at_center">POS at center</option>
                <option value="bank_transfer">Bank transfer</option>
              </select>
            </div>
            <div class="form-group form-col-full modal-action-row">
              <button type="submit" id="deskpay-submit" class="button button-small">Record payment</button>
              <button type="button" id="deskpay-cancel" class="button button-quiet button-small">Cancel</button>
            </div>
          </form>
        </div>
      </div>

      <div id="adjustment-modal" class="statement-modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="adjustment-title">
        <div class="admin-edit-modal-sheet">
          <div class="modal-head-row">
            <div>
              <h3 id="adjustment-title" class="modal-head-title">Record refund</h3>
              <p id="adjustment-course" class="text-muted"></p>
            </div>
            <button type="button" id="close-adjustment-btn" class="button button-quiet button-small">Close</button>
          </div>

          <div id="adjustment-msg" class="alert-box hidden" role="alert"></div>

          <form id="adjustment-form" class="admin-form-grid">
            <input type="hidden" id="adjustment-kind">
            <input type="hidden" id="adjustment-enrolment-id">
            <div class="form-group form-col-full">
              <label for="adjustment-amount">Amount (₦) *</label>
              <input type="number" id="adjustment-amount" min="1" step="1" required>
              <small class="form-help" id="adjustment-hint"></small>
            </div>
            <div class="form-group form-col-full">
              <label for="adjustment-reason">Reason *</label>
              <input type="text" id="adjustment-reason" maxlength="200" placeholder="e.g. Student withdrew before class" required>
            </div>
            <div class="form-group form-col-full modal-action-row">
              <button type="submit" id="adjustment-submit" class="button button-small">Record refund</button>
              <button type="button" id="adjustment-cancel" class="button button-quiet button-small">Cancel</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </div>
</section>`;

  return {
    title: "Staff dashboard | OCATECH Digital Solutions",
    description: "Staff area for student records, payments, attendance and live classes at OCATECH.",
    canonical: urls.for("/staff/"),
    inner,
    jsonLd: [],
    noindex: true,
    extraScripts: [assets.portalAdmin, assets.instructorDashboard, assets.staffLms],
    extraHead: `<link rel="manifest" href="/manifest.json"><meta name="theme-color" content="#012d96">`,
  };
}

const headerRules = [];

// ── Fees page ─────────────────────────────────────────────────────────────────
function renderFees() {
  const formatNaira = (num) => Number(num || 0).toLocaleString("en-NG");
  const trackOrder = ["foundation", "web", "design-media", "business", "data-ai", "security-networking"];
  const byTrack = new Map(trackOrder.map((id) => [id, []]));
  for (const course of courseData) {
    if (!byTrack.has(course.track)) byTrack.set(course.track, []);
    byTrack.get(course.track).push(course);
  }
  const sections = [...byTrack.entries()].filter(([, courses]) => courses.length).map(([trackId, courses]) => {
    const rows = courses.map((course) => {
      const priceCell = `<span class="fees-price">₦${formatNaira(course.fee)}</span>`;
      return `<tr><td><a href="/courses/${esc(course.slug)}/">${esc(course.title)}</a></td><td>${esc(course.level)}</td><td>${priceCell}</td><td><a class="button button-small" href="/apply/?course=${esc(course.slug)}">Apply</a></td></tr>`;
    }).join("");
    return `<section class="fees-track-section" aria-labelledby="fees-track-${esc(trackId)}"><h2 id="fees-track-${esc(trackId)}">${esc(trackName(trackId))}</h2><table class="fees-table"><thead><tr><th>Course</th><th>Level</th><th>Fee</th><th></th></tr></thead><tbody>${rows}</tbody></table></section>`;
  }).join("");

  const inner = `${renderBreadcrumbs([["Home", "/"], ["Course fees", "/fees/"]])}
<section class="page-head wrap">
  <h1>Course fees</h1>
  <p class="course-lead-copy">Clear prices for every course. Installments are available.</p>
</section>

<section class="section">
  <div class="wrap fees-wrap">
    ${sections}
    <div class="fees-installments">
      <h2>Installment plans</h2>
      <p>You can pay in full, split your tuition into two 50/50 payments, or reserve a seat with a ₦10,000 deposit. Payment details are shown clearly during application or at our center desk.</p>
      <p class="fees-warn">We never ask you to pay into an account sent by anyone else. If you receive such a message, please contact us immediately on WhatsApp.</p>
      <p>Payment is accepted by ${esc(formatPaymentMethods(site.offer.paymentMethods))}. Read our <a class="text-link" href="/refund-policy/">refund policy</a> and <a class="text-link" href="/terms/">terms of enrolment</a>.</p>
      <div class="fees-actions-row">
        <a class="button" href="/apply/">Apply for a course ${svgIcons.arrowRight}</a>
        <a class="button button-outline" href="/prospectus/">Download / Print Prospectus (A4 PDF)</a>
      </div>
    </div>
  </div>
</section>`;
  return {
    title: "Course fees | OCATECH Digital Solutions",
    description: "See all 17 course fees at OCATECH Digital Solutions, Onitsha. Installment options available. Apply online or visit us at 62 New Market Road.",
    canonical: urls.for("/fees/"),
    inner,
    jsonLd: [breadcrumbJsonLd([["Home", urls.home], ["Course fees", urls.for("/fees/")]])],
  };
}

// ── Official Course Prospectus & Admission Handbill (Printable A4) ────────────
function renderProspectus() {
  const waUrl = `https://wa.me/${site.contact.whatsapp.number}?text=${encodeURIComponent("Hello OCATECH Admissions Desk, I would like to inquire about course enrollment.")}`;
  const applyUrl = urls.for("/apply/");
  const waQrSvg = generateSvgQr(waUrl, 84, "#012d96");
  const webQrSvg = generateSvgQr(applyUrl, 84, "#012d96");

  const page1Tracks = ["foundation", "web", "design-media"];
  const page2Tracks = ["data-ai", "security-networking", "business"];

  function renderTrackCard(trackId) {
    const t = trackById.get(trackId);
    const courses = courseData.filter((c) => c.track === trackId);
    if (!courses.length) return "";

    const rows = courses.map((c) => `
      <tr>
        <td>
          <div class="prospectus-course-name">${esc(c.title)}</div>
          <span class="prospectus-course-tools">${esc(c.tools?.slice(0, 3).join(", ") || c.level)}</span>
        </td>
        <td class="text-center">${esc(c.duration || "6 weeks")}</td>
        <td class="text-right prospectus-course-fee">₦${formatNaira(c.fee)}</td>
      </tr>
    `).join("");

    return `
      <div class="prospectus-track-block">
        <div class="prospectus-track-header">
          <h3 class="prospectus-track-name">${esc(t?.name || trackId)}</h3>
          <span class="prospectus-track-badge">${courses.length} Programs</span>
        </div>
        <table class="prospectus-course-table">
          <thead>
            <tr>
              <th scope="col">Course Program</th>
              <th scope="col" class="text-center">Duration</th>
              <th scope="col" class="text-right">Tuition</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    `;
  }

  const p1TrackCards = page1Tracks.map(renderTrackCard).join("");
  const p2TrackCards = page2Tracks.map(renderTrackCard).join("");

  const inner = `
<div class="prospectus-wrap">
  <div class="prospectus-toolbar no-print">
    <div class="prospectus-toolbar-info">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/></svg>
      <span><strong>Print-Ready Prospectus:</strong> Formatted for standard A4 paper or PDF export.</span>
    </div>
    <div class="prospectus-toolbar-actions">
      <button type="button" id="print-prospectus-btn" class="button button-pay">Print / Save as PDF</button>
      <a href="/courses/" class="button button-outline">See all courses</a>
    </div>
  </div>

  <article class="prospectus-sheet" id="prospectus-document">
    <!-- PAGE 1 HEADER -->
    <header class="prospectus-brand-row">
      <div>
        <h1 class="prospectus-org-title">OCATECH DIGITAL SOLUTIONS</h1>
        <p class="prospectus-org-tagline">${esc(site.brand.tagline)}</p>
        <p class="prospectus-org-sub">Practical ICT Training Center · Business Reg. BN 9677251</p>
        <p class="prospectus-org-sub"><strong>Address:</strong> ${esc(site.contact.addressLine)}, ${esc(site.contact.city)}, ${esc(site.contact.state)}</p>
      </div>
      <div class="prospectus-head-badge">
        <span class="prospectus-badge-pill">Course list &amp; fees</span>
        <div class="prospectus-head-session">62 New Market Road, Onitsha</div>
        <div class="prospectus-head-session">Phone: 0816 532 1429</div>
      </div>
    </header>

    <!-- KEY TRAINING HIGHLIGHTS -->
    <div class="prospectus-highlights-grid">
      <div class="prospectus-highlight-box">
        <h4 class="prospectus-hl-title">One computer per student</h4>
        <p class="prospectus-hl-desc">Every student uses a desktop computer during practical classes.</p>
      </div>
      <div class="prospectus-highlight-box">
        <h4 class="prospectus-hl-title">Steady power</h4>
        <p class="prospectus-hl-desc">Solar inverters and backup power keep classes running.</p>
      </div>
      <div class="prospectus-highlight-box">
        <h4 class="prospectus-hl-title">Verifiable certificate</h4>
        <p class="prospectus-hl-desc">Given after you finish your course project, with online certificate check.</p>
      </div>
      <div class="prospectus-highlight-box">
        <h4 class="prospectus-hl-title">Flexible class times</h4>
        <p class="prospectus-hl-desc">Morning (9AM), Afternoon (1PM), Evening (4PM), and Saturday classes, in person or live online for selected courses.</p>
      </div>
    </div>

    <!-- PAGE 1 TRACKS -->
    <div class="prospectus-tracks-grid">
      ${p1TrackCards}
    </div>

    <!-- PAGE BREAK -->
    <div class="prospectus-page-break"></div>

    <!-- PAGE 2 TRACKS -->
    <div class="prospectus-tracks-grid">
      ${p2TrackCards}
    </div>

    <!-- ADMISSION TERMS & PAYMENT INFO -->
    <div class="prospectus-info-grid">
      <div class="prospectus-info-card">
        <h4 class="prospectus-info-title">Admissions &amp; classes</h4>
        <ul class="prospectus-info-list">
          <li><strong>Start any time:</strong> No waiting for a new semester — begin when you register.</li>
          <li><strong>Beginners welcome:</strong> Starter courses assume zero experience, with an instructor guiding you.</li>
          <li><strong>Free software setup:</strong> Instructors can install required course programs on your laptop for free.</li>
          <li><strong>Student portal:</strong> Download class notes, view your student ID, and check fees online.</li>
        </ul>
      </div>

      <div class="prospectus-info-card">
        <h4 class="prospectus-info-title">Fees &amp; installments</h4>
        <ul class="prospectus-info-list">
          <li><strong>Clear fees:</strong> Course fees are listed above before you pay.</li>
          <li><strong>Installments:</strong> Start with a deposit and pay the rest during the course.</li>
          <li><strong>How to pay:</strong> Cash at the desk, POS, Paystack, or bank transfer.</li>
          <li><strong>Receipts:</strong> Every payment is recorded with a receipt you can view online.</li>
        </ul>
      </div>
    </div>

    <!-- SCANNABLE QR CODES -->
    <div class="prospectus-qr-section">
      <div class="prospectus-qr-box">
        <div class="prospectus-qr-img">${waQrSvg}</div>
        <div class="prospectus-qr-text">
          <h4>Scan for WhatsApp</h4>
          <p>Ask about classes and fees.<br>WhatsApp: <strong>0816 532 1429</strong></p>
        </div>
      </div>
      <div class="prospectus-qr-box">
        <div class="prospectus-qr-img">${webQrSvg}</div>
        <div class="prospectus-qr-text">
          <h4>Scan to apply</h4>
          <p>See all courses and apply online.<br>Website: <strong>${esc(urls.home.replace(/^https?:\/\//, ""))}</strong></p>
        </div>
      </div>
    </div>

    <!-- PROSPECTUS FOOTER -->
    <footer class="prospectus-bottom-bar">
      <div>
        <span class="prospectus-address-text">OCATECH DIGITAL SOLUTIONS</span> · 62 New Market Road, Onitsha, Anambra State
      </div>
      <div>
        Mon–Sat: 8:00 AM – 6:00 PM · Verified at ${esc(urls.for("/verify/"))}
      </div>
    </footer>
  </article>
</div>`;

  return {
    title: "Course Prospectus & Admission Guide | OCATECH",
    description: "Download and print the complete OCATECH Digital Solutions course catalog, practical curriculum, tuition fees, and admission guidelines for Onitsha center.",
    canonical: urls.for("/prospectus/"),
    inner,
    jsonLd: [breadcrumbJsonLd([["Home", urls.home], ["Course Prospectus", urls.for("/prospectus/")]])],
  };
}

// ── Certificate verify page ────────────────────────────────────────────────────
function renderWebinar() {
  const w = webinar;

  const steps = w.how.steps.map(([title, text], index) => `
      <li class="webinar-step">
        <span class="webinar-step-num" aria-hidden="true">${index + 1}</span>
        <div><h3>${esc(title)}</h3><p>${esc(text)}</p></div>
      </li>`).join("");

  const helpWa = wa(site.contact.whatsapp.number, w.contact.whatsapp);
  const paidWa = wa(site.contact.whatsapp.number, sharedCopy.whatsappPresets.webinarPayment);

  const inner = `${renderBreadcrumbs([["Home", "/"], ["Live webinars", urls.for("/webinar/")]])}
<section class="page-head wrap">
  <span class="section-tag">Live webinars</span>
  <h1>${esc(w.h1)}</h1>
  <p class="tagline">${esc(w.tagline)}</p>
  <p class="course-lead-copy">${esc(w.intro)}</p>
</section>

<section class="section webinar-status-section">
  <div class="wrap">
    <div class="webinar-status-card" data-webinar
      data-heading="${esc(w.announcement.heading)}"
      data-no-webinar-heading="${esc(w.announcement.noWebinarHeading)}"
      data-no-webinar-label="${esc(w.announcement.noWebinarLabel)}"
      data-no-webinar="${esc(w.announcement.noWebinar)}"
      data-form-heading="${esc(w.form.heading)}"
      data-form-intro="${esc(w.form.intro)}"
      data-no-webinar-form-heading="${esc(w.form.noWebinarHeading)}"
      data-no-webinar-form-intro="${esc(w.form.noWebinarIntro)}"
      data-scheduled-label="${esc(w.announcement.scheduledLabel)}"
      data-scheduled-with-title="${esc(w.announcement.scheduledWithTitle)}"
      data-spots-left="${esc(w.announcement.spotsLeft)}"
      data-spot-one-left="${esc(w.announcement.spotOneLeft)}"
      data-full-notice="${esc(w.announcement.fullNotice)}"
      data-live="${esc(w.announcement.live)}"
      data-live-with-title="${esc(w.announcement.liveWithTitle)}"
      data-ended="${esc(w.announcement.ended)}"
      data-calendar-label="${esc(w.calendar.label)}"
      data-unconfigured="${esc(w.announcement.unconfigured)}"
      data-price-label="${esc(w.paid.priceLabel)}"
      data-pay-button="${esc(w.paid.payButton)}"
      data-pay-first="${esc(w.paid.payFirstMessage)}"
      data-payment-success="${esc(w.paid.successMessage)}"
      data-payment-error="${esc(w.paid.errorMessage)}"
      data-account-copied="${esc(w.paid.accountCopied)}"
      data-paid-help="${esc(w.paid.help)}"
      data-paid-help-unverified="${esc(w.paid.helpUnverified)}"
      data-paid-help-paid="${esc(w.paid.helpPaid)}"
      data-paid-help-review="${esc(w.paid.helpReview)}"
      data-paid-help-book-first="${esc(w.paid.helpBookFirst)}"
      data-book-button="${esc(w.form.bookButton)}"
      data-booking="${esc(w.form.booking)}"
      data-not-booked-note="${esc(w.form.notBookedNote)}"
      data-not-booked-paid-note="${esc(w.form.notBookedPaidNote)}"
      data-booked-scheduled-note="${esc(w.form.bookedScheduledNote)}"
      data-book-done="${esc(w.form.bookDone)}"
      data-book-error="${esc(w.form.bookError)}"
      data-waitlist-button="${esc(w.form.waitlistButton)}"
      data-waitlist-joining="${esc(w.form.waitlistJoining)}"
      data-waitlist-note="${esc(w.form.waitlistNote)}"
      data-waitlist-note-queue="${esc(w.form.waitlistNoteQueue)}"
      data-waitlist-done="${esc(w.form.waitlistDone)}"
      data-waitlist-booked="${esc(w.form.waitlistBooked)}"
      data-waitlist-error="${esc(w.form.waitlistError)}"
      data-cancelled-label="${esc(w.announcement.cancelledLabel)}"
      data-cancelled-heading="${esc(w.announcement.cancelledHeading)}"
      data-cancelled="${esc(w.announcement.cancelled)}"
      data-full-waitlist-notice="${esc(w.announcement.fullWaitlistNotice)}"
      data-claim="${esc(w.paid.claimButton)}"
      data-claim-sending="${esc(w.paid.claimSending)}"
      data-claim-done="${esc(w.paid.claimDone)}"
      data-claim-error="${esc(w.paid.claimError)}"
      data-under-review="${esc(w.paid.underReview)}"
      data-ready-payment="${esc(w.form.readyPayment)}"
      data-ready-payment-review="${esc(w.form.readyPaymentReview)}"
      data-badge-paid="${esc(w.paymentStatus.paid)}"
      data-badge-unpaid="${esc(w.paymentStatus.unpaid)}"
      data-badge-review="${esc(w.paymentStatus.underReview)}"
      data-submit="${esc(w.form.submit)}"
      data-verify="${esc(w.form.verifyButton)}"
      data-resend="${esc(w.form.resend)}"
      data-sent="${esc(w.form.sentText)}"
      data-sent-again="${esc(w.form.sentAgain)}">
      <div class="webinar-status-head">
        <h2 class="section-heading" id="webinar-status-heading">${esc(w.announcement.noWebinarHeading)}</h2>
        <span class="status-pill status-none" id="webinar-status">${esc(w.announcement.noWebinarLabel)}</span>
        <span class="webinar-countdown" id="webinar-countdown" hidden></span>
      </div>
      <p class="webinar-status-text" id="webinar-status-text" aria-live="polite">${esc(w.announcement.noWebinar)}</p>
      <p class="webinar-spots" id="webinar-spots" hidden></p>
      <div class="webinar-payment-status" id="webinar-payment-status" hidden>
        <span class="payment-badge" id="webinar-payment-badge"></span>
      </div>
      <div class="webinar-calendar" id="webinar-calendar" hidden>
        <p class="webinar-calendar-when" id="webinar-calendar-when"></p>
        <div class="webinar-calendar-actions">
          <a class="button button-small" id="webinar-calendar-ics" href="/api/webinar/calendar.ics">${esc(w.calendar.addIcs)}</a>
          <a class="button button-small button-quiet" id="webinar-calendar-google" href="#" target="_blank" rel="noopener noreferrer">${esc(w.calendar.addGoogle)}</a>
        </div>
      </div>
      <p class="webinar-status-note">${esc(w.announcement.note)}</p>
    </div>
  </div>
</section>

<section class="section section-alt" id="register">
  <div class="wrap webinar-register-wrap">
    <div class="webinar-register-copy">
      <h2 class="section-heading" id="webinar-register-heading">${esc(w.form.noWebinarHeading)}</h2>
      <p class="text-muted" id="webinar-register-intro">${esc(w.form.noWebinarIntro)}</p>
    </div>
    <div class="webinar-register-card">
      <div id="webinar-paid-notice" class="paid-webinar-notice" hidden>
        <p class="paid-notice-title">${esc(w.paid.title)} <strong id="webinar-price-amount"></strong></p>
        <p class="paid-notice-help" id="webinar-paid-help">${esc(w.paid.helpUnverified)}</p>
        <div class="paid-actions" id="webinar-pay-actions" hidden>
          <button type="button" class="button button-small pay-stack-btn" id="webinar-pay-stack-btn">${esc(w.paid.payButton)}</button>
          <a class="button button-small button-quiet pay-now-btn" id="webinar-pay-now-btn" href="${esc(paidWa)}" target="_blank" rel="noopener noreferrer">${esc(w.paid.button)}</a>
        </div>
        <div id="webinar-pay-msg" class="alert-box hidden" role="alert"></div>
        <p id="webinar-under-review" class="manual-payment-instructions" hidden>${esc(w.paid.underReview)}</p>
        <div id="manual-payment-details" class="manual-payment-details" hidden>
          <h3 class="manual-payment-title">${esc(w.paid.manualTitle)}</h3>
          <dl class="manual-payment-list">
            <div><dt>${esc(w.paid.bankLabel)}</dt><dd id="manual-bank-name"></dd></div>
            <div><dt>${esc(w.paid.accountNameLabel)}</dt><dd id="manual-account-name"></dd></div>
            <div><dt>${esc(w.paid.accountNumberLabel)}</dt><dd id="manual-account-number"></dd></div>
          </dl>
          <p id="manual-payment-instructions" class="manual-payment-instructions" hidden></p>
          <button type="button" class="button button-small button-quiet" id="manual-copy-btn">${esc(w.paid.copyAccountButton)}</button>
          <button type="button" class="button button-small button-quiet" id="webinar-bank-claim-btn">${esc(w.paid.claimButton)}</button>
          <p class="field-hint">${esc(w.paid.manualNote)}</p>
        </div>
      </div>
      <form id="webinar-register-form" class="register-form" method="post" action="/api/webinar/register" novalidate>
        <div id="webinar-msg" class="alert-box hidden" role="alert"></div>
        <p class="honeypot" aria-hidden="true"><label for="webinar-website">Website</label><input id="webinar-website" name="website" type="text" tabindex="-1" autocomplete="off"></p>
        <div class="form-group">
          <label for="webinar-email">${esc(w.form.emailLabel)} <span class="req">*</span></label>
          <input type="email" id="webinar-email" name="email" placeholder="you@example.com" required maxlength="200" autocomplete="email" inputmode="email">
        </div>
        <label class="webinar-reminders-check" for="webinar-reminders">
          <input type="checkbox" id="webinar-reminders" name="reminders" value="true">
          <span>${esc(w.form.remindersLabel)}</span>
        </label>
        <button type="submit" id="webinar-submit" class="button button-full">${esc(w.form.submit)} ${svgIcons.arrowRight}</button>
        <p class="register-note">${esc(w.form.signInNote)} <a class="text-link" href="/portal/login/?next=%2Fwebinar%2F">${esc(w.form.signInLink)}</a></p>
        <p class="register-note">${esc(w.form.note)}</p>
        <noscript><p class="register-note">JavaScript is off. Submitting opens the verification page where you can enter your 6-digit code.</p></noscript>
      </form>
      <div id="webinar-sent" class="webinar-sent" aria-live="polite" hidden>
        <h3 class="webinar-sent-title">${esc(w.form.sentTitle)}</h3>
        <p id="webinar-sent-text" class="webinar-sent-text"></p>
        <form id="webinar-otp-form" class="register-form webinar-otp-form" method="post" action="/api/webinar/verify-code" novalidate>
          <div id="webinar-sent-msg" class="alert-box hidden" role="alert"></div>
          <div class="form-group">
            <label for="webinar-otp">${esc(w.form.codeLabel)} <span class="req">*</span></label>
            <input type="text" id="webinar-otp" name="code" class="webinar-otp-input" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="123456" autocomplete="one-time-code" required>
          </div>
          <button type="submit" id="webinar-otp-submit" class="button button-full">${esc(w.form.verifyButton)} ${svgIcons.arrowRight}</button>
        </form>
        <div id="webinar-sent-calendar" class="webinar-sent-calendar" hidden>
          <p class="webinar-sent-cal-label">${esc(w.form.calendarPrompt)}</p>
          <div class="webinar-calendar-actions">
            <a class="button button-small" id="webinar-sent-ics" href="/api/webinar/calendar.ics" download="ocatech-webinar.ics">${esc(w.calendar.addIcs)}</a>
            <a class="button button-small button-quiet" id="webinar-sent-google" href="#" target="_blank" rel="noopener noreferrer">${esc(w.calendar.addGoogle)}</a>
          </div>
        </div>
        <div class="webinar-sent-actions">
          <button type="button" class="button button-small button-quiet" id="webinar-resend">${esc(w.form.resend)}</button>
          <button type="button" class="button button-small button-quiet" id="webinar-change">${esc(w.form.changeEmail)}</button>
        </div>
        <p class="webinar-sent-help">${esc(w.form.help)} <a class="text-link" href="${helpWa}">${esc(shared.buttons.whatsapp)}</a></p>
      </div>
      <div id="webinar-ready" class="webinar-ready" aria-live="polite" hidden>
        <p class="webinar-verified-badge">${esc(w.form.readyTitle)}</p>
        <p class="webinar-ready-text">${esc(w.form.readyText)} <strong id="webinar-ready-email"></strong></p>
        <div id="webinar-ready-msg" class="alert-box hidden" role="alert"></div>
        <div class="webinar-ready-actions" id="webinar-ready-actions">
          <button type="button" class="button button-full" id="webinar-book-btn" hidden>${esc(w.form.bookButton)}</button>
          <button type="button" class="button button-full button-quiet" id="webinar-waitlist-btn" hidden>${esc(w.form.waitlistButton)}</button>
          <a class="button button-full" id="webinar-enter-room" href="/webinar/join/" hidden>${esc(w.form.enterRoom)} ${svgIcons.arrowRight}</a>
        </div>
        <p id="webinar-ready-nosession" class="webinar-ready-note" hidden>${esc(w.form.readyNoWebinar)}</p>
        <p id="webinar-ready-book-note" class="webinar-ready-note" hidden></p>
        <p id="webinar-ready-payment-note" class="webinar-ready-note" hidden></p>
        <div id="webinar-ready-calendar" class="webinar-sent-calendar" hidden>
          <p class="webinar-sent-cal-label">${esc(w.form.calendarPrompt)}</p>
          <div class="webinar-calendar-actions">
            <a class="button button-small" id="webinar-ready-ics" href="/api/webinar/calendar.ics" download="ocatech-webinar.ics">${esc(w.calendar.addIcs)}</a>
            <a class="button button-small button-quiet" id="webinar-ready-google" href="#" target="_blank" rel="noopener noreferrer">${esc(w.calendar.addGoogle)}</a>
          </div>
        </div>
        <p id="webinar-create-account" class="webinar-ready-note" hidden>${esc(w.form.createAccountNote)} <a class="text-link" id="webinar-create-account-link" href="/portal/register/">${esc(w.form.createAccountLink)}</a></p>
        <p class="webinar-mode-toggle-wrap">
          <button type="button" class="text-link webinar-mode-toggle" id="webinar-logout">${esc(w.form.switchAccount)}</button>
          <a class="text-link webinar-mode-toggle" id="webinar-account-link" href="/portal/" hidden>${esc(w.form.accountLink)}</a>
        </p>
      </div>
    </div>
  </div>
</section>

<section class="section">
  <div class="wrap">
    <h2 class="section-heading">${esc(w.how.heading)}</h2>
    <ol class="webinar-steps">${steps}</ol>
  </div>
</section>

<section class="section">
  <div class="wrap webinar-help-wrap">
    <div>
      <h2 class="section-heading">${esc(w.contact.heading)}</h2>
      <p class="text-muted">${esc(w.contact.text)}</p>
    </div>
    <a class="button button-wa" href="${helpWa}" target="_blank" rel="noopener noreferrer">${esc(shared.buttons.whatsapp)} ${svgIcons.arrowRight}</a>
  </div>
</section>`;

  return {
    title: w.seoTitle,
    description: w.seoDescription,
    canonical: urls.for("/webinar/"),
    inner,
    jsonLd: [
      breadcrumbJsonLd([["Home", urls.home], ["Live webinars", urls.for("/webinar/")]]),
    ],
    extraScripts: [assets.webinar],
  };
}

function renderWebinarJoin() {
  const j = webinar.join;
  const jaas = site.jaas || {};
  const jaasDomain = jaas.domain || "8x8.vc";
  const jaasAppId = jaas.appId || "";
  const jaasRoom = jaas.room || "mymeeting";
  const helpWa = wa(site.contact.whatsapp.number, webinar.contact.whatsapp);

  const inner = `${renderBreadcrumbs([["Home", "/"], ["Live webinars", "/webinar/"], ["Webinar room", "/webinar/join/"]])}
<section class="page-head wrap">
  <h1>${esc(j.h1)}</h1>
  <p class="course-lead-copy">${esc(j.intro)}</p>
</section>

<section class="section webinar-room-section">
  <div class="wrap">
    <div class="webinar-room-card" data-webinar-join
      data-invalid-title="${esc(j.invalidTitle)}"
      data-invalid-text="${esc(j.invalidText)}"
      data-scheduled-title="${esc(j.scheduledTitle)}"
      data-scheduled-text="${esc(j.scheduledText)}"
      data-ended-title="${esc(j.endedTitle)}"
      data-ended-text="${esc(j.endedText)}"
      data-live-title="${esc(j.liveTitle)}"
      data-live-text="${esc(j.liveText)}"
      data-left-title="${esc(j.leftTitle)}"
      data-left-text="${esc(j.leftText)}"
      data-unavailable-title="${esc(j.unavailableTitle)}"
      data-unavailable-text="${esc(j.unavailableText)}"
      data-resend-title="${esc(j.resendTitle)}"
      data-resend-done="${esc(j.resendDone)}"
      data-payment-title="${esc(j.paymentTitle)}"
      data-payment-text="${esc(j.paymentText)}"
      data-not-booked-title="${esc(j.notBookedTitle)}"
      data-not-booked-text="${esc(j.notBookedText)}"
      data-register-button="${esc(j.registerButton)}"
      data-no-session-title="${esc(j.noSessionTitle)}"
      data-no-session-text="${esc(j.noSessionText)}">
      <p id="join-loading" class="text-muted">${esc(j.loading)}</p>
      <h2 id="join-title" class="webinar-room-title" aria-live="polite">${esc(j.loading)}</h2>
      <p id="join-text" class="text-muted" aria-live="polite"></p>
      <p id="join-session" class="join-session" hidden><span id="join-session-title"></span></p>
      <p id="join-notice" class="join-notice" hidden><strong>${esc(j.joiningAs)}</strong> <span id="join-name"></span></p>
      <div id="join-resend" class="join-resend" hidden>
        <h3 class="join-resend-heading">${esc(j.resendHeading)}</h3>
        <p class="text-muted">${esc(j.resendIntro)}</p>
        <form id="join-resend-form" class="register-form" method="post" action="/api/webinar/register" novalidate>
          <p class="honeypot" aria-hidden="true"><label for="join-resend-website">Website</label><input id="join-resend-website" name="website" type="text" tabindex="-1" autocomplete="off"></p>
          <div class="form-group">
            <label for="join-resend-email">${esc(j.resendEmail)} <span class="req">*</span></label>
            <input type="email" id="join-resend-email" name="email" placeholder="you@example.com" required maxlength="200" autocomplete="email" inputmode="email">
          </div>
          <button type="submit" class="button button-full" id="join-resend-submit">${esc(j.resendSubmit)}</button>
        </form>
        <form id="join-otp-form" class="register-form webinar-otp-form" method="post" action="/api/webinar/verify-code" hidden novalidate>
          <div class="form-group">
            <label for="join-otp-code">${esc(j.otpLabel)} <span class="req">*</span></label>
            <input type="text" id="join-otp-code" name="code" class="webinar-otp-input" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="123456" autocomplete="one-time-code" required>
          </div>
          <button type="submit" class="button button-full" id="join-otp-submit">${esc(j.otpSubmit)}</button>
        </form>
        <div id="join-resend-msg" class="alert-box hidden" role="alert"></div>
      </div>
      <div class="join-actions">
        <a class="button button-small" id="join-pay" href="/webinar/#register" hidden>${esc(j.payButton)}</a>
        <a class="button button-small" id="join-register" href="/webinar/#register" hidden>${esc(j.registerButton)}</a>
        <button class="button button-quiet" id="join-retry" type="button" hidden>${esc(j.retry)}</button>
        <a class="button button-quiet" id="join-back" href="/webinar/">${esc(j.back)}</a>
        <a class="button button-quiet" id="join-help" href="${helpWa}">${esc(j.help)}</a>
      </div>
    </div>
    <div class="jaas-container-wrap webinar-room-frame" id="join-frame" hidden>
      <div class="room-bar">
        <span class="room-bar-title" id="join-room-title"></span>
        <div class="room-bar-actions">
          <button type="button" class="button button-small button-quiet" id="join-leave">${esc(j.leave)}</button>
        </div>
      </div>
      <div id="jaas-container"></div>
    </div>
    <noscript><p class="text-muted">JavaScript is off. Open your join link in a browser with JavaScript enabled.</p></noscript>
  </div>
</section>
<script src="https://${esc(jaasDomain)}/${esc(jaasAppId)}/external_api.js" defer></script>`;

  return {
    title: j.seoTitle,
    description: j.seoDescription,
    canonical: urls.for("/webinar/join/"),
    inner,
    jsonLd: [],
    noindex: true,
    extraHead: `<meta name="jaas-domain" content="${esc(jaasDomain)}"><meta name="jaas-appid" content="${esc(jaasAppId)}"><meta name="jaas-room" content="${esc(jaasRoom)}">`,
    extraScripts: [assets.webinarJoin],
  };
}

function renderMeet() {
  const m = meetRoom;
  const jaas = site.jaas || {};
  const jaasDomain = jaas.domain || "8x8.vc";
  const jaasAppId = jaas.appId || "";
  const jaasRoom = jaas.room || "mymeeting";

  const inner = `${renderBreadcrumbs([["Home", "/"], ["Live webinars", "/webinar/"], ["Host room", "/meet/"]])}
<section class="page-head wrap">
  <h1>${esc(m.title)}</h1>
  <p class="course-lead-copy">${esc(m.intro)}</p>
</section>

<section class="section meet-section">
  <div class="wrap meet-workspace" id="meet-workspace">
    <div class="jaas-container-wrap" id="meet-frame"
      data-confirm-end="${esc(m.confirmEnd)}"
      data-ending="${esc(m.ending)}"
      data-end-label="${esc(m.end)}"
      data-lobby-on="${esc(m.lobbyOn)}"
      data-lobby-off="${esc(m.lobbyOff)}"
      data-copy-link="${esc(m.copyLink)}"
      data-copied-link="${esc(m.copiedLink)}"
      data-fallback-title="${esc(webinar.join.sessionFallback)}">
      <div class="room-bar">
        <div class="room-bar-lead">
          <span class="room-bar-title" id="meet-room-title"></span>
          <span class="room-pill" id="meet-state-pill">Preview</span>
          <span class="room-pill room-pill-timer" id="meet-live-timer" hidden>00:00</span>
          <span class="room-pill room-pill-hands" id="meet-hands-pill" hidden></span>
        </div>
        <div class="room-bar-actions">
          <button type="button" class="button button-small button-quiet" id="meet-copy-link">${esc(m.copyLink)}</button>
          <button type="button" class="button button-small button-quiet" id="meet-toggle-sidebar" aria-expanded="false">People (<span id="meet-toolbar-count">0</span>)</button>
          <button type="button" class="button button-small button-quiet" id="meet-mute-all" disabled>Mute all</button>
          <button type="button" class="button button-small button-quiet" id="meet-screen-share" disabled>Share screen</button>
          <button type="button" class="button button-small button-quiet" id="meet-lock-room" disabled>Lock room</button>
          <button type="button" class="button button-small button-quiet" id="meet-lobby" disabled>${esc(m.lobbyOn)}</button>
          <a class="button button-small button-quiet" href="/staff/?tab=live" target="_blank" rel="noopener noreferrer">${esc(m.dashboard)}</a>
          <button type="button" class="button button-small button-end-class" id="meet-end" disabled>${esc(m.end)}</button>
        </div>
      </div>
      <div id="meet-lock-bar" class="room-lock-bar" hidden>
        <form id="meet-lock-form" class="room-lock-form">
          <label for="meet-lock-password" class="sr-only">Room passcode</label>
          <input type="text" id="meet-lock-password" maxlength="40" placeholder="Enter a passcode to lock the room…" autocomplete="off" required>
          <button type="submit" class="button button-small">Apply lock</button>
          <button type="button" id="meet-lock-cancel" class="button button-small button-quiet">Cancel</button>
        </form>
      </div>
      <div id="jaas-container"></div>
    </div>

    <!-- Participants & Hand Raise Panel (docked sidebar on desktop, below on mobile) -->
    <aside id="meet-participants" class="meet-sidebar" hidden aria-label="Participants and raised hands">
      <div class="meet-sidebar-header">
        <h3>Participants <span id="meet-participants-count" class="badge">0</span></h3>
        <button type="button" id="meet-close-sidebar" class="meet-sidebar-close" aria-label="Close participants panel">&times;</button>
      </div>
      <div id="meet-participants-list" class="meet-participants-list"><p class="text-muted small-text">No attendees in the room yet.</p></div>
      <div class="meet-sidebar-divider"></div>
      <div class="meet-sidebar-header">
        <h3>Raised hands <span id="meet-hand-raise-count" class="badge">0</span></h3>
        <button type="button" id="meet-lower-all-hands" class="button button-small button-quiet" hidden>Lower all</button>
      </div>
      <div id="meet-hand-raise-list" class="meet-hand-raise-list"><p class="text-muted small-text">No raised hands.</p></div>
      <div class="meet-sidebar-footer">
        <small>Peak concurrent: <span id="meet-peak-concurrent">0</span></small>
      </div>
    </aside>
  </div>
  <div class="wrap meet-feedback-wrap">
    <p id="meet-loading" class="text-muted">${esc(m.loading)}</p>
    <div id="meet-msg" class="alert-box hidden" role="alert"></div>
    <div id="meet-ended" class="alert-box alert-success hidden" role="status">
      <strong>${esc(m.endedTitle)}</strong> <span id="meet-ended-text">${esc(m.endedText)}</span>
      <a class="text-link" href="/staff/?tab=live">${esc(m.backToDashboard)}</a>
    </div>
    <noscript><p class="text-muted">${esc(m.noscript)}</p></noscript>
  </div>
</section>
<script src="https://${esc(jaasDomain)}/${esc(jaasAppId)}/external_api.js" defer></script>`;

  return {
    title: "Host room | OCATECH live webinars",
    description: "Private host room for an OCATECH live webinar.",
    canonical: urls.for("/meet/"),
    inner,
    jsonLd: [],
    noindex: true,
    extraHead: `<meta name="jaas-domain" content="${esc(jaasDomain)}"><meta name="jaas-appid" content="${esc(jaasAppId)}"><meta name="jaas-room" content="${esc(jaasRoom)}">`,
    extraScripts: [assets.meetInit],
  };
}

function renderLiveClassPanel() {
  const id = instructorDashboard;

  return `
  <div class="wrap">
    <p class="section-lead">${esc(id.h1)}</p>
    <p class="course-lead-copy">${esc(id.tagline)} ${esc(id.intro)}</p>
    <div class="instructor-status-card" data-webinar-dashboard
      data-start="${esc(id.startButton)}"
      data-end="${esc(id.endButton)}"
      data-open-room="${esc(id.openRoomButton)}"
      data-refresh="${esc(id.refreshButton)}"
      data-confirm-end="${esc(id.confirmEnd)}"
      data-msg-copy-done="${esc(id.copyDone)}"
      data-msg-copy-failed="${esc(id.copyFailed)}"
      data-msg-copy-emails-done="${esc(id.copyEmailsDone || 'Registered emails copied.')}"
      data-label-scheduled="${esc(id.statusScheduled)}"
      data-label-live="${esc(id.statusLive)}"
      data-label-ended="${esc(id.statusEnded)}"
      data-label-cancelled="${esc(id.statusCancelled)}"
      data-cancel-session="${esc(id.cancelSessionButton)}"
      data-cancel-session-confirm="${esc(id.cancelSessionConfirm)}"
      data-cancel-session-done="${esc(id.cancelSessionDone)}"
      data-cancel-session-error="${esc(id.cancelSessionError)}"
      data-waitlist-label="${esc(id.waitlistLabel)}"
      data-waitlisted-badge="${esc(id.waitlistedBadge)}"
      data-attendance-none="${esc(id.attendanceNone)}"
      data-registrations-none="${esc(id.registrationsNone)}"
      data-registrations-empty="${esc(id.registrationsFilterEmpty)}"
      data-registered-label="${esc(id.registeredLabel)}"
      data-joined-label="${esc(id.joinedLabel)}"
      data-paid-badge="${esc(id.paidBadge)}"
      data-unpaid-badge="${esc(id.unpaidBadge)}"
      data-mark-paid-button="${esc(id.markPaidButton)}"
      data-mark-paid-confirm="${esc(id.markPaidConfirm)}"
      data-marked-paid="${esc(id.markedPaid)}"
      data-verify-all-payments-confirm="${esc(id.verifyAllPaymentsConfirm)}"
      data-payment-details-saved="${esc(id.paymentDetailsSaved)}"
      data-payment-details-missing="${esc(id.paymentDetailsMissing)}"
      data-save-payment-details="${esc(id.savePaymentSettingsButton)}"
      data-revoke-button="${esc(id.revokeButton)}"
      data-revoke-confirm="${esc(id.revokeConfirm)}"
      data-restore-button="${esc(id.restoreButton)}"
      data-restore-confirm="${esc(id.restoreConfirm)}"
      data-room-not-ready-title="${esc(id.roomNotReadyTitle)}"
      data-room-not-ready-missing="${esc(id.roomNotReadyMissing)}"
      data-past-export-label="${esc(id.pastExportLabel)}"
      data-reuse-settings-label="${esc(id.reuseSettingsLabel)}"
      data-schedule-session-label="${esc(id.scheduleSessionLabel)}"
      data-schedule-session-hint="${esc(id.scheduleSessionHint)}"
      data-new-session-option="${esc(id.newSessionOption)}"
      data-public-session-auto="${esc(id.publicSessionAuto)}"
      data-public-session-saved="${esc(id.publicSessionSaved)}"
      data-save-public-session="${esc(id.savePublicSessionButton)}"
      data-verified-label="${esc(id.verifiedLabel)}"
      data-quota-hint="${esc(id.quotaHint)}"
      data-schedule-saved="${esc(id.scheduleSaved)}"
      data-schedule-cleared="${esc(id.scheduleCleared)}"
      data-schedule-live-blocked="${esc(id.scheduleLiveBlocked)}"
      data-remind-now="${esc(id.remindNowButton)}"
      data-remind-now-confirm="${esc(id.remindNowConfirm)}"
      data-remind-now-sent="${esc(id.remindNowSent)}"
      data-remind-now-too-soon="${esc(id.remindNowTooSoon)}"
      data-remind-one-button="${esc(id.remindOneButton)}"
      data-remind-one-confirm="${esc(id.remindOneConfirm)}">
      <div class="instructor-status-head">
        <h2 class="section-heading">${esc(id.statusLabel)}</h2>
        <div class="instructor-status-badges">
          <span class="status-timer" id="live-elapsed" hidden></span>
          <span class="status-pill status-scheduled" id="status-badge">${esc(id.statusScheduled)}</span>
          <span class="webinar-type-badge" id="webinar-type-badge" hidden></span>
        </div>
      </div>
      <p id="status-text" class="text-muted" aria-live="polite"></p>
      <div id="host-note" class="alert-box alert-error" hidden>
        <strong>${esc(id.notHostTitle)}</strong> ${esc(id.notHostText)}
      </div>
      <div id="room-config-note" class="alert-box alert-error" hidden></div>
      <dl class="instructor-meta">
        <div><dt>${esc(id.startedLabel)}</dt><dd id="started-at">—</dd></div>
        <div><dt>${esc(id.endedLabel)}</dt><dd id="ended-at">—</dd></div>
        <div><dt>${esc(id.scheduledLabel)}</dt><dd id="scheduled-at">—</dd></div>
        <div><dt>${esc(id.signedInLabel)}</dt><dd id="signed-in-as">—</dd></div>
        <div><dt>${esc(id.hostLabel)}</dt><dd id="host-email">—</dd></div>
        <div><dt>${esc(id.registrationsLabel)}</dt><dd><span id="registered-count">0</span> (<span id="confirmed-count">0</span> confirmed)</dd></div>
        <div id="paid-count-row" hidden><dt>${esc(id.paymentsLabel)}</dt><dd><span id="paid-count">0</span> ${esc(id.paidCountLabel)} · <span id="unpaid-count">0</span> ${esc(id.unpaidCountLabel)}</dd></div>
        <div id="waitlist-count-row" hidden><dt>${esc(id.waitlistLabel)}</dt><dd><span id="waitlist-count">0</span> ${esc(id.waitlistCountLabel)}</dd></div>
        <div><dt>${esc(id.attendanceLabel)}</dt><dd id="attendance-count">0</dd></div>
        <div><dt>${esc(id.quotaLabel)}</dt><dd id="quota-count">—</dd></div>
      </dl>

      <div id="instructor-msg" class="alert-box hidden" role="alert"></div>

      <div class="instructor-panel-group">
        <h3 class="instructor-group-title">${esc(id.liveGroupTitle)}</h3>
        <div class="form-field session-title-field">
          <label for="session-title">${esc(id.sessionTitleLabel)}</label>
          <input type="text" id="session-title" maxlength="120" placeholder="${esc(id.sessionTitlePlaceholder)}" autocomplete="off">
          <p class="field-hint" id="session-title-hint">${esc(id.sessionTitleHint)}</p>
        </div>
        <div class="instructor-actions">
          <button class="button button-start-class" id="start-class-btn" type="button" disabled>${esc(id.startButton)}</button>
          <button class="button button-quiet" id="open-room-btn" type="button" disabled>${esc(id.openRoomButton)}</button>
          <button class="button button-end-class" id="end-class-btn" type="button" disabled>${esc(id.endButton)}</button>
          <button class="button button-quiet button-cancel-session" id="cancel-session-btn" type="button" hidden>${esc(id.cancelSessionButton)}</button>
          <a class="button button-quiet" href="/webinar/" target="_blank" rel="noopener noreferrer">${esc(id.previewPublicLabel)}</a>
          <button class="button button-quiet" id="refresh-status-btn" type="button">${esc(id.refreshButton)}</button>
        </div>
      </div>

      <div class="instructor-panel-group">
        <h3 class="instructor-group-title">${esc(id.scheduleGroupTitle)}</h3>
        <div class="form-field" id="schedule-session-field" hidden>
          <label for="schedule-session-select">${esc(id.scheduleSessionLabel)}</label>
          <select id="schedule-session-select" class="button-small"></select>
          <p class="field-hint">${esc(id.scheduleSessionHint)}</p>
        </div>
        <div class="instructor-schedule-grid">
          <div class="form-field">
            <label for="schedule-at">${esc(id.scheduleLabel)}</label>
            <input type="datetime-local" id="schedule-at" autocomplete="off">
            <p class="field-hint" id="schedule-at-hint">${esc(id.scheduleHint)}</p>
          </div>
          <div class="form-field schedule-duration-field">
            <label for="schedule-duration">${esc(id.scheduleDurationLabel)}</label>
            <input type="number" id="schedule-duration" min="15" max="240" step="5" value="90" inputmode="numeric">
            <p class="field-hint" id="schedule-duration-hint">${esc(id.scheduleDurationHint)}</p>
          </div>
          <div class="form-field schedule-max-field">
            <label for="schedule-max-registrants">${esc(id.scheduleMaxRegistrantsLabel)}</label>
            <input type="number" id="schedule-max-registrants" min="0" step="1" value="0" inputmode="numeric">
            <p class="field-hint" id="schedule-max-registrants-hint">${esc(id.scheduleMaxRegistrantsHint)}</p>
          </div>

          <div class="form-field">
            <label for="webinar-type">${esc(id.webinarTypeLabel)}</label>
            <select id="webinar-type" class="button-small">
              <option value="free">${esc(id.freeWebinarOption)}</option>
              <option value="paid">${esc(id.paidWebinarOption)}</option>
            </select>
          </div>

          <div id="price-field" class="form-field hidden">
            <label for="webinar-price">${esc(id.priceLabel)}</label>
            <input type="number" id="webinar-price" min="0" step="100" value="0" inputmode="numeric">
            <p class="field-hint">${esc(id.priceHint)}</p>
          </div>

        </div>
        <div class="instructor-actions">
          <button class="button button-small" id="save-schedule-btn" type="button" disabled>${esc(id.saveScheduleButton)}</button>
          <button class="button button-small button-quiet" id="clear-schedule-btn" type="button" disabled>${esc(id.clearScheduleButton)}</button>
        </div>
      </div>

      <div class="instructor-panel-group" id="public-session-group" hidden>
        <h3 class="instructor-group-title">${esc(id.publicGroupTitle)}</h3>
        <div class="form-field">
          <label for="public-session-select">${esc(id.publicSessionLabel)}</label>
          <select id="public-session-select" class="button-small"></select>
          <p class="field-hint">${esc(id.publicSessionHint)}</p>
        </div>
        <div class="instructor-actions">
          <button class="button button-small" id="save-public-session-btn" type="button" disabled>${esc(id.savePublicSessionButton)}</button>
        </div>
      </div>

      <div class="instructor-panel-group">
        <h3 class="instructor-group-title">${esc(id.paymentDetailsGroupTitle)}</h3>
        <label class="webinar-reminders-check" for="manual-payment-enabled">
          <input type="checkbox" id="manual-payment-enabled" name="manual-payment-enabled">
          <span>${esc(id.manualPaymentEnabledLabel)}</span>
        </label>
        <div class="instructor-schedule-grid">
          <div class="form-field">
            <label for="live-manual-bank-name">${esc(id.manualBankNameLabel)}</label>
            <input type="text" id="live-manual-bank-name" maxlength="80" placeholder="${esc(id.manualBankNamePlaceholder)}" autocomplete="off">
          </div>
          <div class="form-field">
            <label for="live-manual-account-name">${esc(id.manualAccountNameLabel)}</label>
            <input type="text" id="live-manual-account-name" maxlength="80" placeholder="${esc(id.manualAccountNamePlaceholder)}" autocomplete="off">
          </div>
          <div class="form-field">
            <label for="live-manual-account-number">${esc(id.manualAccountNumberLabel)}</label>
            <input type="text" id="live-manual-account-number" maxlength="40" inputmode="numeric" placeholder="${esc(id.manualAccountNumberPlaceholder)}" autocomplete="off">
          </div>
          <div class="form-field">
            <label for="live-manual-payment-instructions">${esc(id.manualInstructionsLabel)}</label>
            <input type="text" id="live-manual-payment-instructions" maxlength="200" placeholder="${esc(id.manualInstructionsPlaceholder)}" autocomplete="off">
          </div>
        </div>
        <p class="field-hint">${esc(id.manualPaymentHint)}</p>
        <div class="instructor-actions">
          <button class="button button-small" id="save-payment-settings-btn" type="button" disabled>${esc(id.savePaymentSettingsButton)}</button>
        </div>
      </div>

      <div class="instructor-panel-group">
        <h3 class="instructor-group-title">${esc(id.inviteGroupTitle)}</h3>
        <div class="invite-row">
          <label class="sr-only" for="invite-link">${esc(id.invitationLabel)}</label>
          <input id="invite-link" type="text" readonly value="">
          <button class="button button-small" id="copy-invite-btn" type="button" disabled>${esc(id.copyInviteButton)}</button>
        </div>
        <div class="form-field reminder-note-field">
          <label for="reminder-note">${esc(id.reminderNoteLabel)}</label>
          <input type="text" id="reminder-note" maxlength="200" placeholder="${esc(id.reminderNotePlaceholder)}" autocomplete="off">
        </div>
        <p class="field-hint instructor-quota-note" id="reminder-quota-note"></p>
        <div class="instructor-actions">
          <button class="button button-small" id="remind-now-btn" type="button" disabled>${esc(id.remindNowButton)}</button>
          <button class="button button-small button-wa" id="wa-share-btn" type="button" disabled>${esc(id.waShareButton)}</button>
          <button class="button button-small button-quiet" id="copy-emails-btn" type="button" disabled>${esc(id.copyEmailsButton)}</button>
        </div>
      </div>
    </div>
    <noscript><p class="text-muted">${esc(id.noscript)}</p></noscript>
  </div>
  <div class="wrap webinar-lists">
    <div>
      <div class="instructor-list-head">
        <h2 class="section-heading">${esc(id.registrationsLabel)}</h2>
        <div class="instructor-list-tools">
          <label class="sr-only" for="registrations-filter">${esc(id.registrationsFilterPlaceholder)}</label>
          <input type="search" id="registrations-filter" class="instructor-filter-input" placeholder="${esc(id.registrationsFilterPlaceholder)}" autocomplete="off">
          <button type="button" class="button button-small button-verify-all" id="verify-all-payments-btn" hidden>${esc(id.verifyAllPaymentsButton)}</button>
        </div>
      </div>
      <div id="registrations-tabs" class="instructor-filter-tabs" role="tablist" aria-label="Filter registrations by status">
        <button type="button" class="filter-tab active" data-reg-tab="all" role="tab" aria-selected="true">All (<span data-tab-count="all">0</span>)</button>
        <button type="button" class="filter-tab" data-reg-tab="confirmed" role="tab" aria-selected="false">Confirmed (<span data-tab-count="confirmed">0</span>)</button>
        <button type="button" class="filter-tab" data-reg-tab="unverified" role="tab" aria-selected="false">Unverified (<span data-tab-count="unverified">0</span>)</button>
        <button type="button" class="filter-tab" data-reg-tab="unsubscribed" role="tab" aria-selected="false">Unsubscribed (<span data-tab-count="unsubscribed">0</span>)</button>
        <button type="button" class="filter-tab" data-reg-tab="revoked" role="tab" aria-selected="false" hidden>Revoked (<span data-tab-count="revoked">0</span>)</button>
      </div>
      <div id="payment-tabs" class="instructor-filter-tabs" role="tablist" aria-label="Filter registrations by payment status" hidden>
        <button type="button" class="filter-tab active" data-pay-tab="all" role="tab" aria-selected="true">All payments (<span data-pay-count="all">0</span>)</button>
        <button type="button" class="filter-tab" data-pay-tab="paid" role="tab" aria-selected="false">Paid (<span data-pay-count="paid">0</span>)</button>
        <button type="button" class="filter-tab" data-pay-tab="unpaid" role="tab" aria-selected="false">Unpaid (<span data-pay-count="unpaid">0</span>)</button>
      </div>
      <form id="add-registrant-form" class="instructor-add-registrant" hidden>
        <label class="sr-only" for="add-registrant-email">${esc(id.addRegistrantEmailPlaceholder)}</label>
        <input type="email" id="add-registrant-email" placeholder="${esc(id.addRegistrantEmailPlaceholder)}" autocomplete="off" required>
        <label class="sr-only" for="add-registrant-name">${esc(id.addRegistrantNamePlaceholder)}</label>
        <input type="text" id="add-registrant-name" maxlength="80" placeholder="${esc(id.addRegistrantNamePlaceholder)}" autocomplete="off">
        <button type="submit" id="add-registrant-btn" class="button button-small">${esc(id.addRegistrantButton)}</button>
      </form>
      <div id="registrations-list" class="instructor-attendance-list"><p class="text-muted">Loading…</p></div>
    </div>
    <div>
      <h2 class="section-heading">${esc(id.attendanceLabel)}</h2>
      <div id="attendance-list" class="instructor-attendance-list"><p class="text-muted">Loading…</p></div>
    </div>
    <div class="instructor-export">
      <a class="button button-small button-quiet" href="/api/instructor/class/export?type=registrations" download>${esc(id.exportRegistrations)}</a>
      <a class="button button-small button-quiet" href="/api/instructor/class/export?type=attendance" download>${esc(id.exportAttendance)}</a>
    </div>
    <div id="past-sessions-list" class="instructor-past-sessions" hidden>
      <h3>${esc(id.pastSessionsLabel)}</h3>
      <p class="text-muted small-text" id="past-sessions-intro">${esc(id.pastSessionsIntro)}</p>
      <div id="past-sessions-content"></div>
    </div>
  </div>`;
}

function renderPretest() {
  const courseOptions = courseData.map((course) => `<option value="${esc(course.slug)}">${esc(course.title)}</option>`).join("");
  const topics = Object.entries(pretestData.blueprint).map(([id]) => `<li>${esc(pretest.topicLabels[id] || id)}</li>`).join("");
  const guideWa = whatsapp("Hello OCATECH, I would like advice on which computer course to start with.");
  const inner = `${renderBreadcrumbs([["Home", "/"], ["Computer skills check", "/computer-skills-check/"]])}
<section class="page-head wrap">
  <h1>${esc(pretest.h1)}</h1>
  <p class="course-lead-copy">${esc(pretest.intro)}</p>
</section>
<section class="section" data-pretest>
  <div class="wrap pretest-wrap">
    <div id="pretest-intro" class="pretest-intro">
      <div class="pretest-card">
        <h2>${esc(pretest.coversHeading)}</h2>
        <p>${esc(pretest.coversIntro)}</p>
        <ul class="pretest-topics">${topics}</ul>
        <div class="form-field pretest-course-field">
          <label for="pretest-course">${esc(pretest.courseLabel)}</label>
          <select id="pretest-course" data-pretest-course aria-describedby="pretest-course-hint">
            <option value="">No preference</option>
            ${courseOptions}
          </select>
          <p class="field-hint" id="pretest-course-hint">${esc(pretest.courseHint)}</p>
        </div>
        <button class="button pretest-start" type="button" data-pretest-start>${esc(pretest.start)}</button>
        <p class="pretest-small">${esc(pretest.startNote)}</p>
      </div>
      <p class="pretest-guide">${esc(pretest.guideLead)} <a href="/courses/">${esc(pretest.guideCourses)}</a>, or <a href="/courses/certificate-in-computer-application/">${esc(pretest.guideBeginner)}</a>. You can also <a href="${esc(guideWa)}">${esc(pretest.guideWa)}</a>.</p>
      <noscript><p class="pretest-small">${esc(pretest.noscript)}</p></noscript>
    </div>
    <div id="pretest-status" class="pretest-status" role="status"></div>
    <div id="pretest-quiz" hidden></div>
    <div id="pretest-result" tabindex="-1" hidden></div>
    <p class="sr-only" id="pretest-announce" aria-live="polite"></p>
  </div>
</section>`;
  return {
    title: pretest.seoTitle,
    description: pretest.seoDescription,
    canonical: urls.for("/computer-skills-check/"),
    inner,
    jsonLd: [
      breadcrumbJsonLd([["Home", urls.home], ["Computer skills check", urls.for("/computer-skills-check/")]]),
      {
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: pretest.seoTitle,
        description: pretest.seoDescription,
        url: urls.for("/computer-skills-check/"),
        inLanguage: "en-NG",
        about: {
          "@type": "Thing",
          name: "Computer literacy self-check",
          description: pretest.coversIntro,
        },
      },
    ],
    moduleScripts: [assets.pretest],
  };
}

function renderVerify() {
  const params = ""; // server-side result shown via GET params in JS-off fallback
  const inner = `${renderBreadcrumbs([["Home", "/"], ["Verify certificate", "/verify/"]])}
<section class="page-head wrap">
  <h1>Verify a certificate</h1>
  <p class="course-lead-copy">Enter the certificate number printed on your OCATECH certificate to confirm it is genuine.</p>
</section>
<section class="section">
  <div class="wrap verify-wrap">
    <div id="verify-result" class="verify-result-box" aria-live="polite"></div>
    <form id="verify-form" action="/api/verify" method="post">
      <p class="form-field"><label for="cert-code">Certificate number *</label><input id="cert-code" name="code" type="text" required maxlength="40" autocomplete="off" placeholder="e.g. OCA-2026-001" pattern="[A-Za-z0-9\\-]+" inputmode="text"></p>
      <button class="button" type="submit">Check certificate ${svgIcons.arrowRight}</button>
    </form>
    <p class="verify-note">Verification is available for certificates issued by OCATECH Digital Solutions. If the number is not found, please contact us on WhatsApp to confirm.</p>
    <p class="verify-note">We do not display a list of certificates. Each lookup checks one number only.</p>
  </div>
</section>`;
  return {
    title: "Verify a certificate | OCATECH Digital Solutions",
    description: "Check whether an OCATECH Digital Solutions certificate is genuine. Enter the certificate number to verify name, course and issue date.",
    canonical: urls.for("/verify/"),
    inner,
    jsonLd: [breadcrumbJsonLd([["Home", urls.home], ["Verify certificate", urls.for("/verify/")]])],
    extraScripts: [assets.verify],
  };
}

function renderTutorialsIndex() {
  const cards = tutorials.map((t) => {
    const course = t.courseSlug ? courseBySlug.get(t.courseSlug) : null;
    return `
    <article class="tutorial-card" data-tutorial-track="${esc(t.track)}">
      <a class="tutorial-card-media" href="/tutorials/${esc(t.slug)}/" aria-label="Watch ${esc(t.title)}">
        <img src="https://i.ytimg.com/vi/${esc(t.youtubeId)}/hqdefault.jpg" alt="${esc(t.title)}" width="480" height="270" loading="lazy">
        <span class="tutorial-duration-tag">${esc(t.duration)}</span>
        <span class="tutorial-card-play" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg>
        </span>
      </a>
      <div class="tutorial-card-content">
        <div class="tutorial-card-badge">${esc(t.category)}</div>
        <h2 class="tutorial-card-heading"><a href="/tutorials/${esc(t.slug)}/">${esc(t.title)}</a></h2>
        <p class="tutorial-card-text">${esc(t.summary)}</p>
        ${course ? `<div class="tutorial-course-ref"><span class="meta-label">Hands-on course:</span> <a href="/courses/${esc(course.slug)}/">${esc(course.title)}</a></div>` : ""}
        <div class="tutorial-card-foot">
          <a class="text-link" href="/tutorials/${esc(t.slug)}/">Watch practical lesson ${svgIcons.arrowRight}</a>
        </div>
      </div>
    </article>`;
  }).join("");

  const filters = tutorialData.categories.map((c) =>
    `<button class="filter-chip${c.id === "all" ? " active" : ""}" type="button" data-tutorial-filter="${esc(c.id)}">${esc(c.name)}</button>`
  ).join("");

  const inner = `${renderBreadcrumbs([["Home", "/"], ["Tutorials", "/tutorials/"]])}
  <section class="page-head wrap">
    <div class="tutorials-head-row">
      <div>
        <span class="section-tag">Free video lessons</span>
        <h1>Free computer &amp; tech tutorials</h1>
        <p class="course-lead-copy">Watch short step-by-step lessons on Excel, AI tools, networking, and marketing recorded by OCATECH instructors.</p>
      </div>
      <div class="tutorials-yt-subscribe">
        <a class="button button-youtube" href="${esc(tutorialData.channel.subscribeUrl)}" target="_blank" rel="noopener noreferrer">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>
          <span>Subscribe on YouTube</span>
        </a>
      </div>
    </div>
  </section>

  <section class="section tutorials-filter-section">
    <div class="wrap">
      <div class="filter-chips-wrap" role="group" aria-label="Filter tutorials by track">
        ${filters}
      </div>
      <div class="tutorials-grid">
        ${cards}
      </div>
    </div>
  </section>

  <section class="section wrap">
    <div class="paths-cta-card">
      <div class="paths-cta-text">
        <span class="path-badge">Learn in person or online</span>
        <h2>Ready for hands-on training, in person or online?</h2>
        <p>Videos help you get started. Join a class at 62 New Market Road or live online, and an instructor guides you while you build real projects. Center computers and steady power are provided for in-person classes.</p>
        <div class="hero-actions">
          <a class="button" href="/courses/">Browse all 17 courses</a>
          <a class="button button-wa" href="https://wa.me/${site.contact.whatsapp.number}?text=${encodeURIComponent("Hello OCATECH, I watched your video tutorials and would like to enroll in practical training.")}" target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a>
        </div>
      </div>
    </div>
  </section>`;

  return {
    title: "Free Tech & Computer Tutorials | OCATECH Digital Solutions",
    description: "Watch step-by-step practical tech lessons on Excel, AI app development, networking hardware and digital marketing by OCATECH trainers in Onitsha.",
    canonical: urls.for("/tutorials/"),
    inner,
    jsonLd: [breadcrumbJsonLd([["Home", urls.home], ["Tutorials", urls.for("/tutorials/")]])],
  };
}

function renderTutorial(t) {
  const url = urls.for(`/tutorials/${t.slug}/`);
  const course = t.courseSlug ? courseBySlug.get(t.courseSlug) : null;
  const related = tutorials.filter((other) => other.slug !== t.slug && (other.track === t.track || other.courseSlug === t.courseSlug)).slice(0, 3);
  if (related.length < 3) {
    for (const other of tutorials) {
      if (other.slug !== t.slug && !related.includes(other)) related.push(other);
      if (related.length >= 3) break;
    }
  }

  const stepsList = t.steps && t.steps.length ? `
    <div class="tutorial-chapters-card">
      <h2>Lesson timestamps & chapters</h2>
      <ol class="tutorial-steps-list">
        ${t.steps.map((s) => `<li><span class="step-timestamp">${esc(s.time)}</span> <span class="step-title">${esc(s.title)}</span></li>`).join("")}
      </ol>
    </div>` : "";

  const toolsList = t.tools && t.tools.length ? `
    <div class="tutorial-tools-card">
      <h3>Tools & software covered</h3>
      <ul class="tool-tags-list">
        ${t.tools.map((tool) => `<li class="tool-tag">${esc(tool)}</li>`).join("")}
      </ul>
    </div>` : "";

  const relatedCards = related.map((r) => `
    <article class="tutorial-card" data-tutorial-track="${esc(r.track)}">
      <a class="tutorial-card-media" href="/tutorials/${esc(r.slug)}/" aria-label="Watch ${esc(r.title)}">
        <img src="https://i.ytimg.com/vi/${esc(r.youtubeId)}/hqdefault.jpg" alt="${esc(r.title)}" width="480" height="270" loading="lazy">
        <span class="tutorial-duration-tag">${esc(r.duration)}</span>
        <span class="tutorial-card-play" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg>
        </span>
      </a>
      <div class="tutorial-card-content">
        <div class="tutorial-card-badge">${esc(r.category)}</div>
        <h3 class="tutorial-card-heading"><a href="/tutorials/${esc(r.slug)}/">${esc(r.title)}</a></h3>
        <p class="tutorial-card-text">${esc(r.summary)}</p>
      </div>
    </article>`).join("");

  const courseCardHtml = course ? `
    <aside class="tutorial-course-card">
      <span class="path-badge">In-Person Training</span>
      <h2>${esc(course.title)}</h2>
      <p class="course-card-summary">${esc(course.summary)}</p>
      <div class="course-card-meta-list">
        <div class="meta-row"><span class="meta-icon">${svgIcons.clock}</span> <span>${esc(course.duration)} · start any time</span></div>
        <div class="meta-row"><span class="meta-icon">${svgIcons.laptop}</span> <span>Desktop computers provided</span></div>
        <div class="meta-row"><span class="meta-icon">${svgIcons.award}</span> <span>Certificate of completion</span></div>
      </div>
      <div class="course-card-cta-group">
        <a class="button button-block" href="/courses/${esc(course.slug)}/">View course details</a>
        <a class="button button-block button-wa" href="https://wa.me/${site.contact.whatsapp.number}?text=${encodeURIComponent(`Hello OCATECH, I watched your tutorial on "${t.title}" and would like to enroll in the ${course.title} course.`)}" target="_blank" rel="noopener noreferrer">Inquire on WhatsApp</a>
      </div>
    </aside>` : "";

  const inner = `${renderBreadcrumbs([["Home", "/"], ["Tutorials", "/tutorials/"], [t.title, `/tutorials/${t.slug}/`]])}
  <article class="tutorial-detail wrap">
    <header class="tutorial-detail-header">
      <div class="tutorial-badge-group">
        <span class="tutorial-cat-tag">${esc(t.category)}</span>
        <span class="tutorial-duration-tag">${esc(t.duration)}</span>
      </div>
      <h1>${esc(t.title)}</h1>
      <p class="tutorial-lead-copy">${esc(t.summary)}</p>
    </header>

    <div class="tutorial-video-shell">
      <div class="video-embed-box" data-video-id="${esc(t.youtubeId)}">
        <img class="video-embed-poster" src="https://i.ytimg.com/vi/${esc(t.youtubeId)}/hqdefault.jpg" alt="${esc(t.title)}" width="480" height="270" loading="eager">
        <button class="video-play-btn" type="button" aria-label="Play video: ${esc(t.title)}">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg>
          <span>Play practical lesson (${esc(t.duration)})</span>
        </button>
      </div>
      <div class="tutorial-video-links">
        <a class="button button-quiet" href="https://www.youtube.com/watch?v=${esc(t.youtubeId)}" target="_blank" rel="noopener noreferrer">
          Watch directly on YouTube <svg class="icon-arrow-ne" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>
        </a>
        <a class="button button-youtube" href="${esc(tutorialData.channel.subscribeUrl)}" target="_blank" rel="noopener noreferrer">
          Subscribe to @ocatechskills
        </a>
      </div>
    </div>

    <div class="tutorial-layout-grid">
      <div class="tutorial-main-col">
        <div class="tutorial-content-card">
          <h2>About this practical lesson</h2>
          <p>${esc(t.summary)}</p>
          ${toolsList}
        </div>

        ${stepsList}

        <div class="tutorial-trainer-help-card">
          <h3>Need help or have questions?</h3>
          <p>Stuck on a step in this video? Message us on WhatsApp and an instructor will help you.</p>
          <a class="button button-wa" href="https://wa.me/${site.contact.whatsapp.number}?text=${encodeURIComponent(`Hello OCATECH, I was studying your tutorial on "${t.title}" and have a question.`)}" target="_blank" rel="noopener noreferrer">Ask on WhatsApp</a>
        </div>
      </div>

      <div class="tutorial-sidebar-col">
        ${courseCardHtml}
      </div>
    </div>

    <section class="related-tutorials-section">
      <h2>More practical tutorials</h2>
      <div class="tutorials-grid">
        ${relatedCards}
      </div>
    </section>
  </article>`;

  return {
    title: `${t.seoTitle || t.title} | OCATECH Tutorials`,
    description: t.summary.slice(0, 155),
    canonical: url,
    inner,
    jsonLd: [
      videoObjectJsonLd(t, url),
      breadcrumbJsonLd([["Home", urls.home], ["Tutorials", urls.for("/tutorials/")], [t.title, url]]),
    ],
  };
}

const sitemapPaths = ["/", "/courses/", "/paths/", "/services/", "/corporate-training/", "/about/", "/apply/", "/quote/", "/contact/", "/privacy/", "/refund-policy/", "/terms/", "/fees/", "/prospectus/", "/computer-skills-check/", "/verify/", "/webinar/"];

function emitPage(file, meta) {
  const hashes = meta.jsonLd.map((item) => crypto.createHash("sha256").update(json(item)).digest("base64"));
  const turnstileOnPage = Boolean(turnstileSiteKey) && TURNSTILE_FORM_PAGES.has(file);
  const frameSources = [
    turnstileOnPage ? "https://challenges.cloudflare.com" : null,
    file === "contact/index.html" ? "https://www.google.com https://maps.google.com" : null,
    file.startsWith("tutorials/") ? "https://www.youtube.com https://www.youtube-nocookie.com" : null,
    file === "meet/index.html" || file === "webinar/join/index.html" ? (site.jaas?.domain ? `https://${site.jaas.domain}` : "https://meet.jit.si") : null,
  ].filter(Boolean);
  const scriptSources = [
    turnstileOnPage ? "https://challenges.cloudflare.com" : null,
    (file === "meet/index.html" || file === "webinar/join/index.html") ? (site.jaas?.domain ? `https://${site.jaas.domain}` : null) : null,
  ].filter(Boolean);
  const connectSources = [
    turnstileOnPage ? "https://challenges.cloudflare.com" : null,
    (file === "meet/index.html" || file === "webinar/join/index.html") ? (site.jaas?.domain ? `https://${site.jaas.domain} wss://${site.jaas.domain}` : null) : null,
  ].filter(Boolean);
  const csp = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    `script-src 'self' ${scriptSources.length ? scriptSources.join(" ") : ""} ${hashes.map((hash) => `'sha256-${hash}'`).join(" ").trim()}`.trim(),
    "style-src 'self'",
    "img-src 'self' data: https://i.ytimg.com",
    "font-src 'self'",
    `connect-src 'self'${connectSources.length ? " " + connectSources.join(" ") : ""}`,
    "form-action 'self' https://wa.me https://checkout.paystack.com",
    `frame-src ${frameSources.length ? frameSources.join(" ") : "'none'"}`,
    "upgrade-insecure-requests",
  ].join("; ");
  const route = file === "index.html" ? "/" : `/${file.replace(/index\.html$/, "")}`;
  headerRules.push(`${route}\n  Content-Security-Policy: ${csp}`);
  write(file, page(site, sharedCopy, assets, meta, meta.inner, meta.jsonLd));
}

const pages = [
  ["index.html", renderHome()],
  ["courses/index.html", renderCourses()],
  ["paths/index.html", renderPaths()],
  ["tutorials/index.html", renderTutorialsIndex()],
  ["services/index.html", renderServices()],
  ["about/index.html", renderAbout()],
  ["apply/index.html", renderApply()],
  ["quote/index.html", renderQuote()],
  ["corporate-training/index.html", renderCorporateTraining()],
  ["contact/index.html", renderContact()],
  ["privacy/index.html", renderPrivacy()],
  ["refund-policy/index.html", renderRefundPolicy()],
  ["terms/index.html", renderTerms()],
  ["success/index.html", renderSuccess()],
  ["payment-success/index.html", renderPaymentSuccess()],
  ["fees/index.html", renderFees()],
  ["prospectus/index.html", renderProspectus()],
  ["computer-skills-check/index.html", renderPretest()],
  ["webinar/index.html", renderWebinar()],
  ["webinar/join/index.html", renderWebinarJoin()],
  ["meet/index.html", renderMeet()],
  ["verify/index.html", renderVerify()],
  ["portal/login/index.html", renderPortalLogin()],
  ["portal/register/index.html", renderPortalRegister()],
  ["portal/activate/index.html", renderPortalActivate()],
  ["portal/reset/index.html", renderPortalReset()],
  ["staff/index.html", renderPortalAdmin()],
  ["staff/accept/index.html", renderStaffAccept()],
  ["404.html", render404()],
];

for (const t of tutorials) {
  pages.push([`tutorials/${t.slug}/index.html`, renderTutorial(t)]);
  sitemapPaths.push(`/tutorials/${t.slug}/`);
}
sitemapPaths.push("/tutorials/");

for (const course of courseData) {
  pages.push([`courses/${course.slug}/index.html`, renderCourse(course)]);
  sitemapPaths.push(`/courses/${course.slug}/`);
}

for (const [file, meta] of pages) emitPage(file, meta);

const headers = `# Generated by tools/build.mjs
/*
  X-Content-Type-Options: nosniff
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Permissions-Policy: accelerometer=(), camera=(self "https://8x8.vc"), display-capture=(self "https://8x8.vc"), fullscreen=(self "https://8x8.vc"), geolocation=(), microphone=(self "https://8x8.vc"), payment=(), usb=()
# Only the build-hashed CSS and JS can be immutable. Images, fonts, video and
# picker-data.json keep stable names, so they get a short cache instead. The
# broad rule comes first so the more specific rules always win.
/assets/*
  Cache-Control: public, max-age=604800
/assets/*.css
  Cache-Control: public, max-age=31536000, immutable
/assets/*.js
  Cache-Control: public, max-age=31536000, immutable
/courses/*
  Cache-Control: public, max-age=3600
/portal-sw.js
  Cache-Control: no-cache, no-store, must-revalidate
  Service-Worker-Allowed: /
/manifest.json
  Cache-Control: public, max-age=3600
# Live rooms stay out of search, and the site-wide policy above lets this page and
# the 8x8 iframe use camera, microphone and screen share.
/webinar/join/*
  X-Robots-Tag: noindex, nofollow
/meet/*
  X-Robots-Tag: noindex, nofollow
# Private pages: keep them out of search results even if a link is shared.
/instructor/*
  X-Robots-Tag: noindex, nofollow
/portal/*
  X-Robots-Tag: noindex, nofollow
${headerRules.join("\n")}
`;
write("_headers", headers);

write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapPaths.map((p) => `  <url><loc>${esc(urls.for(p))}</loc></url>`).join("\n")}
</urlset>
`);

write("robots.txt", `User-agent: *
Allow: /
Sitemap: ${urls.home}/sitemap.xml
`);

// PWA manifest
write("manifest.json", json({
  name: "OCATECH Student Portal",
  short_name: "OCATECH",
  description: "Access your OCATECH student dashboard: view fees, attendance, materials and your digital certificate.",
  start_url: "/portal/",
  display: "standalone",
  orientation: "portrait-primary",
  background_color: "#071125",
  theme_color: "#012d96",
  icons: [
    { src: "/assets/img/favicon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
    { src: "/assets/img/favicon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
  ],
  scope: "/",
  lang: "en",
}));

// Service worker — not fingerprinted; must be served from a fixed path at root scope
fs.copyFileSync(path.join(root, "assets", "js", "portal-sw.js"), path.join(dist, "portal-sw.js"));

write("assets/js/picker-data.json", json({
  courses: courseData.map((course) => ({ slug: course.slug, name: course.shortName || course.title })),
  choices: home.picker.choices,
}));

// Public question data for the browser draw. Never contains answer or explain.
write("assets/pretest-data.json", json({
  passMark: pretestData.passMark,
  questionCount: pretestData.questionCount,
  timeLimitSeconds: pretestData.timeLimitSeconds,
  blueprint: pretestData.blueprint,
  questions: pretestData.questions.map(({ id, topic, level, prompt, options }) => ({ id, topic, level, prompt, options })),
}));

const moduleFact = (course) => {
  if (!Array.isArray(course.modules) || !course.modules.length) return "";
  return ` Modules: ${course.modules.map((item) => `${item.week ? `Week ${item.week}: ` : ""}${item.title}${item.lab ? ` (Lab: ${item.lab})` : ""}`).join("; ")}.`;
};
const facts = [
  `- Business: OCATECH Digital Solutions, ICT Hub & Training Center. Tagline: ${site.brand.tagline}. Registered business BN 9677251.`,
  "- Address: 62 New Market Road, Onitsha, Anambra State, Nigeria.",
  site.contact.hours ? `- Opening hours: ${site.contact.hours}.` : null,
  site.contact.landmarkOrDirections ? `- Landmark: ${site.contact.landmarkOrDirections}` : null,
  `- Contact: WhatsApp ${site.contact.whatsapp.display}. Phones ${site.contact.phones.map((p) => p.display).join(" and ")}. Email ${site.contact.email}.`,
  `- Learning Facilities: In-person training at our Onitsha center. Fully equipped computer lab with desktop computers provided for every student during practical sessions. Reliable uninterrupted power with solar inverters and standby generator so classes are never cut short. Live online classes are also available for selected courses; ask which course the visitor wants to confirm.`,
  `- Admission & Certification: Rolling admissions throughout the year (no waiting for fixed cohorts; you can enroll and start immediately). Morning, afternoon, and flexible schedules available. Recognized, verifiable OCATECH Certificate of Completion awarded upon practical project defense.`,
  `- Tuition & Payment: Transparent course fees range from ₦30,000 to ₦250,000 depending on the program. Flexible installment payment plans are available (typically a starting deposit with the remainder paid in parts during training). Payment methods accepted: Bank transfer, POS at the center, or Cash at the center. See [View All Fees](/fees/).`,
  `- Laptop Policy: You do NOT need your own laptop to start; desktop computers are provided in the lab for all practical classes. However, having a personal laptop is recommended for practicing at home, and our instructors will install all required software for free on your laptop.`,
  `- Students Welcome: Beginners, students, secondary school leavers, graduates, NYSC members, job seekers, working professionals, traders, and entrepreneurs looking to digitize their operations.`,
  `- Services Offered: CCTV camera installation & mobile remote viewing, Solar & inverter power installation, Software installation & PC optimization, Structured network cabling & Wi-Fi setup, for homes, shops, warehouses, hotels, schools, and offices across Onitsha, Nkpor, Obosi, and Awka.`,
  `- Corporate / team training: see /corporate-training/. Group training is quoted per team after a free skills check; never quote a corporate price, discount, trainer name or fixed group size.`,
  `- Live webinars: anyone can sign in to their OCATECH account and book a seat at [Live webinars](/webinar/), or verify their email with a 6-digit code. Free webinars are open to all; paid webinars unlock after payment. Each webinar needs its own booking. Sessions are announced on the webinar page or started on demand by the host. Webinar attendance is separate from course progress and certificates.`,
  ...courseData.map((course) => `- Course: ${course.title}. Level: ${course.level}. Duration: ${course.duration || "Self-paced"}. Tuition: ₦${Number(course.fee).toLocaleString("en-NG")}. Online: ${course.onlineAvailable ? "available" : "not available; this course runs in person"}. Summary: ${course.summary} Tools taught: ${course.tools.join(", ")}. Prerequisites: ${course.prerequisites}. Next progression: ${course.nextSteps.map((slug) => courseBySlug.get(slug)?.title).filter(Boolean).join(", ") || "none"}.${moduleFact(course)} Course page: /courses/${course.slug}/`),
  ...site.paths.map((item) => `- Path: ${item.name}: ${item.courses.map((slug) => courseBySlug.get(slug)?.title).filter(Boolean).join(", ")}.`),
  ...bundleData.map((bundle) => {
    const titles = (bundle.courseSlugs || []).map((slug) => courseBySlug.get(slug)?.title).filter(Boolean).join(", ");
    const online = bundleOnlineAvailable(bundle);
    return `- Bundle: ${bundle.title}. Tuition: ₦${Number(bundle.fee || 0).toLocaleString("en-NG")}. Includes: ${titles}. ${bundle.note || ""} Online: ${online ? "available" : "not available; this bundle runs in person"}. Apply: /apply/?bundle=${bundle.slug}.`;
  }),
].filter(Boolean).join("\n");

const generated = `// Generated by tools/build.mjs. Do not edit by hand.
export const systemPrompt = ${json(chat.systemPrompt + "\n\nFACTS:\n" + facts)};
export const config = ${json({
  siteUrl: urls.home,
  whatsappNumber: site.contact.whatsapp.number,
  courseSlugs: courseData.map((course) => course.slug),
  onlineCourseSlugs: courseData.filter((course) => course.onlineAvailable).map((course) => course.slug),
  courseCatalog: Object.fromEntries(
    courseData.map((course) => [
      course.slug,
      {
        title: course.title,
        fee: course.fee || 0,
        duration: course.duration || "",
        level: course.level || "Beginner",
        onlineAvailable: course.onlineAvailable === true,
        outcomes: course.outcomes || [],
        tools: course.tools || [],
        finalProject: course.finalProject || "",
        modules: Array.isArray(course.modules) ? course.modules : [],
      }
    ])
  ),
  bundleSlugs: bundleData.map((bundle) => bundle.slug),
  bundleCatalog: Object.fromEntries(
    bundleData.map((bundle) => [
      bundle.slug,
      {
        title: bundle.title,
        fee: bundle.fee || 0,
        courseSlugs: bundle.courseSlugs || [],
        onlineAvailable: bundleOnlineAvailable(bundle),
        note: bundle.note || "",
      },
    ])
  ),
  serviceSlugs: site.services.map((service) => service.slug),
  handoff: chat.handoff,
  whatsappText: shared.whatsappPresets.general,
  limit: chat.limit,
  error: chat.error,
  feeNote: site.offer.feeNote,
  flags: {
    enableTurnstile: site.flags.enableTurnstile,
    enableChatbot: site.flags.enableChatbot,
  },
})};
`;
const generatedDir = path.join(root, "functions", "generated");
fs.mkdirSync(generatedDir, { recursive: true });
fs.writeFileSync(path.join(generatedDir, "chat-facts.mjs"), generated, "utf8");

const pretestKey = `// Generated by tools/build.mjs. Do not edit by hand.\nexport const key = ${json(Object.fromEntries(pretestData.questions.map((question) => [question.id, question.answer])))};\nexport const questions = ${json(Object.fromEntries(pretestData.questions.map((question) => [question.id, {
  topic: question.topic,
  prompt: question.prompt,
  options: question.options,
  explain: question.explain,
}])))};\nexport const meta = ${json({
  passMark: pretestData.passMark,
  questionCount: pretestData.questionCount,
  timeLimitSeconds: pretestData.timeLimitSeconds,
  blueprint: pretestData.blueprint,
  topicLabels: pretest.topicLabels,
})};\nexport const bandHeadings = ${json(pretest.bandHeadings)};\nexport const bandReasons = ${json(pretest.bandReasons)};\nexport const systemPrompt = ${json(pretest.systemPrompt)};\nexport const fallback = ${json(pretest.fallback)};\n`;
fs.writeFileSync(path.join(generatedDir, "pretest-key.mjs"), pretestKey, "utf8");

const check = spawnSync(process.execPath, ["tools/check.mjs"], { cwd: root, stdio: "inherit" });
if (check.status !== 0) process.exit(check.status || 1);
console.log(`Built ${pages.length} pages.`);

