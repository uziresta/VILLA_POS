"use client";

import { useCallback, useEffect, useState } from "react";
import { formatPhp } from "@/lib/money";

interface RevenueReport {
  from: string;
  to: string;
  gross_collected_centavos: number;
  total_refunds_centavos: number;
  net_revenue_centavos: number;
  bookings_count: number;
  nights_sold: number;
  occupancy_rate_percent: number;
  by_property: Array<{
    property_id: string;
    property_name: string;
    bookings_count: number;
    nights_sold: number;
    booked_value_centavos: number;
    gross_collected_centavos: number;
    refunds_centavos: number;
    net_revenue_centavos: number;
  }>;
}

export default function ReportsPage() {
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [from, setFrom] = useState(`${ym}-01`);
  const [to, setTo] = useState(now.toISOString().slice(0, 10));
  const [report, setReport] = useState<RevenueReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const res = await fetch(`/api/v1/reports/revenue?from=${from}&to=${to}`);
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to load revenue report");
      return;
    }
    setReport(json.data);
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Revenue Report</h1>
          <p className="text-sm text-slate-500">
            Explicit separation of gross collected payments, refunds, and net revenue (PHP).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {report && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Gross Collected"
              value={formatPhp(report.gross_collected_centavos)}
            />
            <StatCard
              label="Total Refunds"
              value={formatPhp(report.total_refunds_centavos)}
              accent="text-rose-700"
            />
            <StatCard
              label="Net Revenue"
              value={formatPhp(report.net_revenue_centavos)}
              accent="text-emerald-700"
            />
            <StatCard
              label="Occupancy / Nights"
              value={`${report.occupancy_rate_percent}% (${report.nights_sold}n)`}
            />
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Property</th>
                  <th className="px-5 py-3">Bookings</th>
                  <th className="px-5 py-3">Nights Sold</th>
                  <th className="px-5 py-3">Gross Collected</th>
                  <th className="px-5 py-3">Refunds</th>
                  <th className="px-5 py-3">Net Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.by_property.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                      No revenue data in selected date range.
                    </td>
                  </tr>
                ) : (
                  report.by_property.map((row) => (
                    <tr key={row.property_id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-medium text-slate-900">
                        {row.property_name}
                      </td>
                      <td className="px-5 py-3">{row.bookings_count}</td>
                      <td className="px-5 py-3">{row.nights_sold}</td>
                      <td className="px-5 py-3">
                        {formatPhp(row.gross_collected_centavos)}
                      </td>
                      <td className="px-5 py-3 text-rose-700">
                        {formatPhp(row.refunds_centavos)}
                      </td>
                      <td className="px-5 py-3 font-semibold text-emerald-700">
                        {formatPhp(row.net_revenue_centavos)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  accent = "text-slate-900",
}: {
  label: string;
  value: string;
  accent?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </div>
      <div className={`mt-2 text-2xl font-bold ${accent}`}>{value}</div>
    </div>
  );
}
