"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarDays,
  Clock,
  Sparkles,
  Wallet,
} from "lucide-react";
import { formatPhp } from "@/lib/money";
import { BookingStatusBadge, PaymentStatusBadge } from "@/components/StatusBadge";
import type { BookingStatus, PaymentStatus } from "@/lib/types";

interface DashboardData {
  date: string;
  total_properties: number;
  total_units: number;
  available_units_today: number;
  occupied_units_today: number;
  check_ins_today: number;
  check_outs_today: number;
  pending_bookings_count: number;
  unpaid_or_partial_bookings_count: number;
  monthly_gross_revenue_centavos: number;
  monthly_refunds_centavos: number;
  monthly_net_revenue_centavos: number;
  monthly_expenses_centavos?: number;
  occupancy_rate_percent: number;
  upcoming_reservations: Array<{
    id: string;
    booking_ref: string;
    status: BookingStatus;
    payment_status: PaymentStatus;
    check_in_date: string;
    check_out_date: string;
    total_amount_centavos: number;
    guest?: { full_name: string } | null;
    rentable_unit?: { name: string } | null;
    property?: { name: string } | null;
  }>;
  alerts: Array<{ type: string; message: string; booking_id?: string }>;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/v1/dashboard/summary")
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message ?? "Failed to load dashboard");
        setData(json.data);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Error loading dashboard"));
  }, []);

  if (error) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        <p className="font-semibold">Dashboard unavailable</p>
        <p className="mt-1">{error}</p>
      </div>
    );
  }

  if (!data) {
    return <div className="py-12 text-center text-sm text-stone-400">Loading overview...</div>;
  }

  const netIncome =
    data.monthly_net_revenue_centavos - (data.monthly_expenses_centavos ?? 0);

  return (
    <div className="space-y-8">
      {/* Editorial Welcome Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#A16207]">
            Owner Overview • {data.date}
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-[#1C1917]">
            Gold &amp; Green Villas
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/fb-intake"
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-[#1C1917] transition hover:border-amber-400 hover:bg-amber-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#A16207]" /> Paste FB Inquiry
          </Link>
          <Link
            href="/calendar"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#115E59]"
          >
            <CalendarDays className="h-3.5 w-3.5" /> Open Calendar
          </Link>
        </div>
      </div>

      {/* Balanced 4-Card Bento Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
            Today&apos;s Status
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums text-3xl font-bold text-[#1C1917]">
              {data.available_units_today}
            </span>
            <span className="text-xs text-stone-500">
              of {data.total_units} villas open
            </span>
          </div>
          <div className="mt-3 text-xs text-stone-500">
            {data.check_ins_today} check-in (2 PM) • {data.check_outs_today} out (11 AM)
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              Needs Action
            </span>
            <Clock className="h-4 w-4 text-[#A16207]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums text-3xl font-bold text-[#1C1917]">
              {data.pending_bookings_count}
            </span>
            <span className="text-xs text-stone-500">pending hold(s)</span>
          </div>
          <div className="mt-3 text-xs text-stone-500">
            {data.unpaid_or_partial_bookings_count} booking(s) with balance due
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              Monthly Collected
            </span>
            <Wallet className="h-4 w-4 text-[#0F766E]" />
          </div>
          <div className="tabular-nums mt-2 text-2xl font-bold text-[#0F766E]">
            {formatPhp(data.monthly_net_revenue_centavos)}
          </div>
          <div className="mt-3 text-xs text-stone-500">
            Expenses: {formatPhp(data.monthly_expenses_centavos ?? 0)}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-800 bg-[#1C1917] p-5 text-white shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300/90">
            Est. Net Income (NOI)
          </div>
          <div className="tabular-nums mt-2 text-2xl font-bold text-white">
            {formatPhp(netIncome)}
          </div>
          <div className="mt-3 text-xs text-stone-400">
            Occupancy today: {data.occupancy_rate_percent}%
          </div>
        </div>
      </div>

      {/* Alerts */}
      {data.alerts.length > 0 && (
        <div className="rounded-2xl border border-amber-300/80 bg-amber-50/80 p-4">
          <div className="mb-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-900">
            <AlertTriangle className="h-4 w-4 text-[#A16207]" />
            Attention Needed ({data.alerts.length})
          </div>
          <ul className="space-y-1 text-sm text-amber-950">
            {data.alerts.map((a, idx) => (
              <li key={idx}>• {a.message}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Upcoming Stays — Clean Editorial List */}
      <div className="overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-2xs">
        <div className="flex items-center justify-between border-b border-stone-100 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1C1917]">
              Upcoming Stays
            </h2>
            <p className="text-xs text-stone-500">Next arrivals for Gold Villa &amp; Green Villa</p>
          </div>
          <Link
            href="/bookings"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
          >
            All bookings <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="divide-y divide-stone-100">
          {data.upcoming_reservations.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-stone-400">
              No upcoming bookings yet. Click &ldquo;+ New Booking&rdquo; or paste a Facebook inquiry to add one.
            </div>
          ) : (
            data.upcoming_reservations.map((b) => {
              const villaName = b.rentable_unit?.name ?? b.property?.name ?? "Villa";
              const isGold = villaName.toLowerCase().includes("gold");
              return (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 transition hover:bg-stone-50/70"
                >
                  <div className="flex items-center gap-3.5">
                    <span
                      className={`h-10 w-1.5 rounded-full ${
                        isGold ? "bg-[#A16207]" : "bg-[#0F766E]"
                      }`}
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#1C1917]">
                          {b.guest?.full_name ?? "Guest"}
                        </span>
                        <span className="font-mono text-[11px] text-stone-400">
                          {b.booking_ref}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-stone-500">
                        {villaName} • {b.check_in_date} → {b.check_out_date}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="tabular-nums text-sm font-bold text-[#1C1917]">
                      {formatPhp(b.total_amount_centavos)}
                    </span>
                    <BookingStatusBadge status={b.status} />
                    <PaymentStatusBadge status={b.payment_status} />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
