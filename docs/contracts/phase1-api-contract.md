# Phase 1 (MVP) API Contract

**Status:** Approved by Owner  
**Owner:** Systems Architect  
**Base Path:** `/api/v1` (Next.js App Router Route Handlers)  
**Reference:** [phase1-database-schema.md](./phase1-database-schema.md), [ADR-001](../decisions/ADR-001-mvp-architecture-and-business-rules.md)

---

## 1. Conventions

### 1.1 Authentication & Session
- Every `/api/v1/*` endpoint requires a valid Supabase Auth session cookie (HTTP-only, managed via `@supabase/ssr`).
- Server resolves `staff_profiles` for `auth.uid()`, verifies `is_active = true`, and enforces the endpoint's RBAC permission before running any query.
- Unauthenticated requests return `401 Unauthorized`; insufficient role returns `403 Forbidden`.

### 1.2 Standard Response Envelope

**Success (single resource):**
```json
{
  "data": { "...": "..." }
}
```

**Success (paginated list):**
```json
{
  "data": [ "..." ],
  "meta": {
    "page": 1,
    "page_size": 25,
    "total": 120,
    "total_pages": 5
  }
}
```

**Error:**
```json
{
  "error": {
    "code": "BOOKING_DATE_CONFLICT",
    "message": "The selected unit is not available for the requested dates.",
    "details": {
      "rentable_unit_id": "uuid",
      "check_in_date": "2026-12-20",
      "check_out_date": "2026-12-22"
    }
  }
}
```

### 1.3 Common Error Codes
- `VALIDATION_ERROR` (`400`) — Zod schema validation failed
- `UNAUTHORIZED` (`401`) — Missing/invalid session
- `FORBIDDEN` (`403`) — Role lacks permission or account deactivated
- `NOT_FOUND` (`404`) — Resource does not exist
- `BOOKING_DATE_CONFLICT` (`409`) — Overlapping booking or calendar block (`23P01`)
- `INVALID_STATE_TRANSITION` (`422`) — Disallowed booking/payment status transition
- `IDEMPOTENCY_CONFLICT` (`409`) — Reused idempotency key with different payload

### 1.4 Money & Dates
- All monetary fields in JSON are **integer centavos** (`*_centavos`, e.g., `150000` = `₱1,500.00`).
- Stay dates are ISO `YYYY-MM-DD` strings interpreted in the property's local timezone (`Asia/Manila`).
- Timestamps are ISO 8601 UTC strings (`YYYY-MM-DDTHH:mm:ssZ`).

### 1.5 Idempotency
- `POST /api/v1/bookings` and `POST /api/v1/payments` accept an optional `Idempotency-Key` header (stored in `idempotency_key`) to prevent accidental double-creation on retries.

---

## 2. RBAC Permission Matrix (Phase 1)

| Resource / Action | `owner` | `property_manager` | `booking_staff` | `finance_staff` | `cleaner` | `maintenance_staff` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| Dashboard summary | Full | Operational | Operational | Financial | Limited | Limited |
| Properties & Units (read) | Yes | Yes | Yes | Yes | Assigned/Read | Assigned/Read |
| Properties & Units (write) | Yes | Yes | No | No | No | No |
| Calendar & Availability (read) | Yes | Yes | Yes | Yes | Read | Read |
| Calendar Blocks (write) | Yes | Yes | No | No | No | Maintenance only |
| Bookings (read) | Yes | Yes | Yes | Yes | No | No |
| Bookings (create/update/status) | Yes | Yes | Yes | No | No | No |
| Guests (read/write) | Yes | Yes | Yes | Read (billing) | No | No |
| Payments & Refunds (read) | Yes | Yes | Read (status) | Yes | No | No |
| Payments & Refunds (record/verify) | Yes | Yes | Record only | Yes | No | No |
| Revenue Report | Yes | Yes | No | Yes | No | No |
| Staff & System Settings | Yes | No | No | No | No | No |

---

## 3. Booking State Machine

Allowed transitions for `bookings.status`:
- `inquiry` → `pending`, `confirmed`, `cancelled`
- `pending` → `confirmed`, `cancelled` *(including `hold_expired`)*
- `confirmed` → `checked_in`, `cancelled`, `no_show`
- `checked_in` → `checked_out`
- `checked_out`, `cancelled`, `no_show` → *(terminal; no further transitions in Phase 1)*

**Locking rule:** Entering `pending`, `confirmed`, or `checked_in` requires acquiring a `unit_availability_locks` entry. Leaving to `checked_out`, `cancelled`, or `no_show` releases the lock atomically.

---

## 4. Endpoints (Phase 1 MVP)

### 4.1 Auth & Current User
- `GET /api/v1/me` — Returns current `staff_profiles` record and effective permissions.

