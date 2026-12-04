"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarSearch,
  CheckCircle2,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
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
  const [paymentFilter, setPaymentFilter] = useState<"all" | "paid" | "unpaid">("all");
  const [dateFilter, setDateFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showForm, setShowForm] = useState(false);
  const [editBooking, setEditBooking] = useState<Booking | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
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
    const filterParam = params.get("payment");
    if (filterParam === "unpaid" || filterParam === "paid") {
      setPaymentFilter(filterParam);
    }
  }, []);

  useEffect(() => {
    if (!form.rentable_unit_id && allUnits.length > 0) {
      setForm((prev) => ({ ...prev, rentable_unit_id: allUnits[0].id }));
    }
  }, [allUnits, form.rentable_unit_id]);

  const load = useCallback(async () => {
    setError(null);
    const params = new URLSearchParams();
    if (villaFilter !== "all") params.set("unit_id", villaFilter);
    if (paymentFilter !== "all") params.set("payment_status", paymentFilter);
    if (dateFilter) params.set("date", dateFilter);
    const qs = params.toString() ? `?${params.toString()}` : "";

    const [bRes, pRes] = await Promise.all([
      fetch(`/api/v1/bookings${qs}`, { cache: "no-store" }),
      fetch("/api/v1/properties?include_units=true", { cache: "no-store" }),
    ]);
    const [bJson, pJson] = await Promise.all([bRes.json(), pRes.json()]);
    if (!bRes.ok) {
      setError(bJson?.error?.message ?? "Failed to load bookings");
      return;
    }
    setBookings(bJson.data ?? []);
    setProperties(pJson.data ?? []);
  }, [villaFilter, paymentFilter, dateFilter]);

  useEffect(() => {
    load();
  }, [load]);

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
        `Saved ${json.data?.booking_ref ?? "booking"} for ${form.guest_name.trim()} as Unpaid. Click Paid once verified to include it in Analytics.`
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

  async function togglePaid(b: Booking, nextPaid: boolean) {
    setError(null);
    setNotice(null);
    setTogglingId(b.id);
    try {
      const res = await fetch(`/api/v1/bookings/${b.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payment_status: nextPaid ? "fully_paid" : "unpaid",
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to update payment verification");
        return;
      }
      setNotice(
        nextPaid
          ? `${b.booking_ref} (${b.guest?.full_name ?? "Guest"}) marked Paid — now reflected in Analytics.`
          : `${b.booking_ref} (${b.guest?.full_name ?? "Guest"}) reverted to Unpaid — excluded from Analytics.`
      );
      await load();
    } finally {
      setTogglingId(null);
    }
  }

  async function handleQuickDelete(b: Booking) {
    if (
      !window.confirm(
        `Delete booking ${b.booking_ref} for ${b.guest?.full_name ?? "Guest"} (${b.check_in_date} → ${b.check_out_date})?`
      )
    ) {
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

  const visibleBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return bookings;
    return bookings.filter((b) => {
      const ref = b.booking_ref.toLowerCase();
      const guest = (b.guest?.full_name ?? "").toLowerCase();
      const villa = (b.property?.name ?? b.rentable_unit?.name ?? "").toLowerCase();
      const notes = (b.special_requests ?? "").toLowerCase();
      return ref.includes(q) || guest.includes(q) || villa.includes(q) || notes.includes(q);
    });
  }, [bookings, searchQuery]);

  function exportCsv() {
    downloadCsv(
      `villa-pos-booking-records-${today}.csv`,
      ["Reference #", "Villa", "Guest", "Check-in", "Check-out", "Nights", "Price (PHP)", "Payment", "Notes"],
      visibleBookings.map((b) => [
        b.booking_ref,
        b.property?.name ?? b.rentable_unit?.name ?? "",
        b.guest?.full_name ?? "",
        b.check_in_date,
        b.check_out_date,
        b.nights,
        (b.total_amount_centavos / 100).toFixed(2),
        b.payment_status === "fully_paid" ? "Paid" : "Unpaid",
        b.special_requests ?? "",
      ])
    );
  }

  const paidTotal = visibleBookings
    .filter((b) => b.payment_status === "fully_paid")
    .reduce((s, b) => s + b.total_amount_centavos, 0);
  const unpaidTotal = visibleBookings
    .filter((b) => b.payment_status !== "fully_paid")
    .reduce((s, b) => s + b.total_amount_centavos, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bookings & Records"
        description={`${visibleBookings.length} record(s) · Verified Paid ${formatPhp(paidTotal)} · Unpaid ${formatPhp(unpaidTotal)}`}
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

            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-zinc-500">
                New bookings start as <strong>Unpaid</strong>. Verify payment with the{" "}
                <strong>Paid</strong> button to reflect them in Analytics.
              </p>
              <div className="flex items-center gap-2">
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
            </div>
          </form>
        </Card>
      )}

      {/* Records Lookup: Who booked on this day + Ref # / Guest Search + Filters */}
      <Card className="p-4 space-y-3">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <label
              htmlFor="records-date"
              className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500"
            >
              <CalendarSearch className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
              Who Booked on This Day
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="records-date"
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className={`${INPUT_CLASS} tabular-nums`}
              />
              <button
                type="button"
                onClick={() => setDateFilter(today)}
                className="shrink-0 rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Today
              </button>
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter("")}
                  aria-label="Clear date filter"
                  className="shrink-0 rounded-lg border border-zinc-200 p-2 text-zinc-500 hover:bg-zinc-50"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-7">
            <label
              htmlFor="records-search"
              className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500"
            >
              <Search className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
              Find by Reference # or Guest Name
            </label>
            <input
              id="records-search"
              placeholder="e.g. VPOS-202612-0001 or Maria Santos"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
          <div className="inline-flex flex-wrap rounded-full border border-zinc-200 bg-zinc-50 p-0.5 text-xs">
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

          <div className="inline-flex rounded-full border border-zinc-200 bg-zinc-50 p-0.5 text-xs">
            {(
              [
                ["all", "All Status"],
                ["paid", "Paid"],
                ["unpaid", "Unpaid"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setPaymentFilter(val)}
                className={`rounded-full px-3 py-1.5 font-semibold transition ${
                  paymentFilter === val
                    ? val === "paid"
                      ? "bg-[#0F766E] text-white"
                      : val === "unpaid"
                        ? "bg-amber-600 text-white"
                        : "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Booking Records Table */}
      <Card className="overflow-hidden">
        {visibleBookings.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title={dateFilter ? `No bookings on ${dateFilter}` : "No booking records found"}
              description={
                dateFilter || searchQuery || paymentFilter !== "all"
                  ? "Try clearing the date, search, or status filter."
                  : "Click New Booking above to add a stay for Gold Villa or Green Villa."
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200/80 bg-[#F4F4F2] text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Ref #</th>
                  <th className="px-4 py-2.5">Villa</th>
                  <th className="px-4 py-2.5">Guest</th>
                  <th className="px-4 py-2.5">Dates</th>
                  <th className="px-4 py-2.5 text-right">Price</th>
                  <th className="px-4 py-2.5">Verification</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {visibleBookings.map((b) => {
                  const villaName = b.property?.name ?? b.rentable_unit?.name ?? "Villa";
                  const isGold = villaName.toLowerCase().includes("gold");
                  const isPaid = b.payment_status === "fully_paid";
                  const isBusy = togglingId === b.id;

                  return (
                    <tr key={b.id} className="transition hover:bg-zinc-50/80">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-zinc-700">
                        {b.booking_ref}
                      </td>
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
                        {b.special_requests && (
                          <div className="max-w-[200px] truncate text-[11px] text-zinc-400">
                            {b.special_requests}
                          </div>
                        )}
                      </td>
                      <td className="tabular-nums px-4 py-3 text-xs text-zinc-700">
                        {b.check_in_date} → {b.check_out_date}
                        <span className="ml-1.5 text-zinc-400">({b.nights}n)</span>
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right font-semibold text-zinc-900">
                        {formatPhp(b.total_amount_centavos)}
                      </td>
                      <td className="px-4 py-3">
                        {isPaid ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Paid
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200/80">
                            Unpaid
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isPaid ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => togglePaid(b, false)}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              Undo Paid
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => togglePaid(b, true)}
                              className="inline-flex items-center gap-1 rounded-md bg-[#0F766E] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              Paid
                            </button>
                          )}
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
