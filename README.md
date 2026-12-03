# Gold & Green Villas — VILLA_POS

Private villa booking, POS, and operations system for **Gold Villa (6 Rooms)** and **Green Villa (5 Rooms)**.  
Built with **Next.js 15 (App Router, TypeScript, Tailwind CSS v4)**, **Supabase (PostgreSQL + Auth + RLS)**, and **Vitest**.

---

## What You Need to Continue on Another Device

### 1. Required Software
Install these on the new device before cloning:
- **Git** — to pull and push changes
- **Node.js (v20+ LTS)** & **npm** — to run the Next.js app and tests
- **Antigravity / Gemini CLI** *(optional)* — to continue AI-assisted development

### 2. Clone & Install
```bash
git clone https://github.com/uziresta/VILLA_POS.git
cd VILLA_POS
npm install
```

### 3. Create `.env.local` (Required — Not Stored in Git)
`.env.local` is gitignored for security, so you must create it on each device.

**For Local Demo Mode (no Supabase account needed yet):**
```env
DEMO_MODE=true
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

**For Live Supabase Mode (Production / Staging):**
Copy `.env.example` to `.env.local`, set `DEMO_MODE=false`, and fill in your Supabase keys:
```env
DEMO_MODE=false
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

> **Note on `.demo-data.json`:** Local demo bookings/expenses are saved in `.demo-data.json` (also gitignored). If you want the exact same test entries on another device, copy `.demo-data.json` manually; otherwise the app generates fresh demo data automatically.

### 4. Run & Verify Locally
```bash
npm run dev        # Start local dev server (http://localhost:3000) with Turbopack
npm run typecheck  # TypeScript check (tsc --noEmit)
npm test           # Run Vitest suite
```
> **Dev Server Tip:** Do not run `npm run build` while `npm run dev` is running in the same `.next/` folder (or delete `.next` and restart `npm run dev` afterward).

### 5. Switching Between Devices (Daily Git Workflow)
- **Before leaving a device:**
  ```bash
  git status
  git add .
  git commit -m "your summary of changes"
  git push
  ```
- **When starting on another device:**
  ```bash
  git pull
  npm install   # only needed if package.json changed
  ```

### 6. Resuming with Antigravity / AI on a New Device
Chat history is local per device, so start a new session inside the `VILLA_POS` folder and tell the assistant to follow `AGENTS.md`. It will automatically read:
- `AGENTS.md` & `GEMINI.md`
- `docs/DEVELOPMENT_LOG.md`
- `docs/NEXT_TASKS.md`
- `docs/ARCHITECTURE.md`
- `design-system/gold-green-villas/MASTER.md`

---

## Project Phases & Roadmap

### Completed Phases

#### Phase 1 — Core MVP (`DONE`)
- Next.js 15 + TypeScript + Tailwind CSS v4 + Supabase SSR + Vitest scaffold.
- PostgreSQL schema (`202612020001_phase1_mvp_schema.sql`): 11 tables, `btree_gist` exclusion constraint preventing double bookings (`409 Conflict`), lock-sync triggers, and RLS policies.
- 6-role RBAC matrix, integer-centavo (`BIGINT`) PHP money engine, append-only payment/refund ledger, and booking state machine.
- Core Admin UI (`/login`, `/`, `/calendar`, `/bookings`, `/properties`, `/guests`, `/payments`, `/reports`) + Local Demo Mode.

#### Phase 2 — Operations & Financial Controls (`DONE`)
- Additive migration (`202612020002_phase2_operations.sql`): expenses, cleaning tasks, maintenance requests, and 9 default message templates.
- Admin pages: `/expenses`, `/operations` (cleaning checklists + maintenance with one-click **Log as Expense**), `/messages`, `/staff`, `/settings`, `/activity-log`.
- Formula-injection-safe CSV exports and NOI reporting (`Gross Collected − Refunds − Expenses`).

