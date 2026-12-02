"use client";

import { useEffect, useState } from "react";
import { Save, X } from "lucide-react";
import { formatPhp, pesosToCentavos } from "@/lib/money";
import type { Booking, RentableUnit } from "@/lib/types";

interface EditBookingModalProps {
  booking: Booking;
  units: Array<RentableUnit & { propertyName: string }>;
  onClose: () => void;
  onSaved: () => void;
}

export function EditBookingModal({
  booking,
  units,
  onClose,
  onSaved,
}: EditBookingModalProps) {
  const [unitId, setUnitId] = useState(booking.rentable_unit_id);
  const [checkIn, setCheckIn] = useState(booking.check_in_date);
  const [checkOut, setCheckOut] = useState(booking.check_out_date);
  const [guestCount, setGuestCount] = useState(String(booking.guest_count));
  const [discountPhp, setDiscountPhp] = useState(
    String(booking.discount_centavos / 100)
  );
  const [depositPhp, setDepositPhp] = useState(
    String(booking.deposit_required_centavos / 100)
  );
  const [notes, setNotes] = useState(booking.special_requests ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quote, setQuote] = useState<{
    available: boolean;
    totalCentavos: number;
    nights: number;
    tierLabel: string | null;
  } | null>(null);

  useEffect(() => {
    if (!unitId || !checkIn || !checkOut || checkOut <= checkIn) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    fetch(
      `/api/v1/availability/check?unit_id=${unitId}&check_in=${checkIn}&check_out=${checkOut}&guest_count=${guestCount || 10}&exclude_booking_id=${booking.id}`
    )
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!cancelled && ok && json.data) {
          setQuote({
            available: json.data.available,
            totalCentavos: json.data.quote.totalAmountCentavos,
            nights: json.data.quote.nights,
            tierLabel: json.data.quote.appliedTierLabel ?? null,
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [unitId, checkIn, checkOut, guestCount, booking.id]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/bookings/${booking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rentable_unit_id: unitId,
          check_in_date: checkIn,
          check_out_date: checkOut,
          guest_count: Number(guestCount),
          discount_centavos: pesosToCentavos(discountPhp || "0"),
          deposit_required_centavos: pesosToCentavos(depositPhp || "0"),
          special_requests: notes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to update booking");
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save changes");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Edit / Reschedule Booking
            </h2>
            <p className="text-xs text-slate-500">
              {booking.booking_ref} • {booking.guest?.full_name ?? "Guest"}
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

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600">Villa</label>
            <select
              required
              value={unitId}
              onChange={(e) => setUnitId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} (Max {u.max_guests} pax)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Check-in (2:00 PM)
            </label>
            <input
              required
              type="date"
              value={checkIn}
              onChange={(e) => {
                const nextIn = e.target.value;
                setCheckIn(nextIn);
                if (nextIn && (!checkOut || checkOut <= nextIn)) {
                  const d = new Date(`${nextIn}T00:00:00Z`);
                  d.setUTCDate(d.getUTCDate() + 1);
                  setCheckOut(d.toISOString().slice(0, 10));
                }
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Check-out (11:00 AM)
            </label>
            <input
              required
              type="date"
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Guests (Pax)</label>
            <input
              required
              type="number"
              min={1}
              value={guestCount}
              onChange={(e) => setGuestCount(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Discount (PHP)</label>
            <input
              value={discountPhp}
              onChange={(e) => setDiscountPhp(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Required Deposit (PHP)
            </label>
            <input
              value={depositPhp}
              onChange={(e) => setDepositPhp(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Special Requests / Early-Late Note
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {quote && (
          <div
            className={`rounded-lg px-3 py-2 text-xs font-medium ${
              quote.available
                ? "bg-emerald-50 text-emerald-800"
                : "bg-rose-50 text-rose-700"
            }`}
          >
            {quote.available
              ? `Available! ${quote.nights} night(s)${quote.tierLabel ? ` (${quote.tierLabel})` : ""} — New Rate (before discount): ${formatPhp(quote.totalCentavos)}`
              : "Date conflict: another booking or block already holds this villa."}
          </div>
        )}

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
            disabled={saving || quote?.available === false}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
