# VILLA_POS — KPI Definitions, Reconciliation Rules & Google Sheets Sync Specification

**Owner Role:** Financial Operations Manager  
**Reference Implementation:** [`src/lib/finance-kpis.ts`](../../src/lib/finance-kpis.ts)  
**Unit Tests:** [`src/lib/__tests__/finance-kpis.test.ts`](../../src/lib/__tests__/finance-kpis.test.ts)  
**Last Updated:** 2026-12-02  
**Sync Status:** Snapshot / CSV-ready specification only (live Google Sheets sync is **not** configured).

---

## 1. Accounting & Reporting Standards

| Rule | Standard |
| --- | --- |
| **Currency** | `PHP` (Philippine Peso). Never combine `PHP` with another currency without an explicit FX rate, source, and effective date. `computePortfolioKpis()` throws if mixed `currency_code` values are supplied. |
| **Monetary Precision** | **Integer centavos only** (`BIGINT` / JS safe integers; e.g., `₱1,500.00 = 150000`). Floating-point arithmetic is prohibited for monetary accumulation. Per-night averages (`adrCentavos`, `revParCentavos`) are rounded to the nearest integer centavo via `Math.round`. |
| **Timezone & Date Basis** | **`Asia/Manila` (UTC+08:00)** local property dates. Stay intervals are half-open `[check_in_date, check_out_date)`. For stays spanning period boundaries, occupied nights must be allocated by local property night date before calling period aggregation. |
| **Separation of Revenue & Cash** | Booked revenue (`grossBookedCentavos`) is strictly separated from verified cash collected (`grossCollectedCentavos`), refunds (`totalRefundsCentavos`), and net cash receipts (`netReceiptsCentavos`). |
| **Data Minimization** | Financial sheets and reconciliation exports use stable IDs (`booking_id`, `booking_ref`, `guest_id`) rather than guest names as primary keys, minimizing personal data exposure. |

---

## 2. Treatment of Reservation Statuses & Calendar Blocks

| Entity / Status | Included in `grossBookedCentavos` & `nightsSold`? | Included in `availableUnitNights`? | Included in `cancellationRatePercent` denominator? | Notes |
| --- | --- | --- | --- | --- |
| `inquiry` | **No** | N/A | **No** | Inquiries are leads, not confirmed occupancy or revenue. |
| `pending` | **No** | N/A | **Yes** | Temporary hold awaiting deposit/confirmation; excluded from confirmed revenue & occupancy until `confirmed`. |
| `confirmed` | **Yes** | N/A | **Yes** | Confirmed stay; counts toward booked revenue and nights sold. |
| `checked_in` | **Yes** | N/A | **Yes** | Active in-house stay. |
| `checked_out` | **Yes** | N/A | **Yes** | Completed stay. |
| `cancelled` | **No** | N/A | **Yes** (and numerator) | Excluded from booked revenue and occupancy. Any unrefunded verified cash still appears in `grossCollectedCentavos` / `netReceiptsCentavos` and is flagged by reconciliation. |
| `no_show` | **No** | N/A | **Yes** | Excluded from occupancy (`nightsSold`) and `grossBookedCentavos`; retained verified payments remain visible in cash receipts. |
| `calendar_blocks` (`maintenance`, `owner_use`, `repair`, `other`) | **No** | **Subtracted** (`blockedUnitNights`) | N/A | Out-of-service / owner-blocked unit-nights are subtracted from gross inventory so occupancy reflects true sellable capacity. |

### Payment Verification Treatment
- Only `payment_transactions` rows with `verification_status = 'verified'` are included in `grossCollectedCentavos`, `totalRefundsCentavos`, and `netReceiptsCentavos`.
- Rows with `verification_status = 'pending_verification'` or `'rejected'` are excluded from all cash KPIs; pending rows are surfaced by `reconcileBookingsAndPayments()`.

---

## 3. Portfolio KPI Definitions & Formulas

Implemented in `computePortfolioKpis()` ([`src/lib/finance-kpis.ts`](../../src/lib/finance-kpis.ts)):

