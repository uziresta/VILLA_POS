"use client";

import { useState } from "react";
import { Check, Copy, CreditCard, RotateCcw, X } from "lucide-react";
import { formatPhp, pesosToCentavos } from "@/lib/money";
import type { Booking } from "@/lib/types";

interface QuickPaymentModalProps {
  booking: Booking;
  paidCentavos: number;
  initialMode?: "payment" | "refund";
  onClose: () => void;
  onSaved: () => void;
}

const METHODS = [
  { id: "gcash", label: "GCash" },
  { id: "bank_transfer", label: "Bank Transfer" },
  { id: "cash", label: "Cash" },
  { id: "maya", label: "Maya" },
];

export function QuickPaymentModal({
  booking,
  paidCentavos,
  initialMode = "payment",
  onClose,
  onSaved,
}: QuickPaymentModalProps) {
  const remainingCentavos = Math.max(0, booking.total_amount_centavos - paidCentavos);
  const [mode, setMode] = useState<"payment" | "refund">(initialMode);
  const [amountPhp, setAmountPhp] = useState<string>(() => {
    if (initialMode === "refund") return paidCentavos > 0 ? String(paidCentavos / 100) : "";
    if (paidCentavos === 0 && booking.deposit_required_centavos > 0) {
      return String(booking.deposit_required_centavos / 100);
    }
    return remainingCentavos > 0 ? String(remainingCentavos / 100) : "";
  });
  const [method, setMethod] = useState("gcash");
  const [refNumber, setRefNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fbMessage, setFbMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const villaName = booking.rentable_unit?.name ?? booking.property?.name ?? "Villa";
  const guestName = booking.guest?.full_name ?? "Guest";

  function switchMode(next: "payment" | "refund") {
    setMode(next);
    setError(null);
    if (next === "refund") {
      setAmountPhp(paidCentavos > 0 ? String(paidCentavos / 100) : "");
    } else {
      setAmountPhp(remainingCentavos > 0 ? String(remainingCentavos / 100) : "");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const centavos = pesosToCentavos(amountPhp);
      if (centavos <= 0) throw new Error("Amount must be greater than ₱0.");

      const res = await fetch("/api/v1/payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          booking_id: booking.id,
          entry_type: mode,
          amount_centavos: centavos,
          payment_method: method,
          reference_number: refNumber.trim() || null,
          notes: notes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to record transaction");

      const methodLabel = METHODS.find((m) => m.id === method)?.label ?? method;
      const newPaid = mode === "payment" ? paidCentavos + centavos : Math.max(0, paidCentavos - centavos);
      const newRemaining = Math.max(0, booking.total_amount_centavos - newPaid);

      if (mode === "payment") {
        setFbMessage(
          `Hi ${guestName}! We received your ${formatPhp(centavos)} ${methodLabel} payment${refNumber.trim() ? ` (Ref: ${refNumber.trim()})` : ""} for ${villaName} (${booking.booking_ref}, ${booking.check_in_date}–${booking.check_out_date}).\n${
            newRemaining === 0
              ? "Your booking is now FULLY PAID! See you at 2:00 PM check-in!"
              : `Remaining balance: ${formatPhp(newRemaining)}. Thank you!`
          }`
        );
      } else {
        setFbMessage(
          `Hi ${guestName}, we have processed your ${formatPhp(centavos)} ${methodLabel} refund${refNumber.trim() ? ` (Ref: ${refNumber.trim()})` : ""} for ${villaName} (${booking.booking_ref}). Thank you!`
        );
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid input");
    } finally {
      setSaving(false);
    }
  }

  async function copyFbMessage() {
    if (!fbMessage) return;
    await navigator.clipboard.writeText(fbMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {fbMessage ? "Transaction Saved!" : mode === "payment" ? "Quick Payment" : "Issue Refund"}
            </h2>
            <p className="text-xs text-slate-500">
              {booking.booking_ref} • {guestName} • {villaName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary strip */}
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
          <div>
            <div className="text-slate-400">Total</div>
            <div className="font-bold text-slate-900">{formatPhp(booking.total_amount_centavos)}</div>
          </div>
          <div>
            <div className="text-slate-400">Paid</div>
            <div className="font-bold text-emerald-700">{formatPhp(paidCentavos)}</div>
          </div>
          <div>
            <div className="text-slate-400">Balance</div>
            <div className="font-bold text-rose-700">{formatPhp(remainingCentavos)}</div>
          </div>
        </div>

        {fbMessage ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900 whitespace-pre-wrap">
              {fbMessage}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={copyFbMessage}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied for Facebook!" : "Copy Receipt for FB Messenger"}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Mode toggle */}
            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => switchMode("payment")}
                className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 ${
                  mode === "payment" ? "bg-white text-emerald-700 shadow-xs" : "text-slate-500"
                }`}
              >
                <CreditCard className="h-3.5 w-3.5" /> Record Payment
              </button>
              <button
                type="button"
                onClick={() => switchMode("refund")}
                className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 ${
                  mode === "refund" ? "bg-white text-rose-700 shadow-xs" : "text-slate-500"
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" /> Issue Refund
              </button>
            </div>

            {/* 1-Click Amount Presets */}
            <div className="flex flex-wrap gap-1.5">
              {mode === "payment" ? (
                <>
                  {booking.deposit_required_centavos > 0 && (
                    <button
                      type="button"
                      onClick={() => setAmountPhp(String(booking.deposit_required_centavos / 100))}
                      className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      Deposit ({formatPhp(booking.deposit_required_centavos)})
                    </button>
                  )}
                  {remainingCentavos > 0 && (
                    <button
                      type="button"
                      onClick={() => setAmountPhp(String(remainingCentavos / 100))}
                      className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      Full Balance ({formatPhp(remainingCentavos)})
                    </button>
                  )}
                </>
              ) : (
                paidCentavos > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setAmountPhp(String(paidCentavos / 100))}
                      className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      Full Refund ({formatPhp(paidCentavos)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAmountPhp(String(Math.round(paidCentavos / 2) / 100))}
                      className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      50% ({formatPhp(Math.round(paidCentavos / 2))})
                    </button>
                  </>
                )
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Amount (PHP)
              </label>
              <input
                required
                placeholder="e.g. 5000"
                value={amountPhp}
                onChange={(e) => setAmountPhp(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
              />
            </div>

            {/* Method Pills */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600">
                Payment Method
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {METHODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMethod(m.id)}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                      method === m.id
                        ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <input
              placeholder="GCash / Bank Ref # (optional)"
              value={refNumber}
              onChange={(e) => setRefNumber(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="Note (optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                  mode === "payment"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {saving
                  ? "Saving..."
                  : mode === "payment"
                    ? "Save Payment"
                    : "Save Refund"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
