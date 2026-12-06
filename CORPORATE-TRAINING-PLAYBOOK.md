# Corporate Training: research, options and ready-to-publish copy

Research date: December 2026. Nothing in this document is built yet; it is the decision pack for `/corporate-training/`.

Sources reviewed: Toko Academy (Yola), Vida Academy, Inventrium, Tech Minds Academy (Abuja), New Horizons Nigeria (Lagos), IIHT Nigeria, Megatek ICT Academy, FlamyTech (Lagos), Paleon Training.

---

## 1. What other ICT training providers actually publish

| Site | Page | What it leads with | Notable section |
|---|---|---|---|
| Toko Academy | `/corporate` | “Your people already do the job. We teach what the job now needs.” | Named past clients (four federal agencies), 4 delivery models, 4-step process, “what an organisation gets back” |
| Vida Academy | `/academy.php` | “Training that never reaches the job.” | Problem-first framing, services numbered 01–05, pre/post assessment |
| Inventrium | `/capacity/corporate` | “Training your staff can put to work on Monday” | Published per-person packages with prices and durations |
| Tech Minds Academy | `/corporate-tech-training` | “Corporate tech training that upgrades real teams” | 3 benefits, 3-step process, topic list |
| New Horizons | `/Corporate` | Corporate IT training and certification | Client logo strip, “guaranteed to run” dates |
| Megatek | `/corporate-onsite-company-in-house-training` | Onsite, in-house training | Long list of reasons to train onsite |
| IIHT Nigeria | `/corporate-training` | “Equip your teams to keep up with change” | Enquiry form first, then service blocks |
| FlamyTech | `/corporate-training` | Custom programmes for organisations | Custom vs open-enrolment split |
| Paleon | `/ng/corporate-training` | Cybersecurity and AI for staff | Sector list (Lagos, Abuja, Port Harcourt…), ITF reimbursement note |

### The patterns worth copying

1. **One dedicated page, not a section inside Services.** Every serious provider gives corporate training its own URL. It is the page a manager forwards to a director, so it has to stand alone.
2. **Outcome headline, not a label.** “Corporate Training” as the H1 is what the weak pages do. The strong ones lead with what changes for the team.
3. **Buyer-committee framing.** The reader is often an admin officer or IT lead who must get approval. They need outcomes, delivery formats, schedule, process, FAQ and something to download, in one scroll.
4. **Group by job and business problem, not by course catalogue.** Companies buy “our admin staff are slow in Excel”, not “Course 4 of 17”.
5. **A visible process that ends in a quote.** Four steps: needs check → written plan and price → delivery → assessment and certificate. It removes the fear of a sales call.
6. **Short form plus WhatsApp.** Five to seven fields. No payment selector. The best pages put WhatsApp next to the form.
7. **Proof.** The strong pages show named clients. We have none yet, so we use facts we can defend: registered business BN 9677251, a real computer lab at 62 New Market Road, one computer per participant, backup power, certificates that can be checked on `/verify/`.
8. **No public price list is normal in Nigeria.** Most hide group pricing behind a quote; Inventrium is the exception with per-person tiers. Because our corporate pricing is unconfirmed, a quote-only page is both honest and standard.

### What to avoid

- Stock photos of generic “team meetings”, or AI images of people who do not exist.
- “Trusted by 200+ companies” or logo walls without permission.
- Partnership and accreditation badges (ITF, Cisco, Microsoft) that are not confirmed in writing.
- Keyword-stuffed city lists in body copy. One natural mention of Onitsha, Nkpor, Obosi and Awka is enough.
- Separate pages per city or per industry at this stage. They will be thin and compete with each other.

---

## 2. Options, best first

### Option A — Dedicated `/corporate-training/` page (recommended)

A single, B2B-focused page with its own title, meta description, H1, FAQ schema and quote form, reusing the existing lead pipeline.

