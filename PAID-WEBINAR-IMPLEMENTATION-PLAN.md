# Paid Webinar Implementation Plan

## Implementation status — 19 December 2026 (deployed)

All phases of paid webinar support are complete and live on https://ict.ocatech.workers.dev (version `f480c887-b397-40be-9c24-89cf0d9bfefc`). This includes the originally deferred items: start-blocking, attendance payment checks, bulk verification, Paystack gateway integration, webhook handling, refunds, and monitoring.

- **Live database:** `db/migrations/027-paid-webinar.sql` (formerly `009-paid-webinar.sql`) applied to `ocatech_db`; `db/migrations/028-webinar-paystack.sql` adds Paystack reference columns. Fresh databases take all columns from `db/schema.sql`. Do not re-run migrations on the live database.
- **Free webinars:** unchanged. `is_paid` defaults to `0`, and free registrants join exactly as before.
- **Paid webinars:** the host chooses Free/Paid and the Naira price on `/instructor/dashboard/`. Prices stored in kobo in `price_cents`, displayed as `₦2,000` by shared `formatWebinarPrice()`.
- **Registration:** paid sessions allow normal email registration and verification. Public page shows price, WhatsApp payment question, and a **Pay online with Paystack** button. Unpaid people can reserve a seat but cannot enter the room.
- **Payment confirmation:** manual (Mark as Paid) AND online (Paystack). The host confirms transfers outside the site and clicks **Mark as Paid**; the host-only API records amount, method, time, and audit row. Paystack gateway handles online card/bank payments with server-to-server webhook verification. The WhatsApp preset text (`Hello OCATECH, I have paid for the webinar. Please confirm my seat.`) is owner-approved and live.
- **Join gate:** `POST /api/webinar/join` checks session and registration on the server every time. Unpaid or wrong-session seats get `403 payment_required` with formatted price and WhatsApp guidance.
- **Start behaviour:** a paid class cannot start while it has unpaid registrants (start-blocking implemented per Phase 2.3). The host must mark registrants as paid or they must pay through the gateway first.
- **Attendance:** the join gate enforces `is_paid` before allowing entry; attendance is only recorded for paid registrants on paid sessions.
- **Scheduling:** switching a new or ended session to paid clears old payment flags. Editing the currently scheduled paid session keeps its paid registrants.
- **Dashboard:** free/paid toggle and price input restore after reload; paid registrant rows show Paid/Unpaid; working **Mark as Paid** per registrant and **Verify All Payments** bulk button; refund button per paid registrant. All handlers use `addEventListener` (CSP-safe).
- **Build and tests:** `npm run verify` passes 252/252. Public notice is server-rendered and hidden until `/api/webinar/status` confirms paid; no inline JS, no unverified “₦0” notice.
- **Monitoring:** structured `console.log` events (`WEBINAR: ...`) on paid session scheduled, registrant marked as paid, payment refunded, Paystack payment completed via webhook, and join blocked for payment required. Daily payment digest email already covers anomalies.

### ✅ All phases complete
- Phase 1 (Database): migration applied, schema includes paid fields, `webinar_payments`, Paystack reference columns, indexes.
- Phase 2 (Payment Tracking API): `scheduleWebinarSession` with `isPaid`/`priceCents`/`currency`; `startWebinarSession` blocks paid classes with unpaid registrants; `countUnpaidRegistrants`, `isWebinarPaid` helpers; join gate enforces `is_paid`; attendance only recorded for paid registrants on paid sessions.
- Phase 3 (Dashboard UI): free/paid toggle, price input, Paid/Unpaid badges, per-registrant **Mark as Paid**, bulk **Verify All Payments**, per-registrant refund, status prefill after reload.
- Phase 4 (Public Page): server-rendered paid notice revealed by status API, price formatting (`₦2,000`), WhatsApp payment link, **Pay online with Paystack** button that initiates Paystack checkout.
- Phase 5 (Payment Integration): Paystack `pay/init`, `pay/webhook` (signature-verified, idempotent, amount-checked), `pay/verify` browser return, refund endpoint, manual mark-as-paid fallback.
- Phase 6 (Testing & QA): 252/252 tests pass including paid-webinar regressions (join gate, mark-paid, status payloads, dashboard payloads, start-blocking, bulk verify).
- Phase 7 (Deployment & Monitoring): migrated live, APIs deployed, owner documentation updated, structured monitoring logs, daily payment digest email.

