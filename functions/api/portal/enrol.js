// Learner enrolment page: /portal/enrol/?course={slug}
// Works without JavaScript. Free courses enrol at once. Paid courses go to
// Paystack for the full price saved on the course.

import { isSameOrigin } from "../../lib/auth.js";
import {
  enrolFree,
  formatNaira,
  getAnyEnrolment,
  getOpenCourse,
  priceLabel,
  startPaidEnrolment,
} from "../../lib/lms-enrol.js";
import { resolveLmsAccount } from "../../lib/lms.js";
import {
  esc,
  htmlResponse,
  layout,
  redirectResponse,
  renderMessagePage,
} from "../../lib/lms-player.js";

function errorMessage(code) {
  if (code === "phone") return "Enter a valid Nigerian phone number, for example 08012345678.";
  if (code === "phone_taken") return "That phone number is already on another student record. Speak to the front desk.";
  if (code === "withdrawn") return "This course is not active on your record. Speak to the front desk.";
  if (code === "paystack") return "Online card payment is not available right now. Pay at the centre desk or message us on WhatsApp.";
  if (code === "paid") return "This course is paid. Pay the course price to enrol.";
  if (code === "free") return "This course is free. Use the free enrolment button.";
  return "Could not start your enrolment. Please try again.";
}

async function linkedStudent(db, accountId) {
  return db
    .prepare("SELECT student_id, phone FROM students WHERE account_id = ? LIMIT 1")
    .bind(accountId)
    .first()
    .catch(() => null);
}

function renderEnrolPage({ account, course, student, hasPaystack, error = "" }) {
  const paid = Number(course.fee_kobo || 0) > 0;
  const price = paid ? formatNaira(course.fee_naira) : "Free";
  const next = `/portal/enrol/?course=${encodeURIComponent(course.slug)}`;
  const errorHtml = error ? `<p class="alert-box alert-error" role="alert">${esc(errorMessage(error))}</p>` : "";
  const phoneValue = esc(account.phone || student?.phone || "");
  const phoneField = student
    ? ""
    : `<div class="form-group">
        <label for="enrol-phone">Phone number *</label>
        <input type="tel" id="enrol-phone" name="phone" maxlength="30" autocomplete="tel" inputmode="tel" required placeholder="08012345678" value="${phoneValue}">
        <small class="form-help">Used on your student record. Nigerian number, for example 08012345678.</small>
      </div>`;
  let actionHtml = "";
  if (!paid) {
    actionHtml = `<form method="post" action="/portal/enrol/?course=${esc(encodeURIComponent(course.slug))}" class="admin-form-grid">
      <input type="hidden" name="course" value="${esc(course.slug)}">
      ${phoneField}
      <div class="form-group-btn">
        <button type="submit" class="button">Enrol free</button>
      </div>
    </form>`;
  } else if (hasPaystack) {
    actionHtml = `<form method="post" action="/portal/enrol/?course=${esc(encodeURIComponent(course.slug))}" class="admin-form-grid">
      <input type="hidden" name="course" value="${esc(course.slug)}">
      ${phoneField}
      <div class="form-group-btn">
        <button type="submit" class="button">Pay ${esc(price)} and enrol</button>
      </div>
    </form>
    <p class="text-muted">You pay the full course price once. Your course opens as soon as payment is confirmed.</p>`;
  } else {
    const waText = encodeURIComponent(`Hello OCATECH, I want to enrol in ${course.title}.`);
    actionHtml = `<p class="alert-box alert-info" role="status">Online card payment is not set up right now. Pay at the centre desk or message us on WhatsApp to enrol.</p>
      <p><a class="button" href="https://wa.me/2348165321429?text=${waText}" target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a></p>
      <p><a class="text-link" href="/contact/">See contact details</a></p>`;
  }

  const inner = `<section class="page-head wrap portal-hero">
  <div class="portal-head-row">
    <div>
      <span class="eyebrow">Enrolment</span>
      <h1>${esc(course.title)}</h1>
      <p class="section-lead">${paid ? `Course price: ${esc(price)}` : "This course is free."}</p>
    </div>
  </div>
</section>
<section class="section">
  <div class="wrap portal-wrap">
    <div class="portal-section-card">
      ${errorHtml}
      <p><strong>Signed in as ${esc(account.name || account.email)}.</strong></p>
      ${paid
        ? `<p>Pay the full price once with Paystack. Your enrolment opens after payment is confirmed. You can also pay at the centre desk.</p>`
        : `<p>Enrol now and start the lessons at once. No payment is needed.</p>`}
      ${actionHtml}
      <p class="text-muted">Already enrolled? <a class="text-link" href="/portal/courses/">Go to My courses</a>.</p>
    </div>
  </div>
</section>`;
  return layout({ title: `Enrol in ${course.title}`, inner, activeNav: "courses" });
}

