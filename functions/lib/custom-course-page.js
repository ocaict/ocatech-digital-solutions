// Public page for a course created in the staff builder (is_custom = 1).
// Static catalogue courses still use the built pages in dist/courses/.

import { CSS, HEADER, FOOTER, MAIN } from "../generated/lms-shell.mjs";
import { config } from "../generated/chat-facts.mjs";
import { enrolBlock } from "./public-courses.js";

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[char]));
}

function naira(value) {
  return `₦${Number(value || 0).toLocaleString("en-NG")}`;
}

export function renderCustomCoursePage(course) {
  const siteUrl = String(config.siteUrl || "https://ict.ocatech.workers.dev").replace(/\/$/, "");
  const url = `${siteUrl}/courses/${encodeURIComponent(course.course_slug)}/`;
  const title = course.title || course.course_slug;
  const description = String(course.summary || `Learn ${title} at OCATECH Digital Solutions in Onitsha or live online.`).slice(0, 155);
  const fee = Math.round(Number(course.fee_kobo || 0) / 100);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: title,
    description,
    url,
    provider: { "@type": "EducationalOrganization", name: "OCATECH Digital Solutions", url: siteUrl },
    offers: { "@type": "Offer", price: fee, priceCurrency: "NGN", availability: "https://schema.org/InStock" },
  };
  const price = fee > 0 ? naira(fee) : "Free";
  const inner = `<main id="main">
<section class="page-head wrap">
  <span class="eyebrow">Course</span>
  <h1>${esc(title)}</h1>
  <p class="section-lead">${esc(course.summary || "")}</p>
  <p><strong>${esc(price)}</strong></p>
  <div class="hero-actions">
    <a class="button" href="/portal/enrol/?course=${esc(encodeURIComponent(course.course_slug))}">${fee > 0 ? "Buy course" : "Enrol free"}</a>
    <a class="button button-wa" href="https://wa.me/2348165321429?text=${encodeURIComponent(`Hello OCATECH, I would like to know more about the ${title} course.`)}>Chat on WhatsApp</a>
  </div>
</section>
<section class="section"><div class="wrap">
  <div class="portal-section-card">
    <h2>Course details</h2>
    <p>Level: ${esc(course.level || "Beginner")}</p>
    <p>Duration: ${esc(course.duration || "Flexible pace")}</p>
    <p>Delivery: ${esc(course.delivery === "self_paced" ? "Self-paced lessons" : course.delivery === "live" ? "Live classes" : "Lessons and live classes")}</p>
    <p><a class="text-link" href="/courses/">See all courses</a></p>
  </div>
</div></section>
${enrolBlock({ slug: course.course_slug, title, feeNaira: fee })}
</main>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | OCATECH Digital Solutions</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${esc(url)}">
<meta property="og:title" content="${esc(title)} | OCATECH Digital Solutions">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${siteUrl}/assets/img/share-card.png">
<link rel="icon" href="/assets/img/favicon-32.png" sizes="32x32">
<link rel="preload" href="/assets/fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${CSS}">
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>
</head>
<body>
<a class="skip-link" href="#main">Skip to main content</a>
${HEADER}
${inner}
${FOOTER}
<script src="${MAIN}" defer></script>
</body>
</html>`;
}
