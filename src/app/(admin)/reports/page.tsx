"use client";

import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { ReconciliationAlertsCard } from "@/components/ReconciliationAlertsCard";
import { RevenueCharts } from "@/components/RevenueChart";
import {
  AlertBanner,
  BTN_SECONDARY,
  Card,
  INPUT_CLASS,
  LoadingState,
  PageHeader,
} from "@/components/ui";
import { downloadCsv } from "@/lib/csv";
import type { ReconciliationReport } from "@/lib/finance-kpis";
import { formatPhp } from "@/lib/money";

interface ReportKpis {
  adr_centavos: number;
  revpar_centavos: number;
  occupancy_rate_percent: number;
  average_length_of_stay: number;
  cancellation_rate_percent: number;
  nights_sold: number;
  available_unit_nights: number;
  gross_booked_centavos: number;
}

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
  kpis?: ReportKpis;
  reconciliation?: ReconciliationReport;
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/reports/revenue?from=${from}&to=${to}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to load revenue report");
        return;
      }
      setReport(json.data);
    } catch {
      setError("Network error while loading revenue report.");
    } finally {
      setLoading(false);
    }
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
      <PageHeader
        title="Financial Reports & NOI"
        description="Revenue, refunds, operating expenses, occupancy KPIs, and ledger reconciliation (PHP)."
        actions={
          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label
                htmlFor="report-from"
                className="mb-1 block text-[11px] font-medium text-zinc-500"
              >
                From
              </label>
              <input
                id="report-from"
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className={`${INPUT_CLASS} w-auto py-1.5 tabular-nums`}
              />
            </div>
            <div>
              <label
                htmlFor="report-to"
                className="mb-1 block text-[11px] font-medium text-zinc-500"
              >
                To
              </label>
              <input
                id="report-to"
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className={`${INPUT_CLASS} w-auto py-1.5 tabular-nums`}
              />
            </div>
            <button
              type="button"
              onClick={exportReportCsv}
              disabled={!report || loading}
              className={`${BTN_SECONDARY} h-[38px]`}
            >
              <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              Export CSV
            </button>
          </div>
        }
      />

      {error && <AlertBanner variant="error" message={error} />}

      {loading && !report && <LoadingState label="Loading financial report..." />}

      {report && (
        <>
          {report.reconciliation && (
            <ReconciliationAlertsCard reconciliation={report.reconciliation} />
          )}

          <section aria-label="Financial Summary" className="space-y-2.5">
            <h2 className="text-[15px] font-semibold text-zinc-900">
              Financial Summary
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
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
              />
              <StatCard
                label="Operating Expenses"
                value={formatPhp(report.total_expenses_centavos)}
                accent="text-amber-700"
              />
              <StatCard
                label="Estimated NOI"
                value={formatPhp(report.estimated_noi_centavos)}
                accent={
                  report.estimated_noi_centavos >= 0
                    ? "text-[#0F766E]"
                    : "text-rose-700"
                }
              />
            </div>
          </section>

          {report.kpis && (
            <section aria-label="Performance KPIs" className="space-y-2.5">
              <h2 className="text-[15px] font-semibold text-zinc-900">
                Performance KPIs
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <StatCard
                  label="ADR"
                  value={formatPhp(report.kpis.adr_centavos)}
                  subtext="Average Daily Rate"
                />
                <StatCard
                  label="RevPAR"
                  value={formatPhp(report.kpis.revpar_centavos)}
                  subtext="Rev. / Available Unit-Night"
                  accent="text-[#0F766E]"
                />
                <StatCard
                  label="Occupancy Rate"
                  value={`${report.kpis.occupancy_rate_percent.toFixed(1)}%`}
                  subtext={`${report.kpis.nights_sold} / ${report.kpis.available_unit_nights} unit-nights`}
                />
                <StatCard
                  label="Avg Stay"
                  value={`${report.kpis.average_length_of_stay.toFixed(1)} nights`}
                  subtext="Confirmed stays"
                />
                <StatCard
                  label="Cancellation Rate"
                  value={`${report.kpis.cancellation_rate_percent.toFixed(1)}%`}
                  subtext="Of reservation pipeline"
                  accent={
                    report.kpis.cancellation_rate_percent > 20
                      ? "text-rose-700"
                      : "text-zinc-900"
                  }
                />
              </div>
            </section>
          )}

          <RevenueCharts
            grossCentavos={report.gross_collected_centavos}
            refundsCentavos={report.total_refunds_centavos}
            netRevenueCentavos={report.net_revenue_centavos}
            expensesCentavos={report.total_expenses_centavos}
            noiCentavos={report.estimated_noi_centavos}
            byProperty={report.by_property}
            expensesByCategory={report.expenses_by_category ?? []}
          />

          <Card className="overflow-hidden">
            <div className="border-b border-zinc-200/80 px-5 py-3.5">
              <h2 className="text-[15px] font-semibold text-zinc-900">
                Property Breakdown
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F4F4F2] text-xs uppercase tracking-wide text-zinc-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Property</th>
                    <th className="px-4 py-3 text-right font-medium">Bookings</th>
                    <th className="px-4 py-3 text-right font-medium">Nights</th>
                    <th className="px-4 py-3 text-right font-medium">Gross</th>
                    <th className="px-4 py-3 text-right font-medium">Refunds</th>
                    <th className="px-4 py-3 text-right font-medium">Net Rev</th>
                    <th className="px-4 py-3 text-right font-medium">Expenses</th>
                    <th className="px-4 py-3 text-right font-medium">Est. NOI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {report.by_property.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-8 text-center text-sm text-zinc-400"
                      >
                        No financial data in selected date range.
                      </td>
                    </tr>
                  ) : (
                    report.by_property.map((row) => (
                      <tr
                        key={row.property_id}
                        className="transition hover:bg-zinc-50/80"
                      >
                        <td className="px-4 py-3 font-medium text-zinc-900">
                          {row.property_name}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-zinc-700">
                          {row.bookings_count}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-zinc-700">
                          {row.nights_sold}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-zinc-900">
                          {formatPhp(row.gross_collected_centavos)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-rose-700">
                          {formatPhp(row.refunds_centavos)}
                        </td>
                        <td className="px-4 py-3 text-right font-medium tabular-nums text-zinc-900">
                          {formatPhp(row.net_revenue_centavos)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-amber-700">
                          {formatPhp(row.expenses_centavos)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-semibold tabular-nums ${
                            row.estimated_noi_centavos >= 0
                              ? "text-[#0F766E]"
                              : "text-rose-700"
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
          </Card>
        </>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  subtext,
  accent = "text-zinc-900",
}: {
  label: string;
  value: string;
  subtext?: string;
  accent?: string;
}) {
  return (
    <Card className="p-5">
      <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">
        {label}
      </div>
      <div className={`mt-2 text-xl font-bold tabular-nums ${accent}`}>
        {value}
      </div>
      {subtext && (
        <div className="mt-1 text-xs text-zinc-500 tabular-nums">{subtext}</div>
      )}
    </Card>
  );
}
