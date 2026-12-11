/**
 * Branded HTML email templates for OCATECH Digital Solutions.
 * Brand colours: navy #071125, logo blue #012D96, orange #FF6600.
 */

const BRAND_NAME = "OCATECH Digital Solutions";
const BRAND_URL = "https://ict.ocatech.workers.dev";
const ADDRESS = "62 New Market Road, Onitsha, Anambra State, Nigeria";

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

export function webinarInviteEmail({ name, joinUrl, title }) {
  const sessionTitle = title || "OCATECH live webinar";
  return wrapper("Your webinar join link", `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">Your personal join link</h2>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">Hello ${name || "there"},</p>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">You are registered for <strong>${sessionTitle}</strong>. When the class is live, click the button below to enter the room.</p>
    ${button(joinUrl, "Join the webinar")}
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;">If the class has not started yet, the page will show a short notice. You can come back to this same link for future sessions, so keep this email.</p>
    <p style="margin:0;color:#666666;font-size:14px;line-height:1.6;">This link is personal. Please do not forward it or post it publicly. If you did not register, you can ignore this email.</p>
  `, `Your join link for ${sessionTitle}`);
}

export function resendNoticeEmail({ name, purpose }) {
  const purposeLabel = purpose === "seminar" ? "seminar" : "tutorial";
  return wrapper("Verification email resent", `
    <h2 style="margin:0 0 16px;font-size:20px;color:#071125;">Verification email resent</h2>
    <p style="margin:0 0 16px;color:#333333;line-height:1.6;">Hello ${name || "there"},</p>
    <p style="margin:0 0 24px;color:#333333;line-height:1.6;">A new verification email has been sent for your ${purposeLabel} registration. Please check your inbox and verify your email address.</p>
  `, "Verification email resent");
}
