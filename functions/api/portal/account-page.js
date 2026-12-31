// Worker-rendered learner account pages (Phase 3.6b):
//   GET  /portal/ , /portal/courses/ , /portal/certificates/ , /portal/profile/
//   POST /portal/profile/ (details, password, email change)
//   POST /portal/logout (form sign-out)

import { COOKIE_NAME, clearSessionCookie, getCookie, isSameOrigin } from "../../lib/auth.js";
import { deleteAccountSession, findAccountById } from "../../lib/accounts.js";
import {
  getCourseTree,
  getDoneSet,
  getFeeStatus,
  getLmsHome,
  resolveLmsAccount,
} from "../../lib/lms.js";
import { getCertificateEligibility } from "../../lib/lms-certificates.js";
import { getAccountQuizzes } from "../../lib/lms-quizzes.js";
import {
  htmlResponse,
  redirectResponse,
  renderMessagePage,
} from "../../lib/lms-player.js";
import {
  renderAccountHome,
  renderCertificatesPage,
  renderMyCoursesPage,
  renderProfilePage,
  renderQuizzesPage,
} from "../../lib/lms-account-html.js";
import {
  changeAccountPassword,
  confirmEmailChange,
  requestEmailChange,
  updateProfileDetails,
} from "../../lib/lms-profile.js";

function signedOutRedirect(request) {
  const url = new URL(request.url);
  const location = new URL(`/portal/login/?next=${encodeURIComponent(url.pathname + url.search)}`, request.url).toString();
  return redirectResponse(location);
}

function inactivePage() {
  return htmlResponse(
    renderMessagePage({
      heading: "Account not active",
      text: "Your account is disabled. Please contact the centre for help.",
    }),
    403,
  );
}

async function getLinkedStudent(db, accountId) {
  return db
    .prepare("SELECT student_id, name, phone, email, account_id FROM students WHERE account_id = ? LIMIT 1")
    .bind(accountId)
    .first()
    .catch(() => null);
}

async function certificateItems(db, account, courses) {
  const items = [];
  for (const course of courses) {
    if (!course.published) continue;
    const tree = await getCourseTree(db, course.slug);
    const doneSet = await getDoneSet(db, account.id, tree.lessons.map((lesson) => lesson.id));
    const enrolment = {
      enrolment_id: course.enrolment_id,
      student_id: course.student_id,
      course_slug: course.slug,
      course_title: course.title,
      total_fee_kobo: course.total_fee_kobo,
    };
    const fee = await getFeeStatus(db, enrolment);
    const state = await getCertificateEligibility(db, {
      enrolment,
      settings: await db
        .prepare(
          `SELECT course_slug, delivery, sequential, certificate_rule, published, summary, updated_at,
                  project_title, project_instructions, project_due_date, project_published,
                  require_lessons, require_project, require_exam, require_fees
           FROM lms_courses WHERE course_slug = ?`,
        )
        .bind(course.slug)
        .first(),
      tree,
      doneSet,
      fee,
    });
    items.push({
      slug: course.slug,
      title: course.title,
      course_url: `/portal/courses/${encodeURIComponent(course.slug)}/`,
      certificate: state.certificate,
      eligible: state.eligible,
      missing: state.missing,
    });
  }
  return items;
}

