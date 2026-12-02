# VILLA_POS — Master Design System (Global Source of Truth)

**Skill:** `ui-ux-pro-max`  
**Visual Benchmark:** Stripe · Linear · Airbnb Host · Toast POS  
**Scope:** All admin pages, modals, tables, forms, and public availability views in `D:\VILLA_POS`.  
**Governance:** Follow this `MASTER.md` across all modules and future sessions. Only deviate when a documented override exists in `design-system/villa-pos/pages/<page>.md`.

---

## 1. Existing Application UI/UX Audit (Baseline)

### Inspected Architecture
- **Stack:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4, `lucide-react`, Supabase SSR, Zod, Vitest.
- **Modules Present:** Dashboard (`/`), FB Quick Quote (`/fb-intake`), Availability Calendar (`/calendar`), Bookings (`/bookings`), Payments (`/payments`), Properties & Villas (`/properties`), Expenses (`/expenses`), Reports & NOI (`/reports`), Cleaning & Maintenance (`/operations`), Guests (`/guests`), Message Templates (`/messages`), Staff (`/staff`), Settings (`/settings`), Activity Log (`/activity-log`), Public FB Poster (`/availability`), Login (`/login`).

### Key UI/UX Issues Identified
1. **Color Token Drift:** Newer pages (`/`, `/calendar`, `/reports`) use warm `stone-*` + `#1C1917` + `#0F766E`, while older pages (`/bookings`, `/payments`, `/properties`, `/guests`, `/expenses`, `/operations`, `/messages`, `/staff`, `/settings`, `/activity-log`) still use `slate-*` + `emerald-600` + flat `rounded-xl` borders.
2. **Header & Navigation:** Desktop sidebar lacks a **collapse/expand toggle** for smaller laptop screens; header lacks contextual **page title & breadcrumbs**.
3. **Inconsistent Empty / Loading / Error States:** Several pages render raw unstyled `<div>Loading...</div>` text instead of consistent skeleton/empty/alert states.
4. **Form & Table Density:** Inline forms on `/bookings`, `/properties`, and `/expenses` use raw unlabelled inputs (`placeholder` only — violates `ui-ux-pro-max` Rule 8: *Visible labels, never placeholder-only*).
5. **Corner & Gradient Consistency:** Standardize on restrained `rounded-lg` (inputs/buttons) and `rounded-xl` (cards/modals) with crisp `1px` borders — avoid heavy dark gradients on routine admin screens.

---

## 2. Design Tokens

### Color System (Neutral + Restrained Brand + Semantic Status)
| Token | Hex | Role |
|---|---|---|
| `--bg-canvas` | `#F8F8F7` | Subtle warm-neutral app background |
| `--bg-surface` | `#FFFFFF` | Cards, tables, modals, sidebar |
| `--bg-subtle` | `#F4F4F2` | Table headers, secondary pills, hover surfaces |
| `--border-default` | `#E4E4E0` | Crisp 1px card, input, and divider borders |
| `--ink-primary` | `#18181B` | Primary headings, numbers, active labels |
| `--ink-secondary` | `#52525B` | Body text, secondary metadata |
| `--ink-muted` | `#71717A` | Table headers, timestamps, helper text |
| `--brand-primary` | `#0F766E` | Primary CTA, active rings, Green Villa indicator |
| `--brand-hover` | `#115E59` | Primary CTA hover |
| `--accent-gold` | `#A16207` | Restrained accent reserved for Gold Villa & highlight badges |
| `--status-success` | `#047857` / `#ECFDF5` | Confirmed, Fully Paid, Available |
| `--status-warning` | `#B45309` / `#FFFBEB` | Pending Hold, Deposit Paid, Turnover Alert |
| `--status-danger` | `#BE123C` / `#FFF1F2` | Cancelled, Overdue, Blocked, Refund |
| `--status-info` | `#0369A1` / `#F0F9FF` | Checked-in |

### Typography
- **UI & Data (`--font-sans`):** `Inter` (400, 500, 600, 700) — all navigation, forms, tables, KPIs (`tabular-nums` mandatory for PHP currency & dates).
- **Editorial Brand Accent (`--font-heading`):** `Playfair Display` (600, 700) — reserved sparingly for brand wordmark and Public `/availability` poster headline (Stripe/Linear clarity for admin pages!).
- **Scale:** Page Title `20px–24px` (`font-semibold tracking-tight`), Section Title `15px` (`font-semibold`), Body `14px`, Table Cell `13px–14px`, Micro/Badge `11px–12px`.

### Spacing, Radius & Elevation
- **Container:** `max-w-7xl mx-auto` with `px-4 sm:px-6 lg:px-8 py-6`.
- **Radius:** Cards/Modals `rounded-xl` (`12px`), Inputs/Buttons `rounded-lg` (`8px`), Badges `rounded-md` (`6px`) or `rounded-full`.
- **Elevation:** Flat `border border-zinc-200/90` + `shadow-[0_1px_2px_rgba(0,0,0,0.03)]` on cards; `shadow-xl` only on modals/drawers.
- **Icons:** `lucide-react` `16px` (`h-4 w-4`) in buttons/nav, `14px` (`h-3.5 w-3.5`) inline, `strokeWidth={1.75}`.

---

## 3. Interaction & Accessibility Standards
- Every input has an explicit visible `<label>` (never placeholder-only).
- Minimum `40px` height on primary interactive buttons/inputs (`44px` on mobile touch targets).
- Keyboard focus rings (`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/30 focus-visible:border-[#0F766E]`) never removed.
- Consistent `LoadingState`, `EmptyState`, `AlertBanner` (error/success) across all modules.
- Zero decorative non-functional buttons.
