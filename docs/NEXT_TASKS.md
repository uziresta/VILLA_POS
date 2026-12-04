# Next Tasks & Priorities — Gold & Green Villas (VILLA_POS)

**Last Updated:** 2026-12-04

## Priority 1 — Production Go-Live (Supabase + Vercel)
1. Provision a Supabase project (Singapore region) and run migrations in order:
   - `supabase/migrations/202612020001_phase1_mvp_schema.sql`
   - `supabase/migrations/202612020002_phase2_operations.sql`
   - `supabase/migrations/202612020003_pax_pricing_tiers.sql`
   - `supabase/migrations/202612020004_security_hardening.sql`
2. Create the initial `owner` account in Supabase Auth and insert their `staff_profiles` row (see `docs/operations/SUPABASE_SETUP.md`).
3. Set `DEMO_MODE=false` and add live `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` (local) and Vercel Production Environment Variables.
4. Deploy `uziresta/VILLA_POS` to Vercel and run the Post-Deployment Smoke Tests in `docs/operations/DEPLOYMENT_AND_SECURITY_AUDIT.md`.
5. Put `https://<your-vercel-domain>/availability` into your Facebook Page bio/auto-reply.

## Priority 2 — Optional UX Enhancements
- ~~Wire `buildFbFollowUpQueue()` (`src/lib/followup-queue.ts`) onto the Dashboard (`/`) as a "Today's FB Follow-Up Queue" widget with 1-click Copy FB Reminder buttons.~~ (Done)
- ~~Wire `computePortfolioKpis()` & `reconcileBookingsAndPayments()` (`src/lib/finance-kpis.ts`) into `/reports` for ADR, RevPAR, and payment reconciliation alerts.~~ (Done)
- Apply `design-system/villa-pos/MASTER.md` polish to remaining secondary admin pages (`/operations`, `/messages`, `/staff`, `/settings`, `/activity-log`).

## Priority 3 — Scheduled Maintenance & Dependency Upgrades (Owner Approval Required)
- Evaluate major upgrades for `next` (15 → 16) and `zod` (3 → 4) to resolve `npm audit` advisories.
- Configure Vercel Cron or Supabase `pg_cron` to call `/api/v1/bookings/expire-holds` automatically.
