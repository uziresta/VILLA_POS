---
version: 1
slug: "src-app-admin-page-tsx"
primary_target: "src/app/(admin)/page.tsx"
related_targets: ["src/components/AdminShell.tsx","src/app/globals.css","src/app/layout.tsx","src/components/ui.tsx"]
---

# Surface Brief — Dashboard & Shell (`src/app/(admin)/page.tsx`)

- **Mode:** Operate
- **Audience & Scene:** Solo owner of Gold & Green Villas, split 50/50 between phone and desktop daily.
- **Primary Task:** In the first 5 seconds, check whether Gold Villa and Green Villa are occupied or open today and over the next 7 days, verify unpaid bookings with 1-click Paid / Undo Paid, and scan monthly verified Revenue, Expenses, and Net Profit.
- **Constraints:** Preserve Next.js App Router + Supabase SSR + RLS + existing 6-section nav (`Dashboard`, `Calendar`, `Bookings`, `Expenses`, `Analytics`, `Settings`) + `Calendar Screenshot` shortcut + `Asia/Manila` timezone + integer-centavo PHP formatting.

## Direction contract

THESIS: A boutique Resort Front-Desk Folio that replaces generic white SaaS KPI tiles with a live two-villa key board (Gold Villa | Green Villa) paired directly beside an actionable Payment Verification queue.

OWN-WORLD: Deep cypress-green navigation rail (`#13312A`, active `#1E493F` with `#D8A24A` brass indicator bar), warm bone-linen canvas (`#F6F3EC`), crisp warm-white folio cards (`#FFFFFF`, border `#E2DACE`), burnished brass (`#A6721B`) for Gold Villa and deep emerald (`#0F6E61`) for Green Villa, Work Sans UI typography paired with DM Mono tabular reference numbers and figures.

STORY: Opening the app immediately tells the owner who is staying in Gold Villa and Green Villa today and across the next 7 days, which unpaid bookings are excluded from Analytics (with 1-click Mark Paid right from the Dashboard), and exact verified Net Profit (`Revenue − Expenses`).

FIRST VIEWPORT: Deep cypress-green left sidebar (collapsible on desktop, clean bottom bar + drawer on mobile); top header with greeting/date (`Asia/Manila`) and compact pill actions (`Calendar Screenshot`, `+ Add Expense`, `+ New Booking`); opening two-column folio band showing the Twin-Villa Key Board (Gold Villa & Green Villa cards with status pill, current/next guest, and 7-day availability strip) on the left and the live "Awaiting Payment Verification" queue on the right; below sit the 4 verified monthly financial/occupancy strips and the upcoming bookings ledger with Ref #, Paid/Unpaid status, and quick verify controls.

FORM: Resort Front-Desk Folio, candidate 1 on the ordered grounded list, seed:6d50b64d9932733d.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
