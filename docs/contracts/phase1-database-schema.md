# Phase 1 (MVP) Database Schema Contract (Supabase / PostgreSQL)

**Status:** Approved by Owner  
**Owner:** Systems Architect  
**Reference:** [ADR-001](../decisions/ADR-001-mvp-architecture-and-business-rules.md), [ADMIN_FEATURE_PLAN.md](../ADMIN_FEATURE_PLAN.md)

---

## 1. Core Design Principles

1. **Money in integer centavos (`BIGINT`)**: Never use `FLOAT` or `REAL`. Example: `₱2,500.00` = `250000`.
2. **Half-open date ranges (`daterange(check_in, check_out, '[)')`)**: Check-out day is available for the next check-in. `check_out > check_in` is enforced at the database level.
3. **Database-enforced double-booking prevention**: A dedicated `unit_availability_locks` table with a PostgreSQL `EXCLUDE USING gist` constraint guarantees that **no two locking reservations (`pending`, `confirmed`, `checked_in`) and/or manual `calendar_blocks` can ever overlap** for the same `rentable_unit_id`, even under concurrent requests.
4. **Immutable financial ledger**: Payments, refunds, and adjustments are append-only rows in `payment_transactions`. Refunds never overwrite the original payment.
5. **No hard deletes on business history**: Properties/units use `is_active` / `archived_at`; bookings use status transitions (`cancelled`, `no_show`).
6. **Defense-in-depth security**: Server-side RBAC in Next.js Route Handlers **plus** Supabase PostgreSQL RLS policies.

---

## 2. Extensions & Custom Enums

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TYPE user_role AS ENUM (
  'owner',
  'property_manager',
  'booking_staff',
  'finance_staff',
  'cleaner',
  'maintenance_staff'
);

CREATE TYPE booking_status AS ENUM (
  'inquiry',
  'pending',
  'confirmed',
  'checked_in',
  'checked_out',
  'cancelled',
  'no_show'
);

CREATE TYPE booking_source AS ENUM (
  'direct',
  'walk_in',
  'airbnb',
  'booking_com',
  'facebook',
  'phone',
  'email',
  'other'
);

CREATE TYPE payment_status AS ENUM (
  'unpaid',
  'deposit_paid',
  'partially_paid',
  'fully_paid',
  'refunded',
  'overdue'
);

CREATE TYPE payment_entry_type AS ENUM (
  'payment',
  'refund',
  'adjustment'
);

CREATE TYPE payment_verification_status AS ENUM (
  'pending_verification',
  'verified',
  'rejected'
);

CREATE TYPE calendar_block_reason AS ENUM (
  'maintenance',
  'owner_use',
  'repair',
  'other'
);
```

---

## 3. Tables (Phase 1 MVP)

### 3.1 `staff_profiles`
Linked 1:1 with `auth.users(id)` in Supabase Auth.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PK, REFERENCES auth.users(id)` | Matches Supabase Auth user ID |
| `full_name` | `TEXT` | `NOT NULL` | Display name |
| `email` | `TEXT` | `NOT NULL, UNIQUE` | Mirrored for admin lookup |
| `phone` | `TEXT` | `NULL` | Optional contact |
| `role` | `user_role` | `NOT NULL` | Server-managed only; never client-writable |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` | Deactivating blocks API access |
| `last_login_at` | `TIMESTAMPTZ` | `NULL` | Updated on auth |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

### 3.2 `properties`
Physical property / villa compound.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `code` | `TEXT` | `NOT NULL, UNIQUE` | Internal short code (e.g., `VLA-TAG`) |
| `name` | `TEXT` | `NOT NULL` | Property name |
| `property_type` | `TEXT` | `NOT NULL` | e.g., `villa`, `resort`, `condo`, `house` |
| `address` | `TEXT` | `NOT NULL` | Full address |
| `latitude` | `NUMERIC(9,6)` | `NULL` | Map coordinate |
| `longitude` | `NUMERIC(9,6)` | `NULL` | Map coordinate |
| `description` | `TEXT` | `NULL` | |
| `amenities` | `JSONB` | `NOT NULL DEFAULT '[]'::jsonb` | Array of strings |
| `house_rules` | `TEXT` | `NULL` | |
| `timezone` | `TEXT` | `NOT NULL DEFAULT 'Asia/Manila'` | IANA timezone |
| `default_check_in_time` | `TIME` | `NOT NULL DEFAULT '14:00'` | Local property time |
| `default_check_out_time` | `TIME` | `NOT NULL DEFAULT '12:00'` | Local property time |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` | |
| `archived_at` | `TIMESTAMPTZ` | `NULL` | Soft archive |
| `created_by` | `UUID` | `REFERENCES staff_profiles(id)` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