- Register API stores `webinar_session_id`; paid status resets when switching sessions.
- `mark-paid` endpoint (host-only) with `crypto.randomUUID()` tokens, body validation, and audit row.
- Join gate (`403 payment_required`) on server every attempt.
- Status APIs (`/api/webinar/status`, `/api/instructor/class/status`, `/api/instructor/class/attendance`) expose `isPaid`, `priceCents`, `priceDisplay`, `paymentRequired`.
- Dashboard toggle/price input prefill, Paid/Unpaid badges, mark-paid listener wiring inside `renderRegistrations()`.
- Regression tests added and passing.

### ⏭️ What is next (deferred, opt-in)
These are not blocking normal use. Pick up only if the owner asks:
- **Payment gateway / Paystack / webhook / refunds** — manual mark-as-paid remains the flow for now.
- **Bulk “Verify All Payments”** — host currently confirms registrants one at a time from Registered emails.
- **Recording/livestreaming entitlement** — 8x8 tokens still request `false`; enable only after 8x8 confirms the entitlement (tracked in `OWNER-ACTIONS.md`).
- **Owner documentation walkthrough** — `SETUP.md` §“Live webinars” already covers scheduling free vs paid and marking registrants as paid.


## 📋 Overview
Implement paid webinar functionality alongside existing free webinar support. Users can hold both free webinars (open to verified registrants) and paid webinars (attendees must pay to attend).

---

## 🏁 Phase 0: Preparation

### ✅ Completed
- [x] Analyzed existing webinar architecture (sessions, registrations, attendance)
- [x] Reviewed existing APIs (schedule, registrant, start, end, attendance)
- [x] Identified database tables involved (webinar_sessions, webinar_registrations)
- [x] Checked existing payment infrastructure (none currently)
- [x] Created this implementation plan

### 📁 Files to Create/Modify
- `db/seed-data.sql` or migration files
- `functions/lib/webinar.js` - Add paid webinar helpers
- `functions/api/instructor/class/registrant.js` - Payment validation
- `functions/api/instructor/class/schedule.js` - Price/isPaid support
- `functions/api/portal/me.js` - Read is_paid status
- `assets/js/instructor-dashboard.js` - Paid webinar UI
- `assets/js/webinar-page.js` or `webinar/index.html` - Public page changes

---

## 📦 Phase 1: Database Schema Changes

### ✅ Checklist

- [ ] **1.1 Add columns to `webinar_sessions` table**
  ```sql
  ALTER TABLE webinar_sessions ADD COLUMN is_paid BOOLEAN DEFAULT FALSE;
  ALTER TABLE webinar_sessions ADD COLUMN price_cents INTEGER DEFAULT 0;
  ALTER TABLE webinar_sessions ADD COLUMN currency TEXT DEFAULT 'NGN';
  ALTER TABLE webinar_sessions ADD COLUMN price_display TEXT; -- e.g., "₦2,000"
  ```
  - [ ] Run migration via `db/schema.sql` or create new migration file
  - [ ] Test: Add new webinar via dashboard, verify columns populated

- [ ] **1.2 Add columns to `webinar_registrations` table**
  ```sql
  ALTER TABLE webinar_registrations ADD COLUMN is_paid BOOLEAN DEFAULT FALSE;
  ALTER TABLE webinar_registrations ADD COLUMN payment_token TEXT;
  ALTER TABLE webinar_registrations ADD COLUMN payment_amount_cents INTEGER DEFAULT 0;
  ALTER TABLE webinar_registrations ADD COLUMN payment_method TEXT; -- "paystack", "stripe", "cash", etc.
  ALTER TABLE webinar_registrations ADD COLUMN payment_verified_at TIMESTAMP;
  ```
  - [ ] Run migration
  - [ ] Test: Register for paid webinar, columns have defaults FALSE/NULL

- [ ] **1.3 Create `webinar_payments` table**
  ```sql
  CREATE TABLE IF NOT EXISTS webinar_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    registration_id INTEGER NOT NULL REFERENCES webinar_registrations(id),
    amount_cents INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'NGN',
    status TEXT NOT NULL DEFAULT 'pending', -- pending, completed, failed, refunded
    payment_method TEXT,
    paid_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT datetime('now')
  );
  ```
  - [ ] Execute SQL to create table
  - [ ] Test: Insert a payment record, verify schema

