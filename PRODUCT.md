# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Solo owner of **Gold & Green Villas** (a two-villa private resort business in the Philippines) managing day-to-day bookings, calendar availability, payment verification, operating expenses, and monthly profitability. Used equally (50/50) on phone and desktop every day.

## Product Purpose

A lightweight, race-proof two-villa booking and financial ledger (**VILLA_POS**) built to answer two daily questions in under 5 seconds:
1. Are **Gold Villa** and **Green Villa** occupied or open today and this week, and which bookings still need payment verification?
2. How much verified profit (`Revenue − Expenses`) are Gold Villa, Green Villa, and the combined business generating after direct and shared expenses?

## Positioning

Purpose-built for a two-villa private resort owner — not a bloated multi-property hotel PMS. Booking entry takes 6 fields (Villa, Guest Name, Check-in, Check-out, Price, Optional Notes), double bookings are impossible at the PostgreSQL layer, and revenue only reflects in Analytics after explicit owner payment verification (**Paid** / **Undo Paid**).

## Operating Context

- **Portfolio:** Exactly two properties — **Gold Villa (6 Rooms)** and **Green Villa (5 Rooms)**, operating on 22-hour overnight stays (2:00 PM check-in / 11:00 AM check-out, `Asia/Manila`).
- **Sales & Marketing Ritual:** Inquiries arrive primarily via Facebook Messenger; owner shares a clean availability calendar PNG (`/availability`) and tracks bookings by Reference # (`VPOS-YYYYMM-XXXX`), date, and verification status (`Paid` / `Unpaid`).
- **Financial Tracking:** Booking revenue (verified paid stays only) vs. expenses (`Electricity`, `Water`, `Caretaker`, `Maintenance`, `Other`) assigned to Gold Villa, Green Villa, or Shared Business (`property_id = NULL`, never double-counted into individual villas).
- **Primary Navigation:** 6 sections — Dashboard, Calendar, Bookings, Expenses, Analytics, Settings (+ Calendar Screenshot shortcut).

## Capabilities and Constraints

- **Stack:** Next.js 15 App Router, TypeScript, Tailwind CSS v4, Supabase (PostgreSQL 15+ with Auth, RLS, `btree_gist` exclusion constraints), Vercel production deployment (`https://villa-pos.vercel.app`).
- **Financial precision:** All currency in PHP stored as integer centavos (`BIGINT`), rendered with `tabular-nums`.
- **Timezone:** All date defaults and daily operational snapshots use `Asia/Manila`.
- **Preservation rule:** Existing Supabase tables, historical booking/payment records, auth, RLS, and secondary routes remain intact; simplification hides complexity rather than deleting data.

## Brand Commitments

- **Portfolio identity:** Two distinct properties — **Gold Villa** and **Green Villa** — that must be immediately distinguishable at a glance across calendar, dashboard, bookings, expenses, and analytics without relying on color alone.

## Evidence on Hand

- Live Next.js + Supabase codebase at `D:\VILLA_POS` with 27 passing Vitest domain/KPI tests.
- Real property names (`Gold Villa`, `Green Villa`), real Philippine Peso (`₱`) currency, real booking reference format (`VPOS-YYYYMM-XXXX`), and real expense categories (`Electricity`, `Water`, `Caretaker`, `Maintenance`, `Other`).
- No custom brand photography or logo SVG assets currently exist in the repo (illustrations/photos should not be fabricated as real villa photos).

## Product Principles

1. **Two villas, side by side:** Surface Gold Villa and Green Villa directly instead of burying them inside aggregate counters.
2. **Verify before counting:** Unpaid bookings block the calendar immediately, but only verified **Paid** bookings enter revenue and net profit.
3. **5-second scan on phone and desktop:** First viewport answers live villa status and unpaid verification actions before secondary tables.
4. **Earned familiarity over novelty:** Standard controls, crisp tabular numbers, and restraint beat decorative SaaS flair.