### 4.2 Dashboard Summary
- `GET /api/v1/dashboard/summary?date=YYYY-MM-DD`
  - Returns: `total_properties`, `total_units`, `available_units_today`, `occupied_units_today`, `check_ins_today`, `check_outs_today`, `pending_bookings_count`, `unpaid_or_partial_bookings_count`, `monthly_gross_revenue_centavos`, `monthly_refunds_centavos`, `monthly_net_revenue_centavos`, `occupancy_rate_percent`, `upcoming_reservations` (next 7 days), `recent_activity` (last 10 audit logs), `alerts` (expiring holds, overdue balances).

### 4.3 Properties & Rentable Units
- `GET /api/v1/properties` — List properties (filter: `is_active`, `search`, `include_units=true`).
- `POST /api/v1/properties` — Create property.
- `GET /api/v1/properties/:propertyId` — Get property with its `rentable_units` and `property_photos`.
- `PATCH /api/v1/properties/:propertyId` — Update property details or archive (`is_active: false`).
- `POST /api/v1/properties/:propertyId/units` — Add a rentable unit under a property.
- `PATCH /api/v1/units/:unitId` — Update unit details, capacity, rates, fees, or active status.

### 4.4 Calendar & Availability
- `GET /api/v1/calendar?start=YYYY-MM-DD&end=YYYY-MM-DD&property_id=&unit_id=&status=`
  - Returns combined timeline of `bookings` (excluding cancelled/no-show unless requested) and `calendar_blocks` intersecting `[start, end)`.
- `GET /api/v1/availability/check?unit_id=&check_in=YYYY-MM-DD&check_out=YYYY-MM-DD&exclude_booking_id=`
  - Returns `{ available: boolean, conflicts: [...] }` plus server-computed price quote breakdown for the requested dates and guest count.
- `POST /api/v1/calendar-blocks` — Create manual date block (returns `409` on conflict).
- `DELETE /api/v1/calendar-blocks/:blockId` — Remove manual date block.

### 4.5 Bookings
- `GET /api/v1/bookings` — Paginated list (filters: `property_id`, `unit_id`, `status`, `payment_status`, `source`, `check_in_from`, `check_in_to`, `search`).
- `POST /api/v1/bookings` — Create booking (`inquiry`, `pending`, or `confirmed`). Server computes pricing snapshot from `rentable_units` rates (or authorized manual override logged in audit), validates `guest_count <= max_guests`, sets `hold_expires_at` if `pending`, and acquires availability lock atomically.
- `GET /api/v1/bookings/:bookingId` — Full booking details, guest info, payment transactions, computed balance, and audit history.
- `PATCH /api/v1/bookings/:bookingId` — Update dates, unit, guest count, or notes. Server re-checks availability lock and recalculates pricing snapshot when dates/unit/guests change.
- `POST /api/v1/bookings/:bookingId/transition` — Body: `{ status, reason? }`. Enforces state machine, updates/releases availability lock, and writes `audit_logs`.
- `POST /api/v1/bookings/expire-holds` — Releases any `pending` bookings whose `hold_expires_at < now()` (callable by cron or admin).

### 4.6 Guests
- `GET /api/v1/guests?search=&flagged=` — Paginated guest directory with stay count.
- `POST /api/v1/guests` — Create guest profile.
- `GET /api/v1/guests/:guestId` — Guest profile + full booking history.
- `PATCH /api/v1/guests/:guestId` — Update guest details, preferences, notes, or flag status.

### 4.7 Payments & Refunds
- `GET /api/v1/payments?booking_id=&entry_type=&verification_status=&from=&to=` — Paginated transaction ledger.
- `POST /api/v1/payments` — Record a `payment`, `refund`, or `adjustment` (immutable). Server recomputes `bookings.payment_status` in the same transaction.
- `POST /api/v1/payments/:paymentId/verify` — Body: `{ verification_status: "verified" | "rejected", notes? }`. Recomputes `bookings.payment_status`.

### 4.8 Basic Revenue Report (Phase 1)
- `GET /api/v1/reports/revenue?from=YYYY-MM-DD&to=YYYY-MM-DD&property_id=`
  - Returns summary + breakdown by property and by booking source, explicitly separating:
    - `gross_collected_centavos` (verified payments)
    - `total_refunds_centavos` (verified refunds)
    - `net_revenue_centavos` (`gross_collected - total_refunds`)
    - `outstanding_balance_centavos` (confirmed/checked-in unpaid balance)
    - `bookings_count`, `nights_sold`, `occupancy_rate_percent`

### 4.9 Staff & Settings (Owner Only)
- `GET /api/v1/staff` / `POST /api/v1/staff` / `PATCH /api/v1/staff/:staffId`
- `GET /api/v1/settings` / `PATCH /api/v1/settings`
