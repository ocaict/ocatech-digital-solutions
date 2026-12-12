/**
 * OCATECH Digital Solutions — Free Gmail Relay for Cloudflare Workers
 *
 * Setup while signed in to ocatechskill@gmail.com:
 *   1. Open https://script.new
 *   2. Paste this entire file into Code.gs (replacing any default code).
 *   3. Replace PASTE_YOUR_LONG_RANDOM_SECRET_HERE below with a long random
 *      password (keep a copy — you will set the exact same value in Cloudflare
 *      as APPS_SCRIPT_SECRET).
 *   4. Click Deploy -> New deployment -> Type: Web app:
 *        - Description: OCATECH email relay
 *        - Execute as: Me (ocatechskill@gmail.com)
 *        - Who has access: Anyone
 *   5. Click Deploy, allow MailApp permission when Google asks, and copy the
 *      Web App URL (ending in /exec) into Cloudflare as APPS_SCRIPT_URL.
 *   6. Optional: in the editor run "testSendToSelf" once and allow the Gmail
 *      permission. That turns on one-click unsubscribe headers for webinar
 *      reminders. Without it, emails still send and the unsubscribe link still
 *      works from inside the message.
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

/**
 * Only allow plain header names and single-line values, so a caller can never
 * inject extra headers or a second message.
 */
function cleanHeaders(raw) {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const out = {};
  Object.keys(raw).slice(0, 5).forEach(function (name) {
    const value = raw[name];
    if (!/^[A-Za-z0-9-]{1,50}$/.test(name)) {
      return;
    }
    if (typeof value !== "string" || value.length > 500 || /[\r\n]/.test(value)) {
      return;
    }
    out[name] = value;
  });
  return Object.keys(out).length ? out : null;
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

    const headers = cleanHeaders(data.headers);
    if (headers) {
      try {
        GmailApp.sendEmail(to, subject, text || " ", {
          name: options.name,
          replyTo: options.replyTo,
          htmlBody: options.htmlBody,
          headers: headers,
        });
        return jsonOut({ ok: true, transport: "gmail-headers" });
      } catch (headerErr) {
        // Gmail permission not granted yet, or this account cannot set headers.
        // Fall through and send with MailApp so the message is never lost.
      }
    }

    MailApp.sendEmail(to, subject, text || " ", options);
    return jsonOut({ ok: true, transport: "mail" });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/**
 * Opening the Web App URL in a browser shows this instead of an error page,
 * so the owner can confirm the deployment is alive.
 */
function doGet() {
  return jsonOut({ ok: true, service: "OCATECH email relay" });
}

/**
 * Optional quick test in the Apps Script editor (Run -> testQuotaCheck)
 * to approve Google MailApp permissions up front and inspect remaining daily quota.
 */
function testQuotaCheck() {
  Logger.log("Remaining daily recipients: " + MailApp.getRemainingDailyQuota());
}

/**
 * Optional one-time test in the editor (Run -> testSendToSelf).
 * Approves the Gmail permission used for List-Unsubscribe headers and sends one
 * short message to your own address. Nothing is sent to students.
 */
function testSendToSelf() {
  const me = Session.getActiveUser().getEmail();
  if (!me) {
    Logger.log("Could not read your Google address. Sign in and run again.");
    return;
  }
  GmailApp.sendEmail(me, "OCATECH relay test", "The Gmail relay can send with headers. You can ignore this message.", {
    name: "OCATECH Digital Solutions",
    headers: {
      "List-Unsubscribe": "<mailto:" + me + "?subject=unsubscribe>",
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });
  Logger.log("Test message sent to " + me + ". Allowed Gmail access when Google asked.");
}
