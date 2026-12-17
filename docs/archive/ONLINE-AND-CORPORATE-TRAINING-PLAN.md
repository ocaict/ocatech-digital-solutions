> **Archived (2026-12-09):** Merged into [../../IMPLEMENTATION-PLAN.md](../../IMPLEMENTATION-PLAN.md) and [../../OWNER-ACTIONS.md](../../OWNER-ACTIONS.md). Kept for history.
# Plan: Online Classes & Corporate Training

## Part 1 — Industry Review: How Corporate IT Training Is Implemented

Based on how leading tech bootcamps and Nigerian ICT institutes (e.g. corporate L&D hubs, bespoke IT academies) structure B2B corporate training, high-converting corporate pages differ from individual student pages in five key ways:

1. **Buyer-Committee Framing (“Forwardable” Page):** In companies, schools, and organisations, an IT lead, admin officer, or manager finds the site and forwards it to the Director, HR, or MD for approval. The page needs clear outcomes, delivery formats, schedule flexibility, and easy PDF/prospectus sharing in one place.
2. **Outcome & Role Grouping (Not Just Raw Course Titles):** Companies think in business problems (*“staff are slow with Excel & Word”*, *“sales team needs WhatsApp/social ads & AI tools”*, *“IT support needs networking/security basics”*) rather than 17 separate beginner modules.
3. **Explicit Delivery Flexibility:** Corporate providers in Nigeria lead with three clear delivery choices:
   - **At the training center** (dedicated computers and backup power already set up)
   - **On-site at client premises** (instructor comes to the company office, school, or church)
   - **Live online cohort** (for remote or multi-branch teams)
4. **Clear Step-by-Step Engagement Process:** B2B buyers want to know how custom pricing works without published fixed tiers: *1. Share team size & skill gaps → 2. Agree custom syllabus, schedule & quote → 3. Deliver hands-on classes → 4. Issue completion assessments & verifiable certificates.*
5. **Fast B2B Enquiry + Instant WhatsApp Handoff:** High-intent forms skip student-style payment selectors and instead capture *Company/School name, Contact phone/WhatsApp, Email, Team size range, Delivery format, and Training topic*, while giving busy managers a 1-tap WhatsApp option.

> **Constraint under [AGENTS.md](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/AGENTS.md):** We will **not** invent client logos, fake accreditation claims (such as ITF/AWS partnerships unless confirmed), or made-up ROI metrics. All proof points will stick strictly to verified OCATECH facts (registered business BN 9677251, center at 62 New Market Road, real computers & backup power, verifiable certificates via `/verify/`, and real courses).

---

## Part 2 — Adjusting the Site for Live Online Classes

Currently, `data/site.json` lists only `"In person at our Onitsha center"`, `/apply/` has only a hidden `"In person"` input, and some pages still hedge. To support live online classes accurately everywhere:

### 1. Data & Config ([data/site.json](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/data/site.json) & [data/courses.json](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/data/courses.json))
- Update `offer.delivery` in [data/site.json](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/data/site.json) to:
  - `"In person at our Onitsha center"`
  - `"Live online classes"`
- Check hardware-heavy courses (`hardware-maintenance-and-wifi-networking`, practical cabling, etc.): confirm whether **all 17 courses** support live online delivery or **all software/digital courses except physical hardware lab courses** (see Open Decisions below). We can optionally add `"onlineAvailable": true | false` in [data/courses.json](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/data/courses.json) so each course page displays accurate format details automatically.

### 2. Application Form (`/apply/` in [tools/build.mjs](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/tools/build.mjs) & [content/site.mjs](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/content/site.mjs))
- Re-enable the two clean pill choices on `/apply/` (reusing the existing `.mode-chips` / `.chip-pill` CSS):
  - **In person (Onitsha)** *(default checked)*
  - **Live online**
- Keep the form lean (no bringing back the 4 deleted survey dropdowns). Both [functions/api/apply.js](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/functions/api/apply.js) and [functions/api/pay/init.js](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/functions/api/pay/init.js) already accept `mode` cleanly (`"In person"` / `"Online"`), and Paystack payment notes / emails will show the applicant’s chosen learning mode.
- Wait: review [functions/api/pay/init.js](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/functions/api/pay/init.js) and the owner email/receipt logic to make sure `mode` is surfaced cleanly when someone pays online with Paystack for a live online class.

### 3. Content & SEO Alignment ([content/site.mjs](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/content/site.mjs) & [tools/build.mjs](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/tools/build.mjs))
- **Home hero & facts strip:** Mention *"In person in Onitsha or live online"* clearly in `home.subheading`, `home.facts`, and `home.why` without losing the local Onitsha search focus.
- **Course template & cards:** Update `"Learn: in person at our Onitsha center"` (`courseTemplate.learn`), the `Training Format` spec card (`In-person in Onitsha or live online`), and the course FAQ (`courseTemplate.qOnline` / `aOnline`) based on whether all courses or software-only courses run online.
- **Main FAQ, Prospectus, About, Contact & Chatbot prompt:**
  - Align `faq[2]` (*"Can I attend in person or online?"*) so it states cleanly that both in-person lab classes in Onitsha and live instructor-led online classes are available (and clarify any hardware exception if applicable).
  - Add *"Live online available"* to the `/prospectus/` highlights grid and check `chat.systemPrompt` + `chat.handoff` so Chioma accurately tells visitors they can attend either at 62 New Market Road or live online.

---

