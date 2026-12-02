# ADR-002: Phase 2 (Operations) Scope and Operational Rules

**Status:** Approved by Owner  
**Date:** 2026-12-02  
**Scope:** Phase 2 — Expenses, Cleaning, Maintenance, Message Templates, CSV Exports, Activity Log, Staff & Settings UI

## Approved Decisions
1. **Manual Cleaning Task Creation:** Cleaning tasks are created and scheduled manually by staff/owner (not auto-created on checkout).
2. **Maintenance-to-Expense Linking:** Maintenance requests record estimated/actual repair cost (`cost_centavos`) and provide an explicit one-click **"Log as Expense"** action that creates an `expenses` entry linked via `maintenance_request_id` (`UNIQUE` guard prevents duplicate expense logging for the same maintenance request).
3. **Dry-Run Message Templates Only:** Message templates render booking/guest variables for preview and manual copy. No external messaging providers (Email/SMS/Messenger) are invoked in Phase 2.
4. **CSV Export Safety:** All CSV exports sanitize leading formula characters (`=`, `+`, `-`, `@`) to prevent spreadsheet formula injection and include UTF-8 BOM for clean Excel/Google Sheets opening.
5. **Financial Reporting Clarity:** Reports explicitly distinguish `gross_collected_centavos`, `total_refunds_centavos`, `net_revenue_centavos`, `total_expenses_centavos`, and `estimated_noi_centavos` (`net_revenue - total_expenses`).
