"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Plus, Trash2 } from "lucide-react";
import { downloadCsv } from "@/lib/csv";
import { formatPhp, pesosToCentavos } from "@/lib/money";
import type { Expense, ExpenseCategory, Property } from "@/lib/types";

const CATEGORIES: Array<{ value: ExpenseCategory; label: string }> = [
  { value: "cleaning", label: "Cleaning" },
  { value: "laundry", label: "Laundry" },
  { value: "utilities", label: "Utilities" },
  { value: "internet", label: "Internet" },
  { value: "repairs_maintenance", label: "Repairs & Maintenance" },
  { value: "supplies_toiletries", label: "Supplies & Toiletries" },
  { value: "staff_payments", label: "Staff Payments" },
  { value: "rent_mortgage", label: "Rent / Mortgage" },
  { value: "marketing", label: "Marketing" },
  { value: "other", label: "Other" },
];

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    property_id: "",
    category: "utilities" as ExpenseCategory,
    description: "",
    amount_php: "",
    expense_date: new Date().toISOString().slice(0, 10),
    vendor: "",
    notes: "",
  });

  const load = useCallback(async () => {
    setError(null);
    const qs = categoryFilter ? `?category=${categoryFilter}` : "";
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
    setProperties(pJson.data ?? []);
  }, [categoryFilter]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch("/api/v1/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          property_id: form.property_id,
          category: form.category,
          description: form.description,
          amount_centavos: pesosToCentavos(form.amount_php),
          expense_date: form.expense_date,
          vendor: form.vendor || null,
          notes: form.notes || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to add expense");
        return;
      }
      setForm({
        property_id: "",
        category: "utilities",
        description: "",
        amount_php: "",
        expense_date: new Date().toISOString().slice(0, 10),
        vendor: "",
        notes: "",
      });
      setShowForm(false);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid amount");
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/v1/expenses/${id}`, { method: "DELETE" });
    if (res.ok) load();
  }

  function exportCsv() {
    downloadCsv(
      `villa-pos-expenses-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Date", "Property", "Category", "Description", "Vendor", "Amount (PHP)", "Notes"],
      expenses.map((e) => [
        e.expense_date,
        e.property?.name ?? "",
        e.category,
        e.description,
        e.vendor ?? "",
        (e.amount_centavos / 100).toFixed(2),
        e.notes ?? "",
      ])
    );
  }

  const totalCentavos = expenses.reduce((s, e) => s + e.amount_centavos, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Expenses</h1>
          <p className="text-sm text-slate-500">
            Track operating costs by property and category. Filtered total:{" "}
            <span className="font-semibold text-rose-700">{formatPhp(totalCentavos)}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" /> Add Expense
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-3"
        >
          <select
            required
            value={form.property_id}
            onChange={(e) => setForm({ ...form, property_id: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Select Property...</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            required
            type="date"
            value={form.expense_date}
            onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Description (e.g. Electric bill)"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
          />
          <input
            required
            placeholder="Amount (PHP)"
            value={form.amount_php}
            onChange={(e) => setForm({ ...form, amount_php: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Vendor / Payee (optional)"
            value={form.vendor}
            onChange={(e) => setForm({ ...form, vendor: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Notes (optional)"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Save Expense
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Property</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3">Vendor</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {expenses.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  No expenses recorded yet.
                </td>
              </tr>
            ) : (
              expenses.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-xs text-slate-500">{e.expense_date}</td>
                  <td className="px-4 py-3 font-medium">{e.property?.name ?? "—"}</td>
                  <td className="px-4 py-3 text-xs capitalize">
                    {e.category.replace("_", " ")}
                  </td>
                  <td className="px-4 py-3">{e.description}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{e.vendor ?? "—"}</td>
                  <td className="px-4 py-3 font-semibold text-rose-700">
                    {formatPhp(e.amount_centavos)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => handleDelete(e.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete expense"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
