"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Download, Plus, X } from "lucide-react";
import { downloadCsv } from "@/lib/csv";
import { formatPhp, pesosToCentavos } from "@/lib/money";
import type { Booking, PaymentTransaction } from "@/lib/types";

interface PaymentRow extends PaymentTransaction {
  booking?: {
    booking_ref: string;
    guest?: { full_name: string } | null;
  } | null;
}

export default function PaymentsPage() {
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    booking_id: "",
    entry_type: "payment",
    amount_php: "",
    payment_method: "bank_transfer",
    reference_number: "",
    notes: "",
  });

  const load = useCallback(async () => {
    setError(null);
    const [pRes, bRes] = await Promise.all([
      fetch("/api/v1/payments?page_size=50"),
      fetch("/api/v1/bookings?page_size=100"),
    ]);
    const [pJson, bJson] = await Promise.all([pRes.json(), bRes.json()]);
    if (!pRes.ok) {
      setError(pJson?.error?.message ?? "Failed to load payments");
      return;
    }
    setPayments(pJson.data ?? []);
    setBookings(bJson.data ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleRecord(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch("/api/v1/payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          booking_id: form.booking_id || null,
          entry_type: form.entry_type,
          amount_centavos: pesosToCentavos(form.amount_php),
          payment_method: form.payment_method,
          reference_number: form.reference_number || null,
          notes: form.notes || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to record transaction");
        return;
      }
      setForm({
        booking_id: "",
        entry_type: "payment",
        amount_php: "",
        payment_method: "bank_transfer",
        reference_number: "",
        notes: "",
      });
      setShowForm(false);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid amount");
    }
  }

  async function verifyPayment(id: string, verification_status: "verified" | "rejected") {
    const res = await fetch(`/api/v1/payments/${id}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ verification_status }),
    });
    if (res.ok) load();
  }

  function exportPaymentsCsv() {
    downloadCsv(
      `villa-pos-payments-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Date", "Booking Ref", "Type", "Method", "Reference", "Amount (PHP)", "Verification"],
      payments.map((p) => [
        p.paid_at.slice(0, 10),
        p.booking?.booking_ref ?? "Adjustment",
        p.entry_type,
        p.payment_method,
        p.reference_number ?? "",
        ((p.entry_type === "refund" ? -p.amount_centavos : p.amount_centavos) / 100).toFixed(2),
        p.verification_status,
      ])
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payments & Refunds</h1>
          <p className="text-sm text-slate-500">
            Immutable ledger tracking deposits, balances, and separate refund entries.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={exportPaymentsCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" /> Record Transaction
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
          onSubmit={handleRecord}
          className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-3"
        >
          <select
            required={form.entry_type !== "adjustment"}
            value={form.booking_id}
            onChange={(e) => setForm({ ...form, booking_id: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Select Booking...</option>
            {bookings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.booking_ref} — {b.guest?.full_name} ({formatPhp(b.total_amount_centavos)})
              </option>
            ))}
          </select>
          <select
            value={form.entry_type}
            onChange={(e) => setForm({ ...form, entry_type: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="payment">Payment</option>
            <option value="refund">Refund (Separate Entry)</option>
            <option value="adjustment">Adjustment</option>
          </select>
          <input
            required
            placeholder="Amount (PHP, e.g. 2500.00)"
            value={form.amount_php}
            onChange={(e) => setForm({ ...form, amount_php: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={form.payment_method}
            onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="bank_transfer">Bank Transfer</option>
            <option value="gcash">GCash</option>
            <option value="maya">Maya</option>
            <option value="cash">Cash</option>
            <option value="card">Card</option>
            <option value="other">Other</option>
          </select>
          <input
            placeholder="Reference Number"
            value={form.reference_number}
            onChange={(e) => setForm({ ...form, reference_number: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Save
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

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Booking</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Method / Ref</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Verification</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payments.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  No payment transactions recorded yet.
                </td>
              </tr>
            ) : (
              payments.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {new Date(p.paid_at).toLocaleDateString("en-PH")}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {p.booking?.booking_ref ?? "Adjustment"}
                  </td>
                  <td className="px-4 py-3 capitalize">{p.entry_type}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <span className="capitalize">{p.payment_method.replace("_", " ")}</span>
                    {p.reference_number ? ` • ${p.reference_number}` : ""}
                  </td>
                  <td
                    className={`px-4 py-3 font-semibold ${
                      p.entry_type === "refund" ? "text-rose-700" : "text-emerald-700"
                    }`}
                  >
                    {p.entry_type === "refund" ? "-" : "+"}
                    {formatPhp(p.amount_centavos)}
                  </td>
                  <td className="px-4 py-3 text-xs capitalize">
                    {p.verification_status.replace("_", " ")}
                  </td>
                  <td className="px-4 py-3">
                    {p.verification_status === "pending_verification" && (
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => verifyPayment(p.id, "verified")}
                          className="rounded bg-emerald-600 p-1 text-white hover:bg-emerald-700"
                          title="Verify"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => verifyPayment(p.id, "rejected")}
                          className="rounded bg-rose-600 p-1 text-white hover:bg-rose-700"
                          title="Reject"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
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
