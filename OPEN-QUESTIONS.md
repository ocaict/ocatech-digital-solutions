# Open questions for the owner

This file tracks owner decisions. Confirmed rows are live on the site; unconfirmed rows stay hidden or use cautious wording. Answer with **later** and the item stays hidden.

**Master plan:** IMPLEMENTATION-PLAN.md (merged 2026-12-09). This file keeps only owner decisions/confirmations; engineering tasks live in the master plan.

| Item | What is needed | Current site behaviour |
|---|---|---|
| Founder visibility | May "Founder & Director: Oluegwu Chigozie" appear on About? | Founder line is hidden (flags.showFounder=false) |
| Installation scope | Exactly what software, CCTV and solar jobs include and cover | Short, factual descriptions are shown; no prices or guarantees. **Needs owner confirmation before stronger claims** |
| "One place" claim | Does the center really teach and do the installation work itself? | Home/About claim is hidden (flags.showServicesClaim=false), but /services/ still describes installation services. **Owner must confirm scope; keep wording factual** |
| Online delivery | Confirm the 15/2 split and live-online operations before broader claims | Implemented: 15 courses onlineAvailable: true; Hardware Maintenance & Wi-Fi Networking and CCNA are in person only (data/courses.json). /apply/ offers In person / Live online and server rejects online for non-online courses. Site still says selected courses |
| Online class operations | Which platform hosts live classes, weekly timetable, fee parity, and how projects/assessments run online | Not published. Only "live online classes available for selected courses" is shown |
| Privacy retention | Confirmed: enquiries 12 months, financial/certificate records 7 years, R2 uploads course + 6 months; analytics stays off | Approved December 2026 and published at /privacy/ |
| Certificate | Exact wording, sample image, and whether it can be verified online | "Certificate of completion" is shown. Course certificates can be verified at /verify/ by certificate code. **Portal ID card must not claim student-ID verification** |
| Refund and deposit policy | Confirmed: tuition and N10,000 seat deposit are non-refundable after payment; refunds apply within 3-5 business days only if OCATECH cancels and does not reschedule; published only on /refund-policy/ | Published at /refund-policy/, linked from footer, /fees/, and student receipt emails |
| Terms page (/terms/) | Confirmed: missed classes cannot be redone; equipment must be handled with care; materials are for personal study only; certificate requires finishing classes, capstone defense, and full tuition | Published at /terms/, linked from footer and /fees/ |
| Student email address | Every enrolled student needs an email address for portal sign-in | Desk form requires an email. A student without one cannot activate until the desk adds it |
| Activation codes | Give every existing student an email and a one-time code | Phone + PIN sign-in retired. Students activate at /portal/activate/ with email + code |
| Photo consent | Confirmation that people in supplied photos agreed to appear | Supplied photos are used with factual alt text only |
| Cloudflare chat settings | GROQ_API_KEY, GROQ_MODEL, IP_SALT in runtime variables/secrets | Chat answers factual questions and hands risky ones to WhatsApp |
| Cloudflare form settings | D1 binding DB connected and test enquiry saved | Form saves enquiries and returns success |
| Resend email notices | Resend runtime variables added and test email received | Each enquiry saves to D1 and sends a notification email |
| Corporate training at your premises | Owner confirmed team can travel to client venue; no radius/travel fee published | Shown. /corporate-training/ offers client venue, Onitsha lab and live online (flags.showCorporateOnsite) |
| Corporate group pricing | Flat fee, per participant, or per day? Minimum/maximum group size? | "Quoted per team" with no figures |
| Invoices and purchase orders | Can OCATECH issue an invoice and accept a PO? | FAQ says written quote + receipt; no invoicing/PO claim |
| Corporate certificate wording | Same certificate of completion or separate wording? Attendance reports? | Same certificate of completion, checkable at /verify/. No attendance reports promised |
| Naming clients | Permission to name a past or current corporate client on the site | No client, logo or testimonial is named anywhere |
| Computer skills check (/computer-skills-check/) | Confirm pass mark (80%, 20/25) and 25-minute limit | Built with 80% pass mark and 25-minute limit; result never blocks application |
| Skills check bands | Confirm wording for ready/close/start with basics | Rule-based wording only; below 80% suggests Certificate in Computer Application and still offers wanted course |
| Skills check privacy | Confirm storing no result/name/phone/per-question answer is intended | Nothing is saved (no lead, score, analytics). |
| Skills check instructor note | Review one AI note and fallback wording before launch | Groq writes 70-110 words from topic counts only; written fallback used if Groq is slow/down/timeout |
| Webinar host account | Confirm `ocatechskill@gmail.com` is the only account that may start or end a live webinar | Confirmed December 2026. Set `WEBINAR_HOST_EMAIL` to change it. The shared owner password cannot host |
| Webinar schedule | How often should live webinars run? | No fixed timetable is published. The host can start any day from `/instructor/dashboard/`; the public page says the next session is announced by email |
| Webinar attendance | Should joining a webinar count toward portal progress or certificates? | No. Webinar attendance is stored separately in `webinar_attendance`; portal progress is unchanged |
| Webinar hosting verified | 8x8 room, host controls, guest seats | Verified live 2026-12-11 and again 2026-12-12: video, microphone and screen share all work, and a scheduled class ran end to end |
| Webinar recording | Is recording/livestreaming included in the 8x8 plan? | Not confirmed. Tokens request `false` for recording, livestreaming, transcription and outbound calls. Enable only after 8x8 confirms the entitlement |

## Confirmed (no action unless changed)
- Opening hours: Monday-Saturday, 8:00 AM-6:00 PM.
- Address/landmark/maps: 62 New Market Road, Onitsha; beside Glo Office and Mr. Bigg's at Ogbommanu; Maps link set.
- Socials: Facebook and YouTube set.
- Site URL: https://ict.ocatech.workers.dev.
- Fees/durations: initial values set in data/courses.json (flags.showFees=true).
- Discount: 75% discount badge removed; current + strikethrough prices shown.
- Privacy/retention: approved December 2026 and published.
- Refund/terms: published.
- Online delivery split (implemented, still confirm operations): 15 selected courses online, hardware/CCNA in-person only.

## Still needs owner decision
- Founder visibility.
- Installation scope and "one place" claim.
- Online class operations (platform, timetable, fee parity, assessment rules).
- Certificate sample/w exact final wording.
- Corporate pricing/PO-invoice/attendance report/client naming permissions.
- Skills-check owner review (questions, bands, AI note/fallback).