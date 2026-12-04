# Development Log — Gold & Green Villas (VILLA_POS)

**Repository:** `https://github.com/uziresta/VILLA_POS` (`main`)  
**Last Verified Commit:** `2938dc0`  
**Last Updated:** 2026-12-04

---

## Completed Implementation

### Dashboard FB Follow-Up Queue & Reports KPIs / Reconciliation (2026-12-04)
- Wired `buildFbFollowUpQueue()` into `GET /api/v1/dashboard/summary` (Demo + Live Supabase modes) and added `src/components/FollowUpQueueCard.tsx` to `/` with priority/type badges, Messenger draft previews, and 1-click Copy FB Message.
- Wired `computePortfolioKpis()` & `reconcileBookingsAndPayments()` into `GET /api/v1/reports/revenue` (Demo + Live Supabase modes), added `src/components/ReconciliationAlertsCard.tsx`, and upgraded `/reports` with ADR, RevPAR, Occupancy Rate, Avg Stay, Cancellation Rate, and `MASTER.md` UI primitives.

### Phase 1 — MVP (`6fb7a9e`)
- Scaffolded Next.js 15 (App Router, TypeScript, Tailwind CSS v4) + Supabase SSR auth + Vitest.
- Schema migration `supabase/migrations/202612020001_phase1_mvp_schema.sql`: 11 tables, `btree_gist` exclusion constraint on `unit_availability_locks`, lock-sync triggers, RLS policies.
- 6-role RBAC matrix (`src/lib/rbac.ts`), integer-centavo pricing & payment derivation (`src/lib/money.ts`), booking state machine (`src/lib/booking-rules.ts`), Zod schemas (`src/lib/validation.ts`).
- Core `/api/v1/*` routes and Admin UI (`/login`, `/`, `/calendar`, `/bookings`, `/properties`, `/guests`, `/payments`, `/reports`).
- Dev-only **Local Demo Mode** (`DEMO_MODE=true`, gitignored `.demo-data.json`) for instant local preview at `http://localhost:3000`.

### Phase 2 — Operations (`b114fc6`)
- Additive migration `supabase/migrations/202612020002_phase2_operations.sql`: `expenses`, `cleaning_tasks`, `maintenance_requests`, `message_templates` (9 default templates), RLS policies.
- Admin pages: `/expenses`, `/operations` (manual cleaning checklists + maintenance with one-click duplicate-guarded **Log as Expense**), `/messages`, `/staff`, `/settings`, `/activity-log`.
- Formula-injection-safe CSV exports (`src/lib/csv.ts`) on Bookings, Payments, Expenses, and Financial Reports.
- NOI reporting (`Gross Collected − Refunds − Expenses = Estimated NOI`).

### Phase 3 — Facebook-Manual Workflow (`1267af0`, `7f40cb3`, `e1b41b3`, `f4324c2`)
- **FB Quick Quote (`/fb-intake`)**: Deterministic parser (`src/lib/fb-inquiry-parser.ts`) + `POST /api/v1/inquiries/parse-and-quote` + 1-click Copy FB Reply + 1-click Pending/Confirmed Facebook booking creation.
- **Public Read-Only Availability Poster (`/availability`)**: Strictly PII-free `/api/public/availability`, Gold/Green themes, **FB Screenshot Mode**, 1-click **Copy FB Caption**, and guest rate estimator.
- **4-Agent Parallel Sprint (`7f40cb3`)**:
  - `GET /api/v1/health` + `docs/operations/DEPLOYMENT_AND_SECURITY_AUDIT.md` (Systems Architect)
  - Printable/Copyable `BookingReceiptModal.tsx` + `"Slip"` button on `/bookings` (Frontend)
  - `src/lib/finance-kpis.ts` (`ADR`, `RevPAR`, `NOI`, reconciliation) + `docs/finance/KPI_DEFINITIONS_AND_SHEETS_SPEC.md` (Financial Ops)
  - `src/lib/followup-queue.ts` + `docs/workflows/FB_INQUIRY_AND_FOLLOWUP_WORKFLOW.md` (Workflow Automator)
- **22-Hour Villa Schedule (`e1b41b3`)**: 2:00 PM check-in / 11:00 AM check-out defaults, 1-click overnight auto-fill, Same-Day Turnover alerts (`11:00 AM → 2:00 PM`), Early/Late checkout note & conflict warning.
- **Customizable Pax-Tiered Pricing (`f4324c2`)**: Migration `202612020003_pax_pricing_tiers.sql`, editable room counts & unlimited pax pricing tiers in `/properties`, live tier pricing across `/bookings`, `/fb-intake`, and `/availability`.

### Security Hardening (`6b14a4e`)
- Executed full `D:\security.md` audit.
- Migration `supabase/migrations/202612020004_security_hardening.sql`: pinned `search_path` on `current_staff_role()`, `trg_payment_ledger_immutability` trigger, split `cleaning_tasks`/`maintenance_requests` RLS, nullable-safe maintenance property trigger.
- Added `sanitizeSearchTerm()` for PostgREST `.or()` filters, 366-day cap & caching on `/api/public/availability`, production DB error sanitization, fail-closed middleware in production, and HTTP security headers in `next.config.ts`.

### Solo-Owner UX, Mobile Nav, Tropical Luxury Design & Revenue Graphs (`e66448f`, `f6f0a3d`, `854fb03`, `4ccd481`, `0bd54a5`, `a057431`, `9a77eb2`, `2938dc0`)
- Renamed portfolio to **Gold Villa (6 Rooms)** & **Green Villa (5 Rooms)**.
- Simplified sidebar (6 daily tabs + collapsible **More Tools**), mobile slide-over drawer, and 5-tab mobile bottom bar.
- 1-Step Fast Booking (inline guest name/phone + live auto-quote), Click-a-Date-to-Book on `/calendar`, Quick Edit/Reschedule modal (`EditBookingModal.tsx`), and 1-Click Payment/Refund modal (`QuickPaymentModal.tsx`) + **"Who Still Owes?"** strip on `/payments`.
- Installed `ui-ux-pro-max` skill (global + workspace) and applied **Tropical Luxury Resort** design system (`design-system/gold-green-villas/MASTER.md`: `Playfair Display` + `Inter`, Warm Ivory `#FAFAF9`, Obsidian `#1C1917`, Antique Gold `#A16207`, Tropical Emerald `#0F766E`).
- Overhauled Admin layout (`max-w-6xl`), seamless 1px hairline Calendar grid + Block Dates modal, Facebook portrait poster (`/availability`), and added Villa Performance / Revenue Allocation / Expense Category graphs (`src/components/RevenueChart.tsx`) on `/reports`.

---

## Verification Status (Last Run)
- `npm run typecheck` (`tsc --noEmit`): **PASS (0 errors)**
- `npm test` (`vitest run`): **PASS (3 test files, 23/23 tests passed)**
- Live end-to-end admin smoke test against `http://localhost:3000`: **PASS** (all UI routes 200 OK, 20-pax tier quote, 409 double-booking block, GCash deposit status flip, zero PII on public availability).

## Known Remaining Items
- `npm audit --omit=dev` flags `next` (`postcss <= 8.5.22`) and `zod < 4.6.6` — both require breaking major upgrades (`next@16`, `zod@4`), deferred pending owner approval.
- Live Supabase database migrations (`0001`–`0004`) have not yet been executed against a hosted Supabase project (currently running in local Demo Mode).
