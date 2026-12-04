"use client";

import { useEffect, useState } from "react";
import { BarChart3, CreditCard, Receipt, TrendingUp, Wallet } from "lucide-react";
import { formatPhp } from "@/lib/money";
import { Card, PageHeader } from "@/components/ui";
import PaymentsPage from "@/app/(admin)/payments/page";
import ExpensesPage from "@/app/(admin)/expenses/page";
import ReportsPage from "@/app/(admin)/reports/page";

type FinanceTab = "payments" | "expenses" | "reports";

interface MonthlySnapshot {
  monthly_net_revenue_centavos: number;
  monthly_expenses_centavos: number;
}

export default function FinancesPage() {
  const [tab, setTab] = useState<FinanceTab>("payments");
  const [snapshot, setSnapshot] = useState<MonthlySnapshot | null>(null);

  useEffect(() => {
    fetch("/api/v1/dashboard/summary")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.data) {
          setSnapshot({
            monthly_net_revenue_centavos: json.data.monthly_net_revenue_centavos ?? 0,
            monthly_expenses_centavos: json.data.monthly_expenses_centavos ?? 0,
          });
        }
      })
      .catch(() => {});
  }, [tab]);

  const netRevenue = snapshot?.monthly_net_revenue_centavos ?? 0;
  const expenses = snapshot?.monthly_expenses_centavos ?? 0;
  const profit = netRevenue - expenses;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finances"
        description="Track guest payments, villa expenses, and monthly profit in one place."
      />

      {/* Top Monthly Profit Summary Bar */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
            <span>This Month Net Revenue</span>
            <Wallet className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
          </div>
          <div className="tabular-nums mt-2 text-2xl font-semibold text-[#0F766E]">
            {formatPhp(netRevenue)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
            <span>This Month Expenses</span>
            <Receipt className="h-4 w-4 text-rose-500" aria-hidden="true" />
          </div>
          <div className="tabular-nums mt-2 text-2xl font-semibold text-zinc-900">
            {formatPhp(expenses)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
            <span>Est. Net Profit (NOI)</span>
            <TrendingUp className="h-4 w-4 text-[#A16207]" aria-hidden="true" />
          </div>
          <div
            className={`tabular-nums mt-2 text-2xl font-semibold ${
              profit >= 0 ? "text-zinc-900" : "text-rose-600"
            }`}
          >
            {formatPhp(profit)}
          </div>
        </Card>
      </div>

      {/* 3 Clean Tabs */}
      <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1 shadow-2xs">
        <button
          type="button"
          onClick={() => setTab("payments")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            tab === "payments"
              ? "bg-zinc-900 text-white"
              : "text-zinc-600 hover:text-zinc-900"
          }`}
        >
          <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
          Payments
        </button>
        <button
          type="button"
          onClick={() => setTab("expenses")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            tab === "expenses"
              ? "bg-zinc-900 text-white"
              : "text-zinc-600 hover:text-zinc-900"
          }`}
        >
          <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
          Expenses
        </button>
        <button
          type="button"
          onClick={() => setTab("reports")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            tab === "reports"
              ? "bg-zinc-900 text-white"
              : "text-zinc-600 hover:text-zinc-900"
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
          Monthly Report
        </button>
      </div>

      {/* Active Tab Content */}
      <div>
        {tab === "payments" && <PaymentsPage />}
        {tab === "expenses" && <ExpensesPage />}
        {tab === "reports" && <ReportsPage />}
      </div>
    </div>
  );
}
