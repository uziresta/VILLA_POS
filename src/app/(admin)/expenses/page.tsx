"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Plus, Trash2 } from "lucide-react";
import { downloadCsv } from "@/lib/csv";
import { formatPhp, getManilaTodayIso, pesosToCentavos } from "@/lib/money";
import {
  AlertBanner,
  BTN_PRIMARY,
  BTN_SECONDARY,
  Card,
  EmptyState,
  INPUT_CLASS,
  PageHeader,
} from "@/components/ui";
import type { Expense, ExpenseCategory, Property } from "@/lib/types";

const PRIMARY_CATEGORIES: Array<{ value: ExpenseCategory; label: string }> = [
  { value: "electricity", label: "Electricity" },
  { value: "water", label: "Water" },
  { value: "caretaker", label: "Caretaker" },
  { value: "repairs_maintenance", label: "Maintenance" },
  { value: "other", label: "Other" },
];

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

export default function ExpensesPage() {
  const today = getManilaTodayIso();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [scopeFilter, setScopeFilter] = useState<string>("all"); // "all" | "shared" | propertyId
  const [categoryFilter, setCategoryFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({
    property_id: "shared",
    category: "electricity" as ExpenseCategory,
    amount_php: "",
    expense_date: today,
    description: "",
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") setShowForm(true);
  }, []);

  const load = useCallback(async () => {
    setError(null);
    const params = new URLSearchParams();
    if (scopeFilter !== "all") params.set("property_id", scopeFilter);
    if (categoryFilter) params.set("category", categoryFilter);
    const qs = params.toString() ? `?${params.toString()}` : "";

    const [eRes, pRes] = await Promise.all([
      fetch(`/api/v1/expenses${qs}`),
      fetch("/api/v1/properties?include_units=false"),
    ]);
    const [eJson, pJson] = await Promise.all([eRes.json(), pRes.json()]);
    if (!eRes.ok) {
      setError(eJson?.error?.message ?? "Failed to load expenses");
      return;
    }
    setExpenses(eJson.data ?? []);
    setProperties((pJson.data ?? []).filter((p: Property) => p.is_active));
  }, [scopeFilter, categoryFilter]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    let amountCentavos = 0;
    try {
      amountCentavos = pesosToCentavos(form.amount_php);
      if (amountCentavos <= 0) throw new Error("Amount must be greater than ₱0.");
    } catch {
      setError("Please enter a valid expense amount in PHP (e.g. 3500).");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/v1/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          property_id: form.property_id === "shared" ? null : form.property_id,
          category: form.category,
          amount_centavos: amountCentavos,
          expense_date: form.expense_date,
          description: form.description.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to add expense");
        return;
      }
      setNotice("Expense saved. Analytics updated.");
      setForm({
        property_id: form.property_id,
        category: "electricity",
        amount_php: "",
        expense_date: today,
        description: "",
      });
      setShowForm(false);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this expense record?")) return;
    setError(null);
    const res = await fetch(`/api/v1/expenses/${id}`, { method: "DELETE" });
    if (res.ok) load();
  }

  function exportCsv() {
    downloadCsv(
      `villa-pos-expenses-${today}.csv`,
      ["Date", "Assigned To", "Category", "Description", "Amount (PHP)"],
      expenses.map((e) => [
        e.expense_date,
        e.property?.name ?? "Shared Business",
        CATEGORY_LABELS[e.category] ?? e.category,
        e.description,
        (e.amount_centavos / 100).toFixed(2),
      ])
    );
  }

  const totalCentavos = expenses.reduce((s, e) => s + e.amount_centavos, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expenses"
        description={`${expenses.length} record(s) · Filtered total: ${formatPhp(totalCentavos)}`}
        actions={
          <>
            <button type="button" onClick={exportCsv} className={BTN_SECONDARY}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className={BTN_PRIMARY}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {showForm ? "Close Form" : "Add Expense"}
            </button>
          </>
        }
      />

      {error && <AlertBanner variant="error" message={error} />}
      {notice && <AlertBanner variant="success" message={notice} />}

      {/* 1-Step Expense Form */}
      {showForm && (
        <Card className="p-5">
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">Assign To</label>
                <select
                  value={form.property_id}
                  onChange={(e) => setForm({ ...form, property_id: e.target.value })}
                  className={INPUT_CLASS}
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                  <option value="shared">Shared Business</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">Category</label>
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value as ExpenseCategory })
                  }
                  className={INPUT_CLASS}
                >
                  {PRIMARY_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">Date</label>
                <input
                  required
                  type="date"
                  value={form.expense_date}
                  onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">
                  Amount (PHP)
                </label>
                <input
                  required
                  inputMode="decimal"
                  placeholder="e.g. 4500"
                  value={form.amount_php}
                  onChange={(e) => setForm({ ...form, amount_php: e.target.value })}
                  className={`${INPUT_CLASS} font-semibold tabular-nums`}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">
                  Notes (optional)
                </label>
                <input
                  placeholder="e.g. Meralco Dec bill"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setShowForm(false)} className={BTN_SECONDARY}>
                Cancel
              </button>
              <button type="submit" disabled={saving} className={BTN_PRIMARY}>
                {saving ? "Saving..." : "Save Expense"}
              </button>
            </div>
          </form>
        </Card>
      )}

      {/* Filters: Villa / Shared + Category */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-full border border-zinc-200 bg-white p-0.5 text-xs shadow-2xs">
          <button
            type="button"
            onClick={() => setScopeFilter("all")}
            className={`rounded-full px-3.5 py-1.5 font-semibold transition ${
              scopeFilter === "all"
                ? "bg-zinc-900 text-white"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            All
          </button>
          {properties.map((p) => {
            const isGold = p.name.toLowerCase().includes("gold");
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setScopeFilter(p.id)}
                className={`rounded-full px-3.5 py-1.5 font-semibold transition ${
                  scopeFilter === p.id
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
          <button
            type="button"
            onClick={() => setScopeFilter("shared")}
            className={`rounded-full px-3.5 py-1.5 font-semibold transition ${
              scopeFilter === "shared"
                ? "bg-zinc-700 text-white"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            Shared Business
          </button>
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700"
        >
          <option value="">All Categories</option>
          {PRIMARY_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {/* Expenses Table */}
      <Card className="overflow-hidden">
        {expenses.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No expenses recorded"
              description="Add electricity, water, caretaker, maintenance, or other expenses for Gold Villa, Green Villa, or Shared Business."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200/80 bg-[#F4F4F2] text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Assigned To</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Description</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {expenses.map((e) => {
                  const isShared = !e.property_id;
                  const propName = e.property?.name ?? "Shared Business";
                  const isGold = !isShared && propName.toLowerCase().includes("gold");
                  return (
                    <tr key={e.id} className="transition hover:bg-zinc-50/80">
                      <td className="tabular-nums px-4 py-3 text-xs text-zinc-500">
                        {e.expense_date}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              isShared
                                ? "bg-zinc-400"
                                : isGold
                                  ? "bg-[#A16207]"
                                  : "bg-[#0F766E]"
                            }`}
                            aria-hidden="true"
                          />
                          {propName}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-zinc-700">
                        {CATEGORY_LABELS[e.category] ?? e.category.replace(/_/g, " ")}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-600">{e.description}</td>
                      <td className="tabular-nums px-4 py-3 text-right font-semibold text-rose-700">
                        {formatPhp(e.amount_centavos)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(e.id)}
                          aria-label="Delete expense"
                          className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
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
