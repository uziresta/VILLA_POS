# AGENTS.md — Gold & Green Villas (VILLA_POS)

## Session Continuity Protocol (Run at Start of Every New Session)
1. Read `AGENTS.md` and `GEMINI.md`.
2. Read `docs/DEVELOPMENT_LOG.md`.
3. Read `docs/NEXT_TASKS.md`.
4. Read `docs/ARCHITECTURE.md` (and `design-system/gold-green-villas/MASTER.md` for UI work).
5. Run `git status` and inspect the latest commit.
6. Continue from the last verified task without repeating completed work.

## Model & Usage Limit Fallback Policy
- Proactively monitor context utilization; warn the owner when approaching ~80% context/usage limit.
- Before any model transition or session handoff, update `docs/DEVELOPMENT_LOG.md` and `docs/NEXT_TASKS.md`.
- Target fallback model (when requested/supported by the owner's CLI): **Claude Opus 5.5 (Medium effort)**.
- Never claim an automatic model switch occurred unless explicitly confirmed by the runtime.
- Never discard unfinished work, overwrite working code unnecessarily, or disable security controls.

## Business & Domain Rules (Gold & Green Villas)
- **Portfolio:** 2 private villas — **Gold Villa (6 Rooms)** and **Green Villa (5 Rooms)** (editable rooms, max pax, and pax-tiered pricing in `/properties`).
- **Stay Schedule:** 22-Hour Stay — **2:00 PM check-in / 11:00 AM check-out** (`Asia/Manila`, half-open `[check_in, check_out)` dates, 3-hour turnover window 11:00 AM–2:00 PM).
- **Booking Channel:** Primarily **Facebook Messenger** (owner manually logs bookings, copies FB quotes/slips/receipts, and posts `/availability` screenshots).
- **Inventory Locks:** `pending`, `confirmed`, `checked_in` bookings and manual `calendar_blocks` lock availability via PostgreSQL `btree_gist` exclusion constraint (`23P01` → `409 Conflict`).
- **Money:** Currency `PHP`, stored strictly as **integer centavos (`BIGINT`)** — never floating point. Payments & refunds are append-only immutable ledger entries.
- **Security:** Never commit `.env.local`, `.demo-data.json`, real guest PII, or secrets. Public `/api/public/availability` must never expose guest PII.
- **Dev Server Rule:** Do NOT run `next build` while `next dev` is running in the same `.next/` directory (or clear `.next` and restart `next dev` afterward) to avoid CSS chunk mismatches.
