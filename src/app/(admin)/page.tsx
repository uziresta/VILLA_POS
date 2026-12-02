"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Building2, CalendarCheck, Clock, Wallet } from "lucide-react";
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
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        <p className="font-semibold">Dashboard unavailable</p>
        <p className="mt-1">{error}</p>
        <p className="mt-2 text-xs text-amber-800">
          Make sure <code>.env.local</code> is configured and you are signed in via{" "}
          <Link href="/login" className="underline">
            /login
          </Link>
          .
        </p>
      </div>
    );
  }

  if (!data) {
    return <div className="text-sm text-slate-500">Loading dashboard summary...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Admin Dashboard
        </h1>
        <p className="text-sm text-slate-500">
          Operational overview for {data.date} (Asia/Manila)
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Properties / Units"
          value={`${data.total_properties} / ${data.total_units}`}
          sub={`${data.available_units_today} available • ${data.occupied_units_today} occupied`}
          icon={<Building2 className="h-5 w-5 text-emerald-600" />}
        />
        <KpiCard
          title="Today's Turnover"
          value={`${data.check_ins_today} in / ${data.check_outs_today} out`}
          sub={`Occupancy today: ${data.occupancy_rate_percent}%`}
          icon={<CalendarCheck className="h-5 w-5 text-sky-600" />}
        />
        <KpiCard
          title="Attention Needed"
          value={`${data.pending_bookings_count} pending`}
          sub={`${data.unpaid_or_partial_bookings_count} unpaid or partial`}
          icon={<Clock className="h-5 w-5 text-amber-600" />}
        />
        <KpiCard
          title="Monthly Net Revenue"
          value={formatPhp(data.monthly_net_revenue_centavos)}
          sub={`Gross ${formatPhp(data.monthly_gross_revenue_centavos)} • Refunds ${formatPhp(data.monthly_refunds_centavos)}`}
          icon={<Wallet className="h-5 w-5 text-indigo-600" />}
        />
      </div>

      {data.alerts.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-900">
            <AlertTriangle className="h-4 w-4" />
            Alerts Requiring Attention ({data.alerts.length})
          </div>
          <ul className="space-y-1 text-sm text-amber-800">
            {data.alerts.map((a, idx) => (
              <li key={idx}>• {a.message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Upcoming Reservations
          </h2>
          <Link
            href="/bookings"
            className="text-xs font-medium text-emerald-700 hover:underline"
          >
            View all bookings →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Ref</th>
                <th className="px-5 py-3">Guest</th>
                <th className="px-5 py-3">Property / Unit</th>
                <th className="px-5 py-3">Dates</th>
                <th className="px-5 py-3">Total</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Payment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.upcoming_reservations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-400">
                    No upcoming reservations yet.
                  </td>
                </tr>
              ) : (
                data.upcoming_reservations.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-slate-800">
                      {b.booking_ref}
                    </td>
                    <td className="px-5 py-3">{b.guest?.full_name ?? "—"}</td>
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-900">
                        {b.property?.name ?? "—"}
                      </div>
                      <div className="text-xs text-slate-500">
                        {b.rentable_unit?.name ?? "—"}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">
                      {b.check_in_date} → {b.check_out_date}
                    </td>
                    <td className="px-5 py-3 font-medium">
                      {formatPhp(b.total_amount_centavos)}
                    </td>
                    <td className="px-5 py-3">
                      <BookingStatusBadge status={b.status} />
                    </td>
                    <td className="px-5 py-3">
                      <PaymentStatusBadge status={b.payment_status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  sub,
  icon,
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
          {title}
        </span>
        {icon}
      </div>
      <div className="mt-2 text-2xl font-bold text-slate-900">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{sub}</div>
    </div>
  );
}
