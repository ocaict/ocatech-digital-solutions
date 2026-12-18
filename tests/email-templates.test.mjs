import test from "node:test";
import assert from "node:assert/strict";

import {
  verificationEmail,
  verificationSuccessEmail,
  registrationConfirmationEmail,
  eventInvitationEmail,
  webinarInviteEmail,
  webinarReminderEmail,
  webinarNudgeEmail,
  webinarSummaryEmail,
  resendNoticeEmail,
} from "../functions/lib/email-templates.js";

const ATTACK = `<img src=x onerror="alert('x')">&`;
const ESCAPED = "&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;";

function assertSafe(html, label) {
  assert.ok(!html.includes("<img src=x"), `${label}: raw HTML leaked`);
  assert.ok(html.includes(ESCAPED), `${label}: expected escaped value`);
}

test("verification and registration emails escape names, dates, times and links", () => {
  const link = `https://example.test/verify?x="><script>alert(1)</script>${ATTACK}`;
  for (const html of [
    verificationEmail({ name: ATTACK, verifyUrl: link, purpose: "tutorial" }),
    verificationSuccessEmail({ name: ATTACK, purpose: "tutorial" }),
    registrationConfirmationEmail({ name: ATTACK, purpose: "seminar", eventDate: ATTACK }),
    eventInvitationEmail({ name: ATTACK, purpose: "seminar", eventDate: ATTACK, eventTime: ATTACK }),
    resendNoticeEmail({ name: ATTACK, purpose: "tutorial" }),
  ]) {
    assertSafe(html, "registration template");
    assert.ok(!html.includes("><script>alert(1)</script>"), "link must be escaped in href");
  }
});

test("webinar emails escape names, titles, notes, times and action links", () => {
  const link = `https://example.test/action?x="><script>alert(1)</script>${ATTACK}`;
  const invite = webinarInviteEmail({ otpCode: ATTACK, otpMinutes: 15 });
  assertSafe(invite, "invite");

  const reminder = webinarReminderEmail({
    name: ATTACK,
    title: ATTACK,
    when: ATTACK,
    startsIn: "24 hours",
    joinPageUrl: link,
    note: ATTACK,
    unsubscribeUrl: link,
  });
  assertSafe(reminder, "reminder");
  assert.ok(!reminder.includes("><script>alert(1)</script>"), "reminder links must be escaped");

  const nudge = webinarNudgeEmail({
    name: ATTACK,
    title: ATTACK,
    joinPageUrl: link,
    confirmUrl: link,
    unsubscribeUrl: link,
  });
  assertSafe(nudge, "nudge");
  assert.ok(!nudge.includes("><script>alert(1)</script>"), "nudge links must be escaped");

  const summary = webinarSummaryEmail({
    title: ATTACK,
    when: ATTACK,
    duration: ATTACK,
    registered: 2,
    joined: 1,
    rate: 50,
    dashboardUrl: link,
    exportUrl: link,
  });
  assertSafe(summary, "summary");
  assert.ok(!summary.includes("><script>alert(1)</script>"), "summary links must be escaped");
});
