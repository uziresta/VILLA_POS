"use client";

import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { RevenueCharts } from "@/components/RevenueChart";
import { downloadCsv } from "@/lib/csv";
import { formatPhp } from "@/lib/money";

interface RevenueReport {
  from: string;
  to: string;
  gross_collected_centavos: number;
  total_refunds_centavos: number;
  net_revenue_centavos: number;
  total_expenses_centavos: number;
  estimated_noi_centavos: number;
  bookings_count: number;
  nights_sold: number;
  occupancy_rate_percent: number;
  expenses_by_category: Array<{ category: string; amount_centavos: number }>;
  by_property: Array<{
    property_id: string;
    property_name: string;
    bookings_count: number;
    nights_sold: number;
    booked_value_centavos: number;
    gross_collected_centavos: number;
    refunds_centavos: number;
    net_revenue_centavos: number;
    expenses_centavos: number;
    estimated_noi_centavos: number;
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

  function exportReportCsv() {
    if (!report) return;
    downloadCsv(
      `villa-pos-financial-report-${from}-to-${to}.csv`,
      [
        "Property",
        "Bookings",
        "Nights Sold",
        "Gross Collected (PHP)",
        "Refunds (PHP)",
        "Net Revenue (PHP)",
        "Expenses (PHP)",
        "Estimated NOI (PHP)",
      ],
      report.by_property.map((row) => [
        row.property_name,
        row.bookings_count,
        row.nights_sold,
        (row.gross_collected_centavos / 100).toFixed(2),
        (row.refunds_centavos / 100).toFixed(2),
        (row.net_revenue_centavos / 100).toFixed(2),
        (row.expenses_centavos / 100).toFixed(2),
        (row.estimated_noi_centavos / 100).toFixed(2),
      ])
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#1C1917]">
            Financial Reports &amp; NOI
          </h1>
          <p className="text-sm text-stone-500">
            Revenue vs. Refunds vs. Operating Expenses and Estimated Net Operating Income (PHP).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
          <button
            onClick={exportReportCsv}
            disabled={!report}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {report && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard label="Gross Collected" value={formatPhp(report.gross_collected_centavos)} />
            <StatCard
              label="Total Refunds"
              value={formatPhp(report.total_refunds_centavos)}
              accent="text-rose-700"
            />
            <StatCard label="Net Revenue" value={formatPhp(report.net_revenue_centavos)} />
            <StatCard
              label="Operating Expenses"
              value={formatPhp(report.total_expenses_centavos)}
              accent="text-amber-700"
            />
            <StatCard
              label="Estimated NOI"
              value={formatPhp(report.estimated_noi_centavos)}
              accent={report.estimated_noi_centavos >= 0 ? "text-[#0F766E]" : "text-rose-700"}
            />
          </div>

          <RevenueCharts
            grossCentavos={report.gross_collected_centavos}
            refundsCentavos={report.total_refunds_centavos}
            netRevenueCentavos={report.net_revenue_centavos}
            expensesCentavos={report.total_expenses_centavos}
            noiCentavos={report.estimated_noi_centavos}
            byProperty={report.by_property}
            expensesByCategory={report.expenses_by_category ?? []}
          />

          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Property</th>
                  <th className="px-4 py-3">Bookings</th>
                  <th className="px-4 py-3">Nights</th>
                  <th className="px-4 py-3">Gross</th>
                  <th className="px-4 py-3">Refunds</th>
                  <th className="px-4 py-3">Net Rev</th>
                  <th className="px-4 py-3">Expenses</th>
                  <th className="px-4 py-3">Est. NOI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.by_property.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      No financial data in selected date range.
                    </td>
                  </tr>
                ) : (
                  report.by_property.map((row) => (
                    <tr key={row.property_id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{row.property_name}</td>
                      <td className="px-4 py-3">{row.bookings_count}</td>
                      <td className="px-4 py-3">{row.nights_sold}</td>
                      <td className="px-4 py-3">{formatPhp(row.gross_collected_centavos)}</td>
                      <td className="px-4 py-3 text-rose-700">{formatPhp(row.refunds_centavos)}</td>
                      <td className="px-4 py-3 font-medium">{formatPhp(row.net_revenue_centavos)}</td>
                      <td className="px-4 py-3 text-amber-700">{formatPhp(row.expenses_centavos)}</td>
                      <td
                        className={`px-4 py-3 font-semibold ${
                          row.estimated_noi_centavos >= 0 ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {formatPhp(row.estimated_noi_centavos)}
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
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-2 text-xl font-bold ${accent}`}>{value}</div>
    </div>
  );
}
