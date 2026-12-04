"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";
import { EditBookingModal } from "@/components/EditBookingModal";
import {
  AlertBanner,
  BTN_PRIMARY,
  BTN_SECONDARY,
  Card,
  EmptyState,
  INPUT_CLASS,
  PageHeader,
} from "@/components/ui";
import { downloadCsv } from "@/lib/csv";
import { addIsoDays, formatPhp, getManilaTodayIso, pesosToCentavos } from "@/lib/money";
import type { Booking, Property } from "@/lib/types";

export default function BookingsPage() {
  const today = getManilaTodayIso();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [villaFilter, setVillaFilter] = useState<string>("all");
  const [showForm, setShowForm] = useState(false);
  const [editBooking, setEditBooking] = useState<Booking | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);

  const [form, setForm] = useState({
    rentable_unit_id: "",
    guest_name: "",
    check_in_date: today,
    check_out_date: addIsoDays(today, 1),
    price_php: "",
    notes: "",
  });

  const allUnits = useMemo(
    () =>
      properties
        .filter((p) => p.is_active)
        .flatMap((p) =>
          (p.rentable_units ?? [])
            .filter((u) => u.is_active)
            .map((u) => ({
              ...u,
              propertyName: p.name,
              isGold: p.name.toLowerCase().includes("gold") || u.name.toLowerCase().includes("gold"),
            }))
        ),
    [properties]
  );

  // Pre-fill from Calendar "Book" link or Header "+ New Booking"
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") {
      setShowForm(true);
      const unitId = params.get("unit_id") ?? "";
      const checkIn = params.get("check_in") ?? "";
      if (unitId || checkIn) {
        setForm((prev) => ({
          ...prev,
          ...(unitId ? { rentable_unit_id: unitId } : {}),
          ...(checkIn && /^\d{4}-\d{2}-\d{2}$/.test(checkIn)
            ? { check_in_date: checkIn, check_out_date: addIsoDays(checkIn, 1) }
            : {}),
        }));
      }
    }
  }, []);

  // Default villa selection once units load
  useEffect(() => {
    if (!form.rentable_unit_id && allUnits.length > 0) {
      setForm((prev) => ({ ...prev, rentable_unit_id: allUnits[0].id }));
    }
  }, [allUnits, form.rentable_unit_id]);

  const load = useCallback(async () => {
    setError(null);
    const qs = villaFilter !== "all" ? `?unit_id=${villaFilter}` : "";
    const [bRes, pRes] = await Promise.all([
      fetch(`/api/v1/bookings${qs}`),
      fetch("/api/v1/properties?include_units=true"),
    ]);
    const [bJson, pJson] = await Promise.all([bRes.json(), pRes.json()]);
    if (!bRes.ok) {
      setError(bJson?.error?.message ?? "Failed to load bookings");
      return;
    }
    setBookings(bJson.data ?? []);
    setProperties(pJson.data ?? []);
  }, [villaFilter]);

  useEffect(() => {
    load();
  }, [load]);

  // Live overlap check while filling the form
  useEffect(() => {
    if (
      !showForm ||
      !form.rentable_unit_id ||
      !form.check_in_date ||
      !form.check_out_date ||
      form.check_out_date <= form.check_in_date
    ) {
      setConflictWarning(null);
      return;
    }
    let cancelled = false;
    fetch(
      `/api/v1/availability/check?unit_id=${form.rentable_unit_id}&check_in=${form.check_in_date}&check_out=${form.check_out_date}`
    )
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!cancelled && ok && json.data) {
          setConflictWarning(
            json.data.available
              ? null
              : "Those dates overlap an existing booking or block on this villa."
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showForm, form.rentable_unit_id, form.check_in_date, form.check_out_date]);

  function handleCheckInChange(nextIn: string) {
    setForm((prev) => ({
      ...prev,
      check_in_date: nextIn,
      check_out_date:
        nextIn && (!prev.check_out_date || prev.check_out_date <= nextIn)
          ? addIsoDays(nextIn, 1)
          : prev.check_out_date,
    }));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!form.rentable_unit_id) {
      setError("Please select a villa.");
      return;
    }
    if (!form.guest_name.trim()) {
      setError("Please enter the guest name.");
      return;
    }
    if (!form.check_in_date || !form.check_out_date || form.check_out_date <= form.check_in_date) {
      setError("Check-out date must be after check-in date.");
      return;
    }

    let priceCentavos = 0;
    try {
      priceCentavos = pesosToCentavos(form.price_php);
      if (priceCentavos < 0) throw new Error("Booking price cannot be negative.");
    } catch {
      setError("Please enter a valid booking price in PHP (e.g. 15000).");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/v1/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          rentable_unit_id: form.rentable_unit_id,
          guest_name: form.guest_name.trim(),
          status: "confirmed",
          source: "direct",
          check_in_date: form.check_in_date,
          check_out_date: form.check_out_date,
          guest_count: 1,
          total_amount_centavos: priceCentavos,
          special_requests: form.notes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to create booking");
        return;
      }

      setNotice(
        `Saved booking for ${form.guest_name.trim()} (${form.check_in_date} → ${form.check_out_date}). Calendar & Analytics updated.`
      );
      setForm((prev) => ({
        ...prev,
        guest_name: "",
        price_php: "",
        notes: "",
      }));
      setShowForm(false);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickDelete(b: Booking) {
    if (!window.confirm(`Delete booking for ${b.guest?.full_name ?? "Guest"} (${b.check_in_date} → ${b.check_out_date})?`)) {
      return;
    }
    setError(null);
    const res = await fetch(`/api/v1/bookings/${b.id}`, { method: "DELETE" });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to delete booking");
      return;
    }
    await load();
  }

  function exportCsv() {
    downloadCsv(
      `villa-pos-bookings-${today}.csv`,
      ["Ref", "Villa", "Guest", "Check-in", "Check-out", "Nights", "Price (PHP)", "Notes"],
      bookings.map((b) => [
        b.booking_ref,
        b.property?.name ?? b.rentable_unit?.name ?? "",
        b.guest?.full_name ?? "",
        b.check_in_date,
        b.check_out_date,
        b.nights,
        (b.total_amount_centavos / 100).toFixed(2),
        b.special_requests ?? "",
      ])
    );
  }

  const totalRevenue = bookings.reduce((s, b) => s + b.total_amount_centavos, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bookings"
        description={`${bookings.length} booking(s) · Total ${formatPhp(totalRevenue)}`}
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
              {showForm ? "Close Form" : "New Booking"}
            </button>
          </>
        }
      />

      {error && <AlertBanner variant="error" message={error} />}
      {notice && <AlertBanner variant="success" message={notice} />}

      {/* 1-Step Minimal Booking Form */}
      {showForm && (
        <Card className="p-5">
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">Villa</label>
                <select
                  required
                  value={form.rentable_unit_id}
                  onChange={(e) => setForm({ ...form, rentable_unit_id: e.target.value })}
                  className={INPUT_CLASS}
                >
                  <option value="">Select Villa...</option>
                  {allUnits.map((u) => (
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
                  placeholder="e.g. Maria Santos"
                  value={form.guest_name}
                  onChange={(e) => setForm({ ...form, guest_name: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">
                  Booking Price (PHP)
                </label>
                <input
                  required
                  inputMode="decimal"
                  placeholder="e.g. 15000"
                  value={form.price_php}
                  onChange={(e) => setForm({ ...form, price_php: e.target.value })}
                  className={`${INPUT_CLASS} font-semibold tabular-nums`}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">Check-in Date</label>
                <input
                  required
                  type="date"
                  value={form.check_in_date}
                  onChange={(e) => handleCheckInChange(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">Check-out Date</label>
                <input
                  required
                  type="date"
                  min={form.check_in_date ? addIsoDays(form.check_in_date, 1) : undefined}
                  value={form.check_out_date}
                  onChange={(e) => setForm({ ...form, check_out_date: e.target.value })}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">
                  Notes (optional)
                </label>
                <input
                  placeholder="Optional notes"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {conflictWarning && <AlertBanner variant="warning" message={conflictWarning} />}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className={BTN_SECONDARY}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || Boolean(conflictWarning)}
                className={BTN_PRIMARY}
              >
                {saving ? "Saving..." : "Save Booking"}
              </button>
            </div>
          </form>
        </Card>
      )}

      {/* Villa Filter Pills */}
      <div className="inline-flex rounded-full border border-zinc-200 bg-white p-0.5 text-xs shadow-2xs">
        <button
          type="button"
          onClick={() => setVillaFilter("all")}
          className={`rounded-full px-3.5 py-1.5 font-semibold transition ${
            villaFilter === "all"
              ? "bg-zinc-900 text-white"
              : "text-zinc-600 hover:text-zinc-900"
          }`}
        >
          All Villas
        </button>
        {allUnits.map((u) => (
          <button
            key={u.id}
            type="button"
            onClick={() => setVillaFilter(u.id)}
            className={`rounded-full px-3.5 py-1.5 font-semibold transition ${
              villaFilter === u.id
                ? u.isGold
                  ? "bg-[#A16207] text-white"
                  : "bg-[#0F766E] text-white"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            {u.propertyName}
          </button>
        ))}
      </div>

      {/* Bookings Table */}
      <Card className="overflow-hidden">
        {bookings.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No bookings found"
              description="Click New Booking above to add a stay for Gold Villa or Green Villa."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200/80 bg-[#F4F4F2] text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Villa</th>
                  <th className="px-4 py-2.5">Guest</th>
                  <th className="px-4 py-2.5">Dates</th>
                  <th className="px-4 py-2.5 text-right">Price</th>
                  <th className="px-4 py-2.5">Notes</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {bookings.map((b) => {
                  const villaName = b.property?.name ?? b.rentable_unit?.name ?? "Villa";
                  const isGold = villaName.toLowerCase().includes("gold");
                  return (
                    <tr key={b.id} className="transition hover:bg-zinc-50/80">
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                          <span
                            className={`h-2.5 w-2.5 rounded-full ${
                              isGold ? "bg-[#A16207]" : "bg-[#0F766E]"
                            }`}
                            aria-hidden="true"
                          />
                          {villaName}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-zinc-900">
                          {b.guest?.full_name ?? "Guest"}
                        </div>
                        <div className="font-mono text-[11px] text-zinc-400">{b.booking_ref}</div>
                      </td>
                      <td className="tabular-nums px-4 py-3 text-xs text-zinc-700">
                        {b.check_in_date} → {b.check_out_date}
                        <span className="ml-1.5 text-zinc-400">({b.nights}n)</span>
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right font-semibold text-zinc-900">
                        {formatPhp(b.total_amount_centavos)}
                      </td>
                      <td className="max-w-[220px] truncate px-4 py-3 text-xs text-zinc-500">
                        {b.special_requests || "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditBooking(b)}
                            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickDelete(b)}
                            aria-label="Delete booking"
                            className="rounded-md p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editBooking && (
        <EditBookingModal
          booking={editBooking}
          units={allUnits}
          onClose={() => setEditBooking(null)}
          onSaved={load}
        />
      )}
    </div>
  );
}