### 3.3 `rentable_units`
Individual bookable rooms, suites, or whole-villa units under a `property`.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `property_id` | `UUID` | `NOT NULL, REFERENCES properties(id)` | Parent property |
| `code` | `TEXT` | `NOT NULL` | Unique per property (`UNIQUE(property_id, code)`) |
| `name` | `TEXT` | `NOT NULL` | e.g., `Main Villa`, `Room 101` |
| `unit_type` | `TEXT` | `NOT NULL DEFAULT 'room'` | `whole_property`, `room`, `suite`, `cabin` |
| `description` | `TEXT` | `NULL` | |
| `max_guests` | `INTEGER` | `NOT NULL CHECK (max_guests > 0)` | |
| `bedrooms` | `INTEGER` | `NOT NULL DEFAULT 1 CHECK (bedrooms >= 0)` | |
| `bathrooms` | `NUMERIC(3,1)` | `NOT NULL DEFAULT 1 CHECK (bathrooms >= 0)` | |
| `bed_config` | `TEXT` | `NULL` | e.g., `2 Queen, 1 Sofa Bed` |
| `amenities` | `JSONB` | `NOT NULL DEFAULT '[]'::jsonb` | Unit-specific amenities |
| `base_nightly_rate_centavos` | `BIGINT` | `NOT NULL CHECK (base_nightly_rate_centavos >= 0)` | Default PHP rate |
| `weekend_nightly_rate_centavos` | `BIGINT` | `NULL CHECK (weekend_nightly_rate_centavos >= 0)` | Optional Fri/Sat override |
| `holiday_nightly_rate_centavos` | `BIGINT` | `NULL CHECK (holiday_nightly_rate_centavos >= 0)` | Optional holiday override |
| `cleaning_fee_centavos` | `BIGINT` | `NOT NULL DEFAULT 0 CHECK (cleaning_fee_centavos >= 0)` | |
| `security_deposit_centavos` | `BIGINT` | `NOT NULL DEFAULT 0 CHECK (security_deposit_centavos >= 0)` | |
| `extra_guest_fee_centavos` | `BIGINT` | `NOT NULL DEFAULT 0 CHECK (extra_guest_fee_centavos >= 0)` | Optional per-night extra guest fee |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` | |
| `archived_at` | `TIMESTAMPTZ` | `NULL` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

### 3.4 `property_photos`
Photos for a property or specific rentable unit (stored in Supabase Storage).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `property_id` | `UUID` | `NOT NULL, REFERENCES properties(id) ON DELETE CASCADE` | |
| `rentable_unit_id` | `UUID` | `NULL, REFERENCES rentable_units(id) ON DELETE CASCADE` | `NULL` = property-level photo |
| `storage_path` | `TEXT` | `NOT NULL` | Supabase Storage object path |
| `caption` | `TEXT` | `NULL` | |
| `sort_order` | `INTEGER` | `NOT NULL DEFAULT 0` | Display order |
| `is_cover` | `BOOLEAN` | `NOT NULL DEFAULT false` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

### 3.5 `guests`
Guest contact and profile records.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `full_name` | `TEXT` | `NOT NULL` | |
| `email` | `TEXT` | `NULL` | Indexed (lower-case) |
| `phone` | `TEXT` | `NULL` | Normalized E.164 or local PH |
| `emergency_contact_name` | `TEXT` | `NULL` | Optional |
| `emergency_contact_phone` | `TEXT` | `NULL` | Optional |
| `preferences` | `TEXT` | `NULL` | |
| `internal_notes` | `TEXT` | `NULL` | Staff-only |
| `is_flagged` | `BOOLEAN` | `NOT NULL DEFAULT false` | Unresolved issue/incident flag |
| `flag_reason` | `TEXT` | `NULL` | |
| `created_by` | `UUID` | `REFERENCES staff_profiles(id)` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

*Constraint:* `CHECK (email IS NOT NULL OR phone IS NOT NULL)` so every guest has at least one contact method.

---

### 3.6 `bookings`
Core reservation record with snapshotted pricing.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `booking_ref` | `TEXT` | `NOT NULL, UNIQUE` | Server-generated e.g. `VPOS-202612-0001` |
| `property_id` | `UUID` | `NOT NULL, REFERENCES properties(id)` | Denormalized for fast property filtering |
| `rentable_unit_id` | `UUID` | `NOT NULL, REFERENCES rentable_units(id)` | Must belong to `property_id` |
| `guest_id` | `UUID` | `NOT NULL, REFERENCES guests(id)` | |
| `status` | `booking_status` | `NOT NULL DEFAULT 'pending'` | |
| `source` | `booking_source` | `NOT NULL DEFAULT 'direct'` | |
| `check_in_date` | `DATE` | `NOT NULL` | Inclusive |
| `check_out_date` | `DATE` | `NOT NULL` | Exclusive (`CHECK (check_out_date > check_in_date)`) |
| `nights` | `INTEGER` | `GENERATED ALWAYS AS (check_out_date - check_in_date) STORED` | Always accurate |
| `guest_count` | `INTEGER` | `NOT NULL CHECK (guest_count > 0)` | Validated against unit `max_guests` |
| `currency_code` | `CHAR(3)` | `NOT NULL DEFAULT 'PHP'` | |
| `nightly_rate_snapshot_centavos` | `BIGINT` | `NOT NULL CHECK (nightly_rate_snapshot_centavos >= 0)` | Average/base agreed nightly rate |
| `nights_subtotal_centavos` | `BIGINT` | `NOT NULL CHECK (nights_subtotal_centavos >= 0)` | |
| `cleaning_fee_centavos` | `BIGINT` | `NOT NULL DEFAULT 0 CHECK (cleaning_fee_centavos >= 0)` | |
| `extra_guest_fee_centavos` | `BIGINT` | `NOT NULL DEFAULT 0 CHECK (extra_guest_fee_centavos >= 0)` | |
| `discount_centavos` | `BIGINT` | `NOT NULL DEFAULT 0 CHECK (discount_centavos >= 0)` | |
| `tax_centavos` | `BIGINT` | `NOT NULL DEFAULT 0 CHECK (tax_centavos >= 0)` | |
| `total_amount_centavos` | `BIGINT` | `NOT NULL CHECK (total_amount_centavos >= 0)` | Computed server-side |
| `deposit_required_centavos` | `BIGINT` | `NOT NULL DEFAULT 0 CHECK (deposit_required_centavos >= 0)` | |
| `payment_deadline` | `TIMESTAMPTZ` | `NULL` | |
| `payment_status` | `payment_status` | `NOT NULL DEFAULT 'unpaid'` | Recomputed server-side from verified payments |
| `hold_expires_at` | `TIMESTAMPTZ` | `NULL` | Required when `status = 'pending'` |
| `cancelled_at` | `TIMESTAMPTZ` | `NULL` | |
| `cancellation_reason` | `TEXT` | `NULL` | |
| `special_requests` | `TEXT` | `NULL` | |
| `internal_notes` | `TEXT` | `NULL` | |
| `idempotency_key` | `TEXT` | `NULL, UNIQUE` | Prevents duplicate submissions |
| `created_by` | `UUID` | `REFERENCES staff_profiles(id)` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

### 3.7 `calendar_blocks`
Manual date blocks for repairs, maintenance, or owner personal use.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `property_id` | `UUID` | `NOT NULL, REFERENCES properties(id)` | |
| `rentable_unit_id` | `UUID` | `NOT NULL, REFERENCES rentable_units(id)` | |
| `start_date` | `DATE` | `NOT NULL` | Inclusive |
| `end_date` | `DATE` | `NOT NULL` | Exclusive (`CHECK (end_date > start_date)`) |
| `reason` | `calendar_block_reason` | `NOT NULL DEFAULT 'other'` | |
| `notes` | `TEXT` | `NULL` | |
| `created_by` | `UUID` | `REFERENCES staff_profiles(id)` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

### 3.8 `unit_availability_locks` (Double-Booking Guard)
Maintained automatically via transactional database triggers (or RPC) whenever a locking booking (`pending`, `confirmed`, `checked_in`) or `calendar_block` is inserted, updated, or released.

```sql
CREATE TABLE unit_availability_locks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rentable_unit_id UUID NOT NULL REFERENCES rentable_units(id) ON DELETE CASCADE,
  stay_range DATERANGE NOT NULL,
  booking_id UUID UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  calendar_block_id UUID UNIQUE REFERENCES calendar_blocks(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (booking_id IS NOT NULL AND calendar_block_id IS NULL)
    OR (booking_id IS NULL AND calendar_block_id IS NOT NULL)
  ),
  CHECK (NOT isempty(stay_range)),
  EXCLUDE USING gist (
    rentable_unit_id WITH =,
    stay_range WITH &&
  )
);
```

**Why this matters:**
- Any concurrent attempt to create/reschedule a `pending`/`confirmed`/`checked_in` booking OR a `calendar_block` that overlaps an existing lock on the same `rentable_unit_id` fails atomically with PostgreSQL error `23P01` (`exclusion_violation`), which the API maps to `409 Conflict`.
- When a booking transitions to `cancelled`, `no_show`, or `checked_out`, its row in `unit_availability_locks` is removed in the same transaction, immediately freeing the unit.
- When a `pending` hold expires (`hold_expires_at < now()`), a scheduled job or on-demand expiry sweep transitions it to `cancelled` (`cancellation_reason = 'hold_expired'`) and releases the lock.

---

### 3.9 `payment_transactions`
Immutable ledger of payments, refunds, and adjustments.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `booking_id` | `UUID` | `NULL, REFERENCES bookings(id)` | Required for `payment`/`refund`; optional only for categorized `adjustment` |
| `entry_type` | `payment_entry_type` | `NOT NULL` | `payment`, `refund`, `adjustment` |
| `amount_centavos` | `BIGINT` | `NOT NULL CHECK (amount_centavos > 0)` | Always positive; direction is determined by `entry_type` |
| `currency_code` | `CHAR(3)` | `NOT NULL DEFAULT 'PHP'` | |
| `payment_method` | `TEXT` | `NOT NULL` | e.g., `cash`, `bank_transfer`, `gcash`, `maya`, `card`, `other` |
| `reference_number` | `TEXT` | `NULL` | Bank / GCash reference |
| `paid_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Date/time paid or refunded |
| `proof_storage_path` | `TEXT` | `NULL` | Supabase Storage path for receipt/proof |
| `verification_status` | `payment_verification_status` | `NOT NULL DEFAULT 'verified'` | `pending_verification`, `verified`, `rejected` |
| `verified_by` | `UUID` | `NULL, REFERENCES staff_profiles(id)` | |
| `verified_at` | `TIMESTAMPTZ` | `NULL` | |
| `notes` | `TEXT` | `NULL` | |
| `idempotency_key` | `TEXT` | `NULL, UNIQUE` | |
| `recorded_by` | `UUID` | `NOT NULL, REFERENCES staff_profiles(id)` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

