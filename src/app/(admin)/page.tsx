"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  Plus,
  Receipt,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { formatPhp } from "@/lib/money";
import {
  AlertBanner,
  BTN_PRIMARY,
  BTN_SECONDARY,
  Card,
  EmptyState,
  LoadingState,
  PageHeader,
} from "@/components/ui";
import type { BookingStatus, PaymentStatus } from "@/lib/types";

interface DashboardData {
  date: string;
  month: string;
  total_units: number;
  available_units_today: number;
  occupied_units_today: number;
  check_ins_today: number;
  check_outs_today: number;
  monthly_bookings_count: number;
  monthly_unpaid_count?: number;
  monthly_revenue_centavos: number;
  monthly_expenses_centavos: number;
  monthly_net_profit_centavos: number;
  occupancy_rate_percent: number;
  upcoming_reservations: Array<{
    id: string;
    booking_ref: string;
    status: BookingStatus;
    payment_status?: PaymentStatus;
    check_in_date: string;
    check_out_date: string;
    total_amount_centavos: number;
    special_requests?: string | null;
    guest?: { full_name: string } | Array<{ full_name: string }> | null;
    rentable_unit?: { name: string } | Array<{ name: string }> | null;
    property?: { name: string } | Array<{ name: string }> | null;
  }>;
}

function pickName(val: { name?: string; full_name?: string } | Array<{ name?: string; full_name?: string }> | null | undefined, key: "name" | "full_name", fallback: string): string {
  const obj = Array.isArray(val) ? val[0] : val;
  return obj?.[key] ?? fallback;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/dashboard/summary");
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to load dashboard");
      setData(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading dashboard");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <AlertBanner variant="error" message={error} />;
  if (!data) return <LoadingState label="Loading overview..." />;

  const netProfit = data.monthly_net_profit_centavos;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={`Gold & Green Villas · ${data.date} (Asia/Manila)`}
        actions={
          <>
            <Link href="/expenses?new=1" className={BTN_SECONDARY}>
              <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
              Add Expense
            </Link>
            <Link href="/calendar" className={BTN_SECONDARY}>
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              Calendar
            </Link>
            <Link href="/bookings?new=1" className={BTN_PRIMARY}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Booking
            </Link>
          </>
        }
      />

      {/* 4 Core KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Villas Open Today"
          value={`${data.available_units_today} / ${data.total_units}`}
          sub={`${data.check_ins_today} check-in · ${data.check_outs_today} check-out · ${data.occupancy_rate_percent}% occ.`}
          icon={<Building2 className="h-4 w-4 text-zinc-400" aria-hidden="true" />}
        />
        <MetricCard
          label="Month Revenue"
          value={formatPhp(data.monthly_revenue_centavos)}
          sub={
            data.monthly_unpaid_count
              ? `${data.monthly_bookings_count} paid · ${data.monthly_unpaid_count} unpaid`
              : `${data.monthly_bookings_count} verified paid booking(s)`
          }
          icon={<Wallet className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />}
          valueClass="text-[#0F766E]"
        />
        <MetricCard
          label="Month Expenses"
          value={formatPhp(data.monthly_expenses_centavos)}
          sub="Gold, Green & Shared"
          icon={<Receipt className="h-4 w-4 text-[#A16207]" aria-hidden="true" />}
          valueClass="text-[#A16207]"
        />
        <MetricCard
          label="Month Net Profit"
          value={formatPhp(netProfit)}
          sub="Revenue − Expenses"
          icon={<TrendingUp className="h-4 w-4 text-zinc-400" aria-hidden="true" />}
          valueClass={netProfit >= 0 ? "text-zinc-900" : "text-rose-700"}
        />
      </div>

      {/* Upcoming Bookings */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-200/80 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">Upcoming Bookings</h2>
            <p className="text-xs text-zinc-500">Current and upcoming stays across both villas</p>
          </div>
          <Link
            href="/bookings"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline"
          >
            Manage bookings <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {data.upcoming_reservations.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No upcoming bookings yet"
              description="Add a booking for Gold Villa or Green Villa to populate the calendar and analytics."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200/80 bg-[#F4F4F2] text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-5 py-2.5">Guest &amp; Ref #</th>
                  <th className="px-4 py-2.5">Villa</th>
                  <th className="px-4 py-2.5">Dates</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {data.upcoming_reservations.map((b) => {
                  const villaName = pickName(b.property, "name", pickName(b.rentable_unit, "name", "Villa"));
                  const guestName = pickName(b.guest, "full_name", "Guest");
                  const isGold = villaName.toLowerCase().includes("gold");
                  const isPaid = b.payment_status === "fully_paid";
                  return (
                    <tr key={b.id} className="transition hover:bg-zinc-50/80">
                      <td className="px-5 py-3">
                        <div className="font-medium text-zinc-900">{guestName}</div>
                        <div className="font-mono text-[11px] text-zinc-400">{b.booking_ref}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700">
                          <span
                            className={`h-2 w-2 rounded-full ${isGold ? "bg-[#A16207]" : "bg-[#0F766E]"}`}
                            aria-hidden="true"
                          />
                          {villaName}
                        </span>
                      </td>
                      <td className="tabular-nums px-4 py-3 text-xs text-zinc-600">
                        {b.check_in_date} → {b.check_out_date}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            isPaid
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {isPaid ? "Paid" : "Unpaid"}
                        </span>
                      </td>
                      <td className="tabular-nums px-5 py-3 text-right text-xs font-semibold text-zinc-900">
                        {formatPhp(b.total_amount_centavos)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function MetricCard({
  label,
  value,
  sub,
  icon,
  valueClass = "text-zinc-900",
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  valueClass?: string;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
        <span>{label}</span>
        {icon}
      </div>
      <div className={`tabular-nums mt-2 text-2xl font-semibold tracking-tight ${valueClass}`}>
        {value}
      </div>
      <div className="mt-1 text-xs text-zinc-500">{sub}</div>
    </Card>
  );
}
