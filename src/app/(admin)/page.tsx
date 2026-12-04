"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Building2,
  CalendarDays,
  Clock,
  Sparkles,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { formatPhp } from "@/lib/money";
import { BookingStatusBadge, PaymentStatusBadge } from "@/components/StatusBadge";
import { FollowUpQueueCard } from "@/components/FollowUpQueueCard";
import {
  AlertBanner,
  BTN_PRIMARY,
  BTN_SECONDARY,
  Card,
  EmptyState,
  LoadingState,
  PageHeader,
} from "@/components/ui";
import type { FollowUpQueueItem } from "@/lib/followup-queue";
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
  recent_activity?: Array<{
    id: string;
    action: string;
    entity_type: string;
    created_at: string;
  }>;
  alerts: Array<{ type: string; message: string; booking_id?: string }>;
  follow_up_queue?: FollowUpQueueItem[];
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

  if (error) return <AlertBanner variant="error" message={error} />;
  if (!data) return <LoadingState label="Loading dashboard overview..." />;

  const netIncome =
    data.monthly_net_revenue_centavos - (data.monthly_expenses_centavos ?? 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description={`Operational snapshot for ${data.date} (Asia/Manila)`}
        actions={
          <>
            <Link href="/fb-intake" className={BTN_SECONDARY}>
              <Sparkles className="h-3.5 w-3.5 text-[#A16207]" aria-hidden="true" />
              FB Quick Quote
            </Link>
            <Link href="/calendar" className={BTN_PRIMARY}>
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              Open Calendar
            </Link>
          </>
        }
      />

      {/* 4 Compact SaaS KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Villas Open Today"
          value={`${data.available_units_today} / ${data.total_units}`}
          sub={`${data.check_ins_today} in (2 PM) · ${data.check_outs_today} out (11 AM)`}
          icon={<Building2 className="h-4 w-4 text-zinc-400" aria-hidden="true" />}
        />
        <MetricCard
          label="Pending & Balances"
          value={`${data.pending_bookings_count} holds`}
          sub={`${data.unpaid_or_partial_bookings_count} booking(s) with balance due`}
          icon={<Clock className="h-4 w-4 text-[#A16207]" aria-hidden="true" />}
        />
        <MetricCard
          label="Monthly Net Revenue"
          value={formatPhp(data.monthly_net_revenue_centavos)}
          sub={`Gross ${formatPhp(data.monthly_gross_revenue_centavos)} · Refunds ${formatPhp(data.monthly_refunds_centavos)}`}
          icon={<Wallet className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />}
          valueClass="text-[#0F766E]"
        />
        <MetricCard
          label="Est. Net Operating Income"
          value={formatPhp(netIncome)}
          sub={`Expenses ${formatPhp(data.monthly_expenses_centavos ?? 0)} · Occ ${data.occupancy_rate_percent}%`}
          icon={<TrendingUp className="h-4 w-4 text-zinc-400" aria-hidden="true" />}
        />
      </div>

      {/* Operational Alerts */}
      {data.alerts.length > 0 && (
        <div className="space-y-2">
          {data.alerts.map((a, idx) => (
            <AlertBanner key={idx} variant="warning" message={a.message} />
          ))}
        </div>
      )}

      {/* Today's FB Follow-Up Queue */}
      <FollowUpQueueCard items={data.follow_up_queue ?? []} />

      {/* Main 12-col Split: Upcoming Stays (8) + Recent Activity (4) */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <Card className="overflow-hidden lg:col-span-8">
          <div className="flex items-center justify-between border-b border-zinc-200/80 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">
                Upcoming Reservations
              </h2>
              <p className="text-xs text-zinc-500">
                Confirmed stays and active 24-hour holds
              </p>
            </div>
            <Link
              href="/bookings"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline"
            >
              View all <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {data.upcoming_reservations.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No upcoming stays yet"
                description="Create a 1-step booking or paste a Facebook Messenger inquiry to schedule your next guest."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200/80 bg-[#F4F4F2] text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-5 py-2.5">Guest &amp; Ref</th>
                    <th className="px-4 py-2.5">Villa</th>
                    <th className="px-4 py-2.5">Stay</th>
                    <th className="px-4 py-2.5 text-right">Total</th>
                    <th className="px-5 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {data.upcoming_reservations.map((b) => {
                    const villaName =
                      b.rentable_unit?.name ?? b.property?.name ?? "Villa";
                    const isGold = villaName.toLowerCase().includes("gold");
                    return (
                      <tr key={b.id} className="transition hover:bg-zinc-50/80">
                        <td className="px-5 py-3">
                          <div className="font-medium text-zinc-900">
                            {b.guest?.full_name ?? "Guest"}
                          </div>
                          <div className="font-mono text-[11px] text-zinc-400">
                            {b.booking_ref}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                isGold ? "bg-[#A16207]" : "bg-[#0F766E]"
                              }`}
                              aria-hidden="true"
                            />
                            {villaName}
                          </span>
                        </td>
                        <td className="tabular-nums px-4 py-3 text-xs text-zinc-600">
                          {b.check_in_date} → {b.check_out_date}
                        </td>
                        <td className="tabular-nums px-4 py-3 text-right text-xs font-semibold text-zinc-900">
                          {formatPhp(b.total_amount_centavos)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <BookingStatusBadge status={b.status} />
                            <PaymentStatusBadge status={b.payment_status} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="overflow-hidden lg:col-span-4">
          <div className="flex items-center justify-between border-b border-zinc-200/80 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-zinc-400" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-zinc-900">Recent Activity</h2>
            </div>
            <Link
              href="/activity-log"
              className="text-xs font-medium text-[#0F766E] hover:underline"
            >
              Audit log
            </Link>
          </div>
          <div className="divide-y divide-zinc-100">
            {(data.recent_activity ?? []).length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-zinc-400">
                No recent admin events yet.
              </div>
            ) : (
              (data.recent_activity ?? []).slice(0, 6).map((item) => (
                <div key={item.id} className="px-5 py-3">
                  <div className="font-mono text-xs font-medium text-zinc-800">
                    {item.action}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="capitalize">
                      {item.entity_type.replace("_", " ")}
                    </span>
                    <span>
                      {new Date(item.created_at).toLocaleDateString("en-PH")}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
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
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-zinc-500">{label}</span>
        {icon}
      </div>
      <div className={`tabular-nums mt-2 text-2xl font-semibold tracking-tight ${valueClass}`}>
        {value}
      </div>
      <div className="mt-1 truncate text-xs text-zinc-500">{sub}</div>
    </Card>
  );
}
