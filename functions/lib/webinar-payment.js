// Helper for the paid-webinar confirmation email.
// Sending is best effort: a payment is never rolled back because email failed.

import { canEmailStudents, sendTransactionalEmail } from "./email.js";
import { webinarSeatConfirmedEmail } from "./email-templates.js";
import { formatWebinarPrice, formatWebinarWhen, parseSqlUtc } from "./webinar.js";

export async function sendWebinarSeatConfirmation(env, { registration, session, amountCents } = {}) {
  try {
    if (!registration?.email || !canEmailStudents(env)) return false;
    const title = session?.title || "OCATECH live webinar";
    const start = session?.scheduled_at ? parseSqlUtc(session.scheduled_at) : null;
    const when = start ? formatWebinarWhen(start) : "";
    const amount = formatWebinarPrice(
      Number.isFinite(Number(amountCents)) ? amountCents : session?.price_cents,
      session?.currency,
    );
    const joinPageUrl = "https://ict.ocatech.workers.dev/webinar/";
    const text = [
      `Hello ${registration.name || "there"},`,
      "",
      `We confirmed your payment of ${amount} for ${title}${when ? `, ${when}` : ""}.`,
      "Your seat is confirmed. When the class is live, open the webinar page on this browser:",
      joinPageUrl,
      "",
      "Keep this email for your records.",
    ].join("\n");
    return await sendTransactionalEmail(env, {
      to: registration.email,
      subject: `Seat confirmed: ${title}`,
      text,
      html: webinarSeatConfirmedEmail({
        name: registration.name,
        title,
        when,
        amount,
        joinPageUrl,
      }),
      fromName: "OCATECH Digital Solutions",
    });
  } catch (error) {
    console.error("webinar confirmation email failed:", error);
    return false;
  }
}
