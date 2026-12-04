"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, RotateCcw, Save, Trash2, X } from "lucide-react";
import { addIsoDays, formatPhp, pesosToCentavos } from "@/lib/money";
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
  const [guestName, setGuestName] = useState(booking.guest?.full_name ?? "");
  const [checkIn, setCheckIn] = useState(booking.check_in_date);
  const [checkOut, setCheckOut] = useState(booking.check_out_date);
  const [pricePhp, setPricePhp] = useState(String(booking.total_amount_centavos / 100));
  const [notes, setNotes] = useState(booking.special_requests ?? "");
  const [isPaid, setIsPaid] = useState(booking.payment_status === "fully_paid");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    if (!unitId || !checkIn || !checkOut || checkOut <= checkIn) {
      setAvailable(null);
      return;
    }
    let cancelled = false;
    fetch(
      `/api/v1/availability/check?unit_id=${unitId}&check_in=${checkIn}&check_out=${checkOut}&exclude_booking_id=${booking.id}`
    )
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!cancelled && ok && json.data) {
          setAvailable(Boolean(json.data.available));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [unitId, checkIn, checkOut, booking.id]);

  function handleCheckInChange(nextIn: string) {
    setCheckIn(nextIn);
    if (nextIn && (!checkOut || checkOut <= nextIn)) {
      setCheckOut(addIsoDays(nextIn, 1));
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!guestName.trim()) {
      setError("Guest name is required.");
      return;
    }
    if (checkOut <= checkIn) {
      setError("Check-out date must be after check-in date.");
      return;
    }
    setSaving(true);
    try {
      const priceCentavos = pesosToCentavos(pricePhp || "0");
      if (priceCentavos < 0) throw new Error("Booking price cannot be negative.");

      const res = await fetch(`/api/v1/bookings/${booking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rentable_unit_id: unitId,
          guest_name: guestName.trim(),
          check_in_date: checkIn,
          check_out_date: checkOut,
          total_amount_centavos: priceCentavos,
          payment_status: isPaid ? "fully_paid" : "unpaid",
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

  async function handleDelete() {
    setError(null);
    setDeleting(true);
    try {
      const res = await fetch(`/api/v1/bookings/${booking.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to delete booking");
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete booking");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/60 p-4 backdrop-blur-xs"
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">Booking Details</h2>
            <p className="font-mono text-xs text-zinc-500">
              {booking.booking_ref} · {formatPhp(booking.total_amount_centavos)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Villa</label>
            <select
              required
              value={unitId}
              onChange={(e) => setUnitId(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.propertyName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Guest Name</label>
            <input
              required
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="e.g. Juan Dela Cruz"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Check-in</label>
            <input
              required
              type="date"
              value={checkIn}
              onChange={(e) => handleCheckInChange(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Check-out</label>
            <input
              required
              type="date"
              min={checkIn ? addIsoDays(checkIn, 1) : undefined}
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Booking Price (PHP)
            </label>
            <input
              required
              inputMode="decimal"
              value={pricePhp}
              onChange={(e) => setPricePhp(e.target.value)}
              placeholder="e.g. 15000"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold tabular-nums"
            />
          </div>

          <div className="sm:col-span-2 flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
            <div>
              <div className="text-xs font-semibold text-zinc-800">
                Payment Verification: {isPaid ? "Paid" : "Unpaid"}
              </div>
              <div className="text-[11px] text-zinc-500">
                {isPaid
                  ? "Included in Analytics revenue & net profit"
                  : "Excluded from Analytics until marked Paid"}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsPaid((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                isPaid
                  ? "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                  : "bg-[#0F766E] text-white hover:bg-[#115E59]"
              }`}
            >
              {isPaid ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Undo Paid
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Mark Paid
                </>
              )}
            </button>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Notes (optional)
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional booking notes"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {available === false && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            Those dates overlap another booking or block on this villa.
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Confirm Delete"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-600 hover:bg-zinc-50"
              >
                Keep
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || available === false}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
