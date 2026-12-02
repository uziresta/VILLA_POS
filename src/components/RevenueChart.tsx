"use client";

import { formatPhp } from "@/lib/money";

interface PropertyMetric {
  property_id: string;
  property_name: string;
  gross_collected_centavos: number;
  refunds_centavos: number;
  net_revenue_centavos: number;
  expenses_centavos: number;
  estimated_noi_centavos: number;
}

interface CategoryExpense {
  category: string;
  amount_centavos: number;
}

export function RevenueCharts({
  grossCentavos,
  refundsCentavos,
  netRevenueCentavos,
  expensesCentavos,
  noiCentavos,
  byProperty,
  expensesByCategory,
}: {
  grossCentavos: number;
  refundsCentavos: number;
  netRevenueCentavos: number;
  expensesCentavos: number;
  noiCentavos: number;
  byProperty: PropertyMetric[];
  expensesByCategory: CategoryExpense[];
}) {
  const maxPropValue = Math.max(
    1,
    ...byProperty.flatMap((p) => [
      p.net_revenue_centavos,
      p.expenses_centavos,
      Math.max(0, p.estimated_noi_centavos),
    ])
  );

  const totalCategoryExpenses = Math.max(
    1,
    expensesByCategory.reduce((s, c) => s + c.amount_centavos, 0)
  );

  const totalFlow = Math.max(1, grossCentavos);
  const refundPct = Math.min(100, Math.round((refundsCentavos / totalFlow) * 100));
  const expensePct = Math.min(100 - refundPct, Math.round((expensesCentavos / totalFlow) * 100));
  const noiPct = Math.max(0, 100 - refundPct - expensePct);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Property Revenue vs Expenses vs NOI Bar Chart */}
      <div className="rounded-2xl border border-stone-200/90 bg-white p-6 shadow-2xs lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1C1917]">
              Villa Performance Graph
            </h2>
            <p className="text-xs text-stone-500">
              Net Revenue vs. Operating Expenses vs. Estimated NOI (PHP)
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-medium text-stone-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0F766E]" /> Net Rev
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#A16207]" /> Expenses
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#1C1917]" /> Est. NOI
            </span>
          </div>
        </div>

        {byProperty.length === 0 ? (
          <div className="py-12 text-center text-sm text-stone-400">
            No property financial data in this date range.
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {byProperty.map((p) => {
              const revW = Math.round((p.net_revenue_centavos / maxPropValue) * 100);
              const expW = Math.round((p.expenses_centavos / maxPropValue) * 100);
              const noiW = Math.round(
                (Math.max(0, p.estimated_noi_centavos) / maxPropValue) * 100
              );

              return (
                <div key={p.property_id} className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-bold text-[#1C1917]">
                      {p.property_name}
                    </span>
                    <span className="tabular-nums text-xs font-semibold text-[#0F766E]">
                      NOI: {formatPhp(p.estimated_noi_centavos)}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <BarRow
                      label="Net Rev"
                      value={formatPhp(p.net_revenue_centavos)}
                      percent={revW}
                      barClass="bg-[#0F766E]"
                    />
                    <BarRow
                      label="Expenses"
                      value={formatPhp(p.expenses_centavos)}
                      percent={expW}
                      barClass="bg-[#A16207]"
                    />
                    <BarRow
                      label="Est. NOI"
                      value={formatPhp(p.estimated_noi_centavos)}
                      percent={noiW}
                      barClass={p.estimated_noi_centavos >= 0 ? "bg-[#1C1917]" : "bg-rose-600"}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Cash Flow Proportion Bar */}
        {grossCentavos > 0 && (
          <div className="mt-7 border-t border-stone-100 pt-5">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-stone-600">
                Revenue Allocation ({formatPhp(grossCentavos)} Gross)
              </span>
              <span className="tabular-nums font-bold text-[#1C1917]">
                {noiPct}% Net Margin
              </span>
            </div>
            <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-stone-100">
              {noiPct > 0 && (
                <div
                  style={{ width: `${noiPct}%` }}
                  className="bg-[#0F766E] transition-all"
                  title={`Estimated NOI: ${formatPhp(noiCentavos)}`}
                />
              )}
              {expensePct > 0 && (
                <div
                  style={{ width: `${expensePct}%` }}
                  className="bg-[#A16207] transition-all"
                  title={`Expenses: ${formatPhp(expensesCentavos)}`}
                />
              )}
              {refundPct > 0 && (
                <div
                  style={{ width: `${refundPct}%` }}
                  className="bg-rose-500 transition-all"
                  title={`Refunds: ${formatPhp(refundsCentavos)}`}
                />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Expense Breakdown by Category */}
      <div className="rounded-2xl border border-stone-200/90 bg-white p-6 shadow-2xs lg:col-span-5">
        <h2 className="font-display text-lg font-bold text-[#1C1917]">
          Expenses by Category
        </h2>
        <p className="text-xs text-stone-500">
          Where operating costs went ({formatPhp(expensesCentavos)} total)
        </p>

        {expensesByCategory.length === 0 ? (
          <div className="py-12 text-center text-sm text-stone-400">
            No operating expenses recorded in this period.
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {[...expensesByCategory]
              .sort((a, b) => b.amount_centavos - a.amount_centavos)
              .map((c) => {
                const pct = Math.round((c.amount_centavos / totalCategoryExpenses) * 100);
                return (
                  <div key={c.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold capitalize text-stone-700">
                        {c.category.replace(/_/g, " ")}
                      </span>
                      <span className="tabular-nums font-bold text-[#1C1917]">
                        {formatPhp(c.amount_centavos)}{" "}
                        <span className="font-normal text-stone-400">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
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

        <div className="mt-6 rounded-xl bg-[#FAFAF9] p-4 text-xs text-stone-600">
          <div className="flex items-center justify-between">
            <span>Net Revenue</span>
            <span className="tabular-nums font-semibold text-[#1C1917]">
              {formatPhp(netRevenueCentavos)}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span>Less: Expenses</span>
            <span className="tabular-nums font-semibold text-[#A16207]">
              -{formatPhp(expensesCentavos)}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-stone-200 pt-2 text-sm font-bold text-[#1C1917]">
            <span>Estimated NOI</span>
            <span
              className={`tabular-nums ${
                noiCentavos >= 0 ? "text-[#0F766E]" : "text-rose-700"
              }`}
            >
              {formatPhp(noiCentavos)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function BarRow({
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
      <span className="col-span-2 text-[11px] font-medium text-stone-500">{label}</span>
      <div className="col-span-7 h-2.5 overflow-hidden rounded-full bg-stone-100">
        <div
          style={{ width: `${percent > 0 ? Math.max(3, percent) : 0}%` }}
          className={`h-full rounded-full transition-all duration-300 ${barClass}`}
        />
      </div>
      <span className="col-span-3 text-right tabular-nums text-[11px] font-semibold text-stone-700">
        {value}
      </span>
    </div>
  );
}