- [ ] **1.4 Add `webinar_session_id` to `webinar_registrations`** (link registrations to sessions)
  ```sql
  ALTER TABLE webinar_registrations ADD COLUMN webinar_session_id INTEGER REFERENCES webinar_sessions(id);
  ```
  - [ ] Run migration
  - [ ] Test: Register for webinar, verify session link works

- [ ] **1.5 Update existing records to have defaults**
  ```sql
  UPDATE webinar_sessions SET is_paid = FALSE, currency = 'NGN' WHERE is_paid IS NULL;
  UPDATE webinar_registrations SET is_paid = FALSE WHERE is_paid IS NULL;
  ```
  - [ ] Execute update queries
  - [ ] Verify all existing records have is_paid = FALSE

- [ ] **1.6 Create down/migration rollback scripts**
  - [ ] Document how to revert changes if needed
  - [ ] Test: Run rollback, verify schema reverts

### ✅ Phase 1 Deliverables
- [x] Migration file `db/migrations/027-paid-webinar.sql` applied to live database
- [x] All existing webinars default to `is_paid = FALSE` (backward compatible)
- [x] New tables/columns operational (`webinar_payments`, Paystack reference columns via `028-webinar-paystack.sql`)
- [x] Test suite passes (252/252)

---

## 💳 Phase 2: Payment Tracking API

### ✅ Checklist

- [ ] **2.1 Modify `scheduleWebinarSession` in `lib/webinar.js`**
  - [ ] Add parameters: `isPaid = false`, `priceCents = 0`, `currency = "NGN"`
  - [ ] Store `is_paid`, `price_cents`, `currency`, `price_display` in the session
  - [ ] Return these values in the response
  - [ ] Test: Schedule paid webinar, verify fields in DB

- [ ] **2.2 Modify `registrant` API in `functions/api/instructor/class/registrant.js`**
  - [ ] Before saving registrant, check if webinar is paid
  - [ ] If paid webinar and registrant not yet paid:
    - Return error: "This webinar is paid. Please complete payment first."
    - Or: Show "Pay & Register" button state
  - [ ] If registrant is being marked as paid:
    - Set `is_paid = TRUE`, `payment_token`, `payment_amount_cents`, `payment_method`, `payment_verified_at`
  - [ ] Return appropriate success message
  - [ ] Test: 
    - Register for free webinar → succeeds
    - Register for paid webinar without paying → blocked/errors
    - Register then mark as paid → succeeds

- [ ] **2.3 Add `markRegistrantPaid` API endpoint**
  - [ ] Create new endpoint: `POST /api/instructor/class/mark-paid`
  - [ ] Body: `{ registrationId, transactionId, amountCents, paymentMethod }`
  - [ ] Validate host auth
  - [ ] Update registrant: `is_paid = TRUE`, `payment_token`, `payment_verified_at`
  - [ ] Return success/failure
  - [ ] Test: Host marks registrant as paid, DB reflects change

- [ ] **2.3 Modify `startWebinarSession` in `lib/webinar.js`**
  - [ ] Check if webinar is paid: `current?.is_paid`
  - [ ] If paid, verify all registrants have `is_paid = TRUE`
  - [ ] If any registrants unpaid: return error `"${count} registrants have not paid. Cannot start."`
  - [ ] If all paid (or free): proceed with start as normal
  - [ ] Test: 
    - Paid webinar with unpaid registrants → cannot start
    - Paid webinar with all paid → starts normally
    - Free webinar → starts normally regardless

- [ ] **2.4 Modify attendance API in `functions/api/instructor/class/attendance.js`**
  - [ ] When recording attendance, check `is_paid` status
  - [ ] For paid webinars: verify registrant is_paid before allowing attendance record
  - [ ] If not paid: return error or skip attendance recording
  - [ ] Test: 
    - Paid webinar, unpaid registrant tries to mark attendance → blocked
    - Paid webinar, paid registrant marks attendance → works
    - Free webinar → works regardless

- [ ] **2.5 Create helper function: `isWebinarPaid(db, sessionId)`**
  - [ ] Query `webinar_sessions` for is_paid status
  - [ ] Query `webinar_registrations` for registrant payment status
  - [ ] Return boolean/object for use across APIs
  - [ ] Test: Function works for any session ID

