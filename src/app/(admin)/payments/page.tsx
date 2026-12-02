"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, CreditCard, Download, RotateCcw, X } from "lucide-react";
import { QuickPaymentModal } from "@/components/QuickPaymentModal";
import { PaymentStatusBadge } from "@/components/StatusBadge";
import { downloadCsv } from "@/lib/csv";
import { formatPhp } from "@/lib/money";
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
  const [activeModal, setActiveModal] = useState<{
    booking: Booking;
    mode: "payment" | "refund";
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const [pRes, bRes] = await Promise.all([
      fetch("/api/v1/payments?page_size=100"),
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

  function getNetPaidCentavos(bookingId: string): number {
    return payments
      .filter((p) => p.booking_id === bookingId && p.verification_status === "verified")
      .reduce((sum, p) => {
        if (p.entry_type === "payment") return sum + p.amount_centavos;
        if (p.entry_type === "refund") return sum - p.amount_centavos;
        return sum + p.amount_centavos;
      }, 0);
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

  const outstandingBookings = bookings
    .filter(
      (b) =>
        b.status === "pending" ||
        b.status === "confirmed" ||
        b.status === "checked_in"
    )
    .map((b) => {
      const paid = getNetPaidCentavos(b.id);
      const balance = Math.max(0, b.total_amount_centavos - paid);
      return { booking: b, paid, balance };
    })
    .filter((x) => x.balance > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payments & Refunds</h1>
          <p className="text-sm text-slate-500">
            Collect balances or issue refunds in 1 click, with instant Facebook Messenger receipt copy.
          </p>
        </div>
        <button
          onClick={exportPaymentsCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          <Download className="h-3.5 w-3.5" /> Export CSV
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Who Still Owes Strip */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Who Still Owes? ({outstandingBookings.length})
          </h2>
        </div>

        {outstandingBookings.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
            All active bookings are fully paid!
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {outstandingBookings.map(({ booking, paid, balance }) => (
              <div
                key={booking.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">
                        {booking.guest?.full_name ?? "Guest"}
                      </div>
                      <div className="text-xs text-slate-500">
                        {booking.rentable_unit?.name ?? booking.property?.name} • {booking.check_in_date}
                      </div>
                    </div>
                    <PaymentStatusBadge status={booking.payment_status} />
                  </div>
                  <div className="mt-3 flex items-baseline justify-between text-xs">
                    <span className="text-slate-500">
                      Paid {formatPhp(paid)} of {formatPhp(booking.total_amount_centavos)}
                    </span>
                    <span className="text-sm font-bold text-rose-700">
                      Owes {formatPhp(balance)}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal({ booking, mode: "payment" })}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CreditCard className="h-3.5 w-3.5" /> Collect Balance
                  </button>
                  {paid > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveModal({ booking, mode: "refund" })}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Refund
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Transaction Ledger */}
      <div className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Transaction History ({payments.length})
        </h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Booking</th>
                <th className="px-4 py-3">Guest</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Method / Ref</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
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
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {p.booking?.guest?.full_name ?? "—"}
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

      {activeModal && (
        <QuickPaymentModal
          booking={activeModal.booking}
          paidCentavos={getNetPaidCentavos(activeModal.booking.id)}
          initialMode={activeModal.mode}
          onClose={() => setActiveModal(null)}
          onSaved={load}
        />
      )}
    </div>
  );
}