- **SEO:** the only option that can rank for “corporate ICT training Onitsha”, “staff computer training Anambra” and “Excel training for companies in Onitsha”. A section on `/services/` cannot.
- **Backend:** none needed. `functions/api/apply.js` already accepts `type: "team"` and already labels the owner email “corporate training enquiry”. `organisation`, `team_size`, `topic` and `location` are already folded into the lead message.
- **Data:** no migration, no new table. Leads arrive in the same `leads` table and can be filtered with `WHERE type = 'team'`.
- **Effort:** about half a day for the page, copy, links and checks.
- **Risk:** low. If the owner later says no to on-site delivery, delete one card and one FAQ line.

### Option B — A “For teams” section on `/services/`

Cheaper, but it inherits the services page’s title and description, so it cannot rank for corporate queries, and the quote form would compete with the service quote form on the same URL.

- Good only as a stopgap if the page must ship today.
- It also makes `/services/` longer and muddier for people looking for CCTV or solar installation.

### Option C — A separate microsite or subdomain

A second site for B2B, or a page-builder landing page.

- Splits the domain authority of a new site, doubles maintenance, and breaks the “one source of truth in `data/site.json`” rule.
- Only worth revisiting if corporate becomes more than half of revenue and needs its own brand.

### Recommendation

Ship **Option A**. Then add, in this order: a print-to-PDF one-page proposal on the same page, a corporate link in the footer and a callout on `/courses/`, and a Google Business Profile “Service” entry for corporate training. Do not build city pages or industry pages until the main page has real enquiries.

---

## 3. How to build Option A in this repo

1. **Copy** — add a `corporate` export in `content/site.mjs` holding every string from section 5 below. The page template reads only from that object, so the owner can edit copy in one file.
2. **Template** — add `renderCorporateTraining()` in `tools/build.mjs`:
   - returns `{ title, description, canonical, inner, jsonLd }` like every other page;
   - JSON-LD: `Service` (provider = OCATECH `EducationalOrganization`, `areaServed` = Onitsha, Nkpor, Obosi, Awka), `FAQPage` from the FAQ list, `BreadcrumbList`;
   - page body follows the section order in section 5.
3. **Register the page** — add `["corporate-training/index.html", renderCorporateTraining()]` to the `pages` array and `"/corporate-training/"` to `sitemapPaths`, both in `tools/build.mjs`.
4. **Form** — plain HTML POST to `/api/apply`, `data-success="/success/"`, hidden `type="team"`, honeypot `website`, consent checkbox, and `mode` limited to `In person`, `At your premises`, `Online` or empty (`No preference`), against the API whitelist. Put the town into the free-text `location` field, which the API already appends to the lead details. `start` must be one of `As soon as possible`, `Within a month`, `Just exploring` or empty.
5. **Navigation** — add `["Corporate training", "/corporate-training/"]` to `nav` in `content/site.mjs`, which feeds both the header and the footer quick links, plus a callout card on `/services/` and `/courses/`. The header now carries seven links, so the full nav only switches on at 1024 px; tablets and phones use the Menu button.
6. **Chat and WhatsApp** — update `chat.handoff` and the chatbot system prompt in `content/site.mjs` so corporate questions route to the page, and add a corporate WhatsApp preset (section 5.6).
7. **Privacy** — extend `privacy.sections[1]` in `content/site.mjs` to say team enquiries are stored and used to prepare a quote.
8. **Verify** — `node tools/build.mjs`, `node tools/check.mjs`, `node --test tests/`. `check.mjs` will confirm the new page has a title, description, canonical, one H1, valid JSON-LD, that all internal links resolve and that the sitemap lists it.

Two decisions the code needs before it ships:

- **On-site delivery.** The page copy below promises training at the client’s office. If the owner has not agreed to travel, remove that card and the matching FAQ answer, and keep center plus live online.
- **Invoice and purchase order.** The FAQ below says we will confirm paperwork at the needs-check stage. Do not upgrade that to “we issue invoices” unless the owner confirms it.

---

## 4. Corporates to target