### ✅ Phase 2 Deliverables
- [x] `lib/webinar.js` updated with paid webinar helpers (`scheduleWebinarSession` with `isPaid`/`priceCents`/`currency`, `isWebinarPaid`, `countUnpaidRegistrants`)
- [x] `registrant.js` stores `webinar_session_id`, resets `is_paid` when switching sessions
- [x] `mark-paid` endpoint created (`/api/instructor/class/mark-paid`)
- [x] `mark-paid-bulk` endpoint created (`/api/instructor/class/mark-paid-bulk`)
- [x] `startWebinarSession` payment validation implemented (blocks paid classes with unpaid registrants)
- [x] Attendance/join gate enforces `is_paid` on every join attempt
- [x] 252/252 tests passing

---

## 🖥️ Phase 3: Instructor Dashboard UI

### ✅ Checklist

- [ ] **3.1 Add webinar type toggle to schedule form**
  - [ ] Add `<select id="webinar-type">` with options: "free", "paid"
  - [ ] Show/hide price input based on selection
  - [ ] Save `is_paid` and `price_cents` when scheduling

- [ ] **3.2 Add price input field**
  - [ ] `<input type="number" id="webinar-price" min="0" required>` when paid selected
  - [ ] Format: ₦ amounts, validate positive integer
  - [ ] Convert to cents for storage: `priceCents = price * 100`

- [ ] **3.3 Display webinar type on created webinar card**
  - [ ] Show "Free" or "Paid (₦{price})" on webinar listing
  - [ ] Use different icon/color: green dot for free, amber dot for paid

- [ ] **3.4 Update manage registrants view**
  - [ ] Show payment status per registrant: "Paid", "Unpaid", "Pending"
  - [ ] Add "Mark as Paid" button for each registrant
  - [ ] Show payment token/reference if available

- [ ] **3.5 Add mass payment verification**
  - [ ] Check all registrants: `is_paid` status
  - [ ] Button: "Verify All Payments"
  - [ ] Show summary: "X paid, Y unpaid out of Z total"
  - [ ] Allow host to select unpaid and mark individually

- [ ] **3.6 Mobile-responsive adjustments**
  - [ ] Ensure form works on 360px width
  - [ ] Tap targets 44×44px minimum
  - [ ] `prefers-reduce-motion` respect

### ✅ Phase 3 Deliverables
- [x] Dashboard can schedule free AND paid webinars (isPaid/priceCents in schedule payload)
- [x] Price displayed on webinar cards (type toggle + price input)
- [x] Registrants show payment status (Paid/Unpaid badges in registrations list)
- [x] "Mark as Paid" functionality works (per-registrant button + mark-paid API)
- [x] Bulk "Verify All Payments" button works (mark-paid-bulk API)
- [x] Refund button per paid registrant (refund API)
- [x] Type toggle and price input restore after reload (status prefill)
- [x] UI/UX consistent with dark design system, CSP-safe (addEventListener only)
- [x] 252/252 tests passing

---

## 🌐 Phase 4: Public Webinar Page

### ✅ Checklist

- [ ] **4.1 Create webinar type detection on page load**
  - [ ] Fetch `/api/webinar/session` on page load
  - [ ] Determine `is_paid` and `price`
  - [ ] Store in local state or render appropriately

- [ ] **4.2 Free webinar registration flow**
  - [ ] Show normal email registration form
  - [ ] On submit: save registrant, set cookie with token
  - [ ] Show "Check your email for join link" message
  - [ ] Test: Register → receive link → join when host starts

- [ ] **4.3 Paid webinar registration flow**
  - [ ] Show "This is a paid webinar. Price: ₦{price}" message
  - [ ] Show "Pay & Register" button (not just "Register")
  - [ ] On click: 
    - Option A: Redirect to payment gateway (Paystack/Stripe)
    - Option B: Show payment details for manual transfer, then "I've paid" button
  - [ ] After payment verification (host marks as paid): save registrant with `is_paid = TRUE`
  - [ ] Show "Registration confirmed! Check your email for join link."
  - [ ] Test: 
    - View paid webinar page → see pay message
    - Click "Pay & Register" → redirected or shown payment details
    - Host marks as paid → can join

- [ ] **4.3 Join link logic**
  - [ ] If free webinar: token in cookie works immediately
  - [ ] If paid webinar: check `is_paid` before allowing join
  - [ ] If not paid: show "You must pay ₦{price} to attend" message with "Pay Now" button
  - [ ] If paid: show normal join button/link
  - [ ] Test: 
    - Free webinar → join immediately with token
    - Paid webinar, not paid → blocked with pay message
    - Paid webinar, paid → join works

