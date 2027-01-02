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
              c.delivery, c.is_custom, c.track,
              (SELECT COUNT(*) FROM lms_modules m
                WHERE m.course_slug = c.course_slug AND m.published = 1) AS module_count,
              (SELECT COUNT(*) FROM lms_lessons l
                JOIN lms_modules m ON m.id = l.module_id
                WHERE m.course_slug = c.course_slug AND m.published = 1 AND l.published = 1) AS lesson_count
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
    module_count: Number(row.module_count || 0),
    lesson_count: Number(row.lesson_count || 0),
  }));
}

/** One published course with its published module and lesson outline. */
export async function getVisibleCourse(db, slug) {
  const safeSlug = String(slug || "").toLowerCase();
  if (!/^[a-z0-9-]+$/.test(safeSlug)) return null;
  const row = await db
    .prepare(
      `SELECT c.course_slug, c.title, c.summary, c.fee_kobo, c.level, c.duration,
              c.delivery, c.is_custom, c.track, c.published, c.project_title, c.project_published
       FROM lms_courses c
       WHERE c.course_slug = ? AND c.published = 1
         AND EXISTS (
           SELECT 1 FROM lms_lessons l
           JOIN lms_modules m ON m.id = l.module_id
           WHERE m.course_slug = c.course_slug AND m.published = 1 AND l.published = 1
         )
       LIMIT 1`,
    )
    .bind(safeSlug)
    .first()
    .catch(() => null);
  if (!row) return null;
  const modRows = await db
    .prepare("SELECT id, title, position FROM lms_modules WHERE course_slug = ? AND published = 1 ORDER BY position ASC, id ASC")
    .bind(safeSlug)
    .all()
    .catch(() => ({ results: [] }));
  const modules = (modRows.results || []).map((mod) => ({ ...mod, lessons: [] }));
  const byId = new Map(modules.map((mod) => [mod.id, mod]));
  const lessonRows = await db
    .prepare(
      `SELECT l.id, l.module_id, l.title, l.kind, l.duration_minutes, l.position
       FROM lms_lessons l
       JOIN lms_modules m ON m.id = l.module_id
       WHERE m.course_slug = ? AND m.published = 1 AND l.published = 1
       ORDER BY m.position ASC, m.id ASC, l.position ASC, l.id ASC`,
    )
    .bind(safeSlug)
    .all()
    .catch(() => ({ results: [] }));
  for (const lesson of lessonRows.results || []) {
    const mod = byId.get(lesson.module_id);
    if (mod) mod.lessons.push(lesson);
  }
  const withLessons = modules.filter((mod) => mod.lessons.length > 0);
  const lessonCount = withLessons.reduce((total, mod) => total + mod.lessons.length, 0);
  return {
    ...row,
    slug: row.course_slug,
    fee_naira: Math.round(Number(row.fee_kobo || 0) / 100),
    modules: withLessons,
    module_count: withLessons.length,
    lesson_count: lessonCount,
  };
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

/** Fill the computer skills check with published courses only. */
export function patchPretestCoursesHtml(html, visibleCourses) {
  const courses = Array.isArray(visibleCourses) ? visibleCourses : [];
  const options = courses
    .map((course) => `<option value="${esc(course.slug)}">${esc(course.title)}</option>`)
    .join("\n            ");
  let out = String(html).replace("<!--pretest-course-options-->", () => options);
  const beginnerVisible = courses.some((course) =>
    String(course.slug || "") === "certificate-in-computer-application"
  );
  if (!beginnerVisible) {
    out = out.replace(/<!--pretest-fallback-course-start-->[\s\S]*?<!--pretest-fallback-course-end-->/, "");
  }
  return out;
}

function homeCard(course, trackNames = {}) {
  const slug = course.slug || course.course_slug || "";
  const price = Number(course.fee_naira || 0) > 0 ? formatNaira(course.fee_naira) : "Free";
  const paid = price !== "Free";
  const track = trackNames[course.track] || course.track || "Course";
  const lessons = Number(course.lesson_count || 0);
  const lessonLabel = lessons > 0 ? `<span class="course-lesson-count">${lessons} lesson${lessons === 1 ? "" : "s"}</span>` : "";
  const summary = course.summary ? `<p class="course-card-desc">${esc(course.summary)}</p>` : "";
  return `<article class="course-card course-card-home" data-home-course data-course-slug="${esc(slug)}" data-course-track="${esc(course.track || "foundation")}">
<div class="course-card-body">
  <div class="course-card-meta"><span class="course-card-track">${esc(track)}</span>${lessonLabel}</div>
  <h3 class="course-card-title"><a class="course-card-link" href="/courses/${esc(slug)}/">${esc(course.title)}</a></h3>
  ${summary}
  <div class="course-card-pricing-wrap"><div class="course-card-pricing"><span class="price-current">${esc(price)}</span></div></div>
  <div class="course-card-cta-row">
    <a class="button button-card-enrol" href="/portal/enrol/?course=${esc(encodeURIComponent(slug))}">${paid ? "Buy course" : "Enrol free"}</a>
    <a class="button-card-details" href="/courses/${esc(slug)}/">View course</a>
  </div>
</div>
</article>`;
}

/** Fill the home course grid with published courses only. */
export function patchHomeCoursesHtml(html, visibleCourses, trackNames = {}) {
  const courses = Array.isArray(visibleCourses) ? visibleCourses : [];
  const cards = courses.map((course) => homeCard(course, trackNames)).join("\n");
  const empty = courses.length
    ? ""
    : '<p class="alert-box alert-info" role="status">No courses are open for enrolment right now. Message us on WhatsApp and we will tell you when the next course starts.</p>';
  return String(html).replace(
    /<!--home-courses-start-->[\s\S]*?<!--home-courses-end-->/,
    () => `<!--home-courses-start-->${cards}${empty}<!--home-courses-end-->`,
  );
}

/** Filter catalogue cards to visible courses and add published custom courses. */
export function filterCatalogueHtml(html, visibleCourses, query = "", track = "") {
  const needle = String(query || "").trim().toLowerCase();
  const trackId = String(track || "").trim();
  const shown = visibleCourses.filter((course) => {
    if (trackId && trackId !== "all" && String(course.track || "") !== trackId) return false;
    if (!needle) return true;
    return [course.title, course.summary, course.track]
      .some((value) => String(value || "").toLowerCase().includes(needle));
  });
  const bySlug = new Map(shown.map((course) => [course.slug, course]));
  let out = String(html).replace(
    /<article class="course-card[^"]*" data-course-slug="([^"]+)"[\s\S]*?<\/article>/g,
    (match, slug) => {
      const course = bySlug.get(slug);
      if (!course) return "";
      const price = Number(course.fee_naira || 0) > 0 ? formatNaira(course.fee_naira) : "Free";
      return match.replace(/<span class="price-current">[^<]*<\/span>/, () => `<span class="price-current">${esc(price)}</span>`);
    },
  );
  const customCards = shown.filter((course) => Number(course.is_custom || 0) === 1).map((course) => customCard(course)).join("");
  const empty = shown.length
    ? ""
    : (needle || (trackId && trackId !== "all")
      ? '<p class="alert-box alert-info" role="status">No course matches that search. Try another word or message us on WhatsApp.</p>'
      : '<p class="alert-box alert-info" role="status">No courses are open for enrolment right now. Message us on WhatsApp and we will tell you when the next course starts.</p>');
  out = out.replace("<!--course-grid-end-->", () => `${customCards}<!--course-grid-end-->${empty}`);
  out = out.replace("<!--courses-search-value-->", () => esc(String(query || "").trim()));
  return out;
}

/** Keep the catalogue CollectionPage JSON-LD in step with visible courses. */
export function patchCatalogueJsonLd(html, visibleCourses) {
  const courses = Array.isArray(visibleCourses) ? visibleCourses : [];
  return String(html).replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (match, body) => {
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      return match;
    }
    if (!data || data["@type"] !== "CollectionPage") return match;
    let origin = "";
    try {
      origin = new URL(data.url).origin;
    } catch {
      origin = String(data.url || "").replace(/\/courses\/?$/, "").replace(/\/$/, "");
    }
    data.mainEntity = {
      "@type": "ItemList",
      numberOfItems: courses.length,
      itemListElement: courses.map((course, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: course.title || course.slug,
        url: `${origin}/courses/${course.slug}/`,
      })),
    };
    return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
  });
}
