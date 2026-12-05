> **Archived (2026-12-05):** Superseded by [IMPLEMENTATION-PLAN.md](../../IMPLEMENTATION-PLAN.md). Phone + PIN sign-in was retired in `db/migrations/006-retire-pins.sql`.

# OCATECH Student Portal — Architecture & Implementation Plan

> **Objective:** Build a lightweight, phone-fast, zero-dependency Student Portal & Desk Admin Back-Office for **OCATECH Digital Solutions** (62 New Market Road, Onitsha).  
> **Cost:** $0/month ongoing — runs entirely on existing Cloudflare Pages + Functions + Cloudflare D1 SQLite database.  
> **Key Strength:** Unified ledger syncing online Paystack payments with in-person center cash/POS desk payments.

---

## 1. Core Philosophy & Flow

### No Complex Passwords
* In Nigeria, students frequently forget alphanumeric passwords and jam administrative support lines with reset requests.
* **Authentication Model:** **Phone Number** (or Student ID) + **4-digit PIN** (defaulting to the last 4 digits of the student's phone number).
* **Reset Flow:** 1-click reset to default via WhatsApp or Desk Admin in 5 seconds.

### Automatic Provisioning (Zero Separate Signup)
* **Online Enrolments (`/apply/` or Paystack):** Account is created automatically upon application/payment. Default PIN and Student ID are issued on the spot.
* **Offline Walk-Ins (Center Desk):** Receptionist registers the student in the Desk Admin panel in 30 seconds. Account activates immediately.

---

## 2. Database Schema (D1 SQL)

A unified migration script (`db/portal-schema.sql`) creating four lightweight tables:

```sql
-- 1. Enrolled Students
CREATE TABLE IF NOT EXISTS students (
  student_id TEXT PRIMARY KEY,               -- e.g. 'OCA-2026-001'
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,                -- Main login identifier
  email TEXT,
  course_slug TEXT NOT NULL,
  course_title TEXT NOT NULL,
  pin_hash TEXT NOT NULL,                    -- SHA-256 hash of 4-digit PIN
  total_fee INTEGER NOT NULL,                -- Full tuition in Naira
  amount_paid INTEGER NOT NULL DEFAULT 0,    -- Total paid to date
  balance_due INTEGER NOT NULL DEFAULT 0,    -- Outstanding balance
  batch_schedule TEXT,                       -- e.g. 'Mon/Wed/Fri (10am–12pm)'
  status TEXT NOT NULL DEFAULT 'active',     -- 'active', 'completed', 'paused'
  enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
  notes TEXT
);

-- 2. Course Materials & Practice Resources
CREATE TABLE IF NOT EXISTS materials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_slug TEXT NOT NULL,
  week_num INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  description TEXT,
  download_url TEXT NOT NULL,
  file_type TEXT DEFAULT 'pdf',             -- 'pdf', 'zip', 'doc', 'link'
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Student Session Tokens (HttpOnly Cookie Auth)
CREATE TABLE IF NOT EXISTS portal_sessions (
  token TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  FOREIGN KEY (student_id) REFERENCES students(student_id) ON DELETE CASCADE
);

-- 4. Admin Session Tokens
CREATE TABLE IF NOT EXISTS portal_admin_sessions (
  token TEXT PRIMARY KEY,
  role TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);
```

---

## 3. Phase-by-Phase Implementation Steps (Status: 100% Complete)

### Phase 1: Database Migration & Serverless Auth Core — [x] COMPLETED
* **Tasks:**
  1. [x] Create `db/portal-schema.sql` and integrate into `db/schema.sql`.
  2. [x] Implement native Web Crypto PIN hashing (`SHA-256` + salt) inside serverless functions (`functions/api/portal/auth-helper.js`).
  3. [x] Implement secure authentication endpoints in `functions/api/portal/`:
     * [x] `POST /api/portal/login`: Validates Phone + PIN, issues secure HttpOnly `SameSite=Strict` cookie (`ocatech_portal_session`).
     * [x] `POST /api/portal/logout`: Clears cookie and invalidates session token in D1.
     * [x] `GET /api/portal/me`: Validates cookie, returns student profile, tuition status, and assigned batch.
     * [x] `POST /api/portal/change-pin`: Allows student to update their 4-digit PIN anytime.
  4. [x] Wire routes in `functions/worker.js`.
* **Deliverable:** Working, tested serverless auth API with zero external dependencies.

---

### Phase 2: Student Dashboard & Course Materials Hub — [x] COMPLETED
* **Tasks:**
  1. [x] **Login Page (`/portal/login/`):**
     * Clean, responsive dark-UI login box.
     * Phone Number + 4-digit PIN input.
     * *"Forgot PIN? Reset via WhatsApp"* shortcut.
     * Accessible error alerts and focus management (`assets/js/portal-login.js`).
  2. [x] **Student Dashboard (`/portal/`):**
     * **Header Card:** Student Name, Student ID badge (`OCA-2026-XXX`), Enrolled Course, and Batch Schedule.
     * **Tuition & Balance Card:**
       * Total Course Fee, Amount Paid, and Balance Due.
       * If balance > 0: High-visibility **"Pay Remaining ₦XX,000 via Paystack"** button (initializes Paystack for exact balance due).
       * If balance = 0: Green *"Tuition Fully Paid"* badge with printable digital receipt.
     * **Course Materials Tab:**
       * Downloadable lecture notes, practice templates, and cheat sheets sorted by week.
       * Official software installation links (VS Code, Python, CapCut, Figma, etc.).
     * **Certificate Status Card:**
       * Shows completion progress; once graduated, renders certificate download button and direct link to public verification (`/verify/?code=OCA-...`).
  3. [x] **Endpoints:**
     * [x] `GET /api/portal/materials`: Returns materials for the student's specific enrolled course.
     * [x] `POST /api/portal/pay-balance`: Creates Paystack transaction for the remaining balance.
* **Deliverable:** Fully functional student dashboard allowing students to study, track balance, pay remaining fees, and download files.

---

### Phase 3: Center Desk Admin Back-Office (`/portal/admin/`) — [x] COMPLETED
* **Tasks:**
  1. [x] **Admin Authentication:**
     * Admin login protected by `ADMIN_PASSWORD` (stored encrypted in Cloudflare dashboard variables, default `ocatech2026`).
  2. [x] **Desk Cashier & Student Management Interface (`assets/js/portal-admin.js`):**
     * **Directory View:** Search students by Phone, Name, or Student ID.
     * **Quick Walk-In Registration:**
       * Form: Student Name, Phone, Email, Course, Batch, Amount Paid Today, Payment Channel (Cash, POS, Bank Transfer).
       * Auto-generates Student ID and sets default PIN.
     * **Record Offline Payment:**
       * Select student -> Enter installment amount received at desk -> Balance recalculates automatically.
     * **One-Click PIN Reset:**
       * Instantly resets student's PIN back to the last 4 digits of their phone.
     * **Materials Uploader:**
       * Add a new resource title, week number, and download link for any of the 17 courses.
     * **Graduate Student & Issue Certificate:**
       * Marks student as graduated and inserts official record into D1 `certificates` table for verification at `/verify/`.
  3. [x] **Endpoints:**
     * [x] `POST /api/portal/admin?action=login`
     * [x] `GET /api/portal/admin?action=students`
     * [x] `POST /api/portal/admin?action=new-student`
     * [x] `POST /api/portal/admin?action=record-payment`
     * [x] `POST /api/portal/admin?action=reset-pin`
     * [x] `POST /api/portal/admin?action=add-material`
     * [x] `POST /api/portal/admin?action=graduate`
* **Deliverable:** Self-service administrative back-office for managing students, cash payments, and course resources.

---

### Phase 4: Integration with Existing Online Flows — [x] COMPLETED
* **Tasks:**
  1. [x] **Update Paystack Verify (`/functions/api/pay/verify.js` & `/functions/api/pay/receipt.js`):**
     * When an online payment succeeds, auto-create/update the student in `students` table.
     * Provide portal login details and assigned Student ID directly on the `/payment-success/` voucher page.
  2. [x] **Update Standard Application (`/functions/api/apply.js`):**
     * When an in-person application is submitted, create a pre-enrolment record in `students` with `amount_paid: 0`.
  3. [x] **Nav & Footer Update:**
     * Add clean "Portal" link in main header menu and "Student portal" in footer.
* **Deliverable:** Total end-to-end synergy between website admissions, Paystack, and the portal.

---

### Phase 5: Design, Accessibility & Quality Assurance — [x] COMPLETED
* **Tasks:**
  1. [x] Style everything using OCATECH brand tokens (`#071125` navy, `#FF6600` orange, `#46CEFF` cyan, `#3FB200` green).
  2. [x] Strict CSP validation (no inline styles or scripts).
  3. [x] Mobile-first testing at 360px viewport.
  4. [x] Ensure zero build errors in `tools/check.mjs` (59 pages, 1 CSS, 9 JS files checked clean).
  5. [x] Production deploy to Cloudflare (`https://ict.ocatech.workers.dev/`).
* **Deliverable:** Production-grade, secure, fast portal ready for active classes.

---

### Phase 6: Academic Progression & Desk Financial Tools — [x] COMPLETED
* **Tasks:**
  1. [x] **Downloadable Official Fee Statement & Receipt (`#view-statement-btn`):**
     * High-res printable statement modal with official OCATECH seal, installment payment ledger, and PDF print stylesheet.
  2. [x] **1-Tap WhatsApp Receipt Generator for Desk Staff:**
     * Direct WhatsApp dispatch formatting full payment details, reference, balance due, and portal login instructions.
  3. [x] **Curriculum Syllabus & Learning Roadmap (`#syllabus-section`):**
     * Displays duration, skill level, and tools taught for the student's enrolled course.
     * Interactive outcomes checklist that calculates percentage progress and persists locally (`localStorage`).
     * Capstone defense project requirement card to prepare students for graduation.
  4. [x] **Virtual Student ID Card with Built-in QR Code (`#view-id-card-btn`):**
     * Digital ID badge with avatar initials, student ID, course, batch, session, and verified enrollment chip.
     * Self-contained, zero-dependency SVG QR Code generator linking to public verification (`/verify/?code=OCA-2026-XXX`).
     * 1-Click Print/Save as PDF.
  5. [x] **Desk Admin Financial & Ops Summary Bar:**
     * Real-time metrics tracking Total Tuition Billed, Total Collected to Date, Outstanding Balances, and Active/Graduated student ratio.
  6. [x] **1-Click Export Student Roster to CSV (`#export-csv-btn`):**
     * Instant client-side CSV export of the full student ledger compatible with Microsoft Excel and Google Sheets.
* **Deliverable:** End-to-end academic tracking, verifiable digital credentials, and comprehensive back-office operational tools.

---

### Phase 7: Daily Attendance, Capstone Defenses & Class Broadcasts — [x] COMPLETED
* **Tasks:**
  1. [x] **Daily Lab Attendance Register (`#admin-attendance-card`):**
     * D1 `attendance` table tracking student roll-call per date with unique constraints.
     * Batch filter (*Morning*, *Afternoon*, *Evening*, *Weekend*) and class date picker.
     * 1-tap **Present** / **Absent** toggles with instant status and count updates.
     * Student dashboard displays live attendance percentage and attended class count.
  2. [x] **Capstone Project Defense Submissions (`#project-submission-wrap` & `#admin-projects-card`):**
     * D1 `project_submissions` table for capstone deliverables.
     * Student submission box: Project Title, Deliverable URL (GitHub, Google Drive, Figma, live link), and Defense notes.
     * Live review status pill (*Pending Review*, *Approved & Cleared*, *Revision Requested*).
     * Instructor review dashboard in Desk Admin: 1-click **Approve Defense** or request revisions with structured feedback.
  3. [x] **Bulk WhatsApp Announcement Formatter (`#admin-broadcast-card`):**
     * Filter students by cohort/batch.
     * 1-click **Copy Phone Numbers (CSV)** for direct insertion into WhatsApp Broadcast lists.
     * 1-click **Copy Formatted Announcement Text** with center branding, address, and portal login links.
* **Deliverable:** Complete laboratory operational suite streamlining physical attendance, student project reviews, and cohort communication.

---

### Phase 8: Progressive Web App (PWA) — [x] COMPLETED (commit 2ae4d43)
* **Tasks:**
  1. [x] **Web App Manifest (`dist/manifest.json`):** `name: "OCATECH Student Portal"`, `short_name: "OCATECH"`, `start_url: "/portal/"`, `display: "standalone"`, brand colours `#071125` / `#012d96`, icons 192×192 and 512×512.
  2. [x] **Service Worker (`assets/js/portal-sw.js` → `dist/portal-sw.js`):** Network-first for portal HTML shells with cache fallback; cache-first for fingerprinted `/assets/*`; network-only for all `/api/*` calls. Pre-caches portal login, dashboard and admin shells on install. Old caches purged on activate.
  3. [x] **SW Registration:** Registered from `portal-dashboard.js` after page load with scope `/`. Non-fatal — silently ignored if SW is unsupported.
  4. [x] **`<link rel="manifest">` + `<meta name="theme-color">`:** Injected into the `<head>` of all three portal pages (login, dashboard, admin) via `extraHead` in `layout.mjs` shell.
  5. [x] **HTTP headers:** `portal-sw.js` served `no-cache`/`no-store` + `Service-Worker-Allowed: /`; `manifest.json` with 1-hour public cache.
* **Deliverable:** Portal is installable as a home-screen app on Android and iOS. Students can open `/portal/` offline after their first visit; cached assets load instantly on repeat visits.

---

### Phase 9: Admin Student Edit/Delete, Student Attendance History & Session Guards — [x] COMPLETED
* **Tasks:**
  1. [x] **Admin Student Edit Modal (`#edit-student-modal` & `action=update-student`):** Center admin can update student name, phone, email, course program, batch schedule, and agreed total tuition. Recalculates balance due automatically.
  2. [x] **Admin Student Delete (`action=delete-student`):** 1-click student removal with cascading deletion of student records, certificates, attendance, project submissions, and sessions.
  3. [x] **Student Attendance History Modal (`#attendance-modal`):** Students can click their Attendance Metric Card to view total classes held, attended, rate percentage, and recent roll-call log with date and Present/Absent badges.
  4. [x] **Session Expiry Guards:** All student dashboard and admin portal background API calls intercept HTTP 401 Unauthorized and redirect smoothly to login.
* **Deliverable:** Fully rounded back-office student lifecycle management and transparent attendance logs for students.

---

## 4. Security & Privacy Safeguards

1. **HttpOnly Cookie Authentication:** Sessions cannot be read or stolen by malicious client-side JavaScript.
2. **Encrypted Passwords & PINs:** PINs are hashed using salted SHA-256 before storage; plain PINs are never stored in D1.
3. **Restricted Materials Access:** Students can only view and download resources assigned to their specific enrolled course.
4. **Rate Limiting:** Protects the login endpoint against brute-force guessing (>5 failed attempts temporarily throttles the IP).
5. **No Banking Secrets:** Paystack handles all card numbers and banking data on their PCI-DSS Level 1 servers; OCATECH never touches card details.

---

## 5. Summary Timeline

| Stage | Focus | Effort |
|---|---|:---:|
| **Phase 1** | Database schema, Web Crypto auth, and session cookies | 1-2 hours |
| **Phase 2** | Student Login & Dashboard (Tuition ledger, balance pay, resources) | 2-3 hours |
| **Phase 3** | Desk Admin Back-Office (Student search, cash payments, PIN reset) | 2 hours |
| **Phase 4** | Paystack auto-provisioning & Nav integration | 1 hour |
| **Phase 5** | Design polish, CSP check, check.mjs, and deploy | 1 hour |