**Payment Status Derivation (Server-Side):**
- `net_paid = SUM(verified payments) - SUM(verified refunds) +/- SUM(verified adjustments)`
- `refunded`: `SUM(verified refunds) > 0` and `net_paid <= 0`
- `fully_paid`: `net_paid >= total_amount_centavos` (when `total_amount_centavos > 0`)
- `deposit_paid`: `deposit_required_centavos > 0` and `net_paid >= deposit_required_centavos` and `net_paid < total_amount_centavos`
- `partially_paid`: `net_paid > 0` and `net_paid < total_amount_centavos`
- `overdue`: `net_paid < total_amount_centavos` and `payment_deadline < now()` and booking is `pending`/`confirmed`/`checked_in`
- `unpaid`: `net_paid == 0`

---

### 3.10 `audit_logs`
Append-only operational audit trail.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `actor_id` | `UUID` | `NULL, REFERENCES staff_profiles(id)` | `NULL` for system jobs |
| `action` | `TEXT` | `NOT NULL` | e.g., `booking.created`, `booking.status_changed`, `payment.verified` |
| `entity_type` | `TEXT` | `NOT NULL` | `property`, `rentable_unit`, `booking`, `calendar_block`, `guest`, `payment_transaction`, `staff_profile` |
| `entity_id` | `UUID` | `NOT NULL` | |
| `before_data` | `JSONB` | `NULL` | Sanitized snapshot (no secrets/passwords) |
| `after_data` | `JSONB` | `NULL` | Sanitized snapshot |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

