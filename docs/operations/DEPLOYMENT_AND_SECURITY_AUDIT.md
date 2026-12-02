# VILLA_POS — Deployment & Security Audit

**Owner:** Systems Architect  
**Scope:** Phase 1 MVP & Phase 2 Operations backend architecture, database schema, authentication/RBAC, public availability endpoint, and Vercel + Supabase production readiness.  
**Inspected Artifacts:**
- `supabase/migrations/202612020001_phase1_mvp_schema.sql`
- `supabase/migrations/202612020002_phase2_operations.sql`
- `src/middleware.ts`
- `src/lib/api-helpers.ts`
- `src/lib/rbac.ts`
- `src/lib/demo-store.ts`
- `src/app/api/public/availability/route.ts`
- `src/app/api/v1/health/route.ts`

---

## 1. Verified Security & Data-Integrity Safeguards

### 1.1 Database Double-Booking Guard (`btree_gist`)
- **Extension & Exclusion Constraint:** `202612020001_phase1_mvp_schema.sql` enables `btree_gist` and enforces a database-level exclusion constraint on `unit_availability_locks`:
  ```sql
  EXCLUDE USING gist (
    rentable_unit_id WITH =,
    stay_range WITH &&
  )
  ```
- **Half-Open Date Intervals:** Locks use PostgreSQL `daterange(check_in_date, check_out_date, '[)')` (`CHECK (NOT isempty(stay_range))` and `CHECK (check_out_date > check_in_date)`), allowing same-day checkout/check-in turnovers while atomically preventing overlapping stays under concurrent writes.
- **Exclusive Lock Ownership:** A `CHECK` constraint guarantees every lock row references either `booking_id` or `calendar_block_id`, never both or neither.
- **Automatic Trigger Synchronization:** `trg_sync_booking_availability_lock` and `trg_sync_calendar_block_availability_lock` keep `unit_availability_locks` in sync. Only locking booking statuses (`pending`, `confirmed`, `checked_in`) hold inventory; `inquiry`, `checked_out`, `cancelled`, and `no_show` do not lock inventory.
- **Conflict Mapping:** `mapDbError` in `src/lib/api-helpers.ts` translates PostgreSQL exclusion violation `23P01` to HTTP `409 Conflict` (`BOOKING_DATE_CONFLICT`).

### 1.2 Referential & Financial Integrity
- **Property-Unit Consistency:** `enforce_unit_property_match()` triggers on `bookings`, `calendar_blocks`, and `cleaning_tasks` automatically align `property_id` with `rentable_units.property_id`, preventing cross-property mismatches.
- **Destructive Delete Protection:** `ON DELETE RESTRICT` is applied on `rentable_units.property_id`, `bookings` foreign keys, `payment_transactions.booking_id`, `expenses.property_id`, `cleaning_tasks`, and `maintenance_requests.property_id` to protect historical records.
- **Integer Minor-Unit Accounting:** All monetary columns (`*_centavos`) use `BIGINT` with non-negative (`>= 0`) or strictly positive (`> 0`) `CHECK` constraints—no floating-point types are used for money.
- **Idempotency & Append-Only Design:** Both `bookings` and `payment_transactions` enforce `UNIQUE` `idempotency_key`. Neither `payment_transactions` nor `audit_logs` permits `DELETE` via RLS.

### 1.3 Row Level Security (Defense in Depth)
- **Universal RLS Coverage:** RLS is enabled on all 11 Phase 1 tables and all 4 Phase 2 tables (`staff_profiles`, `system_settings`, `properties`, `rentable_units`, `property_photos`, `guests`, `bookings`, `calendar_blocks`, `unit_availability_locks`, `payment_transactions`, `audit_logs`, `expenses`, `cleaning_tasks`, `maintenance_requests`, `message_templates`).
- **Active-Staff Gate:** `current_staff_role()` resolves `auth.uid()` against `staff_profiles` requiring `is_active = true`. Deactivated accounts immediately lose all table access.
- **Role-Scoped Policies:**
  - `staff_profiles` and `system_settings` writes are restricted to `owner`.
  - `guests` and `bookings` are inaccessible to `cleaner` and `maintenance_staff`.
  - `cleaner` and `maintenance_staff` can only access `cleaning_tasks` and `maintenance_requests` assigned to `auth.uid()`.
  - `expenses` and `audit_logs` reads are restricted to `owner`, `property_manager`, and `finance_staff`.

### 1.4 Server-Side Authentication & RBAC
- **Middleware Session Validation (`src/middleware.ts`):** Uses `@supabase/ssr` `createServerClient` and validates sessions via `supabase.auth.getUser()` (server-verified against Supabase Auth, not trusting unverified cookies). Unauthenticated requests to non-public pages redirect to `/login?next=<pathname>`.
- **Mandatory API Authorization (`src/lib/api-helpers.ts`):** `requireAuth(permission?)` enforces:
  1. Valid Supabase Auth user (`401 UNAUTHORIZED`).
  2. Existing `staff_profiles` row with `is_active === true` (`403 FORBIDDEN`).
  3. Permission check via `hasPermission(staff.role, permission)` against the 6-role / 25-permission matrix in `src/lib/rbac.ts` (`403 FORBIDDEN`).
