"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import {
  AlertBanner,
  BTN_SECONDARY,
  Card,
  INPUT_CLASS,
  LoadingState,
  PageHeader,
} from "@/components/ui";
import { downloadCsv } from "@/lib/csv";
import { formatPhp, getManilaTodayIso } from "@/lib/money";
import type { TwoVillaAnalyticsReport } from "@/lib/finance-kpis";

interface AnalyticsPayload extends TwoVillaAnalyticsReport {
  properties?: Array<{ id: string; name: string }>;
}

const CATEGORY_LABELS: Record<string, string> = {
  electricity: "Electricity",
  water: "Water",
  caretaker: "Caretaker",
  repairs_maintenance: "Maintenance",
  other: "Other",
  cleaning: "Cleaning",
  laundry: "Laundry",
  utilities: "Utilities",
  internet: "Internet",
  supplies_toiletries: "Supplies",
  staff_payments: "Staff Payments",
  rent_mortgage: "Rent / Mortgage",
  marketing: "Marketing",
};

function getMonthEnd(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ym}-${String(lastDay).padStart(2, "0")}`;
}

function shiftMonthStart(ym: string, deltaMonths: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

export default function AnalyticsPage() {
  const today = getManilaTodayIso();
  const currentYm = today.slice(0, 7);
  const defaultFrom = shiftMonthStart(currentYm, -5);
  const defaultTo = getMonthEnd(currentYm);

  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [propertyId, setPropertyId] = useState<string>("");
  const [report, setReport] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const params = new URLSearchParams({ from, to });
      if (propertyId) params.set("property_id", propertyId);
      const res = await fetch(`/api/v1/reports/revenue?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to load analytics");
        return;
      }
      setReport(json.data);
    } catch {
      setError("Network error while loading analytics.");
    } finally {
      setLoading(false);
    }
  }, [from, to, propertyId]);

  useEffect(() => {
    load();
  }, [load]);

  function applyPreset(preset: "this_month" | "last_3m" | "last_6m" | "this_year") {
    const endOfMonth = getMonthEnd(currentYm);
    if (preset === "this_month") {
      setFrom(`${currentYm}-01`);
      setTo(endOfMonth);
    } else if (preset === "last_3m") {
      setFrom(shiftMonthStart(currentYm, -2));
      setTo(endOfMonth);
    } else if (preset === "last_6m") {
      setFrom(shiftMonthStart(currentYm, -5));
      setTo(endOfMonth);
    } else {
      setFrom(`${currentYm.slice(0, 4)}-01-01`);
      setTo(`${currentYm.slice(0, 4)}-12-31`);
    }
  }

  function exportCsv() {
    if (!report) return;
    const rows: Array<Array<string | number>> = report.by_property.map((row) => [
      row.property_name,
      row.bookings_count,
      row.nights_sold,
      `${row.occupancy_rate_percent.toFixed(1)}%`,
      (row.revenue_centavos / 100).toFixed(2),
      (row.expenses_centavos / 100).toFixed(2),
      (row.net_profit_centavos / 100).toFixed(2),
    ]);
    if (!report.property_id && report.shared_expenses_centavos > 0) {
      rows.push([
        "Shared Business Expenses",
        0,
        0,
        "—",
        "0.00",
        (report.shared_expenses_centavos / 100).toFixed(2),
        (-report.shared_expenses_centavos / 100).toFixed(2),
      ]);
    }
    rows.push([
      report.property_id ? "Filtered Total" : "Combined Business Total",
      report.bookings_count,
      report.nights_sold,
      `${report.occupancy_rate_percent.toFixed(1)}%`,
      (report.total_revenue_centavos / 100).toFixed(2),
      (report.total_expenses_centavos / 100).toFixed(2),
      (report.net_profit_centavos / 100).toFixed(2),
    ]);

    downloadCsv(
      `villa-pos-analytics-${from}-to-${to}.csv`,
      ["Entity", "Bookings", "Nights", "Occupancy", "Revenue (PHP)", "Expenses (PHP)", "Net Profit (PHP)"],
      rows
    );
  }

  const maxTrendValue = Math.max(
    1,
    ...(report?.monthly_trends ?? []).flatMap((m) => [m.revenue_centavos, m.expenses_centavos])
  );
  const totalCategoryExpenses = Math.max(
    1,
    (report?.expenses_by_category ?? []).reduce((s, c) => s + c.amount_centavos, 0)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="Revenue, expenses, net profit, occupancy, and monthly trends across Gold & Green Villas."
        actions={
          <button
            type="button"
            onClick={exportCsv}
            disabled={!report || loading}
            className={BTN_SECONDARY}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export CSV
          </button>
        }
      />

      {/* Filter Bar: Villa + Presets + Date Range */}
      <Card className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Villa Scope
            </div>
            <div className="inline-flex flex-wrap rounded-full border border-zinc-200 bg-zinc-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setPropertyId("")}
                className={`rounded-full px-3.5 py-1.5 font-semibold transition ${
                  propertyId === ""
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                All Villas (Combined)
              </button>
              {(report?.properties ?? []).map((p) => {
                const isGold = p.name.toLowerCase().includes("gold");
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPropertyId(p.id)}
                    className={`rounded-full px-3.5 py-1.5 font-semibold transition ${
                      propertyId === p.id
                        ? isGold
                          ? "bg-[#A16207] text-white"
                          : "bg-[#0F766E] text-white"
                        : "text-zinc-600 hover:text-zinc-900"
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["this_month", "This Month"],
                  ["last_3m", "3M"],
                  ["last_6m", "6M"],
                  ["this_year", "This Year"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => applyPreset(id)}
                  className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  {label}
                </button>
              ))}
            </div>
            <div>
              <label htmlFor="an-from" className="mb-1 block text-[11px] font-medium text-zinc-500">
                From
              </label>
              <input
                id="an-from"
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className={`${INPUT_CLASS} w-auto py-1.5 tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="an-to" className="mb-1 block text-[11px] font-medium text-zinc-500">
                To
              </label>
              <input
                id="an-to"
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className={`${INPUT_CLASS} w-auto py-1.5 tabular-nums`}
              />
            </div>
          </div>
        </div>
      </Card>

      {error && <AlertBanner variant="error" message={error} />}
      {loading && !report && <LoadingState label="Loading analytics..." />}

      {report && (
        <>
          {report.unpaid_bookings_count > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900">
              <span>
                <strong>{report.unpaid_bookings_count} unpaid booking(s)</strong> (
                {formatPhp(report.unpaid_revenue_centavos)}) are excluded until verified as{" "}
                <strong>Paid</strong>.
              </span>
              <Link
                href="/bookings?payment=unpaid"
                className="font-semibold text-amber-900 underline hover:text-amber-700"
              >
                Verify in Bookings →
              </Link>
            </div>
          )}

          {/* Core Financial & Occupancy KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard
              label="Total Revenue"
              value={formatPhp(report.total_revenue_centavos)}
              subtext={`${report.bookings_count} verified paid`}
              accent="text-[#0F766E]"
            />
            <StatCard
              label="Total Expenses"
              value={formatPhp(report.total_expenses_centavos)}
              subtext={
                !report.property_id && report.shared_expenses_centavos > 0
                  ? `Includes ${formatPhp(report.shared_expenses_centavos)} shared`
                  : "Direct villa expenses"
              }
              accent="text-[#A16207]"
            />
            <StatCard
              label="Net Profit"
              value={formatPhp(report.net_profit_centavos)}
              subtext="Revenue − Expenses"
              accent={report.net_profit_centavos >= 0 ? "text-zinc-900" : "text-rose-700"}
            />
            <StatCard
              label="Occupancy Rate"
              value={`${report.occupancy_rate_percent.toFixed(1)}%`}
              subtext={`${report.nights_sold} / ${report.available_unit_nights} nights`}
            />
            <StatCard
              label="Bookings"
              value={String(report.bookings_count)}
              subtext={`${report.nights_sold} total night(s)`}
            />
          </div>

          {/* Villa & Combined Breakdown */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">
                  {report.property_id ? "Villa Performance" : "Gold Villa, Green Villa & Combined Performance"}
                </h2>
                <p className="text-xs text-zinc-500">
                  Shared business expenses are listed separately and included once in Combined Net Profit.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F4F4F2] text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">Property / Scope</th>
                    <th className="px-4 py-2.5 text-right">Bookings</th>
                    <th className="px-4 py-2.5 text-right">Occupancy</th>
                    <th className="px-4 py-2.5 text-right">Revenue</th>
                    <th className="px-4 py-2.5 text-right">Expenses</th>
                    <th className="px-4 py-2.5 text-right">Net Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {report.by_property.map((row) => {
                    const isGold = row.property_name.toLowerCase().includes("gold");
                    return (
                      <tr key={row.property_id} className="hover:bg-zinc-50/80">
                        <td className="px-4 py-3 font-medium text-zinc-900">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className={`h-2.5 w-2.5 rounded-full ${
                                isGold ? "bg-[#A16207]" : "bg-[#0F766E]"
                              }`}
                            />
                            {row.property_name}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-zinc-700">
                          {row.bookings_count}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-zinc-700">
                          {row.occupancy_rate_percent.toFixed(1)}%
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium text-[#0F766E]">
                          {formatPhp(row.revenue_centavos)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-[#A16207]">
                          {formatPhp(row.expenses_centavos)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right tabular-nums font-semibold ${
                            row.net_profit_centavos >= 0 ? "text-zinc-900" : "text-rose-700"
                          }`}
                        >
                          {formatPhp(row.net_profit_centavos)}
                        </td>
                      </tr>
                    );
                  })}

                  {!report.property_id && (
                    <>
                      <tr className="bg-zinc-50/60">
                        <td className="px-4 py-3 font-medium text-zinc-700">
                          <span className="inline-flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-full bg-zinc-400" />
                            Shared Business Expenses
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-zinc-400">—</td>
                        <td className="px-4 py-3 text-right text-xs text-zinc-400">—</td>
                        <td className="px-4 py-3 text-right tabular-nums text-zinc-400">₱0.00</td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium text-[#A16207]">
                          {formatPhp(report.shared_expenses_centavos)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-rose-700">
                          {report.shared_expenses_centavos > 0
                            ? `-${formatPhp(report.shared_expenses_centavos)}`
                            : "₱0.00"}
                        </td>
                      </tr>
                      <tr className="border-t-2 border-zinc-200 bg-zinc-50 font-semibold">
                        <td className="px-4 py-3 text-zinc-900">Combined Business Total</td>
                        <td className="px-4 py-3 text-right tabular-nums text-zinc-900">
                          {report.bookings_count}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-zinc-900">
                          {report.occupancy_rate_percent.toFixed(1)}%
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-[#0F766E]">
                          {formatPhp(report.total_revenue_centavos)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-[#A16207]">
                          {formatPhp(report.total_expenses_centavos)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right tabular-nums ${
                            report.net_profit_centavos >= 0 ? "text-[#0F766E]" : "text-rose-700"
                          }`}
                        >
                          {formatPhp(report.net_profit_centavos)}
                        </td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Monthly Revenue & Expense Trends + Expense Category Breakdown */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900">
                    Monthly Revenue &amp; Expense Trends
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Month-by-month revenue vs. expenses ({from} to {to})
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium text-zinc-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#0F766E]" /> Revenue
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#A16207]" /> Expenses
                  </span>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                {report.monthly_trends.map((m) => {
                  const revW = Math.round((m.revenue_centavos / maxTrendValue) * 100);
                  const expW = Math.round((m.expenses_centavos / maxTrendValue) * 100);
                  return (
                    <div key={m.month} className="space-y-1.5">
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="font-semibold text-zinc-800">
                          {formatMonthLabel(m.month)}{" "}
                          <span className="font-normal text-zinc-400">
                            ({m.bookings_count} booking{m.bookings_count === 1 ? "" : "s"})
                          </span>
                        </span>
                        <span
                          className={`tabular-nums font-semibold ${
                            m.net_profit_centavos >= 0 ? "text-[#0F766E]" : "text-rose-700"
                          }`}
                        >
                          Net: {formatPhp(m.net_profit_centavos)}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <TrendBar
                          label="Rev"
                          value={formatPhp(m.revenue_centavos)}
                          percent={revW}
                          barClass="bg-[#0F766E]"
                        />
                        <TrendBar
                          label="Exp"
                          value={formatPhp(m.expenses_centavos)}
                          percent={expW}
                          barClass="bg-[#A16207]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="p-6 lg:col-span-5">
              <h2 className="text-sm font-semibold text-zinc-900">Expenses by Category</h2>
              <p className="text-xs text-zinc-500">
                Total {formatPhp(report.total_expenses_centavos)} in selected period
              </p>

              {report.expenses_by_category.length === 0 ? (
                <div className="py-12 text-center text-sm text-zinc-400">
                  No expenses recorded in this date range.
                </div>
              ) : (
                <div className="mt-5 space-y-3.5">
                  {report.expenses_by_category.map((c) => {
                    const pct = Math.round((c.amount_centavos / totalCategoryExpenses) * 100);
                    return (
                      <div key={c.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-zinc-700">
                            {CATEGORY_LABELS[c.category] ?? c.category.replace(/_/g, " ")}
                          </span>
                          <span className="tabular-nums font-semibold text-zinc-900">
                            {formatPhp(c.amount_centavos)}{" "}
                            <span className="font-normal text-zinc-400">({pct}%)</span>
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                          <div
                            style={{ width: `${Math.max(4, pct)}%` }}
                            className="h-full rounded-full bg-[#A16207]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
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
    <Card className="p-4">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
        {label}
      </div>
      <div className={`mt-1.5 text-xl font-bold tabular-nums ${accent}`}>{value}</div>
      {subtext && <div className="mt-1 text-xs text-zinc-500 tabular-nums">{subtext}</div>}
    </Card>
  );
}

function TrendBar({
  label,
  value,
  percent,
  barClass,
}: {
  label: string;
  value: string;
  percent: number;
  barClass: string;
}) {
  return (
    <div className="grid grid-cols-12 items-center gap-2 text-xs">
      <span className="col-span-2 text-[11px] font-medium text-zinc-500">{label}</span>
      <div className="col-span-7 h-2 overflow-hidden rounded-full bg-zinc-100">
        <div
          style={{ width: `${percent > 0 ? Math.max(3, percent) : 0}%` }}
          className={`h-full rounded-full transition-all ${barClass}`}
        />
      </div>
      <span className="col-span-3 text-right tabular-nums text-[11px] font-medium text-zinc-700">
        {value}
      </span>
    </div>
  );
}