| KPI Field | Unit | Formula | Source Fields |
| --- | --- | --- | --- |
| `grossBookedCentavos` | Integer centavos | $\sum \text{booking.total\_amount\_centavos}$ where `status` $\in \{\text{confirmed}, \text{checked\_in}, \text{checked\_out}\}$ | `bookings.status`, `bookings.total_amount_centavos` |
| `grossCollectedCentavos` | Integer centavos | $\sum \text{payment.amount\_centavos}$ where `verification_status = 'verified'` and `entry_type = 'payment'` | `payment_transactions.*` |
| `totalRefundsCentavos` | Integer centavos | $\sum \text{payment.amount\_centavos}$ where `verification_status = 'verified'` and `entry_type = 'refund'` | `payment_transactions.*` |
| `netReceiptsCentavos` | Integer centavos | $\text{grossCollectedCentavos} - \text{totalRefundsCentavos} + \sum \text{verified adjustments}$ | `payment_transactions.*` |
| `totalExpensesCentavos` | Integer centavos | $\sum \text{expense.amount\_centavos}$ | `expenses.amount_centavos` |
| `estimatedNoiCentavos` | Integer centavos | $\text{netReceiptsCentavos} - \text{totalExpensesCentavos}$ *(cash-basis NOI estimate)* | Derived |
| `nightsSold` | Integer nights | $\sum \text{booking.nights}$ where `status` $\in \{\text{confirmed}, \text{checked\_in}, \text{checked\_out}\}$ | `bookings.status`, `bookings.nights` |
| `availableUnitNights` | Integer unit-nights | $\max(0,\; \text{activeUnitCount} \times \text{periodDays} - \text{blockedUnitNights})$ | `rentable_units.is_active`, reporting period days, `calendar_blocks` |
| `occupancyRatePercent` | Percent (2 d.p.) | $\text{availableUnitNights} > 0 \;?\; \text{round}_2\left(\frac{\text{nightsSold}}{\text{availableUnitNights}} \times 100\right) : 0$ | Derived |
| `adrCentavos` | Integer centavos | $\text{nightsSold} > 0 \;?\; \text{round}\left(\frac{\text{grossBookedCentavos}}{\text{nightsSold}}\right) : 0$ | Derived |
| `revParCentavos` | Integer centavos | $\text{availableUnitNights} > 0 \;?\; \text{round}\left(\frac{\text{grossBookedCentavos}}{\text{availableUnitNights}}\right) : 0$ | Derived |
| `cancellationRatePercent` | Percent (2 d.p.) | $\frac{\text{count}(\text{status} = \text{cancelled})}{\text{count}(\text{status} \neq \text{inquiry})} \times 100$ (rounded to 2 d.p.; `0` if denominator is `0`) | `bookings.status` |
| `averageLengthOfStay` | Nights (2 d.p.) | $\frac{\text{nightsSold}}{\text{count}(\text{status} \in \{\text{confirmed}, \text{checked\_in}, \text{checked\_out}\})}$ (rounded to 2 d.p.; `0` if `0`) | `bookings.status`, `bookings.nights` |

> **Identity Note:** Because both `adrCentavos` and `revParCentavos` use `grossBookedCentavos` as their numerator, $\text{RevPAR} \approx \text{ADR} \times \text{Occupancy}$ up to integer-centavo rounding.

---

## 4. Booking & Payment Reconciliation Rules

Implemented in `reconcileBookingsAndPayments()` ([`src/lib/finance-kpis.ts`](../../src/lib/finance-kpis.ts)).  
**Non-Mutation Guarantee:** Reconciliation is strictly read-only. It never edits booking rows, marks payments verified, or issues refunds; it flags discrepancies for `finance_staff` / `owner` action.

| Issue Code | Severity | Trigger Condition | Required Follow-Up |
| --- | --- | --- | --- |
| `overpaid` | `error` | Verified net paid (`verifiedPaid - verifiedRefunded + verifiedAdjustments`) $> \text{booking.total\_amount\_centavos}$ | Finance reviews duplicate payment or initiates owner-approved refund/adjustment. |
| `unverified_payments_pending` | `warning` | One or more linked `payment_transactions` have `verification_status = 'pending_verification'` | Finance verifies proof of payment against bank/GCash statement or rejects entry. |
| `cancelled_with_unrefunded_balance` | `error` | `booking.status = 'cancelled'` AND verified net paid $> 0$ | Owner/Finance confirms forfeiture policy (record adjustment/note) or processes approved refund. |
| `status_mismatch` | `error` | Stored `bookings.payment_status` $\neq$ `derivePaymentStatus()` computed from verified ledger rows | Investigate stale cache/update bug; repair via authorized server action with audit log. |
| *Orphan Payments* (`orphanPaymentIds`) | Informational / Audit | `payment.booking_id` is `null` or does not match any booking in the inspected dataset | Verify whether payment belongs to another reporting period or an unlinked transfer. |

---

## 5. Seven-Tab Google Sheets Sync Contract

