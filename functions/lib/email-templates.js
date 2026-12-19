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
<title>${esc(title)}</title>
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
  return `<a href="${esc(url)}" style="display:block;background:#FF6600;color:#071125;padding:14px 28px;border-radius:6px;text-decoration:none;font-weight:700;font-size:16px;text-align:center;max-width:240px;margin:22px auto;">${esc(text)}</a>`;
}

function link(url, text) {
  return `<a href="${esc(url)}" style="color:#012D96;text-decoration:none;word-break:break-all;">${esc(text)}</a>`;
}

export function verificationEmail({ name, verifyUrl, purpose }) {
  const purposeLabel = purpose === "seminar" ? "seminar" : "tutorial";
  return wrapper("Verify your email address", `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">Verify your email address</h2>
    <p style="margin:0 0 14px;color:#333333;line-height:1.6;">Hello ${esc(name) || "there"},</p>
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;">Thank you for registering for our ${purposeLabel}. Please verify your email address by clicking the button below:</p>
    ${button(verifyUrl, "Verify Email Address")}
    <p style="margin:24px 0 0;color:#666666;font-size:14px;line-height:1.6;">If you did not sign up for this ${purposeLabel}, you can safely ignore this email. This verification link expires in 24 hours.</p>
  `, `Verify your email for OCATECH Digital ${purposeLabel}`);
}

export function verificationSuccessEmail({ name, purpose }) {
  const purposeLabel = purpose === "seminar" ? "seminar" : "tutorial";
  return wrapper("Email verified successfully", `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">Welcome to OCATECH Digital!</h2>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">Hello ${esc(name) || "there"},</p>
    <p style="margin:0 0 20px;color:#333333;line-height:1.6;">Your email address has been verified successfully. You are now registered for our ${purposeLabel}.</p>
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;">Open the live webinars page to see the next session.</p>
    <a href="${BRAND_URL}/webinar/" style="display:block;background:#FF6600;color:#071125;padding:14px 28px;border-radius:6px;text-decoration:none;font-weight:700;font-size:16px;text-align:center;max-width:240px;margin:0 auto;">See live webinars</a>
  `, "Your email has been verified");
}

export function registrationConfirmationEmail({ name, purpose, eventDate }) {
  const purposeLabel = purpose === "seminar" ? "seminar" : "tutorial";
  return wrapper(`${purposeLabel.charAt(0).toUpperCase() + purposeLabel.slice(1)} registration confirmed`, `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">Registration confirmed</h2>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">Hello ${esc(name) || "there"},</p>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">You're registered for the OCATECH Digital ${purposeLabel}.</p>
    ${eventDate ? `<p style="margin:0 0 24px;color:#333333;line-height:1.6;"><strong>Date:</strong> ${esc(eventDate)}</p>` : ""}
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;">Open the live webinars page to see the next session.</p>
    <a href="${BRAND_URL}/webinar/" style="display:block;background:#FF6600;color:#071125;padding:14px 28px;border-radius:6px;text-decoration:none;font-weight:700;font-size:16px;text-align:center;max-width:240px;margin:0 auto;">See live webinars</a>
  `, `${purposeLabel} registration confirmed`);
}

export function eventInvitationEmail({ name, purpose, eventDate, eventTime }) {
  const purposeLabel = purpose === "seminar" ? "seminar" : "tutorial";
  return wrapper(`You're invited: ${purposeLabel}`, `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">You're invited!</h2>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">Hello ${esc(name) || "there"},</p>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">You're invited to attend the OCATECH Digital ${purposeLabel}.</p>
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;"><strong>Date:</strong> ${esc(eventDate)}<br><strong>Time:</strong> ${esc(eventTime)}<br><strong>Location:</strong> Online classroom (Jitsi Meet)</p>
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;">Please join a few minutes before the session starts.</p>
    <a href="${BRAND_URL}/webinar/" style="display:block;background:#FF6600;color:#071125;padding:14px 28px;border-radius:6px;text-decoration:none;font-weight:700;font-size:16px;text-align:center;max-width:240px;margin:0 auto;">Join the webinar</a>
  `, `${purposeLabel} invitation`);
}