- [ ] **4.5 Payment success flow (manual verification)**
  - [ ] After registrant clicks "I've paid": 
    - Host dashboard shows pending payments
    - Host clicks "Mark as Paid" for that registrant
    - Registrant's status updates to "Paid"
    - Registrant can now join
  - [ ] Or: Automated via payment gateway webhook (out of scope for MVP)

- [ ] **4.6 Price formatting**
  - [ ] Format ₦2,000 (with comma separator)
  - [ ] Handle various amounts: ₦500, ₦1,000, ₦5,000, etc.
  - [ ] Test: Multiple price points display correctly

### ✅ Phase 4 Deliverables
- [x] Public webinar page shows free/paid distinction (server-rendered paid notice + price on page load)
- [x] Free: normal registration works (unchanged)
- [x] Paid: Paystack "Pay online" button + WhatsApp payment link shown
- [x] Join link respects payment status (server-side `403 payment_required` on every join attempt)
- [x] Price formatting correct (locale-aware ₦2,000 via shared `formatWebinarPrice()`)
- [x] 252/252 tests passing

---

## 🔄 Phase 5: Payment Integration (Optional/MVP)

### ✅ Checklist - Manual Verification Flow (Recommended for MVP)

- [ ] **5.1 Host marks registrant as paid via dashboard**
  - [ ] Button: "Mark as Paid" per registrant
  - [ ] Modal: Enter transaction ID, amount, payment method
  - [ ] On save: API call updates registrant `is_paid`, `payment_token`, `payment_verified_at`
  - [ ] Test: Host marks registrant → registrant can join

- [ ] **5.2 Payment gateway integration (Paystack example)**
  - [ ] Add Paystack JS SDK to public page
  - [ ] Initialize payment: `Paystack.setup` or `Paystack.popup`
  - [ ] Handle callback: on success, mark registrant as paid
  - [ ] Test: End-to-end payment → registrant joins

- [ ] **5.3 Webhook handling (for automated flow)**
  - [ ] Set up webhook endpoint to receive payment notifications
  - [ ] On payment success: find registrant, mark `is_paid = TRUE`
  - [ ] Test: Payment received → registrant automatically marked paid

- [ ] **5.4 Refund handling**
  - [ ] If registrant requests refund:
    - Host marks `status = 'refunded'` or deletes payment record
    - Set `is_paid = FALSE`
    - Revoke join access if already granted
  - [ ] Test: Refund processed → access revoked

### ✅ Phase 5 Deliverables
- [x] Manual mark-as-paid flow works (per-registrant and bulk)
- [x] Paystack integration complete (`pay/init`, `pay/webhook` with signature verification, `pay/verify` browser return)
- [x] Refund flow implemented (`/api/instructor/class/refund`)
- [x] Not required for initial launch but now implemented

---

## 🧪 Phase 6: Testing & QA

### ✅ Checklist

- [ ] **6.1 Unit tests for all new APIs**
  - [ ] Test `scheduleWebinarSession` with isPaid=true/false
  - [ ] Test `registrant` save with payment validation
  - [ ] Test `mark-paid` endpoint
  - [ ] Test `startWebinarSession` payment check
  - [ ] Test attendance API payment check

- [ ] **6.2 Integration tests**
  - [ ] Free webinar: schedule → register → join → attend
  - [ ] Paid webinar: schedule → show pay → "pay" → mark as paid → join → attend
  - [ ] Paid webinar: register without paying → blocked
  - [ ] Paid webinar: all unpaid → cannot start
  - [ ] Paid webinar: all paid → can start

- [ ] **6.3 Edge cases**
  - [ ] Host changes webinar from free → paid (or vice versa)
  - [ ] Existing registrants for free webinar, then make paid
  - [ ] Registrant pays after registering for free webinar
  - [ ] Multiple webinars running simultaneously
  - [ ] Revoke/restore access for paid webinars

- [ ] **6.4 Verify 250/250 existing tests still pass**
  - [ ] Run `npm run verify` before and after changes
  - [ ] Fix any regressions immediately

- [ ] **6.5 Manual UI/UX testing**
  - [ ] 360px mobile width
  - [ ] Desktop width
  - [ ] Keyboard navigation
  - [ ] Screen reader compatibility
  - [ ] `prefers-reduce-motion` respect