Verify each contact and current staff count before outreach. Names below are public organisations in Onitsha and Anambra, not clients.

### Priority order for the first 90 days

**Tier 1 — walk-in distance (start here)**

| Segment | Examples | What to sell | Who to ask for |
|---|---|---|---|
| Large market clusters | Onitsha Main Market line associations, Ochanja, Building Materials, Electronics International Market | Excel stock and price lists, WhatsApp business, AI for traders, digital bookkeeping | Market association secretary or chair |
| Secondary schools | Christ the King College Onitsha, Dennis Memorial Grammar School, private schools in Onitsha, Nkpor, Obosi | Staff digital literacy, computer studies teachers, exam records in Excel, school website | Principal or vice-principal academics |
| Hospitals and clinics | Iyi-Enu Mission Hospital Ogidi, private hospitals in Onitsha | Records in Excel, email and digital safety, scheduling | Administrator or records officer |
| Local government | Onitsha North and Onitsha South LGAs, nearby LGAs | Civil-servant computer skills, Excel reporting, cybersecurity awareness | Head of administration or ICT officer |
| Transport and logistics | ABC Transport, The Young Shall Grow Motors, GUO Transport (Onitsha terminals) | Excel for bookings and manifests, email, customer service | Branch manager or head office admin |

**Tier 2 — one meeting away**

| Segment | Examples | What to sell | Who to ask for |
|---|---|---|---|
| Manufacturing | Intafact Beverages (Onitsha), Cutix Plc (Nnewi), Innoson Vehicle Manufacturing (Nnewi), Pokobros Group, Krisoral Group, Juhel | Excel and Power BI for supervisors, cybersecurity awareness, AI productivity | HR or learning and development |
| Printing and publishing | Printing and publishing houses around Main Market and Awka | Graphic design, video, digital marketing, WordPress | Owner or production manager |
| Microfinance and cooperatives | Microfinance banks and cooperative societies in Onitsha and Awka | Excel reporting, digital lending records, fraud and phishing awareness | Operations manager |
| Hotels and hospitality | Hotels and event centres in Onitsha, Awka | Front-desk computer skills, Excel bookings, social media | General manager |
| Government agencies | Anambra State ICT Agency (ANSICTA), Solution Innovation District (SID), Anambra Broadcasting Service | Custom cohorts, digital skills for civil servants, content and design | Director or training coordinator |

**Tier 3 — longer sales cycle, better margins**

| Segment | Examples | What to sell | Who to ask for |
|---|---|---|---|
| Tertiary institutions | Nnamdi Azikiwe University (Awka), Chukwuemeka Odumegwu Ojukwu University, Federal Polytechnic Oko, Anambra State Polytechnic Mgbakwu, Nwafor Orizu College of Education | Staff upskilling, ICT unit training, pre-NYSC digital skills | Registrar, ICT director or bursar |
| Banks and insurance branches | Commercial bank branches and insurance offices in Onitsha | Cybersecurity awareness, Excel, customer-service digital tools | Branch manager |
| NGOs and development programmes | Youth and women empowerment NGOs, church skills programmes | Cohort digital literacy, train-the-trainer, coding clubs | Programme manager |
| Telecoms and IT resellers | ICT shops and computer dealers in Onitsha | Hardware, networking and cybersecurity certification tracks | Owner or technical lead |

### The pitch that works for each

- **Traders and SMEs:** “Your staff lose hours retyping stock and prices. We teach them Excel and WhatsApp ordering in four weeks, using your own products as the practice data.”
- **Schools:** “One teacher who can run records, results and reports in Excel saves the school weeks each term. We can train your admin team at your school or at our lab.”
- **Manufacturing and logistics:** “Supervisors already collect the numbers. We teach them to turn those numbers into a dashboard their manager can read.”
- **Government and NGOs:** “We deliver a fixed cohort, assess everyone, and issue certificates you can verify online one by one.”

### What not to do

