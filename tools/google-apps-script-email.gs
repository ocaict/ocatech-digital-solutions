/**
 * OCATECH Digital Solutions — Free Gmail Relay for Cloudflare Workers
 *
 * Setup while signed in to ocatechskill@gmail.com:
 *   1. Open https://script.new
 *   2. Paste this entire file into Code.gs (replacing any default code).
 *   3. Replace PASTE_YOUR_LONG_RANDOM_SECRET_HERE below with a long random password
 *      (keep a copy — you will set the exact same value in Cloudflare as APPS_SCRIPT_SECRET).
 *   4. Click Deploy -> New deployment -> Type: Web app:
 *        - Description: OCATECH email relay
 *        - Execute as: Me (ocatechskill@gmail.com)
 *        - Who has access: Anyone
 *   5. Click Deploy, allow MailApp permission when Google asks,
 *      and copy the Web App URL (ending in /exec) into Cloudflare as APPS_SCRIPT_URL.
 *
 * Reminder emails also carry a one-click List-Unsubscribe header. That needs
 * GmailApp, so the first time a header is sent the script asks for Gmail access:
 * open Deploy -> Manage deployments -> Edit -> Deploy and allow it once.
 *
 * Free consumer Gmail quota: up to 100 email recipients per rolling 24 hours.
 */

const APPS_SCRIPT_SECRET = "PASTE_YOUR_LONG_RANDOM_SECRET_HERE";

function constantTimeEquals(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !b || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const data = JSON.parse(raw);

    if (!APPS_SCRIPT_SECRET || APPS_SCRIPT_SECRET === "PASTE_YOUR_LONG_RANDOM_SECRET_HERE") {
      return jsonOut({ ok: false, error: "APPS_SCRIPT_SECRET is not configured in script" });
    }
    if (!constantTimeEquals(String(data.secret || ""), APPS_SCRIPT_SECRET)) {
      return jsonOut({ ok: false, error: "Unauthorized" });
    }

    const to = String(data.to || "").trim();
    const subject = String(data.subject || "").trim();
    const text = String(data.text || "").trim();
    const htmlBody = String(data.htmlBody || "").trim();
    if (!to || !subject || (!text && !htmlBody)) {
      return jsonOut({ ok: false, error: "Missing to, subject, or text/htmlBody" });
    }

    const options = {
      name: String(data.fromName || "OCATECH Digital Solutions").trim() || "OCATECH Digital Solutions",
    };
    const replyTo = String(data.replyTo || "").trim();
    if (replyTo) {
      options.replyTo = replyTo;
    }
    if (htmlBody) {
      options.htmlBody = htmlBody;
    }

    // Optional custom headers (for example List-Unsubscribe). MailApp cannot
    // set headers, so use GmailApp when any are supplied. If GmailApp is not
    // authorised yet this fails and we resend without headers rather than
    // dropping the email. Re-deploy the script and allow the Gmail permission
    // once to turn headers on.
    const headers = data.headers && typeof data.headers === "object" ? data.headers : null;
    if (headers && Object.keys(headers).length > 0) {
      try {
        GmailApp.sendEmail(to, subject, text || "", { ...options, headers });
        return jsonOut({ ok: true });
      } catch (headerErr) {
        // Fall through to MailApp below.
      }
    }

    MailApp.sendEmail({ to, subject, text: text || "", ...options });
    return jsonOut({ ok: true });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/**
 * Optional quick test in the Apps Script editor (Run -> testQuotaCheck)
 * to approve Google MailApp permissions up front and inspect remaining daily quota.
 */
function testQuotaCheck() {
  Logger.log("Remaining daily recipients: " + MailApp.getRemainingDailyQuota());
}
