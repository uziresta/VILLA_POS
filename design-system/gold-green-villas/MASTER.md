# Gold & Green Villas — Design System (MASTER)

**Generated with:** `ui-ux-pro-max`  
**Theme:** Tropical Luxury Resort (Option 1)  
**Brand:** Gold Villa (6 Rooms) & Green Villa (5 Rooms) — 22-Hour Stay (2:00 PM In / 11:00 AM Out)

## 1. Color Tokens (WCAG AA ≥ 4.5:1 Contrast)
| Token | Hex | Usage |
|---|---|---|
| `--bg-canvas` | `#FAFAF9` | Warm Ivory Stone app canvas |
| `--bg-surface` | `#FFFFFF` | Elevated cards, modals, calendar grid |
| `--ink-primary` | `#1C1917` | Espresso Obsidian headings, dark luxury headers |
| `--ink-muted` | `#57534E` | Stone 600 secondary labels |
| `--border-subtle` | `#E7E5E4` | Stone 200 card & grid borders |
| `--gold-primary` | `#A16207` | Antique Gold — Gold Villa accent & luxury highlights |
| `--gold-soft` | `#FEF3C7` | Soft Champagne tint for Gold Villa chips |
| `--green-primary` | `#0F766E` | Deep Tropical Emerald — Green Villa accent & primary CTAs |
| `--green-soft` | `#CCFBF1` | Soft Botanical tint for available states |
| `--danger` | `#BE123C` | Deep Rose — booked/blocked states & refunds |

## 2. Typography
- **Heading / Display (`--font-heading`):** `Playfair Display` (400, 600, 700) — luxury editorial resort titles, month banners, booking slip headers.
- **Body / UI / Numbers (`--font-sans`):** `Inter` (400, 500, 600, 700) with `tabular-nums` for PHP prices and calendar dates.

## 3. UI/UX Pro Max Rules Enforced
- Minimum 44×44px touch targets on mobile navigation and calendar steppers.
- High-contrast text (never gray-on-gray); status always paired with text labels (never color alone).
- `next/font/google` for zero Cumulative Layout Shift (CLS).
- Respect `prefers-reduced-motion` for transitions.
