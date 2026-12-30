// Public course pages: show only published courses with published lessons.
// Merges custom published courses into /courses/ and patches the course price
// and enrol button from lms_courses.fee_kobo.

import { formatNaira } from "./lms-enrol.js";

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[char]));
}

/** Courses that may show in public lists: published and with a published lesson. */
export async function listVisibleCourses(db) {
  const { results } = await db
    .prepare(
      `SELECT c.course_slug, c.title, c.summary, c.fee_kobo, c.level, c.duration,
              c.delivery, c.is_custom, c.track
       FROM lms_courses c
       WHERE c.published = 1
         AND EXISTS (
           SELECT 1 FROM lms_lessons l
           JOIN lms_modules m ON m.id = l.module_id
           WHERE m.course_slug = c.course_slug AND m.published = 1 AND l.published = 1
         )
       ORDER BY c.course_slug ASC`,
    )
    .all()
    .catch(() => ({ results: [] }));
  return (results || []).map((row) => ({
    ...row,
    slug: row.course_slug,
    fee_naira: Math.round(Number(row.fee_kobo || 0) / 100),
  }));
}

export function enrolBlock({ slug, title, feeNaira }) {
  const paid = Number(feeNaira || 0) > 0;
  const price = paid ? formatNaira(feeNaira) : "Free";
  const waText = encodeURIComponent(`Hello OCATECH, I would like to know more about the ${title} course.`);
  const buttonLabel = paid ? "Buy course" : "Enrol free";
  return `<!--enrol-start-->
<div class="tuition-card" data-course-enrol data-course-slug="${esc(slug)}">
  <div class="tuition-content">
    <h2 id="tuition-heading">Enrol in this course</h2>
    <p class="tuition-lead">${paid
      ? `One price for the whole course: <strong data-course-price>${esc(price)}</strong>. Pay once to unlock the lessons.`
      : `This course is <strong data-course-price>Free</strong>. Enrol and start the lessons at once.`}</p>
    <p class="tuition-note">Payment methods at the centre: cash, POS or bank transfer.</p>
  </div>
  <div class="tuition-actions">
    <a class="button" data-course-enrol-link href="/portal/enrol/?course=${esc(encodeURIComponent(slug))}">${esc(buttonLabel)}</a>
    <a class="button button-wa" href="https://wa.me/2348165321429?text=${waText}" target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a>
  </div>
</div>
<!--enrol-end-->`;
}

/** Replace the marked enrol block with the live price from lms_courses. */
export function patchCourseEnrolHtml(html, course) {
  const block = enrolBlock({ slug: course.slug, title: course.title, feeNaira: course.fee_naira });
  const price = Number(course.fee_naira || 0) > 0 ? formatNaira(course.fee_naira) : "Free";
  return String(html)
    .replace(/<!--enrol-start-->[\s\S]*?<!--enrol-end-->/, () => block)
    .replace(/<span data-course-spec-price>[^<]*<\/span>/, () => `<span data-course-spec-price>${esc(price)}</span>`);
}

function customCard(course) {
  const price = Number(course.fee_naira || 0) > 0 ? formatNaira(course.fee_naira) : "Free";
  return `<article class="course-card" data-course-slug="${esc(course.slug)}" data-course-track="${esc(course.track || "foundation")}">
<div class="course-card-body">
  <div class="course-card-meta"><span class="course-card-track">${esc(course.track || "Course")}</span></div>
  <h3 class="course-card-title"><a class="course-card-link" href="/courses/${esc(course.slug)}/">${esc(course.title)}</a></h3>
  <p class="course-card-desc">${esc(course.summary || course.title)}</p>
  <div class="course-card-pricing-wrap"><div class="course-card-pricing"><span class="price-current">${esc(price)}</span></div></div>
  <div class="course-card-cta-row">
    <a class="button button-card-enrol" href="/portal/enrol/?course=${esc(encodeURIComponent(course.slug))}">${price === "Free" ? "Enrol free" : "Buy course"}</a>
    <a class="button-card-details" href="/courses/${esc(course.slug)}/">Details</a>
  </div>
</div>
</article>`;
}

/** Fill the Apply course list with published courses only. */
export function patchApplyCoursesHtml(html, visibleCourses) {
  const options = (visibleCourses || [])
    .map((course) => {
      const fee = Number(course.fee_naira || 0) > 0 ? ` — ${formatNaira(course.fee_naira)}` : "";
      return `<option value="${esc(course.slug)}">${esc(course.title)}${esc(fee)}</option>`;
    })
    .join("\n                ");
  return String(html).replace("<!--apply-course-options-->", () => options);
}

/** Filter catalogue cards to visible courses and add published custom courses. */
export function filterCatalogueHtml(html, visibleCourses) {
  const bySlug = new Map(visibleCourses.map((course) => [course.slug, course]));
  let out = String(html).replace(
    /<article class="course-card[^"]*" data-course-slug="([^"]+)"[\s\S]*?<\/article>/g,
    (match, slug) => {
      const course = bySlug.get(slug);
      if (!course) return "";
      const price = Number(course.fee_naira || 0) > 0 ? formatNaira(course.fee_naira) : "Free";
      return match.replace(/<span class="price-current">[^<]*<\/span>/, () => `<span class="price-current">${esc(price)}</span>`);
    },
  );
  const customCards = visibleCourses.filter((course) => Number(course.is_custom || 0) === 1).map(customCard).join("");
  const empty = visibleCourses.length
    ? ""
    : '<p class="alert-box alert-info" role="status">No courses are open for enrolment right now. Message us on WhatsApp and we will tell you when the next course starts.</p>';
  out = out.replace("<!--course-grid-end-->", () => `${customCards}<!--course-grid-end-->${empty}`);
  return out;
}