When an authenticated Google Sheets connector is configured, the workbook must use the following 7 tabs. Raw tabs are append/upsert-only from VILLA_POS exports using stable UUID primary keys; formula/summary tabs never overwrite raw rows.

### Tab 1: `Bookings_Raw`
- **Primary Key:** `booking_id` (UUID)
- **Columns:** `booking_id`, `booking_ref`, `property_id`, `rentable_unit_id`, `guest_id`, `status`, `source`, `check_in_date`, `check_out_date`, `nights`, `guest_count`, `currency_code`, `nights_subtotal_centavos`, `cleaning_fee_centavos`, `extra_guest_fee_centavos`, `discount_centavos`, `tax_centavos`, `total_amount_centavos`, `deposit_required_centavos`, `payment_status`, `cancelled_at`, `created_at`, `updated_at`, `import_batch_id`, `imported_at`

### Tab 2: `Payments_Raw`
- **Primary Key:** `payment_id` (UUID)
- **Columns:** `payment_id`, `booking_id`, `entry_type`, `amount_centavos`, `currency_code`, `payment_method`, `reference_number`, `paid_at`, `verification_status`, `verified_by`, `verified_at`, `recorded_by`, `created_at`, `import_batch_id`, `imported_at`

### Tab 3: `Expenses_Raw`
- **Primary Key:** `expense_id` (UUID)
- **Columns:** `expense_id`, `property_id`, `maintenance_request_id`, `category`, `description`, `amount_centavos`, `currency_code`, `expense_date`, `vendor`, `receipt_storage_path`, `recorded_by`, `created_at`, `import_batch_id`, `imported_at`

### Tab 4: `Properties`
- **Primary Key:** `rentable_unit_id` (UUID)
- **Columns:** `property_id`, `property_code`, `property_name`, `timezone`, `rentable_unit_id`, `unit_code`, `unit_name`, `unit_type`, `max_guests`, `base_nightly_rate_centavos`, `weekend_nightly_rate_centavos`, `cleaning_fee_centavos`, `is_active`, `imported_at`

### Tab 5: `Monthly_Summary`
- **Grain:** `month_yyyy_mm` + `property_id` (plus `PORTFOLIO_TOTAL` rollup row)
- **Columns:** `month_yyyy_mm`, `property_id`, `property_name`, `currency_code`, `active_unit_count`, `period_days`, `blocked_unit_nights`, `available_unit_nights`, `nights_sold`, `occupancy_rate_percent`, `gross_booked_php`, `gross_collected_php`, `total_refunds_php`, `net_receipts_php`, `total_expenses_php`, `estimated_noi_php`, `adr_php`, `revpar_php`, `cancellation_rate_percent`, `average_length_of_stay`
- **Formula Rule:** Monetary display columns (`*_php`) divide integer centavo sums by `100` only at final presentation.

### Tab 6: `Reconciliation`
- **Primary Key:** `reconciliation_run_id` + `booking_id` + `issue_code`
- **Columns:** `run_at_manila`, `issue_code`, `severity`, `booking_id`, `booking_ref`, `actual_payment_status`, `expected_payment_status`, `booking_total_centavos`, `verified_net_paid_centavos`, `pending_verification_centavos`, `message`, `resolution_status`, `reviewed_by`

### Tab 7: `Forecast`
- **Labeling Rule:** Every row must be explicitly labeled **`ESTIMATE`** with visible assumptions.
- **Columns:** `forecast_month`, `property_id`, `scenario` (`conservative` | `base` | `upside`), `is_estimate` (`TRUE`), `assumed_active_units`, `assumed_blocked_unit_nights`, `assumed_occupancy_percent`, `assumed_adr_centavos`, `projected_nights_sold`, `projected_gross_booked_centavos`, `assumed_expense_ratio_percent`, `projected_expenses_centavos`, `projected_noi_centavos`, `assumptions_notes`, `updated_at`

---

## 6. Integration Honesty & Connector Requirements

- **Current Status:** **No live Google Sheets sync is active.** This repository currently supports CSV export and deterministic TypeScript KPI computation only.
- **Required Connector for Live Sync:** Live synchronization requires an authenticated Google Sheets MCP server or a server-side Google Sheets API v4 connector (OAuth 2.0 or Google Cloud Service Account with `spreadsheets` scope) configured via server-only environment variables (`GOOGLE_SERVICE_ACCOUNT_JSON` or OAuth token store) and verified with an authenticated write/read test against a target `spreadsheet_id`.
- **Security Rule:** Never paste OAuth tokens, refresh tokens, or service-account private keys into chat prompts, Markdown docs, or source control.