Do not cold-email a generic “we offer corporate training” letter. Lead with the specific task their staff do badly today, offer a free 30-minute skills check, and quote after that. Do not name any organisation as a client until they have paid and agreed in writing.

---

## 5. SEO-ready page copy

Paste-ready. Typographic apostrophes and curly quotes are intentional.

### 5.1 Metadata

- **URL:** `/corporate-training/`
- **Title (54):** `Corporate ICT Training in Onitsha, Anambra | OCATECH`
- **Meta description (152):** `Practical ICT and AI training for teams in Onitsha and Anambra. We train your staff on site, at our center or live online, with verifiable certificates.`
- **OG image:** reuse the 1200×630 share image; alt: “OCATECH corporate ICT training for staff in Onitsha”.
- **Primary keyword:** corporate ICT training Onitsha.
- **Secondary:** staff computer training Anambra; Excel training for companies in Onitsha; cybersecurity awareness training for staff; onsite computer training Onitsha; corporate AI training Nigeria.

### 5.2 Hero

> **H1:** Corporate ICT training for teams in Onitsha and Anambra
>
> Train your staff on the computer, data, design and security skills their work needs — at our Onitsha center, at your office, or live online.
>
> **Buttons:** Request a training quote · Chat on WhatsApp
>
> **Trust line:** Registered business BN 9677251 · 62 New Market Road, Onitsha · Certificates you can verify online

### 5.3 Who we train

> **H2:** Training built around the work your team already does
>
> **Businesses and shops.** Staff learn Excel for stock and price lists, WhatsApp for orders, and AI tools for quotes, product descriptions and customer replies.
>
> **Offices and admin teams.** Word, Excel, email, file management, reports and safe use of the internet, taught on the tasks that come up every week.
>
> **Schools, churches and NGOs.** Digital literacy for staff, computer studies support for teachers, and cohort training for youth and empowerment programmes.
>
> **IT and operations teams.** Networking, hardware maintenance, Wi-Fi troubleshooting and cybersecurity awareness, with practical work on real equipment.

### 5.4 What we teach

> **H2:** Subjects we can build a team programme from
>
> - **Office productivity** — Word, Excel, PowerPoint, email and file management, from the Certificate in Computer Application.
> - **AI at work** — ChatGPT, Gemini, Copilot and Canva for writing, research, images and customer replies.
> - **Data and reporting** — Excel formulas, pivot tables, SQL and Power BI dashboards for supervisors and admin staff.
> - **Digital marketing and content** — social media, ad campaigns, graphic design and video for in-house teams.
> - **Web and software** — WordPress, frontend, React, backend, Python and AI-assisted development for product and IT teams.
> - **Networking and security** — cybersecurity awareness, hardware maintenance, Wi-Fi and LAN setup, and CCNA for technical staff.
>
> Not on the list? Tell us the skill your team is missing and we will say honestly whether we can teach it.

### 5.5 Delivery options

> **H2:** Three ways to run the training
>
> **At our center in Onitsha.** We have the computers, the projector and backup power. Your staff arrive and start. Classes run Monday to Saturday, 8AM to 6PM.
>
> **At your office or school.** An instructor comes to your premises in Onitsha, Nkpor, Obosi, Awka or a nearby town. We agree the room and equipment before the first session.
>
> **Live online.** Instructor-led sessions for teams that work remotely or across branches. Most courses run online; hardware maintenance and CCNA are in person only.

### 5.6 How it works

> **H2:** From first message to certificate
>
> **1. Tell us the gap.** Send your team size, their roles and the tools they struggle with, using the form or WhatsApp.
>
> **2. Get a written plan and quote.** We agree the topics, the hours and a group price. Getting a quote costs nothing.
>
> **3. Train hands-on.** Sessions use your real documents, products or data wherever possible. Mornings, afternoons, evenings and Saturdays are available.
>
> **4. Finish with proof.** Each participant completes a short practical assessment and receives a certificate of completion that can be checked on our verify page.

### 5.7 Pricing