- **Production Demo-Mode Guard (`src/lib/demo-store.ts`):** `isDemoMode()` requires `process.env.DEMO_MODE === "true" && process.env.NODE_ENV !== "production"`, preventing demo fixtures from running in production builds.

### 1.5 Public Endpoint PII Isolation (`/api/public/availability`)
- **Read-Only & Input Validated:** Accepts `GET` only and validates `start` and `end` against `/^\d{4}-\d{2}-\d{2}$/`.
- **Strict Projection (Zero PII):** Selects only active unit attributes/rates and anonymous `[start_date, end_date)` intervals from locking `bookings` (`pending`, `confirmed`, `checked_in`) and `calendar_blocks`. Guest names, emails, phones, `booking_ref`, `guest_id`, and `internal_notes` are never queried or returned.
- **Server-Only Service Client:** `SUPABASE_SERVICE_ROLE_KEY` is read exclusively on the server with `persistSession: false, autoRefreshToken: false` and is never prefixed with `NEXT_PUBLIC_`.

---

## 2. Concrete Production Hardening Recommendations

| ID | Severity | Location | Finding & Recommended Fix |
|---|---|---|---|
| **H-1** | High | `202612020001_phase1_mvp_schema.sql` (`current_staff_role`) | `SECURITY DEFINER` function does not pin `search_path`. Add `SET search_path = public, pg_temp` in an additive migration to prevent search-path hijacking. |
| **H-2** | High | `202612020001_phase1_mvp_schema.sql` (`payment_transactions`) | `payments_verify_update` allows `UPDATE` on any column for `owner`, `property_manager`, and `finance_staff`. Add a `BEFORE UPDATE` trigger rejecting changes to immutable ledger columns (`booking_id`, `entry_type`, `amount_centavos`, `currency_code`, `payment_method`, `paid_at`, `recorded_by`), permitting updates only to verification fields and `notes`. |
| **H-3** | High | `202612020002_phase2_operations.sql` (`cleaning_write`, `maintenance_write`) | Both policies use `FOR ALL`, allowing `cleaner` and `maintenance_staff` to `INSERT` or `DELETE` rows where `assigned_to = auth.uid()`. Split into `FOR INSERT`/`FOR DELETE` (restricted to `owner`, `property_manager`) and `FOR UPDATE` (including assigned staff). |
| **H-4** | High | `src/app/api/public/availability/route.ts` | (1) Validate `end > start`, reject invalid calendar dates (e.g., `2026-02-31`), and cap the query window (e.g., `<= 366` days). (2) Check `unitsRes.error`, `bookingsRes.error`, and `blocksRes.error` instead of silently returning empty arrays on DB errors. (3) Replace `SUPABASE_SERVICE_ROLE_KEY` with a dedicated `SECURITY DEFINER` RPC (`get_public_availability`) granted to `anon` for least privilege. (4) Add `Cache-Control: public, s-maxage=30, stale-while-revalidate=60` and Vercel WAF / rate limiting. |
| **H-5** | Medium | `src/lib/api-helpers.ts` (`mapDbError`) | Line 121 returns `err.message` directly in HTTP `500` responses, which can expose constraint/table names. Log the raw DB error server-side and return a generic message in production. |
| **H-6** | Medium | `src/middleware.ts` | (1) When `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` is missing, middleware passes requests through (`NextResponse.next()`). In production (`NODE_ENV === "production"`), fail closed with `503`. (2) Ensure `/login` validates the `next` query param is a relative path (`startsWith("/") && !startsWith("//")`) to prevent open redirects. |
| **H-7** | Medium | `202612020002_phase2_operations.sql` (`maintenance_requests`) | When `rentable_unit_id IS NOT NULL`, no trigger currently enforces that `property_id` matches `rentable_units.property_id`. Add a nullable-safe unit-property match trigger. |
| **H-8** | Medium | Operations / `next.config.*` | (1) Schedule a `pg_cron` or Vercel Cron job (using `idx_bookings_pending_expiry`) to expire overdue `pending` holds so `unit_availability_locks` are released automatically. (2) Configure HTTP security headers (`Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Content-Security-Policy`). |
| **H-9** | Low | `src/lib/api-helpers.ts` (`writeAuditLog`) | `writeAuditLog` ignores `{ error }` returned by Supabase insert. Log insert failures (or fail the request for financial/state mutations) to prevent silent audit gaps. |

---

## 3. Vercel + Supabase Production Go-Live & Rollback Checklist

> **Governance Gate:** Per project security policy, do **not** run production migrations, rotate credentials, or trigger production deployments without explicit owner approval.

