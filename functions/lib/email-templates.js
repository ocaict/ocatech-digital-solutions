/**
 * Branded HTML email templates for OCATECH Digital Solutions.
 * Brand colours: navy #071125, logo blue #012D96, orange #FF6600.
 */

const BRAND_NAME = "OCATECH Digital Solutions";
const BRAND_URL = "https://ict.ocatech.workers.dev";
const ADDRESS = "62 New Market Road, Onitsha, Anambra State, Nigeria";

/** Escape user-supplied text before it goes into an HTML email. */
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[character]));
}

function wrapper(title, body, preview) {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
</head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#071125;color:#071125;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
    <tr>
      <td align="center" style="padding:20px;">
        <table width="100%" max-width="600" cellpadding="0" cellspacing="0" role="presentation" style="background:#ffffff;border-radius:12px;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td align="center" style="background:linear-gradient(135deg,#071125,#012D96);padding:30px 20px;">
              <h1 style="margin:0;font-size:24px;color:#ffffff;font-weight:700;letter-spacing:0.5px;">OCATECH Digital Solutions</h1>
              <p style="margin:4px 0 0;color:#ffd38a;font-size:13px;">ICT Hub & Training Center • Onitsha, Nigeria</p>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:30px 24px;">
              ${body}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td align="center" style="padding:20px;font-size:12px;color:#666666;background:#f5f5f5;">
              <p style="margin:0 0 8px;font-weight:700;color:#071125;">${BRAND_NAME}</p>
              <p style="margin:0 0 4px;color:#333333;">${ADDRESS}</p>
              <p style="margin:0;"><a href="${BRAND_URL}" style="color:#012D96;text-decoration:none;">ict.ocatech.workers.dev</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function button(url, text) {
  return `<a href="${url}" style="display:block;background:#FF6600;color:#071125;padding:14px 28px;border-radius:6px;text-decoration:none;font-weight:700;font-size:16px;text-align:center;max-width:240px;margin:22px auto;">${text}</a>`;
}

function link(url, text) {
  return `<a href="${url}" style="color:#012D96;text-decoration:none;word-break:break-all;">${text}</a>`;
}

export function verificationEmail({ name, verifyUrl, purpose }) {
  const purposeLabel = purpose === "seminar" ? "seminar" : "tutorial";
  return wrapper("Verify your email address", `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">Verify your email address</h2>
    <p style="margin:0 0 14px;color:#333333;line-height:1.6;">Hello ${name || "there"},</p>
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;">Thank you for registering for our ${purposeLabel}. Please verify your email address by clicking the button below:</p>
    ${button(verifyUrl, "Verify Email Address")}
    <p style="margin:24px 0 0;color:#666666;font-size:14px;line-height:1.6;">If you did not sign up for this ${purposeLabel}, you can safely ignore this email. This verification link expires in 24 hours.</p>
  `, `Verify your email for OCATECH Digital ${purposeLabel}`);
}

export function verificationSuccessEmail({ name, purpose }) {
  const purposeLabel = purpose === "seminar" ? "seminar" : "tutorial";
  return wrapper("Email verified successfully", `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">Welcome to OCATECH Digital!</h2>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">Hello ${name || "there"},</p>
    <p style="margin:0 0 20px;color:#333333;line-height:1.6;">Your email address has been verified successfully. You are now registered for our ${purposeLabel}.</p>
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;">Open the live webinars page to see the next session.</p>
    <a href="${BRAND_URL}/webinar/" style="display:block;background:#FF6600;color:#071125;padding:14px 28px;border-radius:6px;text-decoration:none;font-weight:700;font-size:16px;text-align:center;max-width:240px;margin:0 auto;">See live webinars</a>
  `, "Your email has been verified");
}

export function registrationConfirmationEmail({ name, purpose, eventDate }) {
  const purposeLabel = purpose === "seminar" ? "seminar" : "tutorial";
  return wrapper(`${purposeLabel.charAt(0).toUpperCase() + purposeLabel.slice(1)} registration confirmed`, `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">Registration confirmed</h2>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">Hello ${name || "there"},</p>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">You're registered for the OCATECH Digital ${purposeLabel}.</p>
    ${eventDate ? `<p style="margin:0 0 24px;color:#333333;line-height:1.6;"><strong>Date:</strong> ${eventDate}</p>` : ""}
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;">Open the live webinars page to see the next session.</p>
    <a href="${BRAND_URL}/webinar/" style="display:block;background:#FF6600;color:#071125;padding:14px 28px;border-radius:6px;text-decoration:none;font-weight:700;font-size:16px;text-align:center;max-width:240px;margin:0 auto;">See live webinars</a>
  `, `${purposeLabel} registration confirmed`);
}

export function eventInvitationEmail({ name, purpose, eventDate, eventTime }) {
  const purposeLabel = purpose === "seminar" ? "seminar" : "tutorial";
  return wrapper(`You're invited: ${purposeLabel}`, `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">You're invited!</h2>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">Hello ${name || "there"},</p>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">You're invited to attend the OCATECH Digital ${purposeLabel}.</p>
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;"><strong>Date:</strong> ${eventDate}<br><strong>Time:</strong> ${eventTime}<br><strong>Location:</strong> Online classroom (Jitsi Meet)</p>
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;">Please join a few minutes before the session starts.</p>
    <a href="${BRAND_URL}/webinar/" style="display:block;background:#FF6600;color:#071125;padding:14px 28px;border-radius:6px;text-decoration:none;font-weight:700;font-size:16px;text-align:center;max-width:240px;margin:0 auto;">Join the webinar</a>
  `, `${purposeLabel} invitation`);
}

export function webinarInviteEmail({
  name,
  otpCode = "",
  otpMinutes = 15,
  joinUrl,
  title,
  when = "",
  calendarIcsUrl = "",
  googleCalendarUrl = "",
  confirmUrl = "",
  unsubscribeUrl = "",
  confirmed = false,
}) {
  const sessionTitle = title || "OCATECH live webinar";
  const otpBlock = otpCode
    ? `<div style="margin:0 0 18px;padding:16px;background:#f5f7ff;border:1px solid #d7e0f7;border-radius:8px;text-align:center;">
        <p style="margin:0 0 6px;color:#333333;font-size:13px;">Enter this code on the webinar page (expires in ${otpMinutes} minutes):</p>
        <p style="margin:0;font-family:monospace;font-size:30px;font-weight:800;letter-spacing:6px;color:#012D96;">${esc(otpCode)}</p>
      </div>`
    : "";
  const whenBlock = when
    ? `<p style="margin:0 0 16px;padding:12px 14px;background:#f5f7ff;border-left:4px solid #012D96;border-radius:6px;color:#071125;font-size:14px;line-height:1.5;"><strong>Next session:</strong> ${esc(when)}</p>`
    : "";
  const calendarRow = calendarIcsUrl || googleCalendarUrl
    ? `<p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#333333;">Save the date: ${calendarIcsUrl ? `<a href="${calendarIcsUrl}" style="color:#012D96;font-weight:700;">Add to calendar</a>` : ""}${calendarIcsUrl && googleCalendarUrl ? " &middot; " : ""}${googleCalendarUrl ? `<a href="${googleCalendarUrl}" style="color:#012D96;font-weight:700;">Google Calendar</a>` : ""}</p>`
    : "";
  const footer = [
    confirmed
      ? `<p style="margin:0 0 8px;color:#333333;font-size:13px;line-height:1.6;"><strong>Reminders are on:</strong> we will email you before live classes start.</p>`
      : (confirmUrl ? `<p style="margin:0 0 8px;color:#666666;font-size:13px;line-height:1.6;">Want a reminder before each webinar? <a href="${confirmUrl}" style="color:#012D96;">Confirm your email</a>.</p>` : ""),
    unsubscribeUrl ? `<p style="margin:0;color:#666666;font-size:13px;line-height:1.6;">If you no longer want webinar emails, <a href="${unsubscribeUrl}" style="color:#012D96;">unsubscribe</a>.</p>` : "",
  ].join("");
  return wrapper("Your webinar verification code", `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">Verify your email to join</h2>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">Hello ${esc(name) || "there"},</p>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">Use the 6-digit code below on the OCATECH webinar page to verify your email for <strong>${esc(sessionTitle)}</strong> and stay signed in on your browser.</p>
    ${whenBlock}
    ${otpBlock}
    ${calendarRow}
    <p style="margin:0 0 12px;color:#333333;line-height:1.6;">Or open the room directly with your backup personal link:</p>
    ${button(joinUrl, "Join the webinar")}
    <p style="margin:0 0 14px;color:#666666;font-size:14px;line-height:1.6;">Keep this email private. Once verified on your browser, you will not need to check Gmail for future sessions on that device.</p>
    ${footer}
  `, `Your OCATECH webinar code: ${esc(otpCode || sessionTitle)}`);
}

export function webinarReminderEmail({ name, title, when, startsIn, joinPageUrl, live = false, unsubscribeUrl }) {
  const sessionTitle = title || "OCATECH live webinar";
  const lead = live ? "is live now" : (startsIn ? `starts in about ${startsIn}` : "is coming up");
  const heading = live ? "We are live now" : "Your webinar is coming up";
  const body = live
    ? `Open the personal join link in the earlier email we sent you. Keep it private.`
    : `Open the personal join link in the earlier email we sent you. Keep it private. If you cannot find that email, register again and we will send a fresh link.`;
  const footer = unsubscribeUrl
    ? `<p style="margin:14px 0 0;color:#666666;font-size:13px;line-height:1.6;">If you no longer want webinar emails, <a href="${unsubscribeUrl}" style="color:#012D96;">unsubscribe</a>.</p>`
    : "";
  return wrapper(live ? "We are live now" : "Your OCATECH webinar is coming up", `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">${heading}</h2>
    <p style="margin:0 0 14px;color:#333333;line-height:1.6;">Hello ${esc(name) || "there"},</p>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">A reminder that <strong>${esc(sessionTitle)}</strong> ${lead}${when ? `, on ${esc(when)}` : ""}.</p>
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;">${body}</p>
    ${button(joinPageUrl, "Open the webinar page")}
    <p style="margin:0;color:#666666;font-size:14px;line-height:1.6;">You are receiving this because you confirmed your email for OCATECH webinar reminders.</p>
    ${footer}
  `, live ? `We are live: ${esc(sessionTitle)}` : `Reminder: ${esc(sessionTitle)}`);
}

/**
 * Sent once, a day after someone registers but never confirms. The join link
 * already works; this only asks whether they want reminders.
 */
export function webinarNudgeEmail({ name, title, joinPageUrl, confirmUrl, unsubscribeUrl }) {
  const sessionTitle = title || "OCATECH live webinars";
  const footer = unsubscribeUrl
    ? `<p style="margin:14px 0 0;color:#666666;font-size:13px;line-height:1.6;">If you would rather not hear from us, <a href="${unsubscribeUrl}" style="color:#012D96;">unsubscribe</a>. Your join link keeps working.</p>`
    : "";
  return wrapper("Your OCATECH webinar link is saved", `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">Your link is saved</h2>
    <p style="margin:0 0 14px;color:#333333;line-height:1.6;">Hello ${esc(name) || "there"},</p>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">You registered for <strong>${esc(sessionTitle)}</strong>, and your personal join link already works. If you want a short reminder before each class, confirm your email with the button below.</p>
    ${button(confirmUrl, "Confirm my email")}
    <p style="margin:0 0 14px;color:#333333;line-height:1.6;">No confirmation is fine too: open the link in your first email when a class is live, and you will still get in. You can also <a href="${joinPageUrl}" style="color:#012D96;">open the webinar page</a>.</p>
    <p style="margin:0;color:#666666;font-size:14px;line-height:1.6;">We only send reminders to people who confirm, so this is the only nudge you will get.</p>
    ${footer}
  `, `Confirm reminders for ${esc(sessionTitle)}`);
}

/**
 * Sent to the host after a class ends. Plain numbers only, from stored rows.
 */
export function webinarSummaryEmail({ title, when, duration, registered, joined, rate, dashboardUrl, exportUrl }) {
  const sessionTitle = title || "OCATECH live webinar";
  const joinedLine = registered > 0
    ? (joined >= registered
      ? `Everyone who registered joined (${rate}%).`
      : `${joined} of ${registered} registered people joined (${rate}%).`)
    : (joined > 0
      ? `${joined} people joined without registering in advance.`
      : "Nobody joined this session.");
  const turnout = registered > 0 ? `${rate}%` : "—";
  const length = duration ? `It ran for ${duration}.` : "";
  return wrapper("Webinar summary", `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">${esc(sessionTitle)} has ended</h2>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">${when ? `Started ${esc(when)}. ` : ""}${length}</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;border-collapse:collapse;">
      <tr>
        <td style="padding:12px 14px;background:#f5f7ff;border-radius:8px 8px 0 0;color:#071125;font-weight:700;">Registered</td>
        <td style="padding:12px 14px;background:#f5f7ff;border-radius:8px 8px 0 0;color:#071125;text-align:right;font-weight:700;">${registered}</td>
      </tr>
      <tr>
        <td style="padding:12px 14px;background:#f5f7ff;color:#071125;font-weight:700;border-top:1px solid #e3e8f7;">Joined</td>
        <td style="padding:12px 14px;background:#f5f7ff;color:#071125;text-align:right;font-weight:700;border-top:1px solid #e3e8f7;">${joined}</td>
      </tr>
      <tr>
        <td style="padding:12px 14px;background:#f5f7ff;color:#333333;border-top:1px solid #e3e8f7;">Turnout</td>
        <td style="padding:12px 14px;background:#f5f7ff;color:#333333;text-align:right;border-top:1px solid #e3e8f7;">${turnout}</td>
      </tr>
    </table>
    <p style="margin:0 0 18px;color:#333333;line-height:1.6;">${joinedLine}</p>
    ${button(dashboardUrl, "Open the dashboard")}
    <p style="margin:0;color:#666666;font-size:14px;line-height:1.6;">The full list is on the dashboard, and the CSV export is <a href="${exportUrl}" style="color:#012D96;">here</a>.</p>
  `, `Summary: ${sessionTitle}`);
}

export function resendNoticeEmail({ name, purpose }) {
  const purposeLabel = purpose === "seminar" ? "seminar" : "tutorial";
  return wrapper("Verification email resent", `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">Verification email resent</h2>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">Hello ${name || "there"},</p>
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;">A new verification email has been sent for your ${purposeLabel} registration. Please check your inbox and verify your email address.</p>
  `, "Verification email resent");
}