export async function onRequestGet(context) {
  const { request, env, params } = context;
  if (!env?.DB) return htmlResponse("<h1>Service unavailable</h1>", 503);

  const account = await resolveLmsAccount(request, env);
  if (!account) return signedOutRedirect(request);
  if (account.status && account.status !== "active") return inactivePage();

  const url = new URL(request.url);
  const page = String(params?.page || "home").toLowerCase();
  const notice = String(url.searchParams.get("saved") || url.searchParams.get("sent") || "").slice(0, 30);
  const error = String(url.searchParams.get("error") || "").slice(0, 40);

  if (page === "courses") {
    const home = await getLmsHome(env.DB, account);
    return htmlResponse(renderMyCoursesPage({ account, courses: home.courses || [] }));
  }

  if (page === "quizzes") {
    const groups = await getAccountQuizzes(env.DB, account);
    return htmlResponse(renderQuizzesPage({ groups, account }));
  }

  if (page === "certificates") {
    const home = await getLmsHome(env.DB, account);
    const items = await certificateItems(env.DB, account, home.courses || []);
    return htmlResponse(renderCertificatesPage({ items, account }));
  }

  if (page === "profile") {
    const tab = String(url.searchParams.get("tab") || "details").slice(0, 20);
    const student = await getLinkedStudent(env.DB, account.id);
    return htmlResponse(renderProfilePage({ account, student, tab, notice, error }));
  }

  const home = await getLmsHome(env.DB, account);
  const items = await certificateItems(env.DB, account, home.courses || []);
  const certificateSummary = {
    issued: items.filter((item) => item.certificate).length,
    ready: items.filter((item) => item.eligible && !item.certificate).length,
  };
  return htmlResponse(renderAccountHome({ account, home, certificateSummary, notice, error }));
}

export async function onRequestPostProfile(context) {
  const { request, env } = context;
  if (!env?.DB) return htmlResponse("<h1>Service unavailable</h1>", 503);
  if (!isSameOrigin(request)) {
    return htmlResponse("<h1>Request blocked</h1>", 403);
  }
  const account = await resolveLmsAccount(request, env);
  if (!account) return signedOutRedirect(request);
  if (account.status && account.status !== "active") return inactivePage();

  let form;
  try {
    form = await request.formData();
  } catch {
    return redirectResponse("/portal/profile/?tab=details&error=name", 303);
  }
  const action = String(form.get("action") || "").slice(0, 30);
  const rawToken = getCookie(request, COOKIE_NAME);

  if (action === "details") {
    const result = await updateProfileDetails(env.DB, account, {
      name: form.get("name"),
      phone: form.get("phone"),
    });
    return redirectResponse(
      result.ok
        ? "/portal/profile/?tab=details&saved=details"
        : `/portal/profile/?tab=details&error=${encodeURIComponent(result.error || "name")}`,
      303,
    );
  }

  if (action === "password") {
    const result = await changeAccountPassword(env.DB, account, rawToken, {
      currentPassword: String(form.get("current_password") || ""),
      newPassword: String(form.get("new_password") || ""),
      confirmPassword: String(form.get("confirm_password") || ""),
    });
    return redirectResponse(
      result.ok
        ? "/portal/profile/?tab=password&saved=password"
        : `/portal/profile/?tab=password&error=${encodeURIComponent(result.error || "password_weak")}`,
      303,
    );
  }

  if (action === "email-request") {
    const result = await requestEmailChange(env, account, {
      currentPassword: String(form.get("current_password") || ""),
      newEmail: String(form.get("new_email") || ""),
    });
    return redirectResponse(
      result.ok
        ? "/portal/profile/?tab=access&sent=email_sent"
        : `/portal/profile/?tab=access&error=${encodeURIComponent(result.error || "email_unavailable")}`,
      303,
    );
  }

  if (action === "email-confirm") {
    const fresh = await findAccountById(env.DB, account.id);
    const result = await confirmEmailChange(env, fresh || account, rawToken, {
      code: String(form.get("code") || ""),
    });
    return redirectResponse(
      result.ok
        ? "/portal/profile/?tab=access&saved=email"
        : `/portal/profile/?tab=access&error=${encodeURIComponent(result.error || "email_code")}`,
      303,
    );
  }

  return redirectResponse("/portal/profile/?tab=details", 303);
}

export async function onRequestPostLogout(context) {
  const { request, env } = context;
  if (env?.DB) {
    const token = getCookie(request, COOKIE_NAME);
    if (token) await deleteAccountSession(env.DB, token);
  }
  return new Response(null, {
    status: 303,
    headers: {
      Location: "/portal/login/",
      "Set-Cookie": clearSessionCookie(),
      "Cache-Control": "no-store",
    },
  });
}