export function webinarInviteEmail({
  otpCode = "",
  otpMinutes = 15,
}) {
  return wrapper("Your webinar verification code", `
    <div style="padding:16px;background:#f5f7ff;border:1px solid #d7e0f7;border-radius:8px;text-align:center;">
      <p style="margin:0 0 6px;color:#333333;font-size:13px;">Enter this code on the webinar page (expires in ${esc(otpMinutes)} minutes):</p>
      <p style="margin:0;font-family:monospace;font-size:30px;font-weight:800;letter-spacing:6px;color:#012D96;">${esc(otpCode)}</p>
    </div>
  `, `Your OCATECH webinar code: ${otpCode}`);
}

export function webinarSeatConfirmedEmail({
  name = "",
  title = "",
  when = "",
  amount = "",
  joinPageUrl = `${BRAND_URL}/webinar/`,
} = {}) {
  const sessionTitle = title || "OCATECH live webinar";
  return wrapper("Your webinar seat is confirmed", `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">Your seat is confirmed</h2>
    <p style="margin:0 0 14px;color:#333333;line-height:1.6;">Hello ${esc(name) || "there"},</p>
    <p style="margin:0 0 14px;color:#333333;line-height:1.6;">We confirmed your payment${amount ? ` of <strong>${esc(amount)}</strong>` : ""} for <strong>${esc(sessionTitle)}</strong>${when ? `, ${esc(when)}` : ""}.</p>
    <p style="margin:0 0 14px;color:#333333;line-height:1.6;">When the class is live, open the webinar page on this browser. Your verified email takes you straight to the room.</p>
    ${button(joinPageUrl, "Open the webinar page")}
    <p style="margin:0;color:#666666;font-size:14px;line-height:1.6;">Keep this email for your records. If you need help, reply to this message or contact us on WhatsApp.</p>
  `, `Seat confirmed for ${sessionTitle}`);
}

export function webinarReminderEmail({ name, title, when, startsIn, joinPageUrl, live = false, note = "", unsubscribeUrl }) {
  const sessionTitle = title || "OCATECH live webinar";
  const lead = live ? "is live now" : (startsIn ? `starts in about ${startsIn}` : "is coming up");
  const heading = live ? "We are live now" : "Your webinar is coming up";
  const body = live
    ? `Open the webinar page on your verified browser to join right away, or enter your registered email if you need a fresh 6-digit code.`
    : `When the class starts, open the webinar page to join directly on your verified browser. Switched devices? Enter your email there anytime for a fresh 6-digit code.`;
  const cleanNote = String(note || "").trim();
  const noteBlock = cleanNote
    ? `<p style="margin:0 0 18px;padding:12px 14px;background:#f5f7ff;border-left:3px solid #ff6600;border-radius:4px;color:#071125;line-height:1.5;"><strong>Note:</strong> ${esc(cleanNote)}</p>`
    : "";
  const footer = unsubscribeUrl
    ? `<p style="margin:14px 0 0;color:#666666;font-size:13px;line-height:1.6;">If you no longer want webinar emails, <a href="${esc(unsubscribeUrl)}" style="color:#012D96;">unsubscribe</a>.</p>`
    : "";
  return wrapper(live ? "We are live now" : "Your OCATECH webinar is coming up", `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">${heading}</h2>
    <p style="margin:0 0 14px;color:#333333;line-height:1.6;">Hello ${esc(name) || "there"},</p>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">A reminder that <strong>${esc(sessionTitle)}</strong> ${lead}${when ? `, on ${esc(when)}` : ""}.</p>
    ${noteBlock}
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;">${body}</p>
    ${button(joinPageUrl, "Open the webinar page")}
    <p style="margin:0;color:#666666;font-size:14px;line-height:1.6;">You are receiving this because you registered for this webinar and confirmed webinar emails.</p>
    ${footer}
  `, live ? `We are live: ${sessionTitle}` : `Reminder: ${sessionTitle}`);
}