### 3.11 `system_settings`
Singleton configuration table (`id = 1`).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `INTEGER` | `PK CHECK (id = 1)` | Single-row guard |
| `business_name` | `TEXT` | `NOT NULL DEFAULT 'VILLA_POS'` | |
| `contact_email` | `TEXT` | `NULL` | |
| `contact_phone` | `TEXT` | `NULL` | |
| `currency_code` | `CHAR(3)` | `NOT NULL DEFAULT 'PHP'` | |
| `timezone` | `TEXT` | `NOT NULL DEFAULT 'Asia/Manila'` | |
| `default_hold_hours` | `INTEGER` | `NOT NULL DEFAULT 24 CHECK (default_hold_hours > 0)` | Pending booking hold window |
| `booking_ref_prefix` | `TEXT` | `NOT NULL DEFAULT 'VPOS'` | |
| `default_cancellation_policy` | `TEXT` | `NULL` | |
| `updated_by` | `UUID` | `REFERENCES staff_profiles(id)` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

## 4. Key Indexes

- `idx_rentable_units_property_active` on `rentable_units (property_id, is_active)`
- `idx_bookings_unit_dates` on `bookings (rentable_unit_id, check_in_date, check_out_date)`
- `idx_bookings_status_dates` on `bookings (status, check_in_date, check_out_date)`
- `idx_bookings_guest` on `bookings (guest_id)`
- `idx_bookings_pending_expiry` on `bookings (hold_expires_at) WHERE status = 'pending'`
- `idx_payments_booking` on `payment_transactions (booking_id, entry_type, verification_status)`
- `idx_guests_email_lower` on `guests (lower(email))`
- `idx_guests_phone` on `guests (phone)`
- `idx_audit_logs_entity` on `audit_logs (entity_type, entity_id, created_at DESC)`

---

## 5. Migration & Rollback Strategy

- Store ordered SQL migrations in `supabase/migrations/YYYYMMDDHHMMSS_<description>.sql`.
- Phase 1 initial migration (`0001_phase1_mvp_schema.sql`) creates extensions, enums, tables, triggers, indexes, and RLS policies.
- Rollback script (`0001_phase1_mvp_schema_down.sql` kept in `docs/operations/` for local dev/staging resets only — never run against production without explicit owner approval).
- Seed script (`supabase/seed.sql`) uses **synthetic fixtures only** (no real guest PII).