> **H2:** Group pricing, quoted per team
>
> The price depends on the subject, the number of staff and the hours you need. Send the details and we will reply with a written quote. No payment is needed to get one.

### 5.8 FAQ (use for `FAQPage` schema)

> **H2:** Questions organisations ask
>
> **Can you train our staff at our office?**
> Yes, for teams in Onitsha, Nkpor, Obosi, Awka and nearby towns. We confirm the room, power and computers before the first session.
>
> **How many staff can join one class?**
> Tell us your team size and we will confirm what fits our lab or your venue. Groups of different sizes are quoted separately.
>
> **Can training run outside working hours?**
> Yes. We schedule mornings, afternoons, evenings and Saturdays, subject to trainer availability.
>
> **Do participants need their own laptops?**
> At our center, computers are provided. For training at your premises, we agree the equipment list before we start.
>
> **Do participants get certificates?**
> Yes. Each person receives a certificate of completion after the practical assessment, and every certificate can be checked on our verify page.
>
> **Can you work with our procurement process?**
> We send a written quote before training and a receipt for every payment. Tell us what your organisation needs at the needs-check stage and we will confirm what we can provide.
>
> **How much does corporate training cost?**
> It is quoted per team, not per seat. The quote depends on the subject, the number of staff and the hours. Request a quote and we will put it in writing.
>
> **Where are you located?**
> 62 New Market Road, Onitsha, beside the Glo office and Mr. Bigg’s at Ogbommanu, just before Onitsha Main Market.

### 5.9 Quote form

> **H2:** Request a training quote
>
> **Labels:** Your name · Organisation · Phone or WhatsApp · Work email (optional) · Team size · What should they learn? · Preferred format · Where is your team? (optional) · What should change after the training? (optional)
>
> **Team size options:** 2–5 staff · 6–15 staff · 16–30 staff · 30+ staff
>
> **Subject options:** Office productivity · AI at work · Data and reporting · Digital marketing and content · Web and software · Networking and security · A mix of these
>
> **Format options:** At our center in Onitsha · Your office or school · Live online (default `No preference`, so a team can skip the choice)
>
> **Consent:** I agree that OCATECH may contact me about this request. See the privacy policy.
>
> **Button:** Send quote request
>
> **Note under the button:** We reply on WhatsApp or by email. Getting a quote is free.

### 5.10 Closing section

> **H2:** Start with a 30-minute skills check
>
> Tell us what your team should be able to do after the training. We will tell you what it takes, what it costs and whether we are the right people to teach it.
>
> **Buttons:** Request a training quote · Chat on WhatsApp

### 5.11 WhatsApp preset

> Hello OCATECH, I would like to discuss corporate training for my team. We are based in ______ and have about ______ staff.

### 5.12 Structured data

- `Service` — `name`: “Corporate ICT training”, `serviceType`: “Corporate ICT and AI training”, `provider`: the OCATECH `EducationalOrganization` node already used on the home page, `areaServed`: Onitsha, Nkpor, Obosi, Awka, `availableChannel`: center, on-site, online.
- `FAQPage` — the eight questions above, word for word.
- `BreadcrumbList` — Home → Corporate training.
- No `Offer` with a price, no `aggregateRating`, no `Review`.

### 5.13 Internal links to include

`/courses/` (subject list), `/fees/` (individual course prices), `/verify/` (certificate check), `/about/` (who we are), `/contact/` (address and hours), `/privacy/` (consent), `/apply/` (individual staff who want to join a public class).

---

## 6. Claims to confirm before publishing

1. On-site delivery at client premises, and how far the trainer will travel.
2. Whether group pricing is a flat fee, per participant, or per day.
3. Whether invoices and purchase orders are supported.
4. Maximum group size at the center and at a client venue.
5. Certificate wording for corporate cohorts, and whether attendance reports are issued.
6. Permission to name any past client or use any logo.

Until each is confirmed, the copy above stays inside what the site can already defend.
