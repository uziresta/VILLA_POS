---
name: Gold & Green Villas — Front-Desk Folio
description: Boutique resort front-desk folio for two-villa booking operations, payment verification, and PHP profitability.
colors:
  cypress-rail: "#13312A"
  cypress-rail-active: "#1E493F"
  linen-canvas: "#F6F3EC"
  folio-surface: "#FFFFFF"
  linen-subtle: "#EFEAE0"
  linen-header: "#FAF8F3"
  border-default: "#E2DACE"
  border-strong: "#D4CBB9"
  ink-primary: "#192622"
  ink-secondary: "#4A5A54"
  ink-muted: "#65746E"
  gold-villa: "#A6721B"
  gold-villa-soft: "#FDF6E7"
  green-villa: "#0F6E61"
  green-villa-hover: "#0C594F"
  green-villa-soft: "#EAF6F2"
  brass-highlight: "#E6BA67"
  danger: "#BE123C"
typography:
  headline:
    fontFamily: "Work Sans, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Work Sans, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "Work Sans, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  mono-ref:
    fontFamily: "DM Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  md: "12px"
  lg: "16px"
  pill: "9999px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.cypress-rail}"
    textColor: "{colors.folio-surface}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.cypress-rail-active}"
  button-secondary:
    backgroundColor: "{colors.folio-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
  button-verify-paid:
    backgroundColor: "{colors.green-villa}"
    textColor: "{colors.folio-surface}"
    rounded: "{rounded.pill}"
    padding: "6px 12px"
  folio-card:
    backgroundColor: "{colors.folio-surface}"
    rounded: "{rounded.lg}"
    padding: "20px"
---

## Overview

**Resort Front-Desk Folio** is the visual design system for **Gold & Green Villas (`VILLA_POS`)**. Built for **Operate** mode across a 50/50 mobile and desktop daily workflow, it replaces generic white SaaS metric boxes with a committed deep cypress-green navigation rail, warm bone-linen workspace, twin side-by-side Gold Villa and Green Villa key boards, and an inline Payment Verification queue.

## Colors

- **Shell & Ground:** Deep cypress-green rail (`#13312A`, active `#1E493F` with subtle `#D8A24A` ring) framing a warm bone-linen canvas (`#F6F3EC`) and crisp white folio surfaces (`#FFFFFF`, hairline `#E2DACE`).
- **Two-Villa Identity:** Burnished brass (`#A6721B` on `#FDF6E7` header tint) exclusively identifies **Gold Villa**; deep emerald (`#0F6E61` on `#EAF6F2` header tint) exclusively identifies **Green Villa** and verified-paid positive actions.
- **Ink & Contrast:** Deep spruce-charcoal primary ink (`#192622`) and muted slate-sage secondary text (`#4A5A54` / `#65746E`) maintain ≥4.5:1 WCAG AA contrast on bone-linen and white surfaces.

## Typography

- **Primary UI (`Work Sans`):** Handles all headings, navigation, labels, tables, and financial figures (`tabular-nums` required on every PHP amount and date).
- **Catalog & Reference Keys (`DM Mono`):** Used strictly for booking reference numbers (`VPOS-YYYYMM-XXXX`), ISO dates, and compact schedule numerals.
- **Public Poster Display (`Playfair Display`):** Reserved exclusively for the `/availability` public Facebook screenshot poster; never used in admin UI controls or labels.

## Layout

- **Desktop:** Collapsible 244px cypress-green left rail + sticky 64px warm-linen header (`max-w-7xl` content column). Opening viewport places Twin-Villa Live Key Boards (8 cols) beside the Payment Verification queue (4 cols), followed by a single unified 4-column monthly financial strip and the upcoming bookings ledger.
- **Mobile:** Slide-over cypress drawer + fixed 5-slot bottom navigation bar (54px touch height), with all cards and strips stacking cleanly to 1 column without horizontal overflow.

## Elevation & Depth

- Tonal layering over heavy shadows: folio containers rely on crisp `1px solid #E2DACE` borders and an ultra-subtle `0 1px 2px rgba(19,49,42,0.04)` lift. No fuzzy colored glows or zero-blur hard drop shadows.

## Shapes

- Folio cards use `16px` (`rounded-2xl`); inputs and nav items use `12px` (`rounded-xl`); primary/secondary actions and status badges use full pills (`rounded-full`). Villa identity headers sit flush inside `overflow-hidden` folio cards—never one-sided accent borders on rounded corners.

## Components

- **Villa Key Card:** Full-width tinted header band (Gold `#FDF6E7` / Green `#EAF6F2`), live `Occupied Today` / `Open Today` pill, current or next guest summary with `DM Mono` ref and PHP price, plus a clickable 7-day availability strip.
- **Payment Verification Row:** Inline `Paid` (`#0F6E61`) and `Undo Paid` (`#FDF5E3` / `#8A5A10`) pills with immediate server update and status feedback.
- **Loading & Empty States:** Quiet bone-linen pulse skeletons matching the real layout instead of centered spinners; dashed warm-linen empty states with a clear next action.

## Do's and Don'ts

- **Do** show Gold Villa and Green Villa side by side with identical scales and text labels alongside colors.
- **Do** keep every financial figure in integer-centavo `formatPhp()` with `tabular-nums`.
- **Don't** add eyebrow kickers above headings, nest cards inside cards, or place one-sided accent bars on rounded containers.
- **Don't** fall back to generic gray-on-white 4-card SaaS KPI grids with decorative corner icons.