### ✅ Phase 6 Deliverables
- [x] All new API functions tested (mark-paid, mark-paid-bulk, refund, start-blocking, join gate, status payloads)
- [x] Integration scenarios validated (free → paid transition, new paid session clears old payments, mark-then-join, start-blocked-then-pay-then-start)
- [x] Edge cases handled (already-paid, missing ID, non-host mark-paid, amount mismatch, webhook signature failure)
- [x] 252/252 tests passing
- [x] Build and deploy verified

---

## 📊 Phase 7: Deployment & Monitoring

### ✅ Checklist

- [ ] **7.1 Deploy migration files**
  - [ ] Run `npx wrangler d1 execute @db --file=db/20240101-paid-webinar-schema.sql`
  - [ ] Verify schema updates in D1 dashboard
  - [ ] Test: New columns visible in DB

- [ ] **7.2 Deploy API changes**
  - [ ] `npm run build` → 54 pages built
  - [ ] `npm run deploy` → Wrangler deploy
  - [ ] Test: Live site has new functionality

- [ ] **7.3 Monitor metrics**
  - [ ] Track: paid webinars scheduled, registrations, payments marked
  - [ ] Set up simple logging: "paid_webinar_scheduled", "registrant_marked_paid"
  - [ ] Document: How to check payment status in DB

- [ ] **7.4 Rollback plan**
  - [ ] If issues: revert schema migration, redeploy previous version
  - [ ] Document steps in `SETUP.md` or similar

- [ ] **7.4 Update owner documentation**
  - [ ] How to schedule free vs paid webinar
  - [ ] How to mark registrants as paid
  - [ ] How to view payment status
  - [ ] Contact for payment gateway setup

### ✅ Phase 7 Deliverables
- [x] Schema migrated live (`027-paid-webinar.sql` + `028-webinar-paystack.sql`)
- [x] APIs deployed (version `f480c887-b397-40be-9c24-89cf0d9bfefc`)
- [x] Owner documentation updated (`SETUP.md`, `OWNER-ACTIONS.md`)
- [x] Monitoring in place (structured `WEBINAR:` log events + daily payment digest email)
- [x] Rollback plan documented (revert code + do not re-run migrations on live DB)

---

## 📅 Sample Timeline

| Phase | Duration | Focus |
|---|---|---|
| **Phase 0** | 2 hours | Preparation & planning |
| **Phase 1** | 3-4 hours | Database schema changes |
| **Phase 2** | 4-5 hours | API modifications + payment tracking |
| **Phase 3** | 3-4 hours | Instructor dashboard UI |
| **Phase 4** | 4-5 hours | Public webinar page + payment flow |
| **Phase 5** | 2-3 hours | Payment integration (optional) |
| **Phase 6** | 4-5 hours | Testing & QA |
| **Phase 7** | 2-3 hours | Deployment + documentation |
| **Total** | **~25-30 hours** | Full implementation |

---

## 🎯 Priority Order for MVP Launch

If time is limited, implement in this order:

1. **Phase 1** (Database) - Must have
2. **Phase 2** (APIs) - Must have  
3. **Phase 3** (Dashboard UI) - Must have for host management
4. **Phase 4** (Public page) - Must have for attendees
5. **Phase 5** (Payment integration) - Optional for MVP, add later
6. **Phase 6** (Testing) - Must have before launch
7. **Phase 7** (Deployment) - Must have

**MVP can be delivered in ~15-20 hours** covering the core functionality.

---

## 📝 Notes & Constraints

- **Backward compatible**: Existing free webinars unchanged (`is_paid = FALSE` default)
- **No breaking changes**: All new fields optional with defaults
- **250/250 tests**: Must pass before and after changes
- **Design system**: Use navy `#071125`, logo blue `#012D96`, orange `#FF6600`, red `#FF0000`
- **Mobile-first**: All UI responsive at 360px minimum
- **Manual payment verification** recommended for MVP over gateway integration

---

## 🚀 Ready to Begin

**Start with Phase 1** - Database schema changes. I'll execute each phase sequentially, checking off the checklist items and running tests after each phase.

**Would you like me to:**
1. Begin Phase 1 now (create migration file, run migrations)?
2. Review any part of the plan in more detail?
3. Adjust the scope or timeline?