## Part 3 — Adding Corporate Training (`/corporate-training/`)

Rather than reviving the thin old `/training-for-teams/` page, we will build a clean, B2B-ready **`/corporate-training/`** page designed around industry standards:

### 1. Page Structure & Sections
- **Hero:** Outcome-first headline (*“Practical ICT & AI Training for Businesses, Schools & Teams”*), concise value subtext (upskill staff on computers, data, design, AI tools, or cybersecurity without pulling them into generic classes), plus two primary CTAs: **Request a training proposal** (`#corporate-form`) and **Chat on WhatsApp**.
- **Who It Is For (4 Focus Cards):**
  1. *Shops, Traders & SMEs* (Word, Excel stock/price lists, WhatsApp marketing, AI productivity tools)
  2. *Offices & Corporate Staff* (Microsoft Office workflow, Excel & Power BI reporting, email & digital safety)
  3. *Schools, NGOs & Youth Programs* (Cohort digital literacy, web/design tracks, coding fundamentals)
  4. *Technical & IT Units* (Wi-Fi/LAN networking, hardware maintenance, cybersecurity awareness)
- **Delivery Options (3 Clean Cards):**
  - **At OCATECH Center (Onitsha):** Use our workstations, projector/screen setup, and backup power.
  - **On-site at Your Premises:** Trainers come to your office, school, or facility in Onitsha, Nkpor, Obosi, Awka, or nearby towns.
  - **Live Online Sessions:** Scheduled live instructor-led sessions for teams working remotely or across branches.
- **How Corporate Training Works (4 Steps):**
  1. **Skill check:** Tell us your team size, roles, and what tools they need to learn.
  2. **Tailored plan & quote:** We agree on topics, hours (weekday, evening, or intensive), and group pricing.
  3. **Hands-on sessions:** Guided practical exercises focused on your team’s day-to-day work.
  4. **Completion & verification:** Progress sign-off and verifiable completion certificates on `/verify/`.
- **Corporate FAQ (`FAQPage` JSON-LD):** Practical procurement questions (custom group pricing, on-site laptop requirements vs center PCs, scheduling around work hours, payment/invoicing, certificate verification).
- **Focused B2B Proposal Form (`id="apply-form"`, `type="team"`):**
  - *Company / School / Organisation name* (`name`, required)
  - *Contact person & WhatsApp / Phone* (`phone`, required — or separate contact person note inside `organisation` / `message`)
  - *Work Email* (`email`, optional or recommended)
  - *Team size* (`team_size`: `2–5 staff`, `6–15 staff`, `16–30 staff`, `30+ staff`)
  - *Training focus* (`topic`: Office & AI Productivity / Data & Excel Reporting / Design & Digital Marketing / Web, Coding & AI Dev / Networking & Cybersecurity / Custom mix)
  - *Preferred format* (`mode`: `In person (OCATECH Center)` / `On-site at our office` / `Live online` — mapped cleanly to allowed `mode` values or `details`)
  - *Goals, preferred dates & notes* (`message`)
  - Consent + Privacy link + honeypot + plain HTML POST fallback (`data-success="/success/"`).

### 2. Backend & Navigation Wiring
- **Backend ([functions/api/apply.js](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/functions/api/apply.js)):**
  - Keep `type: "team"` and `organisation`, `team_size`, `topic` support; extend allowed `mode` values cleanly if we include `"On-site at client premises"` alongside `"In person"` and `"Online"`, and make sure owner notification emails clearly label Corporate Training requests, WhatsApp preset, and lead details.
- **Discovery & Internal Links:**
  - Add **Corporate Training** link in the header or under `Courses` / `Services` cross-links and in the footer ([templates/layout.mjs](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/templates/layout.mjs)).
  - Add a compact callout card on `/courses/` or `/services/` + update `chat.handoff` and `chat.systemPrompt` in [content/site.mjs](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/content/site.mjs) so corporate inquiries route directly to `/corporate-training/`.
  - Add `/corporate-training/` to `sitemapPaths` and `pages` in [tools/build.mjs](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/tools/build.mjs).
  - Update `privacy.sections[1]` in [content/site.mjs](file:///c:/Users/oluegwuc/Desktop/Projects/ocatech-website/content/site.mjs) so corporate enquiries are disclosed cleanly.

---

## Verification Plan
After implementing:
1. Run `node tools/build.mjs` and confirm page count, `sitemap.xml`, `functions/generated/chat-facts.mjs`, and zero asset-budget issues.
2. Run `node tools/check.mjs` to validate all HTML titles, descriptions, canonicals, H1s, JSON-LD (`FAQPage`, `BreadcrumbList`), internal links, and CSP hashes.
3. Run `node --test tests/` to confirm all backend & form unit tests pass (plus add/verify unit test coverage if needed for `apply.js` corporate + online fields).

---

## Decisions Needed Before Execution
1. **Which courses run live online?** Are **all 17 courses** available live online, or should practical hardware courses (`Hardware Maintenance & Wi-Fi Networking`) be **in-person only** while software/coding/design/business courses run both in person and live online?
2. **Where should Corporate Training sit in navigation?** Footer + `/services/` + `/courses/` banner (keeping top header nav clean with 6 links), or add **Corporate** into the top header navigation?
3. **B2B On-site Coverage:** Should on-site corporate training mention **Onitsha, Nkpor, Obosi, Awka & nearby Anambra towns** (matching your services page), or Nigeria-wide live online?

