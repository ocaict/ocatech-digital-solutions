// Staff LMS reads and writes for the course builder, class groups, attendance
// and reports (Phase 3.4). Every function takes validated plain values and
// returns plain JSON-safe objects. Rules:
//   - Course names stay in data/courses.json; only catalogue slugs are allowed.
//   - A course is published only when a published module has a published lesson.
//   - Instructors and the owner build courses; all staff manage groups and attendance.

import { config } from "../generated/chat-facts.mjs";
import { sanitizeRichHtml, richTextLength } from "./lms-html.js";
import {
  cancelWebinarSession,
  endWebinarSession,
  getWebinarSessionById,
  jaasMissing,
  jaasReady,
  mintWebinarJwt,
  parseSqlUtc,
  scheduleWebinarSession,
  startWebinarSession,
} from "./webinar.js";
import { formatWhen, getCourseTree, youtubeVideoId } from "./lms.js";
import {
  getCertificateEligibility,
  getCourseCertificateSettings,
  issueCertificate,
  parseRubric,
  projectStatusLabel,
} from "./lms-certificates.js";
import { submissionObjectKey } from "./storage.js";

export const DELIVERIES = new Set(["self_paced", "live", "hybrid"]);
export const LESSON_KINDS = new Set(["text", "video", "file", "link", "live"]);
export const GROUP_STATUSES = new Set(["planned", "active", "finished", "cancelled"]);
export const ATTENDANCE_STATUSES = new Set(["present", "absent"]);

const SLUG_RE = /^[a-z0-9-]{2,80}$/;

export function roleOf(session) {
  if (session?.role === "owner" || session?.role === "admin") return "owner";
  if (session?.role === "instructor") return "instructor";
  return "desk";
}

export function canBuildCourses(session) {
  const role = roleOf(session);
  return role === "owner" || role === "instructor";
}

export function canReviewProjects(session) {
  const role = roleOf(session);
  return role === "owner" || role === "instructor";
}

export function canIssueCertificates(session) {
  const role = roleOf(session);
  return role === "owner" || role === "desk";
}

export function isCatalogueSlug(slug) {
  return typeof slug === "string" && SLUG_RE.test(slug) && Boolean(config.courseCatalog?.[slug]);
}

/** True for a catalogue course or a course created in the builder. */
export async function isKnownCourse(db, slug) {
  if (typeof slug !== "string" || !SLUG_RE.test(slug)) return false;
  if (config.courseCatalog?.[slug]) return true;
  try {
    const row = await db.prepare("SELECT 1 AS n FROM lms_courses WHERE course_slug = ?").bind(slug).first();
    return Boolean(row);
  } catch {
    return false;
  }
}

/** Best title for a course: catalogue, custom course row, or the slug. */
export async function getCourseTitle(db, slug) {
  if (config.courseCatalog?.[slug]?.title) return config.courseCatalog[slug].title;
  try {
    const row = await db.prepare("SELECT title FROM lms_courses WHERE course_slug = ?").bind(slug).first();
    return row?.title || slug;
  } catch {
    return slug;
  }
}

export function catalogueList() {
  const slugs = Array.isArray(config.courseSlugs) ? config.courseSlugs : Object.keys(config.courseCatalog || {});
  return slugs
    .filter((slug) => config.courseCatalog?.[slug])
    .map((slug) => ({
      slug,
      title: config.courseCatalog[slug].title,
      fee: Number(config.courseCatalog[slug].fee || 0),
      duration: config.courseCatalog[slug].duration || "",
    }));
}

export function courseTitle(slug) {
  return config.courseCatalog?.[slug]?.title || slug;
}

export function cleanText(value, max = 200) {
  return String(value ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);
}

/**
 * Clean a rich text field on save. Plain fields keep the old behaviour.
 * HTML fields are sanitized and limited by readable text length.
 */
export function cleanRichField(value, max, format) {
  const raw = String(value ?? "").replace(/\r\n?/g, "\n").trim();
  if (!raw) return { ok: true, value: null, format: "text" };
  if (format !== "html") return { ok: true, value: cleanText(value, max) || null, format: "text" };
  if (raw.length > max * 4) {
    return { ok: false, message: `This text is too long. Keep it under ${max} characters.` };
  }
  const html = sanitizeRichHtml(raw);
  if (!html) return { ok: true, value: null, format: "text" };
  if (richTextLength(html) > max) {
    return { ok: false, message: `This text is too long. Keep it under ${max} characters.` };
  }
  return { ok: true, value: html, format: "html" };
}

export function toInt(value, fallback = 0) {
  const n = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(n) ? n : fallback;
}

function boolInt(value) {
  return value === true || value === 1 || value === "1" || value === "true" || value === "on" ? 1 : 0;
}

function flagOr(value, fallback = 0) {
  if (value === undefined || value === null) return fallback;
  return Number(value) === 1 || value === true ? 1 : 0;
}

function isHttpUrl(value) {
  return /^https?:\/\/[^\s]+$/i.test(String(value || "").trim());
}

function dateOnly(value) {
  const text = cleanText(value, 20);
  if (!text) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const date = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return text;
}