/**
 * Sent once, a day after someone registers but never confirms. The join link
 * already works; this only asks whether they want reminders.
 */
export function webinarNudgeEmail({ name, title, joinPageUrl, confirmUrl, unsubscribeUrl }) {
  const sessionTitle = title || "OCATECH live webinars";
  const footer = unsubscribeUrl
    ? `<p style="margin:14px 0 0;color:#666666;font-size:13px;line-height:1.6;">If you would rather not hear from us, <a href="${esc(unsubscribeUrl)}" style="color:#012D96;">unsubscribe</a>. You can still register for classes with your email.</p>`
    : "";
  return wrapper("Your OCATECH webinar registration is saved", `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">Your webinar spot is saved</h2>
    <p style="margin:0 0 14px;color:#333333;line-height:1.6;">Hello ${esc(name) || "there"},</p>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">You started a registration for <strong>${esc(sessionTitle)}</strong>. If you want a short reminder before each webinar you register for, confirm your email with the button below.</p>
    ${button(confirmUrl, "Confirm my email")}
    <p style="margin:0 0 14px;color:#333333;line-height:1.6;">No confirmation is fine too: open the <a href="${esc(joinPageUrl)}" style="color:#012D96;">webinar page</a>, register for the webinar you want, and verify with a 6-digit code.</p>
    <p style="margin:0;color:#666666;font-size:14px;line-height:1.6;">We only send reminders to people who book a seat and confirm webinar emails, so this is the only nudge you will get.</p>
    ${footer}
  `, `Confirm reminders for ${sessionTitle}`);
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
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">${when ? `Started ${esc(when)}. ` : ""}${esc(length)}</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;border-collapse:collapse;">
      <tr>
        <td style="padding:12px 14px;background:#f5f7ff;border-radius:8px 8px 0 0;color:#071125;font-weight:700;">Registered</td>
        <td style="padding:12px 14px;background:#f5f7ff;border-radius:8px 8px 0 0;color:#071125;text-align:right;font-weight:700;">${esc(registered)}</td>
      </tr>
      <tr>
        <td style="padding:12px 14px;background:#f5f7ff;color:#071125;font-weight:700;border-top:1px solid #e3e8f7;">Joined</td>
        <td style="padding:12px 14px;background:#f5f7ff;color:#071125;text-align:right;font-weight:700;border-top:1px solid #e3e8f7;">${esc(joined)}</td>
      </tr>
      <tr>
        <td style="padding:12px 14px;background:#f5f7ff;color:#333333;border-top:1px solid #e3e8f7;">Turnout</td>
        <td style="padding:12px 14px;background:#f5f7ff;color:#333333;text-align:right;border-top:1px solid #e3e8f7;">${esc(turnout)}</td>
      </tr>
    </table>
    <p style="margin:0 0 18px;color:#333333;line-height:1.6;">${esc(joinedLine)}</p>
    ${button(dashboardUrl, "Open the dashboard")}
    <p style="margin:0;color:#666666;font-size:14px;line-height:1.6;">The full list is on the dashboard, and the CSV export is <a href="${esc(exportUrl)}" style="color:#012D96;">here</a>.</p>
  `, `Summary: ${sessionTitle}`);
}

export function resendNoticeEmail({ name, purpose }) {
  const purposeLabel = purpose === "seminar" ? "seminar" : "tutorial";
  return wrapper("Verification email resent", `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">Verification email resent</h2>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">Hello ${esc(name) || "there"},</p>
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;">A new verification email has been sent for your ${purposeLabel} registration. Please check your inbox and verify your email address.</p>
  `, "Verification email resent");
}
