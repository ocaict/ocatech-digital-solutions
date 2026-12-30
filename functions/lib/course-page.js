// Public course overview page for every published course (catalogue or custom).
// One LMS-style layout: header, outcomes, published module/lesson outline, enrol card.

import { CSS, HEADER, FOOTER, MAIN } from "../generated/lms-shell.mjs";
import { config } from "../generated/chat-facts.mjs";
import { kindLabel } from "./lms.js";

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[char]));
}

function naira(value) {
  return `₦${Number(value || 0).toLocaleString("en-NG")}`;
}

function deliveryText(delivery) {
  if (delivery === "live") return "Live classes";
  if (delivery === "hybrid") return "Lessons and live classes";
  return "Self-paced lessons";
}

const COURSE_FAQ = [
  [
    "How do I enrol?",
    "Create a free account or sign in, then open the enrol page for this course. For a paid course, pay the full price once to unlock the lessons. For a free course, you start at once.",
  ],
  [
    "How can I pay?",
    "By bank transfer, POS, or cash at the center, or online via Paystack. Never pay into an account sent by anyone outside OCATECH.",
  ],
  [
    "Will I get a certificate?",
    "Yes. You receive a certificate of completion once you finish the classes, project and fees for the course.",
  ],
];

export function renderCoursePage({ course, catalog = {}, trackNames = {} }) {
  const siteUrl = String(config.siteUrl || "https://ict.ocatech.workers.dev").replace(/\/$/, "");
  const slug = String(course.slug || course.course_slug || "");
  const url = `${siteUrl}/courses/${encodeURIComponent(slug)}/`;
  const title = catalog.title || course.title || slug;
  const summary = String(course.summary || catalog.subtitle || "").trim();
  const fee = Math.round(Number(course.fee_kobo || 0) / 100);
  const paid = fee > 0;
  const priceText = paid ? naira(fee) : "Free";
  const modules = (Array.isArray(course.modules) ? course.modules : [])
    .filter((mod) => mod && Array.isArray(mod.lessons) && mod.lessons.length);
  const lessonCount = modules.reduce((total, mod) => total + mod.lessons.length, 0);
  const track = trackNames[course.track] || course.track || "";
  const level = course.level || catalog.level || "";
  const duration = course.duration || catalog.duration || "";
  const delivery = deliveryText(course.delivery);
  const outcomes = Array.isArray(catalog.outcomes) ? catalog.outcomes.filter(Boolean) : [];
  const tools = Array.isArray(catalog.tools) ? catalog.tools.filter(Boolean) : [];
  const finalProject = catalog.finalProject || course.project_title || "";
  const hasLive = course.delivery === "live" || course.delivery === "hybrid";
  const whatsappUrl = `https://wa.me/${config.whatsappNumber || "2348165321429"}?text=${encodeURIComponent(`Hello OCATECH, I would like to know more about the ${title} course.`)}`;
  const enrolHref = `/portal/enrol/?course=${encodeURIComponent(slug)}`;
  const description = (summary || `Learn ${title} at OCATECH Digital Solutions in Onitsha or live online.`).slice(0, 155);
  const metaBits = [
    level ? `Level: ${level}` : "",
    duration ? `Duration: ${duration}` : "",
    lessonCount ? `${lessonCount} lesson${lessonCount === 1 ? "" : "s"}` : "",
    delivery,
    "Certificate of completion",
  ].filter(Boolean);

  const outcomesSection = outcomes.length
    ? `<section class="course-lms-section" aria-labelledby="learn-heading">
  <h2 id="learn-heading">What you will learn</h2>
  <ul class="course-outcome-list">${outcomes.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>
</section>`
    : "";

  const contentSection = modules.length
    ? `<section class="course-lms-section" aria-labelledby="content-heading">
  <h2 id="content-heading">Course content</h2>
  <p class="course-content-count">${modules.length} module${modules.length === 1 ? "" : "s"} · ${lessonCount} lesson${lessonCount === 1 ? "" : "s"}</p>
  <ol class="course-outline">
    ${modules.map((mod, index) => `<li class="course-outline-module">
      <h3><span class="course-outline-num">${String(index + 1).padStart(2, "0")}</span> ${esc(mod.title)}</h3>
      <ul class="course-outline-lessons">
        ${mod.lessons.map((lesson) => `<li><span>${esc(lesson.title)}</span><span class="course-lesson-kind">${esc(kindLabel(lesson.kind))}${lesson.duration_minutes ? `, ${Number(lesson.duration_minutes)} min` : ""}</span></li>`).join("")}
      </ul>
    </li>`).join("")}
  </ol>
</section>`
    : `<section class="course-lms-section" aria-labelledby="content-heading">
  <h2 id="content-heading">Course content</h2>
  <p>Course content is being prepared. <a class="text-link" href="${esc(whatsappUrl)}">Message us on WhatsApp</a> for the current schedule and topics.</p>
</section>`;

  const projectSection = finalProject || tools.length
    ? `<section class="course-lms-section" aria-labelledby="project-heading">
  <h2 id="project-heading">Final project and tools</h2>
  ${finalProject ? `<p><strong>Final project:</strong> ${esc(finalProject)}</p>` : ""}
  ${tools.length ? `<p><strong>Tools you will use:</strong> ${tools.map((item) => `<span class="tool-badge">${esc(item)}</span>`).join(" ")}</p>` : ""}
</section>`
    : "";

  const faqSection = `<section class="course-lms-section" aria-labelledby="faq-heading">
  <h2 id="faq-heading">Questions</h2>
  <div class="faq-list">${COURSE_FAQ.map(([question, answer]) => `<details class="faq-item" name="faq"><summary>${esc(question)}</summary><p>${esc(answer)}</p></details>`).join("")}</div>
</section>`;

  const enrolCard = `<aside class="course-enrol-card" aria-labelledby="enrol-heading">
  <h2 id="enrol-heading">Enrol in this course</h2>
  <p class="course-enrol-price"><strong data-course-price>${esc(priceText)}</strong></p>
  <p class="course-enrol-note">${paid ? "One payment for the whole course. Pay once to unlock the lessons." : "This course is free. Enrol and start the lessons at once."}</p>
  <ul class="course-enrol-list">
    ${lessonCount ? `<li>${lessonCount} lesson${lessonCount === 1 ? "" : "s"}</li>` : ""}
    ${hasLive ? "<li>Live classes with an instructor</li>" : ""}
    ${finalProject ? "<li>Final project</li>" : ""}
    <li>Certificate of completion</li>
    <li>Payment at the centre or online</li>
  </ul>
  <a class="button course-enrol-button" href="${esc(enrolHref)}">${paid ? "Buy course" : "Enrol free"}</a>
  <a class="button button-wa course-enrol-wa" href="${esc(whatsappUrl)}">Chat on WhatsApp</a>
  <p class="course-enrol-help"><a class="text-link" href="/courses/">See all courses</a></p>
</aside>`;

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Course",
      "@id": `${url}#course`,
      name: title,
      description: summary || description,
      url,
      provider: { "@type": "EducationalOrganization", name: "OCATECH Digital Solutions", url: siteUrl },
      ...(level ? { courseLevel: level } : {}),
      inLanguage: "en",
      offers: {
        "@type": "Offer",
        price: fee,
        priceCurrency: "NGN",
        availability: "https://schema.org/InStock",
        url,
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
        { "@type": "ListItem", position: 2, name: "Courses", item: `${siteUrl}/courses/` },
        { "@type": "ListItem", position: 3, name: title, item: url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: COURSE_FAQ.map(([question, answer]) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ];

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | OCATECH Digital Solutions</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="OCATECH Digital Solutions">
<meta property="og:title" content="${esc(title)} | OCATECH Digital Solutions">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${siteUrl}/assets/img/share-card.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)} | OCATECH Digital Solutions">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${siteUrl}/assets/img/share-card.png">
<link rel="icon" href="/assets/img/favicon-32.png" sizes="32x32">
<link rel="icon" href="/assets/img/favicon-192.png" sizes="192x192">
<link rel="icon" href="/assets/img/favicon-512.png" sizes="512x512">
<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
<link rel="preload" href="/assets/fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${CSS}">
${jsonLd.map((item) => `<script type="application/ld+json">${JSON.stringify(item).replace(/</g, "\\u003c")}</script>`).join("\n")}
</head>
<body>
<a class="skip-link" href="#main">Skip to main content</a>
${HEADER}
<main id="main">
<nav class="breadcrumbs-nav wrap" aria-label="Breadcrumb"><ol class="breadcrumb-list">
  <li class="breadcrumb-item"><a href="/">Home</a><span class="breadcrumb-sep" aria-hidden="true">/</span></li>
  <li class="breadcrumb-item"><a href="/courses/">Courses</a><span class="breadcrumb-sep" aria-hidden="true">/</span></li>
  <li class="breadcrumb-item" aria-current="page">${esc(title)}</li>
</ol></nav>
<header class="course-lms-head wrap">
  ${track ? `<span class="course-track-pill">${esc(track)}</span>` : ""}
  <h1>${esc(title)}</h1>
  ${summary ? `<p class="course-lms-lead">${esc(summary)}</p>` : ""}
  <p class="course-lms-meta">${esc(metaBits.join(". "))}</p>
</header>
<div class="wrap course-lms-grid">
  <div class="course-lms-main">
    ${outcomesSection}
    ${contentSection}
    ${projectSection}
    ${faqSection}
  </div>
  ${enrolCard}
</div>
</main>
${FOOTER}
<script src="${MAIN}" defer></script>
</body>
</html>`;
}
