# Open questions for the owner

This file tracks owner decisions. Confirmed rows are live on the site; unconfirmed rows stay hidden or use cautious wording. Answer with **later** and the item stays hidden.

| Item | What is needed | Current site behaviour |
|---|---|---|
| Opening hours | Days and times the center is open | Confirmed: Monday–Saturday, 8:00 AM–6:00 PM is shown |
| Map and directions | None — landmark confirmed | Landmark, hours and Maps link are shown |
| Social links | Facebook, Instagram, TikTok, YouTube or X URLs | Facebook and YouTube are shown |
| Website address | Live address confirmed | `siteUrl` is `https://ict.ocatech.workers.dev` |
| Inspiration site | A site you like, if you have one | Not used yet |
| Course fees | Current fee per course, and whether to show “from ₦X” | Initial prices & strikethrough original prices are set in `data/courses.json` |
| Course durations | How long each course takes | Initial durations (4–16 weeks) are set in `data/courses.json` |
| 75% discount | Original price, discounted price and end date | Discount badge removed per owner instruction; card shows current and strikethrough price |
| Founder visibility | May “Founder & Director: Oluegwu Chigozie” appear on About? | Founder line is hidden |
| Installation scope | Exactly what software, CCTV and solar jobs include and cover | Short, factual descriptions are shown; no prices or guarantees |
| “One place” claim | Does the center really teach and do the installation work itself? | The home and About claim is hidden |
| Online delivery | Confirm the 15/2 split: 15 courses can run live online; Hardware Maintenance & Wi-Fi Networking and CCNA are in person only. Also confirm the live-class platform, timetable, fee parity and assessment rules before broader claims | Implemented: 15 of 17 courses have `onlineAvailable: true` in `data/courses.json`; the two lab courses are in person only. `/apply/` offers “In person (Onitsha)” and “Live online”, disables online for the lab courses, and the server and payment route reject online for them. Payments record the chosen mode. The site still says “selected courses” until the owner confirms broader delivery |
| Online class operations | Which platform hosts live classes, the weekly timetable, whether online fees match in-person fees, and how projects and assessments run online | Not published. The site only says live online classes are available for selected courses; it does not name a platform, timetable, price difference or assessment method |
| Privacy retention | Confirmed: enquiries 12 months, financial/certificate records 7 years, R2 uploads course + 6 months; analytics stays off | Approved by the owner in December 2026. Published at `/privacy/` without a draft notice; no third-party analytics |
| Certificate | Exact wording, sample image, and whether it can be verified online | “Certificate of completion” is shown; each completed course gets its own certificate and a `/verify/` lookup, with no other verification claim |
| Refund and deposit policy | Confirmed: tuition and ₦10,000 seat deposit are non-refundable after payment; refunds apply within 3–5 business days only if OCATECH cancels and does not reschedule; published only on `/refund-policy/` (not on `/apply/`) | Published at `/refund-policy/`, linked from footer, `/fees/`, and student receipt emails |
| Terms page (`/terms/`) | Confirmed: missed classes cannot be redone; computers/equipment must be handled with care; materials are for personal study only; certificate requires finishing classes, capstone defense, and full tuition | Published at `/terms/`, linked from footer and `/fees/` |
| Student email address | Every enrolled student needs an email address, because it is their portal sign-in name | The desk form requires an email. A student without one cannot activate until the desk adds it |
| Activation codes | Give every existing student an email and a one-time code | Phone + PIN sign-in is retired. Students activate at `/portal/activate/` with their email and a code |
| Photo consent | Confirmation that people in supplied photos agreed to appear | Supplied photos are used with factual alt text only |
| Cloudflare chat settings | `GROQ_API_KEY`, `GROQ_MODEL` and `IP_SALT` in Runtime variables and secrets | Chat answers factual questions and hands risky ones to WhatsApp |
| Cloudflare form settings | D1 binding `DB` is connected and a test enquiry saved | Form now saves enquiries and returns success |
| Resend email notices | Resend runtime variables added and test email received | Each enquiry saves to D1 and sends a notification email |
| Corporate training at your premises | Owner confirmed the team travels to the client's venue. No travel radius is published and no travel fee is claimed; the page asks for the town and confirms arrangements in the quote | Shown. `/corporate-training/` offers the client's venue, our Onitsha lab and live online, with an “At your premises” option on the quote form. `flags.showCorporateOnsite` in `data/site.json` controls the card and FAQ answer |
| Corporate group pricing | Flat fee, per participant, or per day? Minimum and maximum group size? | “Quoted per team” with no figures. The form asks for team size instead |
| Invoices and purchase orders | Can OCATECH issue an invoice and accept a PO from a company or school? | The FAQ says a written quote is sent and a receipt is issued, and asks what the organisation needs. It does not claim invoicing or POs |
| Corporate certificate wording | Same certificate of completion, or a separate corporate wording? Are attendance reports issued? | Same certificate of completion, checkable at `/verify/`. No attendance reports promised |
| Naming clients | Permission to name a past or current corporate client on the site | No client, logo or testimonial is named anywhere |
| Computer skills check (`/computer-skills-check/`) | Confirm the pass mark (80%, 20 of 25) and the 25-minute limit feel right for your students | Built with the agreed 80% pass mark and 25-minute limit; the result never blocks an application | 
| Skills check bands | Confirm the wording for “ready”, “close” and “start with the basics” | Rule-based wording only. Below 80% always suggests Certificate in Computer Application, and still offers the course the student wanted |
| Skills check privacy | Confirm that storing no result, name, phone or per-question answer is what you want | Nothing is saved: no lead, no score, no analytics. The existing privacy page is unchanged |
| Skills check instructor note | Review one AI note and the fallback wording before launch | One Groq call writes 70–110 words from topic counts only; a written fallback is used if Groq is slow, down or the clock ran out |