function signedOutRedirect(request, url) {
  const next = `${url.pathname}${url.search}`;
  return redirectResponse(new URL(`/portal/login/?next=${encodeURIComponent(next)}`, request.url).toString());
}

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!env?.DB) return htmlResponse("<h1>Service unavailable</h1>", 503);
  const url = new URL(request.url);
  const account = await resolveLmsAccount(request, env);
  if (!account) return signedOutRedirect(request, url);
  if (account.status && account.status !== "active") {
    return htmlResponse(renderMessagePage({ heading: "Account not active", text: "Your account is disabled. Please contact the centre for help." }), 403);
  }

  const slug = String(url.searchParams.get("course") || "").toLowerCase().slice(0, 80);
  if (!slug) {
    return htmlResponse(renderMessagePage({ heading: "Choose a course", text: "Open a course from the catalogue, then choose Enrol." }), 400);
  }
  const course = await getOpenCourse(env.DB, slug);
  if (!course) {
    return htmlResponse(renderMessagePage({ heading: "Course not open", text: "This course is not open for enrolment yet. Please check the catalogue." }), 404);
  }

  const student = await linkedStudent(env.DB, account.id);
  if (student) {
    const existing = await getAnyEnrolment(env.DB, student.student_id, slug);
    if (existing && (existing.status === "active" || existing.status === "completed")) {
      return redirectResponse(`/portal/courses/${encodeURIComponent(slug)}/`, 303);
    }
  }

  const error = String(url.searchParams.get("error") || "").slice(0, 30);
  const hasPaystack = Boolean((env.PAYSTACK_SECRET_KEY || "").trim());
  return htmlResponse(renderEnrolPage({ account, course, student, hasPaystack, error }));
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env?.DB) return htmlResponse("<h1>Service unavailable</h1>", 503);
  const url = new URL(request.url);
  const account = await resolveLmsAccount(request, env);
  if (!account) return signedOutRedirect(request, url);
  if (account.status && account.status !== "active") {
    return htmlResponse(renderMessagePage({ heading: "Account not active", text: "Your account is disabled. Please contact the centre for help." }), 403);
  }
  if (!isSameOrigin(request)) {
    return htmlResponse("<h1>Request blocked</h1>", 403);
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return redirectResponse("/portal/enrol/?error=unknown", 303);
  }
  const slug = String(form.get("course") || url.searchParams.get("course") || "").toLowerCase().slice(0, 80);
  const phone = String(form.get("phone") || "").slice(0, 30);
  const course = await getOpenCourse(env.DB, slug);
  if (!course) {
    return htmlResponse(renderMessagePage({ heading: "Course not open", text: "This course is not open for enrolment yet. Please check the catalogue." }), 404);
  }

  const result = Number(course.fee_kobo || 0) > 0
    ? await startPaidEnrolment(env, account, course, phone)
    : await enrolFree(env.DB, account, course, phone);

  if (result.ok) {
    const target = result.redirect || result.authorization_url;
    return redirectResponse(target, 303);
  }
  return redirectResponse(`/portal/enrol/?course=${encodeURIComponent(slug)}&error=${encodeURIComponent(result.error || "unknown")}`, 303);
}
