# ADR-001: MVP Architecture, Stack, and Core Business Rules

**Status:** Approved by Owner  
**Date:** 2026-12-02  
**Scope:** Phase 1 (MVP) foundation for VILLA_POS

## 1. Context
We are building an admin-first short-term rental property management platform (VILLA_POS) based on [ADMIN_FEATURE_PLAN.md](../ADMIN_FEATURE_PLAN.md). Per `GEMINI.md`, core business and technical decisions must be explicitly approved before implementation begins.

## 2. Approved Decisions

### 2.1 Repository Structure
- Project root is `D:\VILLA_POS` (initialized as a Git repository).
- Shared contracts live in `docs/contracts/`, architecture decisions in `docs/decisions/`, financial specs in `docs/finance/`, workflow specs in `docs/workflows/`, and operational guides in `docs/operations/`.

### 2.2 Tech Stack
- **Frontend & API Layer:** Next.js (App Router, TypeScript, Tailwind CSS)
- **Database, Auth, & File Storage:** Supabase (PostgreSQL 15+, Supabase Auth, Supabase Storage for property photos and payment proofs)
- **Validation:** Zod for all server-side request validation
- **AuthZ Enforcement:** Server-side role checks in Next.js Route Handlers / Server Actions **plus** PostgreSQL Row Level Security (RLS) as defense-in-depth. Service-role keys are strictly server-only and never exposed to the browser.

### 2.3 Inventory Granularity (Properties + Rentable Units)
- Support **Properties with multiple rentable rooms/units from day one**.
- A `property` represents a physical location (villa compound, resort, building) holding shared metadata (address, timezone, check-in/out defaults, house rules).
- A `rentable_unit` belongs to a `property` and is the actual bookable inventory (e.g., "Villa A - Whole Villa", "Room 101", "Cabana 2"), holding capacity, bed configuration, base nightly rate, weekend/holiday rate, cleaning fee, and security deposit.
- Whole-property rentals are simply a property with a single rentable unit (keeping the reservation engine uniform).

### 2.4 Availability & Double-Booking Prevention
- Date intervals are **half-open** `[check_in, check_out)` in `DATE` format (local property date, default timezone `Asia/Manila`). Check-out day is available for the next guest's check-in.
- **Inventory-locking states:**
  - Reservations with status `pending` (while not expired), `confirmed`, or `checked_in` **lock availability** for their `rentable_unit_id`.
  - Manual `calendar_blocks` (maintenance, owner use, repair) also **lock availability** for their `rentable_unit_id`.
  - Reservations with status `inquiry`, `checked_out`, `cancelled`, or `no_show` do **not** lock availability.
- **Pending Hold Expiration:** `pending` reservations carry a `hold_expires_at` timestamp (configurable default, e.g., 24 hours). When a hold expires, it must be transitioned to `cancelled` (with reason `hold_expired`) or explicitly extended by staff; expired pending holds must not permanently block inventory.
- **Database-level guarantee:** Use PostgreSQL `btree_gist` exclusion constraints (`EXCLUDE USING gist`) on a unified `unit_availability_locks` table (or paired constraints + atomic trigger/transaction) so concurrent requests can **never** double-book the same `rentable_unit_id`, even under race conditions.

### 2.5 Monetary Semantics & Locale
- Default currency: **PHP** (`currency_code = 'PHP'`).
- Default timezone: **Asia/Manila**.
- All monetary values are stored as **64-bit integer minor units (`BIGINT`, centavos)** — e.g., ₱1,500.00 is stored as `150000`. Floating-point types are strictly prohibited for money.
- Reservations snapshot their pricing breakdown (`nightly_rate_snapshot_centavos`, `nights_subtotal_centavos`, `cleaning_fee_centavos`, `extra_guest_fee_centavos`, `discount_centavos`, `tax_centavos`, `total_amount_centavos`) at creation/recalculation so future unit rate changes never alter historical bookings.
- Payments and refunds are recorded as separate immutable ledger entries (`entry_type`: `payment` | `refund` | `adjustment`).

### 2.6 Roles & Auditability
- Six RBAC roles: `owner`, `property_manager`, `booking_staff`, `finance_staff`, `cleaner`, `maintenance_staff`.
- Every create/update/status-change on properties, units, bookings, calendar blocks, payments, and staff accounts writes an `audit_logs` record on the server.

## 3. Open Decisions (Deferred Until Needed)
- Default pending-hold expiration window (proposed default: 24 hours).
- Default cancellation & refund policy tiers (proposed default: configurable in `system_settings`, manual refund entry in Phase 1).
- Booking reference prefix/format (proposed default: `VPOS-YYYYMM-XXXX`).
- Exact guest data retention period (proposed default: configurable in `system_settings`).