### Phase A — Supabase Production Provisioning
- [ ] **A1. Create Production Project:** Provision a dedicated Supabase project in `ap-southeast-1` (Singapore) for `Asia/Manila` latency. Keep dev/staging isolated from production.
- [ ] **A2. Backups & PITR:** Enable automated daily backups (and Point-in-Time Recovery if on Pro plan) before applying migrations.
- [ ] **A3. Apply Schema Migrations in Order:**
  1. Run `supabase/migrations/202612020001_phase1_mvp_schema.sql`.
  2. Run `supabase/migrations/202612020002_phase2_operations.sql`.
  3. **Do NOT run `supabase/seed.sql`** in production (contains synthetic fixtures).
- [ ] **A4. Verify Database Safeguards:**
  - Confirm `pgcrypto` and `btree_gist` extensions are installed.
  - Confirm RLS is enabled on all 15 tables (`SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public';`).
  - Confirm `system_settings` singleton row (`id = 1`) and 9 default `message_templates` exist.
- [ ] **A5. Provision Initial Owner Account:**
  - Create the owner user in **Supabase Dashboard -> Authentication -> Users** (disable public self-signup in Auth settings so only invited/admin-created staff can authenticate).
  - Insert the corresponding `staff_profiles` row with `role = 'owner'` and `is_active = true`.
- [ ] **A6. Configure Auth URLs:** Set **Site URL** to the production HTTPS domain and add production `/login` callback URLs under **Authentication -> URL Configuration**.

### Phase B — Vercel Production Configuration
- [ ] **B1. Connect Repository & Production Branch:** Link the repo to Vercel with `main` (or owner-approved release branch) as Production.
- [ ] **B2. Set Environment Variables (Production Scope Only):**
  - `NEXT_PUBLIC_SUPABASE_URL` — Production Supabase project URL.
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Production `anon` public key.
  - `SUPABASE_SERVICE_ROLE_KEY` — Production `service_role` secret key (**Server-only; never expose to client; mark sensitive in Vercel**).
  - `NEXT_PUBLIC_APP_URL` — Production HTTPS origin (e.g., `https://admin.yourdomain.com`).
  - Confirm `DEMO_MODE` is **not set** (or `false`).
- [ ] **B3. Domain & TLS:** Attach custom domain, verify DNS records, and confirm HTTPS certificate issuance with HTTP-to-HTTPS redirect enabled.
- [ ] **B4. Deploy & Verify Build:** Trigger production deployment after passing `npm run typecheck`, `npm run lint`, and `npm test`.

### Phase C — Post-Deployment Smoke Tests
- [ ] **C1. Health Check:** `GET https://<prod-domain>/api/v1/health` returns `200 OK` with:
  ```json
  { "status": "ok", "mode": "supabase", "supabase_configured": true, "version": "0.1.0" }
  ```
- [ ] **C2. Auth Gate:** Unauthenticated `GET https://<prod-domain>/` redirects (`307`) to `/login`.
- [ ] **C3. API AuthZ Gate:** Unauthenticated `GET https://<prod-domain>/api/v1/bookings` returns `401 UNAUTHORIZED`.
- [ ] **C4. Public Availability PII Check:** `GET https://<prod-domain>/api/public/availability?start=2026-12-01&end=2026-12-31` returns `200 OK` with active units and anonymous `[start_date, end_date)` blocks only (zero guest PII).
- [ ] **C5. Owner Login & Double-Booking Guard:** Sign in as `owner`, verify dashboard loads, and confirm overlapping booking attempts on the same unit return `409 BOOKING_DATE_CONFLICT` (`23P01`).

### Phase D — Rollback Plan

#### 1. Application Rollback (Zero-Downtime, < 2 minutes)
1. In **Vercel Dashboard -> Deployments**, locate the last known-good production deployment.
2. Click **... -> Instant Rollback** to repoint production traffic immediately.
3. Verify `GET /api/v1/health` and owner login succeed.

#### 2. Database Rollback Strategy
- **Golden Rule:** Never drop tables or truncate live booking/payment data after real transactions have been recorded. Prefer a **forward-fix additive migration** for post-go-live bugs.
- **Pre-Traffic Migration Failure:** If a migration fails before production traffic is enabled:
  - Restore from the pre-deployment Supabase snapshot / PITR timestamp, **or**
  - For a Phase 2-only rollback (before Phase 2 records exist), drop Phase 2 objects in reverse dependency order (`message_templates`, `expenses`, `maintenance_requests`, `cleaning_tasks`, then the 4 Phase 2 enums).
- **Credential Compromise / Incident Response:**
  1. Immediately rotate `SUPABASE_SERVICE_ROLE_KEY` (and `anon` key if required) in Supabase Dashboard.
  2. Update rotated keys in Vercel Environment Variables and redeploy.
  3. Revoke active staff sessions in Supabase Auth and deactivate compromised `staff_profiles` (`is_active = false`).
  4. Review `audit_logs` and Supabase Auth/Postgres logs for unauthorized activity.