#### Phase 3 — Facebook-Manual Workflow & Villa Pricing (`DONE`)
- **FB Quick Quote (`/fb-intake`)**: Deterministic inquiry parser, 1-click Copy FB Reply, and 1-click booking creation.
- **Public Availability Poster (`/availability`)**: Strictly PII-free public availability page with Gold/Green themes, FB Screenshot Mode, Copy FB Caption, and rate estimator.
- **Printable/Copyable Booking Slips** on `/bookings`.
- **22-Hour Stay Schedule**: 2:00 PM check-in / 11:00 AM check-out (`Asia/Manila`), same-day turnover alerts (`11:00 AM → 2:00 PM`).
- **Flexible Pricing**: Editable rooms & pax-tiered pricing (`202612020003_pax_pricing_tiers.sql`), Mon–Thu vs Fri–Sun weekend pricing, and inline Discount inputs on Bookings and FB Quick Quote.

#### Phase 4 — Security Hardening & Unified UI Redesign (`DONE`)
- Full security audit & hardening migration (`202612020004_security_hardening.sql`): pinned `search_path`, immutable payment ledger trigger, tightened RLS, PostgREST search sanitization, fail-closed production middleware, and HTTP security headers.
- Solo-owner UX: collapsible sidebar + mobile nav, 1-step fast booking, click-a-date-to-book calendar, Quick Edit & Quick Payment modals, **"Who Still Owes?"** strip.
- Unified SaaS / Tropical Luxury design system (`design-system/gold-green-villas/MASTER.md`), `/reports` performance & revenue charts, and Turbopack dev performance.

---

### Remaining Phases (What We Need to Do Next)

#### Phase 5 — Production Go-Live (Supabase + Vercel) (`NEXT`)
1. Provision a hosted **Supabase** project (Singapore region).
2. Run SQL migrations in exact order:
   - `supabase/migrations/202612020001_phase1_mvp_schema.sql`
   - `supabase/migrations/202612020002_phase2_operations.sql`
   - `supabase/migrations/202612020003_pax_pricing_tiers.sql`
   - `supabase/migrations/202612020004_security_hardening.sql`
3. Create the initial `owner` user in Supabase Auth and insert their row in `staff_profiles` (see `docs/operations/SUPABASE_SETUP.md`).
4. Set `DEMO_MODE=false` and configure live Supabase environment variables in `.env.local` and **Vercel Production Environment Variables**.
5. Deploy `uziresta/VILLA_POS` to **Vercel** and run the Post-Deployment Smoke Tests in `docs/operations/DEPLOYMENT_AND_SECURITY_AUDIT.md`.
6. Share `https://<your-vercel-domain>/availability` in the Facebook Page bio and Messenger auto-reply.

#### Phase 6 — UX & Analytics Enhancements (`PLANNED`)
- Wire `buildFbFollowUpQueue()` (`src/lib/followup-queue.ts`) onto the Dashboard (`/`) as a **"Today's FB Follow-Up Queue"** widget with 1-click Copy FB Reminder buttons.
- Wire `computePortfolioKpis()` & `reconcileBookingsAndPayments()` (`src/lib/finance-kpis.ts`) into `/reports` for ADR, RevPAR, and payment reconciliation alerts.
- Complete design-system polish across secondary pages (`/bookings`, `/payments`, `/properties`, `/fb-intake`) to match `/` and `/calendar`.

#### Phase 7 — Automation & Scheduled Maintenance (`PLANNED`)
- Configure **Vercel Cron** or **Supabase `pg_cron`** to call `/api/v1/bookings/expire-holds` automatically so unpaid holds expire on schedule.
- Evaluate major dependency upgrades (`next` 15 → 16, `zod` 3 → 4) to clear `npm audit` advisories (requires owner sign-off before upgrading).

---

## Key Documentation & Agent Pack
- `AGENTS.md` — Session continuity protocol & domain rules
- `GEMINI.md` — Project instructions for Gemini CLI
- `docs/DEVELOPMENT_LOG.md` — Full history of completed commits and verifications
- `docs/NEXT_TASKS.md` — Detailed prioritized backlog
- `docs/ARCHITECTURE.md` — System architecture & database overview
- `docs/operations/SUPABASE_SETUP.md` — Live Supabase provisioning guide
- `docs/operations/DEPLOYMENT_AND_SECURITY_AUDIT.md` — Production smoke tests & security checklist
- `.gemini/agents/` — Project-level Gemini CLI subagents (`@frontend-developer`, `@systems-architect`, `@financial-operations-manager`, `@workflow-automator`)