export function sqlUtcNow() {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

/* ------------------------------------------------------------------ */
/* Course overview and builder data                                    */
/* ------------------------------------------------------------------ */

/** All catalogue courses with LMS counts for the staff course picker. */
export async function getCoursesOverview(db, scope = {}) {
  const role = scope?.role || "owner";
  const staffId = scope?.staffId || null;
  const { results: settingsRows } = await db
    .prepare("SELECT course_slug, title, fee_kobo, level, duration, track, is_custom, delivery, sequential, published, summary, updated_at, created_by_staff_id FROM lms_courses")
    .all();
  const settings = new Map((settingsRows || []).map((row) => [row.course_slug, row]));

  const { results: moduleRows } = await db
    .prepare(
      `SELECT course_slug,
              SUM(CASE WHEN published = 1 THEN 1 ELSE 0 END) AS modules_published,
              COUNT(*) AS modules_total
       FROM lms_modules GROUP BY course_slug`,
    )
    .all();
  const moduleCounts = new Map((moduleRows || []).map((row) => [row.course_slug, row]));

  const { results: lessonRows } = await db
    .prepare(
      `SELECT m.course_slug,
              SUM(CASE WHEN l.published = 1 AND m.published = 1 THEN 1 ELSE 0 END) AS lessons_published,
              COUNT(*) AS lessons_total
       FROM lms_lessons l JOIN lms_modules m ON m.id = l.module_id
       GROUP BY m.course_slug`,
    )
    .all();
  const lessonCounts = new Map((lessonRows || []).map((row) => [row.course_slug, row]));

  const list = catalogueList();
  const seen = new Set(list.map((course) => course.slug));
  for (const row of settingsRows || []) {
    if (seen.has(row.course_slug) || Number(row.is_custom || 0) !== 1) continue;
    seen.add(row.course_slug);
    list.push({
      slug: row.course_slug,
      title: row.title || row.course_slug,
      fee: Math.round(Number(row.fee_kobo || 0) / 100),
      duration: row.duration || "",
      level: row.level || "Beginner",
      track: row.track || "foundation",
      is_custom: true,
    });
  }

  // Instructor scope: only their own courses and groups. Owner/admin see all.
  if (role === "instructor" && staffId) {
    const owned = new Set();
    for (const row of settingsRows || []) {
      if (row.created_by_staff_id === staffId) owned.add(row.course_slug);
    }
    const { results: groupRows } = await db
      .prepare("SELECT DISTINCT course_slug FROM lms_groups WHERE instructor_staff_id = ?")
      .bind(staffId)
      .all();
    for (const g of groupRows || []) owned.add(g.course_slug);
    // Catalogue courses stay shared (visible to all instructors) so content
    // can be built on them. Custom courses are visible only to their owner or
    // to an instructor assigned to a group on that course.
    const filtered = list.filter((c) => {
      const s = (settingsRows || []).find((r) => r.course_slug === c.slug);
      const isCustom = Number(s?.is_custom || 0) === 1 || c.is_custom;
      if (!isCustom) return true; // shared catalogue template
      if (owned.has(c.slug)) return true;
      // Legacy custom courses with no recorded owner are not shown to
      // instructors (only owner/admin manage them).
      return false;
    });
    list.length = 0;
    list.push(...filtered);
  }
  return list.map((course) => {
    const row = settings.get(course.slug);
    const mods = moduleCounts.get(course.slug);
    const lessons = lessonCounts.get(course.slug);
    const storedFee = row ? Math.round(Number(row.fee_kobo || 0) / 100) : Number(course.fee || 0);
    return {
      ...course,
      title: row?.title || course.title,
      fee: storedFee,
      is_custom: Boolean(course.is_custom || Number(row?.is_custom || 0) === 1),
      delivery: row?.delivery || "self_paced",
      sequential: Number(row?.sequential || 0) === 1,
      published: Number(row?.published || 0) === 1,
      summary: row?.summary || "",
      updated_at: row?.updated_at || null,
      modules_total: Number(mods?.modules_total || 0),
      modules_published: Number(mods?.modules_published || 0),
      lessons_total: Number(lessons?.lessons_total || 0),
      lessons_published: Number(lessons?.lessons_published || 0),
    };
  });
}

/** Full builder tree for one catalogue course, including drafts. */
export async function getCourseBuilder(db, slug, scope = {}) {
  const role = scope?.role || "owner";
  const staffId = scope?.staffId || null;
  const settings = await getCourseCertificateSettings(db, slug);

  let moduleRows;
  try {
    const res = await db
      .prepare("SELECT id, title, position, published, unlock_at, unlock_after_days FROM lms_modules WHERE course_slug = ? ORDER BY position ASC, id ASC")
      .bind(slug)
      .all();
    moduleRows = res?.results || [];
  } catch {
    const res = await db
      .prepare("SELECT id, title, position, published FROM lms_modules WHERE course_slug = ? ORDER BY position ASC, id ASC")
      .bind(slug)
      .all();
    moduleRows = res?.results || [];
  }
  const { results: lessonRows } = await db
    .prepare(
      `SELECT l.id, l.module_id, l.title, l.kind, l.body, l.body_format, l.resource_url, l.session_id,
              l.duration_minutes, l.position, l.published,
              s.title AS session_title, s.status AS session_status,
              s.scheduled_at AS session_scheduled_at, s.scheduled_end_at AS session_scheduled_end_at,
              s.cancelled_at AS session_cancelled_at
       FROM lms_lessons l
       JOIN lms_modules m ON m.id = l.module_id
       LEFT JOIN webinar_sessions s ON s.id = l.session_id
       WHERE m.course_slug = ?
       ORDER BY m.position ASC, m.id ASC, l.position ASC, l.id ASC`,
    )
    .bind(slug)
    .all();

  const modules = (moduleRows || []).map((row) => ({
    id: Number(row.id),
    title: row.title,
    position: Number(row.position || 0),
    published: Number(row.published || 0) === 1,
    unlock_at: row.unlock_at || null,
    unlock_after_days: row.unlock_after_days == null ? null : Number(row.unlock_after_days),
    lessons: [],
  }));
  const byId = new Map(modules.map((module) => [module.id, module]));

  const lessons = [];
  for (const raw of lessonRows || []) {
    const lesson = {
      id: Number(raw.id),
      module_id: Number(raw.module_id),
      title: raw.title,
      kind: raw.kind,
      body: raw.body || "",
      body_format: raw.body_format === "html" ? "html" : "text",
      resource_url: raw.resource_url || "",
      session_id: raw.session_id ? Number(raw.session_id) : null,
      duration_minutes: raw.duration_minutes == null ? null : Number(raw.duration_minutes),
      position: Number(raw.position || 0),
      published: Number(raw.published || 0) === 1,
      session_title: raw.session_title || null,
      session_status: raw.session_status || null,
      session_cancelled_at: raw.session_cancelled_at || null,
      session_scheduled_at: raw.session_scheduled_at || null,
      session_scheduled_end_at: raw.session_scheduled_end_at || null,
    };
    if (raw.kind === "live" && lesson.session_id) {
      lesson.live_state = raw.session_cancelled_at
        ? "cancelled"
        : raw.session_status === "live"
          ? "live"
          : raw.session_status === "ended"
            ? "ended"
            : "scheduled";
      lesson.when = formatWhen(raw.session_scheduled_at);
    }
    byId.get(lesson.module_id)?.lessons.push(lesson);
    lessons.push(lesson);
  }

  let groupsSql = `SELECT g.id, g.course_slug, g.name, g.start_date, g.schedule, g.instructor_staff_id,
              g.mode, g.capacity, g.status, st.name AS instructor_name,
              (SELECT COUNT(*) FROM enrolments e WHERE e.group_id = g.id) AS member_count
       FROM lms_groups g
       LEFT JOIN staff st ON st.staff_id = g.instructor_staff_id
       WHERE g.course_slug = ?`;
  let groupsBinds = [slug];
  if (role === "instructor" && staffId) {
    groupsSql += " AND g.instructor_staff_id = ?";
    groupsBinds.push(staffId);
  }
  groupsSql += " ORDER BY g.id DESC";
  const { results: groups } = await db
    .prepare(groupsSql)
    .bind(...groupsBinds)
    .all();

  const { results: sessions } = await db
    .prepare(
      `SELECT id, title, status, scheduled_at, scheduled_end_at
       FROM webinar_sessions
       WHERE cancelled_at IS NULL AND status IN ('scheduled', 'live')
         AND (status = 'live' OR scheduled_at >= datetime('now', '-1 day'))
       ORDER BY scheduled_at ASC, id ASC
       LIMIT 50`,
    )
    .all();

  const { results: instructors } = await db
    .prepare("SELECT staff_id, name, role FROM staff WHERE active = 1 AND role IN ('owner', 'instructor') ORDER BY name ASC")
    .all();

  let announcements = [];
  try {
    const annRes = await db
      .prepare(
        `SELECT a.id, a.course_slug, a.group_id, a.title, a.body, a.author_name, a.created_at, g.name AS group_name
         FROM lms_announcements a
         LEFT JOIN lms_groups g ON g.id = a.group_id
         WHERE a.course_slug = ?
         ORDER BY a.created_at DESC, a.id DESC
         LIMIT 20`,
      )
      .bind(slug)
      .all();
    announcements = annRes?.results || [];
  } catch {}

  return {
    course: {
      slug,
      title: settings?.title || courseTitle(slug),
      fee: settings
        ? Math.round(Number(settings.fee_kobo || 0) / 100)
        : Number(config.courseCatalog?.[slug]?.fee || 0),
      is_custom: Number(settings?.is_custom || 0) === 1,
      level: settings?.level || config.courseCatalog?.[slug]?.level || "Beginner",
      duration: settings?.duration || config.courseCatalog?.[slug]?.duration || "",
      track: settings?.track || "foundation",
      delivery: settings?.delivery || "self_paced",
      sequential: Number(settings?.sequential || 0) === 1,
      certificate_rule: settings?.certificate_rule || "",
      published: Number(settings?.published || 0) === 1,
      summary: settings?.summary || "",
      project_title: settings?.project_title || "",
      project_instructions: settings?.project_instructions || "",
      project_instructions_format: settings?.project_instructions_format === "html" ? "html" : "text",
      project_due_date: settings?.project_due_date || "",
      project_published: Number(settings?.project_published || 0) === 1,
      project_rubric: parseRubric(settings?.project_rubric_json),
      require_lessons: flagOr(settings?.require_lessons, 1) === 1,
      require_project: flagOr(settings?.require_project, 0) === 1,
      require_exam: flagOr(settings?.require_exam, 0) === 1,
      require_fees: flagOr(settings?.require_fees, 0) === 1,
    },
    modules,
    lessons,
    groups: (groups || []).map((group) => ({
      ...group,
      id: Number(group.id),
      capacity: group.capacity == null ? null : Number(group.capacity),
      member_count: Number(group.member_count || 0),
    })),
    sessions: (sessions || []).map((session) => ({
      id: Number(session.id),
      title: session.title,
      status: session.status,
      scheduled_at: session.scheduled_at || null,
      scheduled_end_at: session.scheduled_end_at || null,
      when: formatWhen(session.scheduled_at),
    })),
    announcements,
    instructors: instructors || [],
  };
}

/* ------------------------------------------------------------------ */
/* Audit                                                               */
/* ------------------------------------------------------------------ */

export async function audit(env, actor, action, target, detail) {
  try {
    await env.DB.prepare("INSERT INTO admin_audit (actor, action, target, detail) VALUES (?, ?, ?, ?)")
      .bind(actor || null, action, target || null, detail ? JSON.stringify(detail).slice(0, 1000) : null)
      .run();
  } catch (error) {
    console.error("lms staff audit write failed:", error);
  }
}

/* ------------------------------------------------------------------ */
/* Course settings                                                     */
/* ------------------------------------------------------------------ */

export async function hasPublishableContent(db, slug) {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM lms_lessons l
       JOIN lms_modules m ON m.id = l.module_id
       WHERE m.course_slug = ? AND m.published = 1 AND l.published = 1`,
    )
    .bind(slug)
    .first();
  return Number(row?.n || 0) > 0;
}

function slugifyTitle(title) {
  return String(title || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

function parseFee(value) {
  const raw = String(value ?? "").replace(/[,\s₦]/g, "");
  if (!raw) return null;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0 || amount > 100000000) return NaN;
  return Math.round(amount);
}

/** Paid price: one whole naira amount above 0. Rejects decimals and blank. */
function parsePaidFee(value) {
  const raw = String(value ?? "").replace(/[,\s₦₦]/g, "");
  if (!raw || !/^\d+$/.test(raw)) return NaN;
  const amount = Number(raw);
  if (!Number.isInteger(amount) || amount <= 0 || amount > 100000000) return NaN;
  return amount;
}

/** Read the Free/Paid choice when the form sends one. */
function pricingChoice(body) {
  const raw = String(body?.pricing ?? body?.fee_type ?? "").trim().toLowerCase();
  return raw === "free" || raw === "paid" ? raw : null;
}

/** Create a new course record in the builder. Starts as a draft. */
export async function createCourse(db, body, staffId = null) {
  const title = cleanText(body.title, 120);
  if (title.length < 3) return { ok: false, status: 400, message: "Enter a course title (3 to 120 characters)." };
  const pricing = pricingChoice(body);
  let fee;
  if (pricing === "free") {
    fee = 0;
  } else if (pricing === "paid") {
    fee = parsePaidFee(body.fee);
    if (Number.isNaN(fee)) {
      return { ok: false, status: 400, message: "Enter a whole-naira course price above 0, for example 30000." };
    }
  } else {
    fee = parseFee(body.fee);
    if (fee === null || Number.isNaN(fee)) {
      return { ok: false, status: 400, message: "Choose Free or Paid. A paid course needs a price in naira, for example 30000." };
    }
  }
  const requestedSlug = cleanText(body.slug, 80).toLowerCase();
  const slug = requestedSlug || slugifyTitle(title);
  if (!SLUG_RE.test(slug)) {
    return { ok: false, status: 400, message: "Enter a short course address using letters, numbers and dashes." };
  }
  if (await isKnownCourse(db, slug)) {
    return { ok: false, status: 409, message: "A course with this address already exists." };
  }
  const delivery = DELIVERIES.has(body.delivery) ? body.delivery : "hybrid";
  const summary = cleanText(body.summary, 600) || null;
  const level = cleanText(body.level, 40) || "Beginner";
  const duration = cleanText(body.duration, 60) || "Flexible pace";
  const track = cleanText(body.track, 40) || "foundation";

  await db
    .prepare(
      `INSERT INTO lms_courses
         (course_slug, title, fee_kobo, level, duration, track, is_custom, delivery,
          sequential, certificate_rule, published, summary, updated_at, created_by_staff_id)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, 0, NULL, 0, ?, datetime('now'), ?)`,
    )
    .bind(slug, title, fee * 100, level, duration, track, delivery, summary, staffId)
    .run();
  return {
    ok: true,
    message: "Course created as a draft. Add modules and lessons, then publish it.",
    course: { slug, title, fee, fee_kobo: fee * 100, delivery, is_custom: true, level, duration, track, summary: summary || "", published: false },
  };
}

export async function saveCourse(db, body) {
  const slug = cleanText(body.course_slug, 80).toLowerCase();
  if (!(await isKnownCourse(db, slug))) return { ok: false, status: 400, message: "Choose a course from the catalogue or create one first." };
  const existing = await getCourseCertificateSettings(db, slug);
  const isCustom = Number(existing?.is_custom || 0) === 1;
  const currentTitle = config.courseCatalog?.[slug]?.title || existing?.title || slug;
  const title = isCustom ? (cleanText(body.title, 120) || existing?.title || "") : currentTitle;
  if (isCustom && title.length < 3) {
    return { ok: false, status: 400, message: "Enter a course title (3 to 120 characters)." };
  }
  const pricing = pricingChoice(body);
  const currentFee = isCustom
    ? Math.round(Number(existing?.fee_kobo || 0) / 100)
    : Math.round(Number(existing?.fee_kobo || 0) / 100) || Number(config.courseCatalog?.[slug]?.fee || 0);
  let fee = currentFee;
  if (pricing === "free") {
    fee = 0;
  } else if (pricing === "paid") {
    fee = parsePaidFee(body.fee);
    if (Number.isNaN(fee)) {
      return { ok: false, status: 400, message: "Enter a whole-naira course price above 0, for example 30000." };
    }
  } else {
    const parsedFee = parseFee(body.fee);
    if (Number.isNaN(parsedFee)) {
      return { ok: false, status: 400, message: "Enter the course price in naira, for example 30000." };
    }
    fee = parsedFee === null ? currentFee : parsedFee;
    if (parsedFee === null && Number(body.fee_required) === 1) {
      return { ok: false, status: 400, message: "Enter the course price in naira, for example 30000." };
    }
  }

  const delivery = DELIVERIES.has(body.delivery) ? body.delivery : "self_paced";
  const sequential = boolInt(body.sequential);
  const certificateRule = cleanText(body.certificate_rule, 500) || null;
  const summary = cleanText(body.summary, 600) || null;
  const published = boolInt(body.published);

  const projectTitle = cleanText(body.project_title, 120) || null;
  const projectInstructions = cleanRichField(
    body.project_instructions,
    2000,
    body.project_instructions_format === "html" ? "html" : "text",
  );
  if (!projectInstructions.ok) {
    return { ok: false, status: 400, message: projectInstructions.message };
  }
  const projectInstructionsFormat = projectInstructions.format;
  const dueRaw = cleanText(body.project_due_date, 20);
  if (dueRaw && !dateOnly(dueRaw)) {
    return { ok: false, status: 400, message: "Use a valid date for the project due date." };
  }
  const projectDueDate = dateOnly(dueRaw);
  const projectPublished = boolInt(body.project_published);
  const requireLessons = body.require_lessons === undefined ? 1 : boolInt(body.require_lessons);
  const requireProject = boolInt(body.require_project);
  const requireExam = boolInt(body.require_exam);
  const requireFees = boolInt(body.require_fees);
  const rawRubric = Array.isArray(body.project_rubric)
    ? body.project_rubric
    : String(body.project_rubric || "").split(/\r?\n/);
  const rubricList = rawRubric.map((s) => cleanText(s, 140)).filter(Boolean).slice(0, 6);
  const projectRubricJson = rubricList.length ? JSON.stringify(rubricList) : null;

  if (requireProject && !projectTitle) {
    return { ok: false, status: 400, message: "Add a final project title before requiring the final project." };
  }
  if (projectPublished && !projectTitle) {
    return { ok: false, status: 400, message: "Add a final project title before showing the project to learners." };
  }
  if (published && !(await hasPublishableContent(db, slug))) {
    return {
      ok: false,
      status: 400,
      message: "Publish a module and at least one lesson or live class before publishing the course.",
    };
  }

  await db
    .prepare(
      `INSERT INTO lms_courses (
         course_slug, title, fee_kobo, level, duration, track, is_custom,
         delivery, sequential, certificate_rule, published, summary, updated_at,
         project_title, project_instructions, project_instructions_format, project_due_date, project_published,
         project_rubric_json, require_lessons, require_project, require_exam, require_fees
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(course_slug) DO UPDATE SET
         title = excluded.title,
         fee_kobo = excluded.fee_kobo,
         level = COALESCE(excluded.level, level),
         duration = COALESCE(excluded.duration, duration),
         track = COALESCE(excluded.track, track),
         is_custom = excluded.is_custom,
         delivery = excluded.delivery,
         sequential = excluded.sequential,
         certificate_rule = excluded.certificate_rule,
         published = excluded.published,
         summary = excluded.summary,
         project_title = excluded.project_title,
         project_instructions = excluded.project_instructions,
         project_instructions_format = excluded.project_instructions_format,
         project_due_date = excluded.project_due_date,
         project_published = excluded.project_published,
         project_rubric_json = excluded.project_rubric_json,
         require_lessons = excluded.require_lessons,
         require_project = excluded.require_project,
         require_exam = excluded.require_exam,
         require_fees = excluded.require_fees,
         updated_at = datetime('now')`,
    )
    .bind(
      slug, title, fee * 100,
      cleanText(body.level, 40) || existing?.level || config.courseCatalog?.[slug]?.level || "Beginner",
      cleanText(body.duration, 60) || existing?.duration || config.courseCatalog?.[slug]?.duration || "Flexible pace",
      cleanText(body.track, 40) || existing?.track || "foundation",
      isCustom ? 1 : 0,
      delivery, sequential, certificateRule, published, summary,
      projectTitle, projectInstructions.value, projectInstructionsFormat, projectDueDate, projectPublished,
      projectRubricJson, requireLessons, requireProject, requireExam, requireFees,
    )
    .run();

  return {
    ok: true,
    message: published ? "Course saved and published." : "Course saved as a draft.",
    course: {
      slug,
      title,
      fee,
      is_custom: isCustom,
      delivery,
      sequential: sequential === 1,
      certificate_rule: certificateRule || "",
      summary: summary || "",
      published: published === 1,
      project_title: projectTitle || "",
      project_instructions: projectInstructions.value || "",
      project_instructions_format: projectInstructionsFormat,
      project_due_date: projectDueDate || "",
      project_published: projectPublished === 1,
      require_lessons: requireLessons === 1,
      require_project: requireProject === 1,
      require_exam: requireExam === 1,
      require_fees: requireFees === 1,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Modules                                                             */
/* ------------------------------------------------------------------ */

async function getModule(db, id) {
  return db
    .prepare(
      `SELECT m.id, m.course_slug, m.title, m.position, m.published
       FROM lms_modules m WHERE m.id = ?`,
    )
    .bind(Number(id))
    .first();
}

export async function addModule(db, body) {
  const slug = cleanText(body.course_slug, 80).toLowerCase();
  if (!(await isKnownCourse(db, slug))) return { ok: false, status: 400, message: "Unknown course." };
  const title = cleanText(body.title, 160);
  if (title.length < 2) return { ok: false, status: 400, message: "Enter a module title." };

  const last = await db
    .prepare("SELECT COALESCE(MAX(position), 0) AS pos FROM lms_modules WHERE course_slug = ?")
    .bind(slug)
    .first();
  const position = Number(last?.pos || 0) + 1;
  const inserted = await db
    .prepare("INSERT INTO lms_modules (course_slug, title, position, published) VALUES (?, ?, ?, 0)")
    .bind(slug, title, position)
    .run();
  return {
    ok: true,
    message: "Module added. It stays hidden until you publish it.",
    module: { id: Number(inserted?.meta?.last_row_id || 0), course_slug: slug, title, position, published: false },
  };
}

export async function updateModule(db, body) {
  const module = await getModule(db, body.id);
  if (!module) return { ok: false, status: 404, message: "Module not found." };
  const title = body.title === undefined ? module.title : cleanText(body.title, 160);
  if (title.length < 2) return { ok: false, status: 400, message: "Enter a module title." };
  const published = body.published === undefined ? Number(module.published || 0) : boolInt(body.published);
  const rawUnlockAt = body.unlock_at === undefined ? (module.unlock_at || "") : cleanText(body.unlock_at, 20);
  if (rawUnlockAt && !dateOnly(rawUnlockAt)) {
    return { ok: false, status: 400, message: "Use a valid unlock date (YYYY-MM-DD)." };
  }
  const unlockAt = dateOnly(rawUnlockAt);
  let unlockAfterDays = module.unlock_after_days ?? null;
  if (body.unlock_after_days !== undefined) {
    const rawDays = String(body.unlock_after_days ?? "").trim();
    if (!rawDays) {
      unlockAfterDays = null;
    } else {
      const parsedDays = toInt(rawDays, -1);
      if (!Number.isInteger(parsedDays) || parsedDays < 0 || parsedDays > 365) {
        return { ok: false, status: 400, message: "Unlock after days must be between 0 and 365." };
      }
      unlockAfterDays = parsedDays > 0 ? parsedDays : null;
    }
  }
  await db
    .prepare("UPDATE lms_modules SET title = ?, published = ?, unlock_at = ?, unlock_after_days = ? WHERE id = ?")
    .bind(title, published, unlockAt, unlockAfterDays, module.id)
    .run();
  return {
    ok: true,
    message: "Module saved.",
    module: { ...module, title, published: published === 1, unlock_at: unlockAt, unlock_after_days: unlockAfterDays },
  };
}

export async function addAnnouncement(db, body, authorName = "") {
  const slug = cleanText(body.course_slug, 80).toLowerCase();
  if (!(await isKnownCourse(db, slug))) return { ok: false, status: 400, message: "Unknown course." };
  const title = cleanText(body.title, 140);
  if (title.length < 2) return { ok: false, status: 400, message: "Enter an announcement title." };
  const text = cleanText(body.body, 1000);
  if (text.length < 2) return { ok: false, status: 400, message: "Enter an announcement message." };
  let groupId = null;
  if (body.group_id !== undefined && body.group_id !== null && String(body.group_id).trim() !== "") {
    groupId = toInt(body.group_id, 0);
    const group = await db.prepare("SELECT id FROM lms_groups WHERE id = ? AND course_slug = ?").bind(groupId, slug).first();
    if (!group) return { ok: false, status: 400, message: "Class group not found for this course." };
  }
  const inserted = await db
    .prepare(
      `INSERT INTO lms_announcements (course_slug, group_id, title, body, author_name)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(slug, groupId, title, text, cleanText(authorName, 80) || null)
    .run();
  return {
    ok: true,
    message: "Announcement posted.",
    announcement: { id: Number(inserted?.meta?.last_row_id || 0), course_slug: slug, group_id: groupId, title, body: text },
  };
}

export async function deleteAnnouncement(db, body) {
  const id = toInt(body.id, 0);
  const existing = await db.prepare("SELECT id, course_slug FROM lms_announcements WHERE id = ?").bind(id).first();
  if (!existing) return { ok: false, status: 404, message: "Announcement not found." };
  await db.prepare("DELETE FROM lms_announcements WHERE id = ?").bind(id).run();
  return { ok: true, message: "Announcement deleted.", course_slug: existing.course_slug };
}

export async function moveModule(db, body) {
  const module = await getModule(db, body.id);
  if (!module) return { ok: false, status: 404, message: "Module not found." };
  const dir = body.direction === "up" ? -1 : 1;
  const { results } = await db
    .prepare("SELECT id, position FROM lms_modules WHERE course_slug = ? ORDER BY position ASC, id ASC")
    .bind(module.course_slug)
    .all();
  const list = results || [];
  const index = list.findIndex((row) => Number(row.id) === Number(module.id));
  const swapWith = index + dir;
  if (index === -1 || swapWith < 0 || swapWith >= list.length) {
    return { ok: true, message: "Module order unchanged." };
  }
  [list[index], list[swapWith]] = [list[swapWith], list[index]];
  await db.batch(
    list.map((row, i) => db.prepare("UPDATE lms_modules SET position = ? WHERE id = ?").bind(i + 1, row.id)),
  );
  return { ok: true, message: "Module order saved." };
}

/** Save a new module order. The ids must match the modules in the course. */
export async function reorderModules(db, body) {
  const slug = cleanText(body.course_slug, 80).toLowerCase();
  if (!slug) return { ok: false, status: 400, message: "Unknown course." };
  const { results } = await db
    .prepare("SELECT id FROM lms_modules WHERE course_slug = ? ORDER BY position ASC, id ASC")
    .bind(slug)
    .all();
  const current = (results || []).map((row) => Number(row.id));
  const ids = (Array.isArray(body.ids) ? body.ids : []).map((value) => Number(value));
  const valid =
    ids.length === current.length &&
    new Set(ids).size === ids.length &&
    ids.every((id) => Number.isInteger(id) && current.includes(id));
  if (!valid) return { ok: false, status: 400, message: "The module list changed. Reload and try again." };
  if (ids.every((id, i) => id === current[i])) return { ok: true, message: "Module order unchanged." };
  await db.batch(
    ids.map((id, i) => db.prepare("UPDATE lms_modules SET position = ? WHERE id = ?").bind(i + 1, id)),
  );
  return { ok: true, message: "Module order saved." };
}

export async function deleteModule(db, body) {
  const module = await getModule(db, body.id);
  if (!module) return { ok: false, status: 404, message: "Module not found." };
  const count = await db
    .prepare("SELECT COUNT(*) AS n FROM lms_lessons WHERE module_id = ?")
    .bind(module.id)
    .first();
  if (Number(count?.n || 0) > 0) {
    return { ok: false, status: 409, message: "Remove the lessons in this module first." };
  }
  await db.prepare("DELETE FROM lms_modules WHERE id = ?").bind(module.id).run();
  return { ok: true, message: "Module deleted." };
}

/* ------------------------------------------------------------------ */
/* Lessons                                                             */
/* ------------------------------------------------------------------ */

async function getLesson(db, id) {
  const row = await db
    .prepare(
      `SELECT l.id, l.module_id, l.title, l.kind, l.body, l.body_format, l.resource_url, l.session_id,
              l.duration_minutes, l.position, l.published, m.course_slug,
              s.title AS session_title, s.status AS session_status,
              s.scheduled_at AS session_scheduled_at, s.scheduled_end_at AS session_scheduled_end_at,
              s.cancelled_at AS session_cancelled_at
       FROM lms_lessons l JOIN lms_modules m ON m.id = l.module_id
       LEFT JOIN webinar_sessions s ON s.id = l.session_id
       WHERE l.id = ?`,
    )
    .bind(Number(id))
    .first();
  if (!row) return null;
  if (row.kind === "live" && row.session_id) {
    row.live_state = row.session_cancelled_at
      ? "cancelled"
      : row.session_status === "live"
        ? "live"
        : row.session_status === "ended"
          ? "ended"
          : "scheduled";
    row.when = formatWhen(row.session_scheduled_at);
  }
  return row;
}

function validateResource(slug, kind, resourceUrl) {
  const value = cleanText(resourceUrl, 500);
  if (kind === "video") {
    const id = youtubeVideoId(value);
    if (!id) {
      return {
        ok: false,
        message: "Enter a YouTube link, for example https://youtu.be/… or https://www.youtube.com/watch?v=…",
      };
    }
    return { ok: true, value: `https://www.youtube.com/watch?v=${id}` };
  }
  if (kind === "link") {
    if (!isHttpUrl(value)) return { ok: false, message: "Enter a full web link that starts with https://" };
    return { ok: true, value };
  }
  if (kind === "file") {
    if (!value) return { ok: false, message: "Add a file upload or a full web link." };
    if (isHttpUrl(value)) return { ok: true, value };
    if (value.startsWith(`lms/${slug}/`) && !value.includes("..")) return { ok: true, value };
    return { ok: false, message: "Upload a file for this course or paste a full web link." };
  }
  // Text and live lessons may carry an optional web link.
  if (value && !isHttpUrl(value)) return { ok: false, message: "Enter a full web link that starts with https://" };
  return { ok: true, value: value || null };
}

async function getRegisteredLessonFile(db, slug, resourceUrl, lessonId = null) {
  if (!resourceUrl?.startsWith(`lms/${slug}/`)) return { ok: true, key: null };
  const file = await db.prepare(
    `SELECT object_key, purpose, course_slug, status, linked_type, linked_id
     FROM storage_objects WHERE object_key = ?`,
  ).bind(resourceUrl).first();
  if (!file) return { ok: true, key: null };
  if (file.purpose !== "lms" || file.course_slug !== slug || file.status !== "active") {
    return { ok: false, message: "This file is unavailable for the course. Upload it again or choose another file." };
  }
  if (
    file.linked_type &&
    !(file.linked_type === "lms_lesson" && String(file.linked_id) === String(lessonId))
  ) {
    return { ok: false, message: "This file is already attached elsewhere. Upload another copy for this lesson." };
  }
  return { ok: true, key: file.object_key };
}

async function instructorFileCourses(db, staffId) {
  const slugs = new Set(Object.keys(config.courseCatalog || {}));
  if (!staffId) return slugs;
  const [custom, groups] = await Promise.all([
    db.prepare(
      "SELECT course_slug FROM lms_courses WHERE is_custom = 1 AND created_by_staff_id = ?",
    ).bind(staffId).all(),
    db.prepare(
      "SELECT DISTINCT course_slug FROM lms_groups WHERE instructor_staff_id = ?",
    ).bind(staffId).all(),
  ]);
  for (const row of custom.results || []) slugs.add(row.course_slug);
  for (const row of groups.results || []) slugs.add(row.course_slug);
  return slugs;
}

export async function listStorageFiles(db, session, { search = "", status = "all" } = {}) {
  const role = roleOf(session);
  if (role === "desk") return { ok: false, status: 403, message: "Only the owner or an instructor can manage course files." };
  const query = cleanText(search, 100).toLowerCase();
  if (!["all", "active", "delete_pending"].includes(status)) {
    return { ok: false, status: 400, message: "Choose a valid file status." };
  }
  const selectedStatus = status;
  const conditions = [];
  const binds = [];

  if (role === "instructor") {
    const courses = await instructorFileCourses(db, session.staff_id || session.actor);
    if (!courses.size) return { ok: true, files: [], has_more: false };
    const slugs = [...courses];
    conditions.push(`(f.purpose = 'lms' AND f.course_slug IN (${slugs.map(() => "?").join(", ")}))`);
    binds.push(...slugs);
  }
  if (selectedStatus !== "all") {
    conditions.push("f.status = ?");
    binds.push(selectedStatus);
  }
  if (query) {
    conditions.push("(f.original_name LIKE ? COLLATE NOCASE OR f.course_slug LIKE ? COLLATE NOCASE OR f.object_key LIKE ? COLLATE NOCASE)");
    const needle = `%${query}%`;
    binds.push(needle, needle, needle);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const { results } = await db.prepare(
    `SELECT f.object_key, f.purpose, f.original_name, f.content_type, f.size_bytes, f.course_slug,
            f.linked_type, f.linked_id, f.status, f.uploaded_at, c.title AS stored_course_title
     FROM storage_objects f LEFT JOIN lms_courses c ON c.course_slug = f.course_slug
     ${where}
     ORDER BY f.uploaded_at DESC, f.object_key DESC
     LIMIT 101`,
  ).bind(...binds).all();
  const files = (results || []).map((file) => ({
    ...file,
    course_title: config.courseCatalog?.[file.course_slug]?.title || file.stored_course_title || file.course_slug || "",
  }));
  return { ok: true, files: files.slice(0, 100), has_more: files.length > 100 };
}

export async function deleteStorageFile(db, bucket, session, objectKey) {
  if (!canBuildCourses(session)) return { ok: false, status: 403, message: "Only the owner or an instructor can remove course files." };
  if (!bucket || typeof bucket.delete !== "function") {
    return { ok: false, status: 503, message: "R2 storage is unavailable. Try again later." };
  }
  const file = await db.prepare(
    "SELECT purpose, course_slug, status FROM storage_objects WHERE object_key = ?",
  ).bind(objectKey).first();
  if (!file) return { ok: false, status: 404, message: "File not found." };
  if (file.purpose !== "lms") {
    return { ok: false, status: 403, message: "Only course files can be removed here." };
  }
  if (roleOf(session) === "instructor") {
    const courses = await instructorFileCourses(db, session.staff_id || session.actor);
    if (!courses.has(file.course_slug)) return { ok: false, status: 404, message: "File not found." };
  }
  if (file.status !== "active") {
    return { ok: false, status: 409, message: "This file is already waiting for cleanup. Ask the owner to retry it." };
  }

  const claimed = await db.prepare(
    `UPDATE storage_objects
     SET status = 'delete_pending', updated_at = datetime('now')
     WHERE object_key = ? AND purpose = 'lms' AND status = 'active' AND linked_type IS NULL
       AND NOT EXISTS (SELECT 1 FROM lms_lessons WHERE resource_url = ?)
       AND NOT EXISTS (SELECT 1 FROM project_submissions WHERE project_url IN (?, ?))`,
  ).bind(
    objectKey,
    objectKey,
    `/api/portal/files/${encodeURIComponent(objectKey)}`,
    `/api/portal/files/${objectKey}`,
  ).run();
  if (Number(claimed?.meta?.changes || 0) !== 1) {
    return { ok: false, status: 409, message: "This file is linked or no longer available for deletion." };
  }

  try {
    await bucket.delete(objectKey);
  } catch (error) {
    console.error("R2 course file deletion failed:", error);
    return { ok: false, status: 502, message: "R2 could not delete the file. It is marked for cleanup; the owner can retry." };
  }
  try {
    await db.prepare(
      "DELETE FROM storage_objects WHERE object_key = ? AND status = 'delete_pending'",
    ).bind(objectKey).run();
  } catch (error) {
    console.error("Deleted R2 course file registry cleanup failed:", error);
    return { ok: false, status: 500, message: "The file was removed, but its cleanup record remains for the owner to retry." };
  }
  return { ok: true, message: "File deleted." };
}

export async function retryStorageDeletion(db, bucket, objectKey) {
  if (!bucket || typeof bucket.delete !== "function") {
    return { ok: false, status: 503, message: "R2 storage is unavailable. Try again later." };
  }
  const file = await db.prepare(
    "SELECT linked_type FROM storage_objects WHERE object_key = ? AND status = 'delete_pending'",
  ).bind(objectKey).first();
  if (!file) return { ok: false, status: 404, message: "Pending file not found." };

  const fileUrl = `/api/portal/files/${encodeURIComponent(objectKey)}`;
  const [lesson, project] = await Promise.all([
    db.prepare("SELECT 1 AS found FROM lms_lessons WHERE resource_url = ? LIMIT 1").bind(objectKey).first(),
    db.prepare(
      "SELECT 1 AS found FROM project_submissions WHERE project_url IN (?, ?) LIMIT 1",
    ).bind(fileUrl, `/api/portal/files/${objectKey}`).first(),
  ]);
  if (file.linked_type || lesson || project) {
    return { ok: false, status: 409, message: "This file is still linked to course work and cannot be cleaned up yet." };
  }

  try {
    await bucket.delete(objectKey);
    await db.prepare(
      "DELETE FROM storage_objects WHERE object_key = ? AND status = 'delete_pending'",
    ).bind(objectKey).run();
  } catch (error) {
    console.error("R2 pending file cleanup retry failed:", error);
    return { ok: false, status: 502, message: "Cleanup did not finish. The file remains marked for retry." };
  }
  return { ok: true, message: "Pending file removed." };
}

const RETENTION_CANDIDATE_SELECT = `
  SELECT e.enrolment_id, e.student_id, e.course_slug, e.course_title, e.completed_at,
         date(e.completed_at, '+6 months') AS expires_at,
         s.name AS student_name,
         (SELECT COUNT(*) FROM storage_objects f
          WHERE f.purpose = 'submissions' AND f.student_id = e.student_id
            AND f.status IN ('active', 'delete_pending')
            AND (f.retention_enrolment_id = e.enrolment_id
              OR (f.linked_type = 'project_submission' AND f.linked_id = e.enrolment_id))) AS assignment_file_count,
         (SELECT COUNT(*) FROM topic_progress tp
          WHERE tp.enrolment_id = e.enrolment_id) AS topic_progress_count,
         (SELECT COUNT(*) FROM lms_progress lp
          JOIN lms_lessons ll ON ll.id = lp.lesson_id
          JOIN lms_modules lm ON lm.id = ll.module_id
          WHERE lp.account_id = s.account_id AND lm.course_slug = e.course_slug
            AND NOT EXISTS (
              SELECT 1 FROM enrolments other
              WHERE other.student_id = e.student_id AND other.course_slug = e.course_slug
                AND other.enrolment_id != e.enrolment_id
            )) AS lms_progress_count,
         (SELECT p.project_url FROM project_submissions p
          WHERE p.enrolment_id = e.enrolment_id LIMIT 1) AS project_url,
         h.reason AS hold_reason, h.held_at
  FROM enrolments e
  LEFT JOIN students s ON s.student_id = e.student_id
  LEFT JOIN retention_holds h
    ON h.enrolment_id = e.enrolment_id AND h.released_at IS NULL
  WHERE e.status = 'completed' AND e.completed_at IS NOT NULL
    AND date(e.completed_at, '+6 months') <= date('now')
`;

function retentionRowHasTrackedData(row) {
  return Number(row.assignment_file_count || 0) > 0
    || Number(row.topic_progress_count || 0) > 0
    || Number(row.lms_progress_count || 0) > 0
    || Boolean(submissionObjectKey(row.project_url, row.student_id));
}

export async function listRetentionCandidates(db, session) {
  if (roleOf(session) !== "owner") {
    return { ok: false, status: 403, message: "Only the owner can review retention cleanup." };
  }
  const { results } = await db.prepare(
    `${RETENTION_CANDIDATE_SELECT}
     AND (
       EXISTS (SELECT 1 FROM storage_objects f
               WHERE f.purpose = 'submissions' AND f.student_id = e.student_id
                 AND f.status IN ('active', 'delete_pending')
                 AND (f.retention_enrolment_id = e.enrolment_id
                   OR (f.linked_type = 'project_submission' AND f.linked_id = e.enrolment_id)))
       OR EXISTS (SELECT 1 FROM topic_progress tp WHERE tp.enrolment_id = e.enrolment_id)
       OR EXISTS (SELECT 1 FROM lms_progress lp
                  JOIN lms_lessons ll ON ll.id = lp.lesson_id
                  JOIN lms_modules lm ON lm.id = ll.module_id
                  WHERE lp.account_id = s.account_id AND lm.course_slug = e.course_slug
                    AND NOT EXISTS (
                      SELECT 1 FROM enrolments other
                      WHERE other.student_id = e.student_id AND other.course_slug = e.course_slug
                        AND other.enrolment_id != e.enrolment_id
                    ))
       OR EXISTS (SELECT 1 FROM project_submissions p
                  WHERE p.enrolment_id = e.enrolment_id
                    AND p.project_url LIKE '/api/portal/files/%')
     )
     ORDER BY date(e.completed_at, '+6 months') ASC, e.enrolment_id ASC
     LIMIT 101`,
  ).all();
  const rows = results || [];
  const candidates = rows.filter(retentionRowHasTrackedData);
  const projectKeys = [...new Set(candidates
    .map((row) => submissionObjectKey(row.project_url, row.student_id))
    .filter(Boolean))];
  const knownProjectKeys = new Map();
  if (projectKeys.length) {
    const known = await db.prepare(
      `SELECT object_key, purpose, student_id, retention_enrolment_id, linked_type, linked_id
       FROM storage_objects
       WHERE object_key IN (${projectKeys.map(() => "?").join(", ")})`,
    ).bind(...projectKeys).all();
    for (const file of known.results || []) knownProjectKeys.set(file.object_key, file);
  }
  return {
    ok: true,
    candidates: candidates.slice(0, 100).map((row) => {
      const projectKey = submissionObjectKey(row.project_url, row.student_id);
      const projectFile = projectKey ? knownProjectKeys.get(projectKey) : null;
      const projectFileIsRegistered = projectFile?.purpose === "submissions"
        && projectFile.student_id === row.student_id
        && (projectFile.retention_enrolment_id === row.enrolment_id
          || (projectFile.linked_type === "project_submission" && projectFile.linked_id === row.enrolment_id));
      return {
        enrolment_id: row.enrolment_id,
        student_id: row.student_id,
        student_name: row.student_name || "",
        course_slug: row.course_slug,
        course_title: row.course_title,
        completed_at: row.completed_at,
        expires_at: row.expires_at,
        assignment_file_count: Number(row.assignment_file_count || 0) + (projectKey && !projectFileIsRegistered ? 1 : 0),
        topic_progress_count: Number(row.topic_progress_count || 0),
        lms_progress_count: Number(row.lms_progress_count || 0),
        hold_reason: row.hold_reason || "",
        held_at: row.held_at || "",
      };
    }),
    has_more: candidates.length > 100,
  };
}

export async function setRetentionHold(db, enrolmentIdValue, shouldHold, reasonValue, actorValue) {
  const enrolmentId = cleanText(enrolmentIdValue, 80);
  if (!enrolmentId) return { ok: false, status: 400, message: "Choose an enrolment." };
  if (typeof shouldHold !== "boolean") {
    return { ok: false, status: 400, message: "Choose whether to place or clear the hold." };
  }
  const candidate = await db.prepare(
    `${RETENTION_CANDIDATE_SELECT} AND e.enrolment_id = ?`,
  ).bind(enrolmentId).first();
  if (!candidate) return { ok: false, status: 404, message: "This enrolment is not due for retention review." };

  if (shouldHold) {
    if (candidate.hold_reason) return { ok: false, status: 409, message: "This enrolment already has a retention hold." };
    const reason = cleanText(reasonValue, 200);
    if (reason.length < 3) return { ok: false, status: 400, message: "Enter a short reason for the hold." };
    const pending = await db.prepare(
      `SELECT 1 AS found FROM storage_objects
       WHERE purpose = 'submissions' AND student_id = ? AND status = 'delete_pending'
         AND (retention_enrolment_id = ?
           OR (linked_type = 'project_submission' AND linked_id = ?))
       LIMIT 1`,
    ).bind(candidate.student_id, enrolmentId, enrolmentId).first();
    if (pending) return { ok: false, status: 409, message: "A file cleanup is already in progress. Finish that cleanup before placing a hold." };
    await db.prepare(
      "INSERT INTO retention_holds (enrolment_id, reason, held_by) VALUES (?, ?, ?)",
    ).bind(enrolmentId, reason, cleanText(actorValue, 120) || "Owner").run();
    return { ok: true, message: "Retention hold placed." };
  }

  if (!candidate.hold_reason) return { ok: false, status: 409, message: "This enrolment does not have an active retention hold." };
  const released = await db.prepare(
    `UPDATE retention_holds SET released_by = ?, released_at = datetime('now')
     WHERE enrolment_id = ? AND released_at IS NULL`,
  ).bind(cleanText(actorValue, 120) || "Owner", enrolmentId).run();
  if (Number(released?.meta?.changes || 0) !== 1) {
    return { ok: false, status: 409, message: "The retention hold changed. Refresh the list and try again." };
  }
  return { ok: true, message: "Retention hold cleared." };
}

export async function approveRetentionCleanup(db, bucket, enrolmentIdValue) {
  const enrolmentId = cleanText(enrolmentIdValue, 80);
  if (!enrolmentId) return { ok: false, status: 400, message: "Choose an enrolment." };
  const candidate = await db.prepare(
    `${RETENTION_CANDIDATE_SELECT} AND e.enrolment_id = ?`,
  ).bind(enrolmentId).first();
  if (!candidate || !retentionRowHasTrackedData(candidate)) {
    return { ok: false, status: 404, message: "This enrolment has no due assignment files or course progress to clean up." };
  }
  if (candidate.hold_reason) return { ok: false, status: 409, message: "Clear the retention hold before approving cleanup." };

  const { results } = await db.prepare(
    `SELECT object_key, status, linked_type, linked_id, retention_enrolment_id
     FROM storage_objects
     WHERE purpose = 'submissions' AND student_id = ?
       AND status IN ('active', 'delete_pending')
       AND (retention_enrolment_id = ?
         OR (linked_type = 'project_submission' AND linked_id = ?)
         OR object_key = ?)
     ORDER BY object_key`,
  ).bind(
    candidate.student_id,
    enrolmentId,
    enrolmentId,
    submissionObjectKey(candidate.project_url, candidate.student_id) || "",
  ).all();
  const registeredFiles = results || [];
  if (registeredFiles.some((file) => (
    (file.linked_type && (
      file.linked_type !== "project_submission" || String(file.linked_id) !== enrolmentId
    ))
    || (file.retention_enrolment_id && file.retention_enrolment_id !== enrolmentId)
  ))) {
    return { ok: false, status: 409, message: "An assignment file is linked to other course work. Resolve that link before cleanup." };
  }

  const projectKey = submissionObjectKey(candidate.project_url, candidate.student_id);
  if (projectKey) {
    const sharedSubmission = await db.prepare(
      `SELECT 1 AS found FROM project_submissions
       WHERE enrolment_id != ? AND project_url IN (?, ?, ?) LIMIT 1`,
    ).bind(
      enrolmentId,
      candidate.project_url,
      `/api/portal/files/${encodeURIComponent(projectKey)}`,
      `/api/portal/files/${projectKey}`,
    ).first();
    if (sharedSubmission) {
      return { ok: false, status: 409, message: "This file is also attached to other course work. Resolve that link before cleanup." };
    }
  }
  const registeredKeys = new Set(registeredFiles.map((file) => file.object_key));
  if (projectKey && !registeredKeys.has(projectKey)) {
    const collision = await db.prepare(
      "SELECT purpose, student_id, retention_enrolment_id, linked_type, linked_id FROM storage_objects WHERE object_key = ?",
    ).bind(projectKey).first();
    if (collision && (
      collision.purpose !== "submissions"
      || collision.student_id !== candidate.student_id
      || (collision.retention_enrolment_id && collision.retention_enrolment_id !== enrolmentId)
      || (collision.linked_type && (
        collision.linked_type !== "project_submission" || collision.linked_id !== enrolmentId
      ))
    )) {
      return { ok: false, status: 409, message: "The submitted file is registered under a different owner or course. Resolve it before cleanup." };
    }
  }

  const targets = registeredFiles.map((file) => file.object_key);
  const isLegacyProjectFile = Boolean(projectKey && !registeredKeys.has(projectKey));
  if (isLegacyProjectFile) targets.push(projectKey);
  if (targets.length && (!bucket || typeof bucket.delete !== "function")) {
    return { ok: false, status: 503, message: "R2 storage is unavailable. Try again later." };
  }

  const eligible = `EXISTS (
    SELECT 1 FROM enrolments e
    WHERE e.enrolment_id = ? AND e.status = 'completed'
      AND date(e.completed_at, '+6 months') <= date('now')
      AND NOT EXISTS (
        SELECT 1 FROM retention_holds h
        WHERE h.enrolment_id = e.enrolment_id AND h.released_at IS NULL
      )
  )`;
  const prepareCleanup = registeredFiles.map((file) => db.prepare(
      `UPDATE storage_objects
       SET status = 'delete_pending', linked_type = NULL, linked_id = NULL,
           retention_enrolment_id = ?, updated_at = datetime('now')
       WHERE object_key = ? AND purpose = 'submissions' AND student_id = ?
         AND status IN ('active', 'delete_pending')
         AND (linked_type IS NULL OR (linked_type = 'project_submission' AND linked_id = ?))
         AND (retention_enrolment_id IS NULL OR retention_enrolment_id = ?)
         AND ${eligible}`,
    ).bind(enrolmentId, file.object_key, candidate.student_id, enrolmentId, enrolmentId, enrolmentId));
  if (isLegacyProjectFile) {
    prepareCleanup.push(db.prepare(
      `INSERT INTO storage_objects
       (object_key, purpose, uploader_type, uploader_id, original_name, content_type, size_bytes,
        student_id, course_slug, retention_enrolment_id, status)
       SELECT ?, 'submissions', 'student', ?, 'Legacy assignment file', 'application/octet-stream', 0, ?, ?, ?, 'delete_pending'
       WHERE ${eligible}`,
    ).bind(projectKey, candidate.student_id, candidate.student_id, candidate.course_slug, enrolmentId, enrolmentId));
  }
  if (projectKey) {
    prepareCleanup.push(db.prepare(
      `UPDATE project_submissions SET project_url = ''
       WHERE enrolment_id = ? AND project_url IN (?, ?, ?)
         AND ${eligible}`,
    ).bind(
      enrolmentId,
      candidate.project_url,
      `/api/portal/files/${encodeURIComponent(projectKey)}`,
      `/api/portal/files/${projectKey}`,
      enrolmentId,
    ));
  }
  if (prepareCleanup.length) {
    await db.batch(prepareCleanup);
    const pendingRows = await db.prepare(
      `SELECT object_key FROM storage_objects
       WHERE purpose = 'submissions' AND student_id = ?
         AND retention_enrolment_id = ? AND status = 'delete_pending'
         AND object_key IN (${targets.map(() => "?").join(", ")})`,
    ).bind(candidate.student_id, enrolmentId, ...targets).all();
    const pendingKeys = new Set((pendingRows.results || []).map((file) => file.object_key));
    if (targets.some((key) => !pendingKeys.has(key))) {
      return { ok: false, status: 409, message: "A file or hold changed during cleanup. Refresh the list before trying again." };
    }
  }

  let deletedFiles = 0;
  let pendingFiles = 0;
  for (const key of targets) {
    try {
      await bucket.delete(key);
    } catch (error) {
      console.error("Approved assignment retention deletion failed:", error);
      pendingFiles += 1;
      continue;
    }

    try {
      await db.prepare(
        `DELETE FROM storage_objects
         WHERE object_key = ? AND purpose = 'submissions' AND student_id = ?
           AND retention_enrolment_id = ? AND status = 'delete_pending'`,
      ).bind(key, candidate.student_id, enrolmentId).run();
      deletedFiles += 1;
    } catch (error) {
      console.error("Approved assignment retention registry cleanup failed:", error);
      pendingFiles += 1;
    }
  }

  const remaining = await db.prepare(
    `SELECT object_key FROM storage_objects
     WHERE purpose = 'submissions' AND student_id = ? AND retention_enrolment_id = ?
       AND status IN ('active', 'delete_pending')`,
  ).bind(candidate.student_id, enrolmentId).all();
  const remainingProject = await db.prepare(
    "SELECT project_url FROM project_submissions WHERE enrolment_id = ? LIMIT 1",
  ).bind(enrolmentId).first();
  const remainingProjectKey = submissionObjectKey(remainingProject?.project_url, candidate.student_id);
  const remainingKeys = new Set((remaining.results || []).map((file) => file.object_key));
  const hasLegacyFile = Boolean(remainingProjectKey && !remainingKeys.has(remainingProjectKey));

  let topicTicksDeleted = 0;
  let lmsTicksDeleted = 0;
  if (!remainingKeys.size && !hasLegacyFile) {
    const progressResults = await db.batch([
      db.prepare(
        `DELETE FROM topic_progress
         WHERE enrolment_id = ?
           AND EXISTS (
             SELECT 1 FROM enrolments e
             WHERE e.enrolment_id = ? AND e.status = 'completed'
               AND date(e.completed_at, '+6 months') <= date('now')
               AND NOT EXISTS (
                 SELECT 1 FROM retention_holds h
                 WHERE h.enrolment_id = e.enrolment_id AND h.released_at IS NULL
               )
           )`,
      ).bind(enrolmentId, enrolmentId),
      db.prepare(
        `DELETE FROM lms_progress
         WHERE account_id = (SELECT account_id FROM students WHERE student_id = ?)
           AND lesson_id IN (
             SELECT ll.id FROM lms_lessons ll
             JOIN lms_modules lm ON lm.id = ll.module_id
             WHERE lm.course_slug = ?
           )
           AND NOT EXISTS (
             SELECT 1 FROM enrolments other
             WHERE other.student_id = ? AND other.course_slug = ?
               AND other.enrolment_id != ?
           )
           AND EXISTS (
             SELECT 1 FROM enrolments e
             WHERE e.enrolment_id = ? AND e.status = 'completed'
               AND date(e.completed_at, '+6 months') <= date('now')
               AND NOT EXISTS (
                 SELECT 1 FROM retention_holds h
                 WHERE h.enrolment_id = e.enrolment_id AND h.released_at IS NULL
               )
           )`,
      ).bind(
        candidate.student_id,
        candidate.course_slug,
        candidate.student_id,
        candidate.course_slug,
        enrolmentId,
        enrolmentId,
      ),
    ]);
    topicTicksDeleted = Number(progressResults?.[0]?.meta?.changes || 0);
    lmsTicksDeleted = Number(progressResults?.[1]?.meta?.changes || 0);
  }

  const message = pendingFiles
    ? `${pendingFiles} assignment file(s) could not be fully removed. Course progress was kept; approve cleanup again after the R2 issue is resolved.`
    : `Retention cleanup finished. Removed ${deletedFiles} assignment file(s) and ${topicTicksDeleted + lmsTicksDeleted} course progress tick(s).`;
  return {
    ok: true,
    message,
    deleted_files: deletedFiles,
    pending_files: pendingFiles,
    topic_ticks_deleted: topicTicksDeleted,
    lms_ticks_deleted: lmsTicksDeleted,
  };
}

/** Resolve the session for a live lesson, creating one when a new time is given. */
async function resolveLiveSession(db, slug, body, title, durationMinutes) {
  const sessionId = toInt(body.session_id, 0);
  if (sessionId > 0) {
    const session = await db
      .prepare("SELECT id FROM webinar_sessions WHERE id = ? AND cancelled_at IS NULL")
      .bind(sessionId)
      .first();
    if (!session) return { ok: false, message: "Pick a live class that is scheduled." };
    return { ok: true, sessionId: Number(session.id) };
  }
  const rawAt = cleanText(body.session_at, 40);
  if (!rawAt) return { ok: false, message: "Pick a live class or set a date and time for a new one." };
  const start = new Date(rawAt);
  if (Number.isNaN(start.getTime())) return { ok: false, message: "Choose a valid date and time for the live class." };
  if (start.getTime() < Date.now() - 60 * 1000) {
    return { ok: false, message: "Choose a time in the future for the live class." };
  }
  const result = await scheduleWebinarSession(db, {
    createNew: true,
    title: title || `${await getCourseTitle(db, slug)} live class`,
    scheduledAt: start,
    durationMinutes: durationMinutes || 60,
    maxRegistrants: 0,
    isPaid: false,
    priceCents: 0,
  }).catch((error) => {
    console.error("lms live session create failed:", error);
    return { ok: false, reason: "unavailable" };
  });
  if (!result.ok) {
    if (result.reason === "live") {
      return { ok: false, status: 409, message: "End the live class that is running before scheduling a new one." };
    }
    return { ok: false, status: 503, message: "Could not create the live class right now. Try again." };
  }
  return { ok: true, sessionId: Number(result.session?.id || 0) };
}

export async function addLesson(db, body) {
  const moduleId = toInt(body.module_id, 0);
  const module = await getModule(db, moduleId);
  if (!module) return { ok: false, status: 404, message: "Module not found." };
  if (!(await isKnownCourse(db, module.course_slug))) return { ok: false, status: 400, message: "Unknown course." };

  const title = cleanText(body.title, 160);
  if (title.length < 2) return { ok: false, status: 400, message: "Enter a lesson title." };
  const kind = LESSON_KINDS.has(body.kind) ? body.kind : "text";
  const bodyField = cleanRichField(body.body, 8000, body.body_format === "html" ? "html" : "text");
  if (!bodyField.ok) return { ok: false, status: 400, message: bodyField.message };
  const text = bodyField.value;
  const bodyFormat = bodyField.format;
  const duration = body.duration_minutes === "" || body.duration_minutes == null ? null : Math.min(600, Math.max(0, toInt(body.duration_minutes, 0)));
  const published = boolInt(body.published);

  let resourceUrl = null;
  let sessionId = null;
  let registeredFileKey = null;
  if (kind === "live") {
    const resolved = await resolveLiveSession(db, module.course_slug, body, title, duration);
    if (!resolved.ok) return { ok: false, status: resolved.status || 400, message: resolved.message };
    sessionId = resolved.sessionId;
  } else {
    const checked = validateResource(module.course_slug, kind, body.resource_url);
    if (!checked.ok) return { ok: false, status: 400, message: checked.message };
    resourceUrl = checked.value;
    if (kind === "file") {
      const file = await getRegisteredLessonFile(db, module.course_slug, resourceUrl);
      if (!file.ok) return { ok: false, status: 400, message: file.message };
      registeredFileKey = file.key;
    }
  }

  const last = await db
    .prepare("SELECT COALESCE(MAX(position), 0) AS pos FROM lms_lessons WHERE module_id = ?")
    .bind(module.id)
    .first();
  const position = Number(last?.pos || 0) + 1;
  const statements = [
    db.prepare(
      `INSERT INTO lms_lessons
         (module_id, title, kind, body, body_format, resource_url, session_id, duration_minutes, position, published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(module.id, title, kind, text, bodyFormat, resourceUrl, sessionId, duration, position, published),
  ];
  if (registeredFileKey) {
    statements.push(db.prepare(
      `UPDATE storage_objects
       SET linked_type = 'lms_lesson', linked_id = CAST(last_insert_rowid() AS TEXT), updated_at = datetime('now')
       WHERE object_key = ? AND status = 'active'`,
    ).bind(registeredFileKey));
  }
  const results = await db.batch(statements);

  const lesson = await getLesson(db, Number(results?.[0]?.meta?.last_row_id || 0));
  return {
    ok: true,
    message: published ? "Lesson added and published." : "Lesson added as a draft.",
    lesson,
  };
}

export async function updateLesson(db, body) {
  const lesson = await getLesson(db, body.id);
  if (!lesson) return { ok: false, status: 404, message: "Lesson not found." };

  const title = body.title === undefined ? lesson.title : cleanText(body.title, 160);
  if (title.length < 2) return { ok: false, status: 400, message: "Enter a lesson title." };
  const kind = body.kind === undefined ? lesson.kind : LESSON_KINDS.has(body.kind) ? body.kind : lesson.kind;
  let text = lesson.body;
  let bodyFormat = lesson.body_format === "html" ? "html" : "text";
  if (body.body !== undefined || body.body_format !== undefined) {
    const bodyField = cleanRichField(
      body.body === undefined ? lesson.body : body.body,
      8000,
      (body.body_format === undefined ? lesson.body_format : body.body_format) === "html" ? "html" : "text",
    );
    if (!bodyField.ok) return { ok: false, status: 400, message: bodyField.message };
    text = bodyField.value;
    bodyFormat = bodyField.format;
  }
  const duration =
    body.duration_minutes === undefined
      ? lesson.duration_minutes
      : body.duration_minutes === "" || body.duration_minutes == null
        ? null
        : Math.min(600, Math.max(0, toInt(body.duration_minutes, 0)));
  const published = body.published === undefined ? Number(lesson.published || 0) : boolInt(body.published);

  let resourceUrl = lesson.resource_url || null;
  let sessionId = lesson.session_id || null;
  let registeredFileKey = null;
  if (kind === "live") {
    const sessionChanged = body.session_id !== undefined || body.session_at !== undefined;
    if (sessionChanged || !sessionId) {
      const resolved = await resolveLiveSession(db, lesson.course_slug, body, title, duration);
      if (!resolved.ok) return { ok: false, status: resolved.status || 400, message: resolved.message };
      sessionId = resolved.sessionId;
    }
    resourceUrl = null;
  } else {
    sessionId = null;
    if (body.resource_url !== undefined || body.kind !== undefined) {
      const checked = validateResource(lesson.course_slug, kind, body.resource_url ?? lesson.resource_url);
      if (!checked.ok) return { ok: false, status: 400, message: checked.message };
      resourceUrl = checked.value;
    }
    if (kind === "file") {
      const file = await getRegisteredLessonFile(db, lesson.course_slug, resourceUrl, lesson.id);
      if (!file.ok) return { ok: false, status: 400, message: file.message };
      registeredFileKey = file.key;
    }
  }

  const statements = [
    db.prepare(
      `UPDATE lms_lessons
       SET title = ?, kind = ?, body = ?, body_format = ?, resource_url = ?, session_id = ?, duration_minutes = ?, published = ?
       WHERE id = ?`,
    )
      .bind(title, kind, text, bodyFormat, resourceUrl, sessionId, duration, published, lesson.id),
    db.prepare(
      `UPDATE storage_objects
       SET linked_type = NULL, linked_id = NULL, updated_at = datetime('now')
       WHERE linked_type = 'lms_lesson' AND linked_id = ?`,
    ).bind(String(lesson.id)),
  ];
  if (registeredFileKey) {
    statements.push(db.prepare(
      `UPDATE storage_objects
       SET linked_type = 'lms_lesson', linked_id = ?, updated_at = datetime('now')
       WHERE object_key = ? AND status = 'active'`,
    ).bind(String(lesson.id), registeredFileKey));
  }
  await db.batch(statements);

  const updated = await getLesson(db, lesson.id);
  return { ok: true, message: "Lesson saved.", lesson: updated };
}

export async function moveLesson(db, body) {
  const lesson = await getLesson(db, body.id);
  if (!lesson) return { ok: false, status: 404, message: "Lesson not found." };
  const dir = body.direction === "up" ? -1 : 1;
  const { results } = await db
    .prepare("SELECT id FROM lms_lessons WHERE module_id = ? ORDER BY position ASC, id ASC")
    .bind(lesson.module_id)
    .all();
  const list = results || [];
  const index = list.findIndex((row) => Number(row.id) === Number(lesson.id));
  const swapWith = index + dir;
  if (index === -1 || swapWith < 0 || swapWith >= list.length) {
    return { ok: true, message: "Lesson order unchanged." };
  }
  [list[index], list[swapWith]] = [list[swapWith], list[index]];
  await db.batch(
    list.map((row, i) => db.prepare("UPDATE lms_lessons SET position = ? WHERE id = ?").bind(i + 1, row.id)),
  );
  return { ok: true, message: "Lesson order saved." };
}

/** Save a new lesson order inside one module. The ids must match the lessons in the module. */
export async function reorderLessons(db, body) {
  const moduleId = toInt(body.module_id, 0);
  const module = await getModule(db, moduleId);
  if (!module) return { ok: false, status: 404, message: "Module not found." };
  const { results } = await db
    .prepare("SELECT id FROM lms_lessons WHERE module_id = ? ORDER BY position ASC, id ASC")
    .bind(moduleId)
    .all();
  const current = (results || []).map((row) => Number(row.id));
  const ids = (Array.isArray(body.ids) ? body.ids : []).map((value) => Number(value));
  const valid =
    ids.length === current.length &&
    new Set(ids).size === ids.length &&
    ids.every((id) => Number.isInteger(id) && current.includes(id));
  if (!valid) return { ok: false, status: 400, message: "The lesson list changed. Reload and try again." };
  if (ids.every((id, i) => id === current[i])) return { ok: true, message: "Lesson order unchanged." };
  await db.batch(
    ids.map((id, i) => db.prepare("UPDATE lms_lessons SET position = ? WHERE id = ?").bind(i + 1, id)),
  );
  return { ok: true, message: "Lesson order saved." };
}

export async function deleteLesson(db, body) {
  const lesson = await getLesson(db, body.id);
  if (!lesson) return { ok: false, status: 404, message: "Lesson not found." };
  await db.batch([
    db.prepare("DELETE FROM lms_progress WHERE lesson_id = ?").bind(lesson.id),
    db.prepare(
      `UPDATE storage_objects
       SET linked_type = NULL, linked_id = NULL, updated_at = datetime('now')
       WHERE linked_type = 'lms_lesson' AND linked_id = ?`,
    ).bind(String(lesson.id)),
    db.prepare("DELETE FROM lms_lessons WHERE id = ?").bind(lesson.id),
  ]);
  return { ok: true, message: "Lesson deleted." };
}

/* ------------------------------------------------------------------ */
/* Class groups and learners                                           */
/* ------------------------------------------------------------------ */

export async function listLearners(db, slug) {
  const { results } = await db
    .prepare(
      `SELECT e.enrolment_id, e.student_id, e.course_slug, e.status, e.group_id, e.total_fee_kobo,
              e.enrolled_at, s.name, s.email, s.account_id, g.name AS group_name,
              COALESCE((
                SELECT SUM(CASE WHEN l.kind IN ('payment', 'waiver') THEN l.amount_kobo
                                WHEN l.kind = 'refund' THEN -l.amount_kobo ELSE 0 END)
                FROM ledger_entries l WHERE l.enrolment_id = e.enrolment_id
              ), 0) AS settled_kobo
       FROM enrolments e
       JOIN students s ON s.student_id = e.student_id
       LEFT JOIN lms_groups g ON g.id = e.group_id
       WHERE e.course_slug = ? AND e.status IN ('active', 'completed')
       ORDER BY s.name ASC, e.enrolment_id ASC`,
    )
    .bind(slug)
    .all();
  return (results || []).map((row) => ({
    enrolment_id: row.enrolment_id,
    student_id: row.student_id,
    status: row.status,
    group_id: row.group_id == null ? null : Number(row.group_id),
    group_name: row.group_name || null,
    name: row.name,
    email: row.email || "",
    account_id: row.account_id == null ? null : Number(row.account_id),
    total_fee: Math.round(Number(row.total_fee_kobo || 0) / 100),
    paid: Math.round(Number(row.settled_kobo || 0) / 100),
    balance_due: Math.max(0, Math.round((Number(row.total_fee_kobo || 0) - Number(row.settled_kobo || 0)) / 100)),
  }));
}

/** Groups, learners, instructors and live lessons for the Classes view. */
export async function getGroupsView(db, slug, scope = {}) {
  const role = scope?.role || "owner";
  const staffId = scope?.staffId || null;
  let groupSql = `SELECT g.id, g.course_slug, g.name, g.start_date, g.schedule, g.instructor_staff_id,
              g.mode, g.capacity, g.status, st.name AS instructor_name,
              (SELECT COUNT(*) FROM enrolments e WHERE e.group_id = g.id) AS member_count
       FROM lms_groups g
       LEFT JOIN staff st ON st.staff_id = g.instructor_staff_id
       WHERE g.course_slug = ?`;
  let groupBinds = [slug];
  if (role === "instructor" && staffId) {
    groupSql += " AND g.instructor_staff_id = ?";
    groupBinds.push(staffId);
  }
  groupSql += " ORDER BY g.id DESC";
  const { results: groups } = await db
    .prepare(groupSql)
    .bind(...groupBinds)
    .all();
  const { results: instructors } = await db
    .prepare("SELECT staff_id, name, role FROM staff WHERE active = 1 AND role IN ('owner', 'instructor') ORDER BY name ASC")
    .all();
  const { results: liveLessons } = await db
    .prepare(
      `SELECT l.id, l.title, l.session_id, l.duration_minutes, s.status AS session_status,
              s.scheduled_at AS session_scheduled_at, s.scheduled_end_at AS session_scheduled_end_at,
              s.cancelled_at AS session_cancelled_at
       FROM lms_lessons l
       JOIN lms_modules m ON m.id = l.module_id
       LEFT JOIN webinar_sessions s ON s.id = l.session_id
       WHERE m.course_slug = ? AND l.kind = 'live' AND l.session_id IS NOT NULL
       ORDER BY s.scheduled_at DESC, l.id DESC`,
    )
    .bind(slug)
    .all();
  const { results: extraClasses } = await db
    .prepare(
      `SELECT cs.id, cs.title, cs.session_id, cs.group_id, cs.published, g.name AS group_name,
              s.status AS session_status, s.scheduled_at AS session_scheduled_at,
              s.scheduled_end_at AS session_scheduled_end_at, s.cancelled_at AS session_cancelled_at
       FROM lms_course_sessions cs
       LEFT JOIN webinar_sessions s ON s.id = cs.session_id
       LEFT JOIN lms_groups g ON g.id = cs.group_id
       WHERE cs.course_slug = ?
       ORDER BY cs.id ASC`,
    )
    .bind(slug)
    .all();
  let moduleRows;
  try {
    const res = await db
      .prepare("SELECT id, title, position, published, unlock_at, unlock_after_days FROM lms_modules WHERE course_slug = ? ORDER BY position ASC, id ASC")
      .bind(slug)
      .all();
    moduleRows = res?.results || [];
  } catch {
    const res = await db
      .prepare("SELECT id, title, position, published FROM lms_modules WHERE course_slug = ? ORDER BY position ASC, id ASC")
      .bind(slug)
      .all();
    moduleRows = res?.results || [];
  }

  const liveClasses = [
    ...(liveLessons || []).map((lesson) => ({
      source: "lesson",
      id: Number(lesson.id),
      session_id: Number(lesson.session_id),
      title: lesson.title,
      duration_minutes: lesson.duration_minutes == null ? null : Number(lesson.duration_minutes),
      group_id: null,
      group_name: null,
      published: true,
      state: staffLiveState(lesson),
      session_status: lesson.session_status || null,
      session_cancelled_at: lesson.session_cancelled_at || null,
      scheduled_at: lesson.session_scheduled_at || null,
      scheduled_end_at: lesson.session_scheduled_end_at || null,
      when: formatWhen(lesson.session_scheduled_at),
    })),
    ...(extraClasses || []).map((row) => ({
      source: "extra",
      id: Number(row.id),
      session_id: Number(row.session_id),
      title: row.title,
      duration_minutes: null,
      group_id: row.group_id == null ? null : Number(row.group_id),
      group_name: row.group_name || null,
      published: Number(row.published || 0) === 1,
      state: staffLiveState(row),
      session_status: row.session_status || null,
      session_cancelled_at: row.session_cancelled_at || null,
      scheduled_at: row.session_scheduled_at || null,
      scheduled_end_at: row.session_scheduled_end_at || null,
      when: formatWhen(row.session_scheduled_at),
    })),
  ].sort((a, b) => {
    const rank = { live: 0, scheduled: 1, ended: 2, cancelled: 3 };
    const diff = (rank[a.state] ?? 9) - (rank[b.state] ?? 9);
    if (diff !== 0) return diff;
    const ta = parseSqlUtc(a.scheduled_at)?.getTime() || 0;
    const tb = parseSqlUtc(b.scheduled_at)?.getTime() || 0;
    return a.state === "live" || a.state === "scheduled" ? ta - tb : tb - ta;
  });

  return {
    groups: (groups || []).map((group) => ({
      ...group,
      id: Number(group.id),
      capacity: group.capacity == null ? null : Number(group.capacity),
      member_count: Number(group.member_count || 0),
    })),
    learners: await listLearners(db, slug),
    instructors: instructors || [],
    modules: (moduleRows || []).map((row) => ({
      id: Number(row.id),
      title: row.title,
      published: Number(row.published || 0) === 1,
    })),
    liveLessons: (liveLessons || []).map((lesson) => ({
      id: Number(lesson.id),
      title: lesson.title,
      session_id: Number(lesson.session_id),
      session_status: lesson.session_status || null,
      session_cancelled_at: lesson.session_cancelled_at || null,
      scheduled_at: lesson.session_scheduled_at || null,
      scheduled_end_at: lesson.session_scheduled_end_at || null,
      when: formatWhen(lesson.session_scheduled_at),
    })),
    liveClasses,
  };
}

function staffLiveState(row) {
  if (row.session_cancelled_at) return "cancelled";
  if (row.session_status === "live") return "live";
  if (row.session_status === "ended") return "ended";
  return "scheduled";
}

export async function saveGroup(db, body) {
  const id = toInt(body.id, 0);
  const name = cleanText(body.name, 120);
  if (name.length < 2) return { ok: false, status: 400, message: "Enter a group name." };
  const startDate = dateOnly(body.start_date);
  if (cleanText(body.start_date, 20) && !startDate) {
    return { ok: false, status: 400, message: "Enter the start date as YYYY-MM-DD." };
  }
  const schedule = cleanText(body.schedule, 200) || null;
  const mode = cleanText(body.mode, 60) || null;
  const capacity = body.capacity === "" || body.capacity == null ? null : Math.max(0, toInt(body.capacity, 0));
  const status = GROUP_STATUSES.has(body.status) ? body.status : "active";

  let instructorId = cleanText(body.instructor_staff_id, 40) || null;
  if (instructorId) {
    const staff = await db
      .prepare("SELECT staff_id FROM staff WHERE staff_id = ? AND active = 1")
      .bind(instructorId)
      .first();
    if (!staff) return { ok: false, status: 400, message: "Choose a staff member from the list." };
  } else {
    instructorId = null;
  }

  if (id > 0) {
    const existing = await db.prepare("SELECT id FROM lms_groups WHERE id = ?").bind(id).first();
    if (!existing) return { ok: false, status: 404, message: "Group not found." };
    await db
      .prepare(
        `UPDATE lms_groups
         SET name = ?, start_date = ?, schedule = ?, instructor_staff_id = ?, mode = ?, capacity = ?, status = ?
         WHERE id = ?`,
      )
      .bind(name, startDate, schedule, instructorId, mode, capacity, status, id)
      .run();
    return { ok: true, message: "Group saved.", group: { id } };
  }

  const slug = cleanText(body.course_slug, 80).toLowerCase();
  if (!(await isKnownCourse(db, slug))) return { ok: false, status: 400, message: "Choose a course from the catalogue." };
  const inserted = await db
    .prepare(
      `INSERT INTO lms_groups
         (course_slug, name, start_date, schedule, instructor_staff_id, mode, capacity, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(slug, name, startDate, schedule, instructorId, mode, capacity, status)
    .run();
  return {
    ok: true,
    message: "Group created.",
    group: { id: Number(inserted?.meta?.last_row_id || 0), course_slug: slug, name },
  };
}

/** Put the chosen learners in one group and take the rest out of it. */
export async function assignGroup(db, body) {
  const groupId = toInt(body.group_id, 0);
  const group = await db.prepare("SELECT id, course_slug FROM lms_groups WHERE id = ?").bind(groupId).first();
  if (!group) return { ok: false, status: 404, message: "Group not found." };

  const raw = Array.isArray(body.enrolment_ids) ? body.enrolment_ids : [];
  const wanted = [...new Set(raw.map((value) => cleanText(value, 60)).filter(Boolean))].slice(0, 1000);

  const { results: current } = await db
    .prepare("SELECT enrolment_id FROM enrolments WHERE course_slug = ? AND group_id = ?")
    .bind(group.course_slug, groupId)
    .all();
  const before = new Set((current || []).map((row) => row.enrolment_id));

  if (wanted.length) {
    const placeholders = wanted.map(() => "?").join(", ");
    const { results: allowed } = await db
      .prepare(
        `SELECT enrolment_id FROM enrolments
         WHERE course_slug = ? AND status IN ('active', 'completed') AND enrolment_id IN (${placeholders})`,
      )
      .bind(group.course_slug, ...wanted)
      .all();
    const valid = new Set((allowed || []).map((row) => row.enrolment_id));
    if (valid.size !== wanted.length) {
      return { ok: false, status: 400, message: "Some learners are not enrolled in this course." };
    }
  }

  const statements = [];
  for (const enrolmentId of before) {
    if (!wanted.includes(enrolmentId)) {
      statements.push(db.prepare("UPDATE enrolments SET group_id = NULL WHERE enrolment_id = ?").bind(enrolmentId));
    }
  }
  for (const enrolmentId of wanted) {
    statements.push(
      db.prepare("UPDATE enrolments SET group_id = ? WHERE enrolment_id = ? AND course_slug = ?")
        .bind(groupId, enrolmentId, group.course_slug),
    );
  }
  if (statements.length) await db.batch(statements);

  return { ok: true, message: `Group updated: ${wanted.length} learner${wanted.length === 1 ? "" : "s"} in ${group.course_slug}.`, count: wanted.length };
}

/* ------------------------------------------------------------------ */
/* Course live classes (schedule, reschedule, cancel, host, end)        */
/* ------------------------------------------------------------------ */

async function getClassTarget(db, slug, source, id) {
  if (source === "lesson") {
    return db
      .prepare(
        `SELECT l.id, l.session_id, l.title, l.published, l.module_id, m.course_slug
         FROM lms_lessons l JOIN lms_modules m ON m.id = l.module_id
         WHERE l.id = ? AND l.kind = 'live' AND l.session_id IS NOT NULL AND m.course_slug = ?`,
      )
      .bind(Number(id), slug)
      .first();
  }
  if (source === "extra") {
    return db
      .prepare(
        "SELECT id, session_id, title, group_id, published, course_slug FROM lms_course_sessions WHERE id = ? AND course_slug = ?",
      )
      .bind(Number(id), slug)
      .first();
  }
  return null;
}

/** Which course owns a live session (through a live lesson or an extra class)? */
async function getSessionOwner(db, sessionId) {
  return db
    .prepare(
      `SELECT course_slug, source, item_id FROM (
         SELECT m.course_slug AS course_slug, 'lesson' AS source, l.id AS item_id
         FROM lms_lessons l JOIN lms_modules m ON m.id = l.module_id
         WHERE l.session_id = ? AND l.kind = 'live'
         UNION ALL
         SELECT cs.course_slug AS course_slug, 'extra' AS source, cs.id AS item_id
         FROM lms_course_sessions cs WHERE cs.session_id = ?
       ) LIMIT 1`,
    )
    .bind(Number(sessionId), Number(sessionId))
    .first();
}

function classDuration(value) {
  if (value === "" || value == null) return 60;
  return Math.min(480, Math.max(15, toInt(value, 60)));
}

function parseClassStart(value) {
  const text = cleanText(value, 40);
  if (!text) return { ok: false, message: "Choose a date and time for the class." };
  const start = new Date(text);
  if (Number.isNaN(start.getTime())) return { ok: false, message: "Choose a valid date and time for the class." };
  if (start.getTime() < Date.now() - 60 * 1000) {
    return { ok: false, message: "Choose a time in the future for the class." };
  }
  return { ok: true, start };
}

/** Schedule a live class: inside a module as a live lesson, or as an extra class. */
export async function scheduleClass(db, body) {
  const slug = cleanText(body.course_slug, 80).toLowerCase();
  if (!(await isKnownCourse(db, slug))) return { ok: false, status: 400, message: "Unknown course." };
  const title = cleanText(body.title, 120);
  if (title.length < 2) return { ok: false, status: 400, message: "Enter a class title." };
  const parsed = parseClassStart(body.session_at);
  if (!parsed.ok) return { ok: false, status: 400, message: parsed.message };
  const duration = classDuration(body.duration_minutes);
  const published = body.published === undefined ? 1 : boolInt(body.published);

  const moduleId = toInt(body.module_id, 0);
  let moduleRow = null;
  if (moduleId > 0) {
    moduleRow = await getModule(db, moduleId);
    if (!moduleRow || moduleRow.course_slug !== slug) {
      return { ok: false, status: 400, message: "Choose a module from this course." };
    }
  }

  let groupId = null;
  if (!moduleRow) {
    const wantedGroup = toInt(body.group_id, 0);
    if (wantedGroup > 0) {
      const group = await db.prepare("SELECT id, course_slug FROM lms_groups WHERE id = ?").bind(wantedGroup).first();
      if (!group || group.course_slug !== slug) {
        return { ok: false, status: 400, message: "Choose a group from this course." };
      }
      groupId = wantedGroup;
    }
  }

  const created = await scheduleWebinarSession(db, {
    createNew: true,
    title,
    scheduledAt: parsed.start,
    durationMinutes: duration,
    maxRegistrants: 0,
    isPaid: false,
    priceCents: 0,
  }).catch((error) => {
    console.error("lms class schedule failed:", error);
    return { ok: false, reason: "unavailable" };
  });
  if (!created?.ok || !created.session?.id) {
    if (created?.reason === "live") {
      return { ok: false, status: 409, message: "A live class is running now. End it before you schedule a new one." };
    }
    return { ok: false, status: 503, message: "Could not schedule the live class right now. Try again." };
  }
  const sessionId = Number(created.session.id);

  if (moduleRow) {
    const last = await db
      .prepare("SELECT COALESCE(MAX(position), 0) AS pos FROM lms_lessons WHERE module_id = ?")
      .bind(moduleRow.id)
      .first();
    const position = Number(last?.pos || 0) + 1;
    const inserted = await db
      .prepare(
        `INSERT INTO lms_lessons
           (module_id, title, kind, body, resource_url, session_id, duration_minutes, position, published)
         VALUES (?, ?, 'live', NULL, NULL, ?, ?, ?, ?)`,
      )
      .bind(moduleRow.id, title, sessionId, duration, position, published)
      .run();
    return {
      ok: true,
      message: published ? "Live class scheduled and added to the module." : "Live class scheduled as a draft lesson.",
      source: "lesson",
      id: Number(inserted?.meta?.last_row_id || 0),
      session_id: sessionId,
    };
  }

  const inserted = await db
    .prepare(
      "INSERT INTO lms_course_sessions (course_slug, session_id, group_id, title, published) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(slug, sessionId, groupId, title, published)
    .run();
  return {
    ok: true,
    message: groupId ? "Live class scheduled for the group." : "Live class scheduled for the whole course.",
    source: "extra",
    id: Number(inserted?.meta?.last_row_id || 0),
    session_id: sessionId,
  };
}

/** Change the title, time, duration, group or visibility of a scheduled class. */
export async function updateClass(db, body) {
  const slug = cleanText(body.course_slug, 80).toLowerCase();
  if (!(await isKnownCourse(db, slug))) return { ok: false, status: 400, message: "Unknown course." };
  const source = body.source === "extra" ? "extra" : "lesson";
  const id = toInt(body.id, 0);
  const target = await getClassTarget(db, slug, source, id);
  if (!target) return { ok: false, status: 404, message: "Live class not found for this course." };

  const session = await getWebinarSessionById(db, target.session_id);
  if (!session) return { ok: false, status: 404, message: "Live class not found." };
  if (session.status === "live") {
    return { ok: false, status: 409, message: "This class is live. End it before you change the details." };
  }
  if (session.status !== "scheduled") {
    return { ok: false, status: 409, message: "Only a scheduled class can be changed." };
  }
  if (session.cancelled_at) {
    return { ok: false, status: 409, message: "This class was cancelled. Schedule a new class instead." };
  }

  const title = cleanText(body.title, 120);
  if (title.length < 2) return { ok: false, status: 400, message: "Enter a class title." };
  const parsed = parseClassStart(body.session_at);
  if (!parsed.ok) return { ok: false, status: 400, message: parsed.message };
  const duration = classDuration(body.duration_minutes);

  const updated = await scheduleWebinarSession(db, {
    sessionId: Number(session.id),
    title,
    scheduledAt: parsed.start,
    durationMinutes: duration,
    maxRegistrants: Number(session.max_registrants || 0),
    isPaid: false,
    priceCents: 0,
  }).catch((error) => {
    console.error("lms class update failed:", error);
    return { ok: false };
  });
  if (!updated?.ok) {
    return { ok: false, status: 503, message: "Could not update the live class right now. Try again." };
  }

  const published = body.published === undefined ? Number(target.published || 0) : boolInt(body.published);
  if (source === "lesson") {
    await db
      .prepare("UPDATE lms_lessons SET title = ?, duration_minutes = ?, published = ? WHERE id = ?")
      .bind(title, duration, published, id)
      .run();
  } else {
    let groupId = target.group_id == null ? null : Number(target.group_id);
    if (body.group_id !== undefined) {
      const wantedGroup = toInt(body.group_id, 0);
      if (wantedGroup > 0) {
        const group = await db.prepare("SELECT id, course_slug FROM lms_groups WHERE id = ?").bind(wantedGroup).first();
        if (!group || group.course_slug !== slug) {
          return { ok: false, status: 400, message: "Choose a group from this course." };
        }
        groupId = wantedGroup;
      } else {
        groupId = null;
      }
    }
    await db
      .prepare("UPDATE lms_course_sessions SET title = ?, group_id = ?, published = ? WHERE id = ?")
      .bind(title, groupId, published, id)
      .run();
  }
  return { ok: true, message: "Live class updated.", source, id, session_id: Number(session.id) };
}

/** Cancel a scheduled class so it never runs. */
export async function cancelClass(db, body) {
  const slug = cleanText(body.course_slug, 80).toLowerCase();
  if (!(await isKnownCourse(db, slug))) return { ok: false, status: 400, message: "Unknown course." };
  const source = body.source === "extra" ? "extra" : "lesson";
  const id = toInt(body.id, 0);
  const target = await getClassTarget(db, slug, source, id);
  if (!target) return { ok: false, status: 404, message: "Live class not found for this course." };
  const result = await cancelWebinarSession(db, Number(target.session_id));
  if (!result.ok) {
    if (result.reason === "live") {
      return { ok: false, status: 409, message: "This class is live. End it instead of cancelling it." };
    }
    if (result.reason === "already") {
      return { ok: false, status: 409, message: "This class is already cancelled." };
    }
    return { ok: false, status: 404, message: "Only a scheduled class can be cancelled." };
  }
  return { ok: true, message: "Live class cancelled. Learners will see that it was cancelled." };
}

/** Course context for one live class (staff host room header). */
export async function getLiveSessionContext(db, sessionId) {
  const id = Number(sessionId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const owner = await getSessionOwner(db, id);
  if (!owner) return null;
  const row = await db
    .prepare("SELECT course_slug, title, is_custom FROM lms_courses WHERE course_slug = ?")
    .bind(owner.course_slug)
    .first()
    .catch(() => null);
  const known = config.courseCatalog?.[owner.course_slug]?.title;
  const custom = Number(row?.is_custom || 0) === 1;
  return {
    courseSlug: owner.course_slug,
    source: owner.source,
    courseTitle: custom ? (row?.title || owner.course_slug) : (known || row?.title || owner.course_slug),
  };
}

/** Start (if needed) and mint a moderator seat for the staff host room. */
export async function hostClass(env, staffSession, body) {
  const db = env.DB;
  const sessionId = toInt(body.session_id, 0);
  const owner = await getSessionOwner(db, sessionId);
  if (!owner) return { ok: false, status: 404, message: "Live class not found." };
  const session = await getWebinarSessionById(db, sessionId);
  if (!session) return { ok: false, status: 404, message: "Live class not found." };
  if (session.cancelled_at) return { ok: false, status: 409, message: "This class was cancelled." };
  if (session.status === "ended") {
    return { ok: false, status: 409, message: "This class has ended. Schedule a new class to run it again." };
  }

  const live = await db
    .prepare("SELECT id FROM webinar_sessions WHERE status = 'live' ORDER BY id DESC LIMIT 1")
    .first()
    .catch(() => null);
  if (live && Number(live.id) !== sessionId) {
    return { ok: false, status: 409, message: "Another live class is running. End it before you start this one." };
  }
  if (!jaasReady(env)) {
    return {
      ok: false,
      status: 503,
      message: `The live room is not set up yet. Missing: ${jaasMissing(env).join(", ")}.`,
    };
  }

  const name = staffSession.name || staffSession.actor || "OCATECH staff";
  const email = staffSession.email || "staff@ocatech.com.ng";
  let seat;
  try {
    seat = await mintWebinarJwt(env, { name, email, role: "moderator" });
  } catch (error) {
    console.error("lms host token failed:", error);
    return { ok: false, status: 500, message: "Could not open the host room. Please try again." };
  }

  if (session.status !== "live") {
    const started = await startWebinarSession(db, {
      hostEmail: email,
      title: session.title,
      sessionId,
    }).catch((error) => {
      console.error("lms class start failed:", error);
      return null;
    });
    if (!started || Number(started.id) !== sessionId) {
      return { ok: false, status: 409, message: "Could not start this class right now. Check for another live class and try again." };
    }
  } else {
    await db
      .prepare("UPDATE webinar_sessions SET last_activity_at = datetime('now') WHERE id = ?")
      .bind(sessionId)
      .run()
      .catch(() => {});
  }

  const current = await getWebinarSessionById(db, sessionId).catch(() => null);
  return {
    ok: true,
    status: "live",
    token: seat.token,
    domain: seat.domain,
    room: seat.room,
    role: seat.role,
    name,
    title: session.title,
    sessionId,
    startedAt: current?.started_at || null,
    expiresIn: seat.expiresIn,
  };
}

/** End a live class from the staff host room. */
export async function endClass(db, body) {
  const sessionId = toInt(body.session_id, 0);
  const owner = await getSessionOwner(db, sessionId);
  if (!owner) return { ok: false, status: 404, message: "Live class not found." };
  const session = await getWebinarSessionById(db, sessionId);
  if (!session) return { ok: false, status: 404, message: "Live class not found." };
  if (session.status !== "live") {
    return { ok: false, status: 409, message: "This class is not live." };
  }
  await endWebinarSession(db);
  try {
    await db
      .prepare("UPDATE class_status SET status = 'ended', ended_at = datetime('now'), updated_at = datetime('now') WHERE id = 1")
      .run();
  } catch {}
  return { ok: true, message: "Live class ended." };
}

/* ------------------------------------------------------------------ */
/* Live class attendance                                               */
/* ------------------------------------------------------------------ */

function sessionDate(session) {
  const text = session?.scheduled_at || session?.started_at || "";
  const match = String(text).match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : new Date().toISOString().slice(0, 10);
}

/** Attendance for one live lesson: course learners, manual status and webinar joiners. */
export async function getLiveAttendance(db, slug, sessionId) {
  const id = toInt(sessionId, 0);
  const session = await db
    .prepare(
      `SELECT s.id, s.title, s.status, s.scheduled_at, s.scheduled_end_at, s.started_at, s.cancelled_at
       FROM webinar_sessions s
       WHERE s.id = ? AND (
         EXISTS (
           SELECT 1 FROM lms_lessons l JOIN lms_modules m ON m.id = l.module_id
           WHERE l.session_id = s.id AND l.kind = 'live' AND m.course_slug = ?
         )
         OR EXISTS (
           SELECT 1 FROM lms_course_sessions cs
           WHERE cs.session_id = s.id AND cs.course_slug = ?
         )
       )
       LIMIT 1`,
    )
    .bind(id, slug, slug)
    .first();
  if (!session) return null;

  const date = sessionDate(session);
  const learners = await listLearners(db, slug);
  const { results: marks } = await db
    .prepare(
      `SELECT a.enrolment_id, a.status FROM attendance a
       JOIN enrolments e ON e.enrolment_id = a.enrolment_id
       WHERE e.course_slug = ? AND a.date = ?`,
    )
    .bind(slug, date)
    .all();
  const markMap = new Map((marks || []).map((row) => [row.enrolment_id, row.status]));

  const { results: joined } = await db
    .prepare("SELECT name, email, joined_at FROM webinar_attendance WHERE session_id = ? ORDER BY joined_at ASC")
    .bind(id)
    .all();
  const joinedEmails = new Set((joined || []).map((row) => String(row.email || "").trim().toLowerCase()));

  return {
    session: {
      id: Number(session.id),
      title: session.title,
      status: session.cancelled_at ? "cancelled" : session.status,
      date,
      scheduled_at: session.scheduled_at || null,
      when: formatWhen(session.scheduled_at),
    },
    learners: learners.map((learner) => ({
      ...learner,
      attendance_status: markMap.get(learner.enrolment_id) || "unrecorded",
      joined_online: joinedEmails.has(String(learner.email || "").trim().toLowerCase()),
    })),
    online: (joined || []).map((row) => ({ name: row.name || "", email: row.email || "", joined_at: row.joined_at || "" })),
  };
}

export async function markAttendance(db, body) {
  const slug = cleanText(body.course_slug, 80).toLowerCase();
  if (!(await isKnownCourse(db, slug))) return { ok: false, status: 400, message: "Unknown course." };
  const sessionId = toInt(body.session_id, 0);
  const session = await db
    .prepare(
      `SELECT s.id, s.scheduled_at, s.started_at
       FROM webinar_sessions s
       WHERE s.id = ? AND (
         EXISTS (
           SELECT 1 FROM lms_lessons l JOIN lms_modules m ON m.id = l.module_id
           WHERE l.session_id = s.id AND l.kind = 'live' AND m.course_slug = ?
         )
         OR EXISTS (
           SELECT 1 FROM lms_course_sessions cs
           WHERE cs.session_id = s.id AND cs.course_slug = ?
         )
       )
       LIMIT 1`,
    )
    .bind(sessionId, slug, slug)
    .first();
  if (!session) return { ok: false, status: 404, message: "Live class not found for this course." };

  const date = dateOnly(body.date) || sessionDate(session);
  const raw = Array.isArray(body.records) ? body.records : [];
  if (!raw.length) return { ok: false, status: 400, message: "Choose at least one learner." };

  const statements = [];
  let saved = 0;
  for (const item of raw.slice(0, 1000)) {
    const enrolmentId = cleanText(item?.enrolment_id, 60);
    const status = ATTENDANCE_STATUSES.has(item?.status) ? item.status : null;
    if (!enrolmentId || !status) continue;
    const enrolment = await db
      .prepare("SELECT enrolment_id, student_id FROM enrolments WHERE enrolment_id = ? AND course_slug = ?")
      .bind(enrolmentId, slug)
      .first();
    if (!enrolment) continue;
    statements.push(
      db
        .prepare(
          `INSERT INTO attendance (student_id, enrolment_id, date, status)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(enrolment_id, date) DO UPDATE SET status = excluded.status`,
        )
        .bind(enrolment.student_id, enrolmentId, date, status),
    );
    saved += 1;
  }
  if (!statements.length) return { ok: false, status: 400, message: "No valid attendance rows were sent." };
  await db.batch(statements);
  return { ok: true, message: `Attendance saved for ${saved} learner${saved === 1 ? "" : "s"} on ${date}.`, saved, date };
}

/* ------------------------------------------------------------------ */
/* Reports                                                             */
/* ------------------------------------------------------------------ */

export async function reviewProject(db, body) {
  const slug = cleanText(body.course_slug, 80).toLowerCase();
  if (!(await isKnownCourse(db, slug))) return { ok: false, status: 400, message: "Choose a course from the catalogue." };
  const enrolmentId = cleanText(body.enrolment_id, 60);
  if (!enrolmentId) return { ok: false, status: 400, message: "Choose a learner submission." };
  const rawStatus = cleanText(body.status, 30);
  const status = rawStatus === "approved" ? "approved" : rawStatus === "revision_requested" || rawStatus === "needs_work" ? "revision_requested" : "";
  if (!status) return { ok: false, status: 400, message: "Choose Approve or Needs work." };
  const feedback = cleanText(body.feedback ?? body.trainer_feedback, 500);
  if (status === "revision_requested" && !feedback) {
    return { ok: false, status: 400, message: "Add a short feedback note so the learner knows what to fix." };
  }
  const row = await db
    .prepare(
      `SELECT p.enrolment_id FROM project_submissions p
       JOIN enrolments e ON e.enrolment_id = p.enrolment_id
       WHERE p.enrolment_id = ? AND e.course_slug = ?`,
    )
    .bind(enrolmentId, slug)
    .first();
  if (!row) return { ok: false, status: 404, message: "Project submission not found for this course." };
  await db
    .prepare(
      "UPDATE project_submissions SET status = ?, trainer_feedback = ?, reviewed_at = datetime('now') WHERE enrolment_id = ?",
    )
    .bind(status, feedback || null, enrolmentId)
    .run();
  return {
    ok: true,
    status,
    enrolment_id: enrolmentId,
    message: status === "approved" ? "Project approved." : "Marked as needs work. The learner will see your feedback.",
  };
}

/** Issue a certificate for one enrolment after the shared rule check passes. */
export async function issueCertificateForEnrolment(db, body) {
  const slug = cleanText(body.course_slug, 80).toLowerCase();
  if (!(await isKnownCourse(db, slug))) return { ok: false, status: 400, message: "Choose a course from the catalogue." };
  const enrolmentId = cleanText(body.enrolment_id, 60);
  if (!enrolmentId) return { ok: false, status: 400, message: "Choose a learner." };
  const row = await db
    .prepare("SELECT enrolment_id FROM enrolments WHERE enrolment_id = ? AND course_slug = ?")
    .bind(enrolmentId, slug)
    .first();
  if (!row) return { ok: false, status: 404, message: "Enrolment not found for this course." };
  return issueCertificate(db, { enrolmentId: row.enrolment_id });
}

export async function getCourseReport(db, slug) {
  const learners = await listLearners(db, slug);
  const settings = (await getCourseCertificateSettings(db, slug)) || {
    course_slug: slug,
    require_lessons: 1,
    require_project: 0,
    require_exam: 0,
    require_fees: 0,
    project_published: 0,
  };
  const reportTree = await getCourseTree(db, slug);

  const certificateReadiness = [];
  for (const row of learners) {
    const fee = {
      key: row.balance_due > 0 ? "due" : "paid",
      label:
        row.balance_due > 0
          ? `Balance due: ₦${row.balance_due.toLocaleString("en-NG")}`
          : row.total_fee > 0
            ? "Paid in full"
            : "No fee on record",
      balance: row.balance_due,
    };
    const eligibility = await getCertificateEligibility(db, {
      enrolment: {
        enrolment_id: row.enrolment_id,
        student_id: row.student_id,
        course_slug: slug,
        course_title: settings?.title || (await getCourseTitle(db, slug)),
        total_fee_kobo: row.total_fee * 100,
        status: row.status,
      },
      settings,
      tree: reportTree,
      fee,
      accountId: row.account_id,
    });
    certificateReadiness.push({
      enrolment_id: row.enrolment_id,
      student_id: row.student_id,
      name: row.name,
      status: row.status,
      group_name: row.group_name,
      lessons_done: eligibility.lessons.done,
      lessons_total: eligibility.lessons.total,
      project_status: eligibility.project?.status || null,
      project_status_label: projectStatusLabel(eligibility.project?.status || null),
      fees_label: fee.label,
      balance_due: row.balance_due,
      eligible: eligibility.eligible,
      missing: eligibility.missing,
      certificate_code: eligibility.certificate?.code || null,
      certificate_issued_on: eligibility.certificate?.issued_on || null,
    });
  }

  const { results: projectRows } = await db
    .prepare(
      `SELECT p.enrolment_id, p.student_id, st.name, p.project_title, p.project_url, p.notes,
              p.status, p.trainer_feedback, p.submitted_at, p.reviewed_at
       FROM project_submissions p
       JOIN enrolments e ON e.enrolment_id = p.enrolment_id
       JOIN students st ON st.student_id = e.student_id
       WHERE e.course_slug = ?
       ORDER BY CASE WHEN p.status = 'pending' THEN 0 ELSE 1 END, p.submitted_at DESC`,
    )
    .bind(slug)
    .all();
  const active = learners.filter((row) => row.status === "active");
  const completed = learners.filter((row) => row.status === "completed");

  const moduleRow = await db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN published = 1 THEN 1 ELSE 0 END) AS published
       FROM lms_modules WHERE course_slug = ?`,
    )
    .bind(slug)
    .first();
  const lessonRow = await db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN l.published = 1 AND m.published = 1 THEN 1 ELSE 0 END) AS published
       FROM lms_lessons l JOIN lms_modules m ON m.id = l.module_id
       WHERE m.course_slug = ?`,
    )
    .bind(slug)
    .first();

  const nextClass = await db
    .prepare(
      `SELECT * FROM (
         SELECT l.id AS lesson_id, l.title AS title, s.id AS session_id, s.status AS status,
                s.scheduled_at AS scheduled_at, s.scheduled_end_at AS scheduled_end_at
         FROM lms_lessons l
         JOIN lms_modules m ON m.id = l.module_id
         JOIN webinar_sessions s ON s.id = l.session_id
         WHERE m.course_slug = ? AND l.kind = 'live' AND l.published = 1 AND m.published = 1
           AND s.cancelled_at IS NULL AND (s.status = 'live' OR (s.status = 'scheduled' AND s.scheduled_at >= datetime('now', '-30 minutes')))
         UNION ALL
         SELECT NULL AS lesson_id, cs.title AS title, s.id AS session_id, s.status AS status,
                s.scheduled_at AS scheduled_at, s.scheduled_end_at AS scheduled_end_at
         FROM lms_course_sessions cs
         JOIN webinar_sessions s ON s.id = cs.session_id
         WHERE cs.course_slug = ? AND cs.published = 1
           AND s.cancelled_at IS NULL AND (s.status = 'live' OR (s.status = 'scheduled' AND s.scheduled_at >= datetime('now', '-30 minutes')))
       )
       ORDER BY CASE WHEN status = 'live' THEN 0 ELSE 1 END, scheduled_at ASC, session_id ASC
       LIMIT 1`,
    )
    .bind(slug, slug)
    .first();

  const { results: groupRows } = await db
    .prepare(
      `SELECT g.id, g.name, g.status,
              (SELECT COUNT(*) FROM enrolments e WHERE e.group_id = g.id) AS member_count
       FROM lms_groups g WHERE g.course_slug = ? ORDER BY g.id DESC`,
    )
    .bind(slug)
    .all();

  const { results: quizRows } = await db
    .prepare(
      `SELECT a.id, a.title, a.kind, a.published,
              (SELECT COUNT(*) FROM lms_questions q WHERE q.assessment_id = a.id) AS question_count,
              (SELECT COUNT(*) FROM lms_attempts at WHERE at.assessment_id = a.id AND at.status = 'submitted') AS attempts,
              (SELECT COUNT(*) FROM lms_attempts at WHERE at.assessment_id = a.id AND at.status = 'submitted' AND at.passed = 1) AS passed
       FROM lms_assessments a
       WHERE a.course_slug = ?
       ORDER BY a.position ASC, a.id ASC`,
    )
    .bind(slug)
    .all();
  const quizItems = (quizRows || []).map((row) => ({
    id: Number(row.id),
    title: row.title,
    kind: row.kind,
    published: Number(row.published || 0) === 1,
    question_count: Number(row.question_count || 0),
    attempts: Number(row.attempts || 0),
    passed: Number(row.passed || 0),
  }));
  const examItems = quizItems.filter((item) => item.kind === "exam" && item.published);
  const examAttempts = examItems.reduce((sum, item) => sum + item.attempts, 0);
  const examPassed = examItems.reduce((sum, item) => sum + item.passed, 0);
  const quizSummary = {
    total: quizItems.length,
    published: quizItems.filter((item) => item.published).length,
    attempts: examAttempts,
    passed: examPassed,
    pass_rate: examAttempts ? Math.round((examPassed / examAttempts) * 100) : null,
    items: quizItems,
  };

  // Activity report: time spent is an estimate from lesson pages that were
  // open. It is not proof of attendance.
  const { results: learnerActivityRows } = await db
    .prepare(
      `SELECT a.account_id, acc.name, COUNT(*) AS lessons_viewed,
              SUM(a.seconds_spent) AS seconds, MAX(a.last_viewed_at) AS last_viewed_at
       FROM lms_activity a
       JOIN accounts acc ON acc.id = a.account_id
       JOIN lms_lessons l ON l.id = a.lesson_id
       JOIN lms_modules m ON m.id = l.module_id
       WHERE m.course_slug = ? AND m.published = 1 AND l.published = 1
       GROUP BY a.account_id, acc.name
       ORDER BY seconds DESC, acc.name ASC`,
    )
    .bind(slug)
    .all();
  const { results: lessonActivityRows } = await db
    .prepare(
      `SELECT l.id AS lesson_id, l.title, m.title AS module_title,
              COUNT(*) AS learners, SUM(a.seconds_spent) AS seconds
       FROM lms_activity a
       JOIN lms_lessons l ON l.id = a.lesson_id
       JOIN lms_modules m ON m.id = l.module_id
       WHERE m.course_slug = ? AND m.published = 1 AND l.published = 1
       GROUP BY l.id, l.title, m.title, m.position, m.id, l.position
       ORDER BY m.position ASC, m.id ASC, l.position ASC, l.id ASC`,
    )
    .bind(slug)
    .all();
  const activityLearners = (learnerActivityRows || []).map((row) => ({
    account_id: Number(row.account_id),
    name: row.name,
    lessons_viewed: Number(row.lessons_viewed || 0),
    seconds_spent: Number(row.seconds || 0),
    last_viewed_at: row.last_viewed_at || null,
  }));
  const activityLessons = (lessonActivityRows || []).map((row) => ({
    lesson_id: Number(row.lesson_id),
    title: row.title,
    module_title: row.module_title,
    learners: Number(row.learners || 0),
    seconds_spent: Number(row.seconds || 0),
  }));
  const activity = {
    learners: activityLearners,
    lessons: activityLessons,
    total_seconds: activityLearners.reduce((sum, row) => sum + row.seconds_spent, 0),
  };

  const totalBilled = learners.reduce((sum, row) => sum + row.total_fee, 0);
  const totalPaid = learners.reduce((sum, row) => sum + row.paid, 0);
  const totalDue = learners.reduce((sum, row) => sum + row.balance_due, 0);

  return {
    slug,
    title: await getCourseTitle(db, slug),
    enrolled: learners.length,
    active: active.length,
    completed: completed.length,
    fees: {
      billed: totalBilled,
      paid: totalPaid,
      due: totalDue,
      learners_with_balance: learners.filter((row) => row.balance_due > 0).length,
    },
    modules: {
      total: Number(moduleRow?.total || 0),
      published: Number(moduleRow?.published || 0),
    },
    lessons: {
      total: Number(lessonRow?.total || 0),
      published: Number(lessonRow?.published || 0),
    },
    quiz_pass_rate: quizSummary.pass_rate,
    quizzes: quizSummary,
    next_class: nextClass
      ? {
          lesson_id: nextClass.lesson_id ? Number(nextClass.lesson_id) : null,
          session_id: Number(nextClass.session_id),
          title: nextClass.title,
          status: nextClass.status,
          when: formatWhen(nextClass.scheduled_at),
          scheduled_at: nextClass.scheduled_at || null,
        }
      : null,
    groups: (groupRows || []).map((row) => ({
      id: Number(row.id),
      name: row.name,
      status: row.status,
      member_count: Number(row.member_count || 0),
    })),
    project: {
      title: settings.project_title || "",
      instructions: settings.project_instructions || "",
      instructions_format: settings.project_instructions_format === "html" ? "html" : "text",
      due_date: settings.project_due_date || "",
      published: Number(settings.project_published || 0) === 1,
    },
    rule: {
      note: settings.certificate_rule || "",
      require_lessons: flagOr(settings.require_lessons, 1) === 1,
      require_project: flagOr(settings.require_project, 0) === 1,
      require_exam: flagOr(settings.require_exam, 0) === 1,
      require_fees: flagOr(settings.require_fees, 0) === 1,
    },
    certificate_readiness: certificateReadiness,
    activity,
    projects: (projectRows || []).map((row) => ({
      enrolment_id: row.enrolment_id,
      student_id: row.student_id,
      name: row.name,
      project_title: row.project_title,
      project_url: row.project_url,
      notes: row.notes || "",
      status: row.status,
      status_label: projectStatusLabel(row.status),
      trainer_feedback: row.trainer_feedback || "",
      submitted_at: row.submitted_at || null,
      reviewed_at: row.reviewed_at || null,
    })),
    generated_at: new Date().toISOString(),
  };
}

/** CSV rows for one course report: one row per learner. */
export async function courseReportCsv(db, slug) {
  const report = await getCourseReport(db, slug);
  const learners = await listLearners(db, slug);
  const header = [
    "course",
    "learner",
    "student_id",
    "email",
    "status",
    "group",
    "total_fee",
    "paid",
    "balance_due",
    "enrolled_at",
  ];
  const rows = learners.map((row) => [
    report.title,
    row.name,
    row.student_id,
    row.email,
    row.status,
    row.group_name || "",
    row.total_fee,
    row.paid,
    row.balance_due,
    row.enrolled_at || "",
  ]);
  return { report, header, rows };
}

/** Kept for callers that need the UTC ISO time for a scheduled class. */
export function isScheduledLater(value) {
  const date = parseSqlUtc(value);
  return Boolean(date && date.getTime() > Date.now());
}
