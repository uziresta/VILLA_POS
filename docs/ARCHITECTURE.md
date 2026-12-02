# Architecture Overview — Gold & Green Villas (VILLA_POS)

## Stack
- **Framework:** Next.js 15 (App Router, TypeScript, Tailwind CSS v4)
- **Database & Auth:** Supabase (PostgreSQL 15+, Supabase Auth via `@supabase/ssr`)
- **Validation & Testing:** Zod v3, Vitest
- **Design System:** `design-system/gold-green-villas/MASTER.md` (`ui-ux-pro-max` Tropical Luxury Resort — `Playfair Display` + `Inter`, `#FAFAF9`, `#1C1917`, `#A16207`, `#0F766E`)

## Core Architectural Invariants
1. **Race-Proof Availability Locking:** `unit_availability_locks` enforces a PostgreSQL `btree_gist` exclusion constraint on `(rentable_unit_id, daterange(check_in_date, check_out_date, '[)'))`. Triggers keep locking bookings (`pending`, `confirmed`, `checked_in`) and manual `calendar_blocks` synchronized. SQLSTATE `23P01` maps to HTTP `409 BOOKING_DATE_CONFLICT`.
2. **Half-Open Stay Dates (`[check_in, check_out)`):** Supports 22-hour villa turnovers (2:00 PM check-in / 11:00 AM check-out) with a 3-hour cleaning window.
3. **Integer-Centavo Accounting:** All monetary fields use `BIGINT` minor units (PHP centavos). `payment_transactions` is append-only with `trg_payment_ledger_immutability` preventing edits to amount/type/method after creation.
4. **Pax-Tiered Pricing:** `rentable_units.pricing_tiers` (JSONB) stores customizable headcount ranges (`min_guests`, `max_guests`, `weekday_rate_centavos`, `weekend_rate_centavos`) resolved server-side in `src/lib/money.ts` (`computeBookingQuote`).
5. **Defense-in-Depth Security:** Server-side RBAC (`src/lib/rbac.ts`, `requireAuth`) + PostgreSQL RLS on all 15 tables + PostgREST search sanitization (`sanitizeSearchTerm`) + strict PII isolation on `/api/public/availability`.
6. **Local Demo Mode:** Strictly dev-only (`DEMO_MODE=true && NODE_ENV !== "production"`), persisted in gitignored `.demo-data.json` via `src/lib/demo-store.ts`.

## Key Reference Docs
- `docs/ADMIN_FEATURE_PLAN.md`
- `docs/decisions/ADR-001-mvp-architecture-and-business-rules.md`
- `docs/decisions/ADR-002-phase2-operations.md`
- `docs/contracts/phase1-database-schema.md` & `docs/contracts/phase1-api-contract.md`
- `docs/operations/SUPABASE_SETUP.md` & `docs/operations/DEPLOYMENT_AND_SECURITY_AUDIT.md`
- `docs/finance/KPI_DEFINITIONS_AND_SHEETS_SPEC.md`
- `docs/workflows/FB_INQUIRY_AND_FOLLOWUP_WORKFLOW.md`
