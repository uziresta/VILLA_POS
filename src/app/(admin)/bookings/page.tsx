"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, FileText, Plus, RefreshCw } from "lucide-react";
import { downloadCsv } from "@/lib/csv";
import { formatPhp, pesosToCentavos } from "@/lib/money";
import { BookingReceiptModal } from "@/components/BookingReceiptModal";
import { EditBookingModal } from "@/components/EditBookingModal";
import { QuickPaymentModal } from "@/components/QuickPaymentModal";
import { BookingStatusBadge, PaymentStatusBadge } from "@/components/StatusBadge";
import {
  AlertBanner,
  BTN_PRIMARY,
  BTN_SECONDARY,
  Card,
  PageHeader,
} from "@/components/ui";
import type { Booking, BookingStatus, Guest, PaymentTransaction, Property } from "@/lib/types";

export default function BookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [payments, setPayments] = useState<PaymentTransaction[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [slipBooking, setSlipBooking] = useState<Booking | null>(null);
  const [payBooking, setPayBooking] = useState<Booking | null>(null);
  const [editBooking, setEditBooking] = useState<Booking | null>(null);
  const [cancelBooking, setCancelBooking] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quoteInfo, setQuoteInfo] = useState<{
    available: boolean;
    totalCentavos: number;
    nights: number;
    appliedTierLabel: string | null;
  } | null>(null);

  const [guestMode, setGuestMode] = useState<"new" | "existing">("new");
  const [form, setForm] = useState({
    rentable_unit_id: "",
    guest_id: "",
    new_guest_name: "",
    new_guest_phone: "",
    status: "pending",
    source: "facebook",
    check_in_date: "",
    check_out_date: "",
    guest_count: "10",
    selected_tier_label: "",
    discount_php: "0",
    deposit_php: "0",
    paid_now_php: "",
    paid_now_method: "gcash",
    paid_now_ref: "",
    early_late_note: "",
    special_requests: "",
  });

  // Pre-fill from Calendar "Book This Date" link or "+ New Booking" button
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") {
      setShowForm(true);
      const unitId = params.get("unit_id") ?? "";
      const checkIn = params.get("check_in") ?? "";
      let checkOut = "";
      if (checkIn && /^\d{4}-\d{2}-\d{2}$/.test(checkIn)) {
        const d = new Date(`${checkIn}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + 1);
        checkOut = d.toISOString().slice(0, 10);
      }
      setForm((prev) => ({
        ...prev,
        ...(unitId ? { rentable_unit_id: unitId } : {}),
        ...(checkIn ? { check_in_date: checkIn, check_out_date: checkOut } : {}),
      }));
    }
  }, []);

  const load = useCallback(async () => {
    setError(null);
    const qs = statusFilter ? `?status=${statusFilter}` : "";
    const [bRes, pRes, gRes, payRes] = await Promise.all([
      fetch(`/api/v1/bookings${qs}`),
      fetch("/api/v1/properties?include_units=true"),
      fetch("/api/v1/guests?page_size=100"),
      fetch("/api/v1/payments?page_size=200"),
    ]);
    const [bJson, pJson, gJson, payJson] = await Promise.all([
      bRes.json(),
      pRes.json(),
      gRes.json(),
      payRes.json(),
    ]);
    if (!bRes.ok) {
      setError(bJson?.error?.message ?? "Failed to load bookings");
      return;
    }
    setBookings(bJson.data ?? []);
    setProperties(pJson.data ?? []);
    setGuests(gJson.data ?? []);
    setPayments(payJson.data ?? []);
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const allUnits = properties.flatMap((p) =>
    (p.rentable_units ?? []).map((u) => ({ ...u, propertyName: p.name }))
  );

  // Auto-check availability & live pax-tier price whenever villa, dates, or pax change
  useEffect(() => {
    if (
      !showForm ||
      !form.rentable_unit_id ||
      !form.check_in_date ||
      !form.check_out_date ||
      form.check_out_date <= form.check_in_date
    ) {
      setQuoteInfo(null);
      return;
    }
    let cancelled = false;
    fetch(
      `/api/v1/availability/check?unit_id=${form.rentable_unit_id}&check_in=${form.check_in_date}&check_out=${form.check_out_date}&guest_count=${form.guest_count || 10}`
    )
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!cancelled && ok && json.data) {
          setQuoteInfo({
            available: json.data.available,
            totalCentavos: json.data.quote.totalAmountCentavos,
            nights: json.data.quote.nights,
            appliedTierLabel: json.data.quote.appliedTierLabel ?? null,
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showForm, form.rentable_unit_id, form.check_in_date, form.check_out_date, form.guest_count]);

  async function handleCreateBooking(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    let guestId = form.guest_id;
    if (guestMode === "new") {
      if (!form.new_guest_name.trim() || !form.new_guest_phone.trim()) {
        setError("Please enter the guest's name and phone number.");
        return;
      }
      const gRes = await fetch("/api/v1/guests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: form.new_guest_name.trim(),
          phone: form.new_guest_phone.trim(),
        }),
      });
      const gJson = await gRes.json();
      if (!gRes.ok) {
        setError(gJson?.error?.message ?? "Failed to create guest");
        return;
      }
      guestId = gJson.data.id;
    }

    const res = await fetch("/api/v1/bookings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify({
        rentable_unit_id: form.rentable_unit_id,
        guest_id: guestId,
        status: form.status,
        source: form.source,
        check_in_date: form.check_in_date,
        check_out_date: form.check_out_date,
        guest_count: Number(form.guest_count),
        selected_tier_label: form.selected_tier_label || null,
        discount_centavos: pesosToCentavos(form.discount_php || "0"),
        deposit_required_centavos: pesosToCentavos(form.deposit_php || "0"),
        special_requests:
          [form.early_late_note, form.special_requests].filter(Boolean).join(" | ") || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to create booking");
      return;
    }

    // 1-step optional downpayment logging right inside New Booking
    const paidNowCentavos = form.paid_now_php.trim()
      ? pesosToCentavos(form.paid_now_php)
      : 0;
    if (paidNowCentavos > 0 && json.data?.id) {
      await fetch("/api/v1/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_id: json.data.id,
          entry_type: "payment",
          amount_centavos: paidNowCentavos,
          payment_method: form.paid_now_method,
          reference_number: form.paid_now_ref.trim() || null,
          verification_status: "verified",
          notes: "Initial downpayment recorded with booking",
        }),
      });
    }

    setShowForm(false);
    setQuoteInfo(null);
    setForm((prev) => ({
      ...prev,
      new_guest_name: "",
      new_guest_phone: "",
      paid_now_php: "",
      paid_now_ref: "",
      early_late_note: "",
      special_requests: "",
    }));
    load();
  }

  async function transitionStatus(
    bookingId: string,
    status: BookingStatus,
    reason?: string
  ) {
    setError(null);
    const res = await fetch(`/api/v1/bookings/${bookingId}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, ...(reason ? { reason } : {}) }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Status transition failed");
      return;
    }
    load();
  }

  function requestCancelBooking(b: Booking) {
    const netPaid = getNetPaidCentavos(b.id);
    if (netPaid > 0) {
      setCancelBooking(b);
    } else {
      transitionStatus(b.id, "cancelled", "Cancelled by owner");
    }
  }

  async function confirmPaidCancellation(mode: "forfeit" | "refund") {
    if (!cancelBooking) return;
    setCancelling(true);
    setError(null);
    try {
      const paidCentavos = getNetPaidCentavos(cancelBooking.id);
      if (mode === "refund" && paidCentavos > 0) {
        const payRes = await fetch("/api/v1/payments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            booking_id: cancelBooking.id,
            entry_type: "refund",
            amount_centavos: paidCentavos,
            payment_method: "gcash",
            verification_status: "verified",
            notes: "Full refund on booking cancellation",
          }),
        });
        if (!payRes.ok) {
          const pj = await payRes.json().catch(() => null);
          throw new Error(pj?.error?.message ?? "Failed to log refund");
        }
      }
      await transitionStatus(
        cancelBooking.id,
        "cancelled",
        mode === "refund"
          ? "Cancelled — downpayment refunded"
          : "Cancelled — downpayment forfeited"
      );
      setCancelBooking(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cancellation failed");
    } finally {
      setCancelling(false);
    }
  }

  async function expireHolds() {
    await fetch("/api/v1/bookings/expire-holds", { method: "POST" });
    load();
  }

  function exportBookingsCsv() {
    downloadCsv(
      `villa-pos-bookings-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Ref", "Guest", "Property", "Unit", "Check-in", "Check-out", "Nights", "Guests", "Source", "Total (PHP)", "Status", "Payment Status"],
      bookings.map((b) => [
        b.booking_ref,
        b.guest?.full_name ?? "",
        b.property?.name ?? "",
        b.rentable_unit?.name ?? "",
        b.check_in_date,
        b.check_out_date,
        b.nights,
        b.guest_count,
        b.source,
        (b.total_amount_centavos / 100).toFixed(2),
        b.status,
        b.payment_status,
      ])
    );
  }

  function getNetPaidCentavos(bookingId: string): number {
    return payments
      .filter((p) => p.booking_id === bookingId && p.verification_status === "verified")
      .reduce((sum, p) => {
        if (p.entry_type === "payment") return sum + p.amount_centavos;
        if (p.entry_type === "refund") return sum - p.amount_centavos;
        return sum + p.amount_centavos;
      }, 0);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bookings"
        description="1-step manual reservations, rescheduling, payment collection, and FB booking slips."
        actions={
          <>
            <button type="button" onClick={exportBookingsCsv} className={BTN_SECONDARY}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export CSV
            </button>
            <button type="button" onClick={expireHolds} className={BTN_SECONDARY}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Sweep Holds
            </button>
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className={BTN_PRIMARY}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> New Booking
            </button>
          </>
        }
      />

      {error && <AlertBanner variant="error" message={error} />}

      {showForm && (
        <form
          onSubmit={handleCreateBooking}
          className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-3">
            <span className="text-sm font-semibold text-slate-900">
              1-Step Fast Booking (2:00 PM Check-in / 11:00 AM Check-out)
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setGuestMode("new")}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  guestMode === "new" ? "bg-white text-emerald-700 shadow-xs" : "text-slate-500"
                }`}
              >
                New Guest
              </button>
              <button
                type="button"
                onClick={() => setGuestMode("existing")}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  guestMode === "existing" ? "bg-white text-emerald-700 shadow-xs" : "text-slate-500"
                }`}
              >
                Repeat Guest
              </button>
            </div>
          </div>

          <select
            required
            value={form.rentable_unit_id}
            onChange={(e) => setForm({ ...form, rentable_unit_id: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Select Villa...</option>
            {allUnits.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} (Max {u.max_guests} pax)
              </option>
            ))}
          </select>

          {guestMode === "new" ? (
            <>
              <input
                required
                placeholder="Guest Full Name (from FB)"
                value={form.new_guest_name}
                onChange={(e) => setForm({ ...form, new_guest_name: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Guest Phone (e.g. 0917...)"
                value={form.new_guest_phone}
                onChange={(e) => setForm({ ...form, new_guest_phone: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </>
          ) : (
            <>
              <select
                required
                value={form.guest_id}
                onChange={(e) => setForm({ ...form, guest_id: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select Repeat Guest...</option>
                {guests.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.full_name} ({g.phone || g.email})
                  </option>
                ))}
              </select>
              <select
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="facebook">Facebook</option>
                <option value="direct">Direct</option>
                <option value="walk_in">Walk-in</option>
                <option value="phone">Phone</option>
              </select>
            </>
          )}
          <input
            required
            type="date"
            title="Check-in (2:00 PM)"
            value={form.check_in_date}
            onChange={(e) => {
              const nextIn = e.target.value;
              let nextOut = form.check_out_date;
              if (nextIn && (!nextOut || nextOut <= nextIn)) {
                const d = new Date(`${nextIn}T00:00:00Z`);
                d.setUTCDate(d.getUTCDate() + 1);
                nextOut = d.toISOString().slice(0, 10);
              }
              setForm({ ...form, check_in_date: nextIn, check_out_date: nextOut });
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            type="date"
            title="Check-out (11:00 AM)"
            value={form.check_out_date}
            onChange={(e) => setForm({ ...form, check_out_date: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            type="number"
            min={1}
            placeholder="Guests"
            value={form.guest_count}
            onChange={(e) => setForm({ ...form, guest_count: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="pending">Pending Hold (24h)</option>
            <option value="confirmed">Confirmed</option>
          </select>
          {(() => {
            const chosenUnit = allUnits.find((u) => u.id === form.rentable_unit_id);
            const tiers = chosenUnit?.pricing_tiers ?? [];
            if (tiers.length === 0) return null;
            return (
              <select
                value={form.selected_tier_label}
                onChange={(e) =>
                  setForm({ ...form, selected_tier_label: e.target.value })
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Room Package: Auto (by pax)</option>
                {tiers.map((t) => (
                  <option key={t.label} value={t.label}>
                    {t.label}
                    {t.rooms_included ? ` (${t.rooms_included} Rooms Open)` : ""}
                  </option>
                ))}
              </select>
            );
          })()}
          <input
            placeholder="Discount (PHP, optional)"
            value={form.discount_php}
            onChange={(e) => setForm({ ...form, discount_php: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Required Deposit (PHP)"
            value={form.deposit_php}
            onChange={(e) => setForm({ ...form, deposit_php: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={form.source}
            onChange={(e) => setForm({ ...form, source: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="facebook">Source: Facebook</option>
            <option value="direct">Source: Direct</option>
            <option value="walk_in">Source: Walk-in</option>
            <option value="phone">Source: Phone</option>
          </select>

          {/* Optional 1-Step Downpayment Received Now */}
          <div className="grid gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 sm:col-span-3 sm:grid-cols-3">
            <div className="sm:col-span-3 text-xs font-semibold text-emerald-900">
              Downpayment Received Now (Optional — log booking + payment in 1 step)
            </div>
            <input
              placeholder="Amount Received (PHP, e.g. 5000)"
              value={form.paid_now_php}
              onChange={(e) =>
                setForm({
                  ...form,
                  paid_now_php: e.target.value,
                  ...(e.target.value.trim() ? { status: "confirmed" } : {}),
                })
              }
              className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm"
            />
            <select
              value={form.paid_now_method}
              onChange={(e) => setForm({ ...form, paid_now_method: e.target.value })}
              className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm"
            >
              <option value="gcash">GCash</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="maya">Maya</option>
              <option value="cash">Cash</option>
            </select>
            <input
              placeholder="Ref # (optional)"
              value={form.paid_now_ref}
              onChange={(e) => setForm({ ...form, paid_now_ref: e.target.value })}
              className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm"
            />
          </div>

          <input
            placeholder="Early Check-in / Late Check-out note (optional)"
            value={form.early_late_note}
            onChange={(e) => setForm({ ...form, early_late_note: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-3"
          />
          {form.rentable_unit_id &&
            form.check_out_date &&
            bookings.some(
              (b) =>
                b.rentable_unit_id === form.rentable_unit_id &&
                b.check_in_date === form.check_out_date &&
                (b.status === "pending" || b.status === "confirmed" || b.status === "checked_in")
            ) && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 sm:col-span-3">
                Same-Day Turnover Notice: Another guest checks in at 2:00 PM on {form.check_out_date}. Keep check-out strictly at 11:00 AM (no late checkout).
              </div>
            )}

          {quoteInfo && (
            <div
              className={`rounded-lg px-3 py-2 text-xs font-medium sm:col-span-3 ${
                quoteInfo.available
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-rose-50 text-rose-700"
              }`}
            >
              {quoteInfo.available
                ? `Available! ${quoteInfo.nights} night(s)${quoteInfo.appliedTierLabel ? ` (${quoteInfo.appliedTierLabel})` : ""} — Estimated Total: ${formatPhp(Math.max(0, quoteInfo.totalCentavos - (Number(form.discount_php) > 0 ? Math.round(Number(form.discount_php) * 100) : 0)))}${Number(form.discount_php) > 0 ? ` (includes -₱${form.discount_php} discount)` : ""}`
                : "Conflict detected: selected unit is not available for those dates."}
            </div>
          )}

          <div className="flex gap-2 sm:col-span-3">
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Create Booking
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

      <div className="flex items-center gap-2">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="inquiry">Inquiry</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="checked_in">Checked-in</option>
          <option value="checked_out">Checked-out</option>
          <option value="cancelled">Cancelled</option>
          <option value="no_show">No-show</option>
        </select>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200/80 bg-[#F4F4F2] text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-2.5">Ref</th>
                <th className="px-4 py-2.5">Guest</th>
                <th className="px-4 py-2.5">Villa</th>
                <th className="px-4 py-2.5">Stay</th>
                <th className="px-4 py-2.5 text-right">Total</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Payment</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
            {bookings.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  No bookings found.
                </td>
              </tr>
            ) : (
              bookings.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold">
                    {b.booking_ref}
                  </td>
                  <td className="px-4 py-3">{b.guest?.full_name ?? "—"}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{b.property?.name}</div>
                    <div className="text-xs text-slate-500">{b.rentable_unit?.name}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {b.check_in_date} → {b.check_out_date} ({b.nights}n)
                  </td>
                  <td className="px-4 py-3 font-medium">
                    {formatPhp(b.total_amount_centavos)}
                  </td>
                  <td className="px-4 py-3">
                    <BookingStatusBadge status={b.status} />
                  </td>
                  <td className="px-4 py-3">
                    <PaymentStatusBadge status={b.payment_status} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPayBooking(b)}
                        className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        Pay
                      </button>
                      {(b.status === "inquiry" ||
                        b.status === "pending" ||
                        b.status === "confirmed") && (
                        <button
                          type="button"
                          onClick={() => setEditBooking(b)}
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Edit
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSlipBooking(b)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <FileText className="h-3 w-3" /> Slip
                      </button>
                      {(b.status === "inquiry" || b.status === "pending") && (
                        <button
                          onClick={() => transitionStatus(b.id, "confirmed")}
                          className="rounded bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          Confirm
                        </button>
                      )}
                      {(b.status === "inquiry" ||
                        b.status === "pending" ||
                        b.status === "confirmed") && (
                        <button
                          onClick={() => requestCancelBooking(b)}
                          className="rounded border border-rose-200 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
      </Card>

      {slipBooking && (
        <BookingReceiptModal
          booking={slipBooking}
          onClose={() => setSlipBooking(null)}
        />
      )}
      {payBooking && (
        <QuickPaymentModal
          booking={payBooking}
          paidCentavos={getNetPaidCentavos(payBooking.id)}
          onClose={() => setPayBooking(null)}
          onSaved={load}
        />
      )}
      {editBooking && (
        <EditBookingModal
          booking={editBooking}
          units={allUnits}
          onClose={() => setEditBooking(null)}
          onSaved={load}
        />
      )}
      {cancelBooking && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !cancelling && setCancelBooking(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Cancel Paid Booking ({cancelBooking.booking_ref})?
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                <strong>{cancelBooking.guest?.full_name ?? "This guest"}</strong> has already paid{" "}
                <strong className="text-emerald-700">
                  {formatPhp(getNetPaidCentavos(cancelBooking.id))}
                </strong>
                . How should we record this in Reports &amp; NOI?
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => confirmPaidCancellation("forfeit")}
                className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
              >
                Keep Downpayment (Forfeited)
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={() => confirmPaidCancellation("refund")}
                className="rounded-xl bg-rose-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Log Full Refund &amp; Cancel
              </button>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => setCancelBooking(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
              >
                Nevermind
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
