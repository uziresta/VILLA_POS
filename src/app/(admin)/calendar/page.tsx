"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Ban,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { BookingStatusBadge } from "@/components/StatusBadge";
import type { Booking, CalendarBlock, Property } from "@/lib/types";

function getMonthBounds(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const start = `${ym}-01`;
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
  return { start, end: next, daysInMonth, firstWeekday, monthLabel };
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatLongDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export default function CalendarPage() {
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const defaultYm = todayIso.slice(0, 7);

  const [month, setMonth] = useState(defaultYm);
  const [selectedUnitId, setSelectedUnitId] = useState<string>("all");
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [properties, setProperties] = useState<Property[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [blocks, setBlocks] = useState<CalendarBlock[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showBlockModal, setShowBlockModal] = useState(false);

  const [blockForm, setBlockForm] = useState({
    rentable_unit_id: "",
    start_date: todayIso,
    end_date: "",
    reason: "maintenance",
    notes: "",
  });

  const load = useCallback(async () => {
    setError(null);
    const { start, end } = getMonthBounds(month);
    const [propRes, calRes] = await Promise.all([
      fetch("/api/v1/properties?include_units=true"),
      fetch(`/api/v1/calendar?start=${start}&end=${end}`),
    ]);
    const propJson = await propRes.json();
    const calJson = await calRes.json();
    if (!calRes.ok) {
      setError(calJson?.error?.message ?? "Failed to load calendar");
      return;
    }
    setProperties(propJson.data ?? []);
    setBookings(calJson.data?.bookings ?? []);
    setBlocks(calJson.data?.blocks ?? []);
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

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
              shortName: u.name.split(" (")[0],
              isGold: u.name.toLowerCase().includes("gold"),
            }))
        ),
    [properties]
  );

  const filteredUnits = useMemo(
    () =>
      selectedUnitId === "all"
        ? allUnits
        : allUnits.filter((u) => u.id === selectedUnitId),
    [allUnits, selectedUnitId]
  );

  const { daysInMonth, firstWeekday, monthLabel } = getMonthBounds(month);

  const getDaySummary = useCallback(
    (isoDate: string) => {
      const unitStatuses = filteredUnits.map((unit) => {
        const booking = bookings.find(
          (b) =>
            b.rentable_unit_id === unit.id &&
            b.check_in_date <= isoDate &&
            b.check_out_date > isoDate
        );
        const block = blocks.find(
          (blk) =>
            blk.rentable_unit_id === unit.id &&
            blk.start_date <= isoDate &&
            blk.end_date > isoDate
        );
        const checkingOutToday = bookings.find(
          (b) => b.rentable_unit_id === unit.id && b.check_out_date === isoDate
        );
        const isSameDayTurnover = Boolean(
          checkingOutToday && booking && booking.check_in_date === isoDate
        );

        if (block) {
          return {
            unit,
            state: "blocked" as const,
            label: block.reason.replace("_", " "),
            note: block.notes || "Manual calendar block",
            block,
            booking: undefined,
            isSameDayTurnover: false,
          };
        }
        if (booking) {
          const isPending = booking.status === "pending";
          return {
            unit,
            state: isPending ? ("pending" as const) : ("booked" as const),
            label: booking.guest?.full_name?.split(" ")[0] ?? booking.booking_ref,
            note:
              booking.internal_notes ||
              booking.special_requests ||
              `${booking.guest?.full_name ?? "Guest"} (${booking.booking_ref})`,
            booking,
            block: undefined,
            isSameDayTurnover,
          };
        }
        return {
          unit,
          state: "available" as const,
          label: "Open",
          note: checkingOutToday
            ? `11:00 AM checkout (${checkingOutToday.booking_ref}) • Ready 2:00 PM`
            : "Available for 2:00 PM check-in",
          booking: undefined,
          block: undefined,
          isSameDayTurnover: false,
        };
      });

      const availableCount = unitStatuses.filter((s) => s.state === "available").length;
      return { unitStatuses, availableCount, total: unitStatuses.length };
    },
    [filteredUnits, bookings, blocks]
  );

  function openBlockModalFor(dateIso: string, unitId?: string) {
    const d = new Date(`${dateIso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    setBlockForm({
      rentable_unit_id: unitId ?? allUnits[0]?.id ?? "",
      start_date: dateIso,
      end_date: d.toISOString().slice(0, 10),
      reason: "maintenance",
      notes: "",
    });
    setShowBlockModal(true);
  }

  async function handleCreateBlock(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/v1/calendar-blocks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...blockForm,
        notes: blockForm.notes || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to block dates");
      return;
    }
    setShowBlockModal(false);
    load();
  }

  async function handleDeleteBlock(blockId: string) {
    const res = await fetch(`/api/v1/calendar-blocks/${blockId}`, {
      method: "DELETE",
    });
    if (res.ok) load();
  }

  async function handleCancelHold(bookingId: string) {
    setError(null);
    const res = await fetch(`/api/v1/bookings/${bookingId}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "cancelled", reason: "Expired hold cancelled by owner" }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => null);
      setError(j?.error?.message ?? "Failed to cancel hold");
      return;
    }
    load();
  }

  async function handleExtendHold(bookingId: string) {
    setError(null);
    const res = await fetch(`/api/v1/bookings/${bookingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ extend_hold_hours: 24 }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => null);
      setError(j?.error?.message ?? "Failed to extend hold");
      return;
    }
    load();
  }

  const selectedDayInfo = getDaySummary(selectedDate);
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  return (
    <div className="space-y-6">
      {/* Clean Airy Toolbar Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#1C1917]">
            {monthLabel}
          </h1>
          <div className="inline-flex items-center rounded-full border border-stone-200 bg-white p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
              aria-label="Previous month"
              className="rounded-full p-1.5 text-stone-600 transition hover:bg-stone-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMonth(defaultYm);
                setSelectedDate(todayIso);
              }}
              className="px-3 text-xs font-semibold text-[#1C1917] hover:text-[#A16207]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              aria-label="Next month"
              className="rounded-full p-1.5 text-stone-600 transition hover:bg-stone-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Segmented Villa Filter */}
          <div className="inline-flex rounded-full border border-stone-200 bg-white p-0.5 text-xs shadow-2xs">
            <button
              type="button"
              onClick={() => setSelectedUnitId("all")}
              className={`rounded-full px-3.5 py-1.5 font-semibold transition ${
                selectedUnitId === "all"
                  ? "bg-[#1C1917] text-white"
                  : "text-stone-600 hover:text-[#1C1917]"
              }`}
            >
              {allUnits.length === 2 ? "Both" : "All"}
            </button>
            {allUnits.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => setSelectedUnitId(u.id)}
                className={`rounded-full px-3.5 py-1.5 font-semibold transition ${
                  selectedUnitId === u.id
                    ? u.isGold
                      ? "bg-[#A16207] text-white"
                      : "bg-[#0F766E] text-white"
                    : "text-stone-600 hover:text-[#1C1917]"
                }`}
              >
                {u.shortName}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => openBlockModalFor(selectedDate)}
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
          >
            <Ban className="h-3.5 w-3.5" /> Block Dates
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Main Split: Seamless Calendar Surface (8 cols) + Clean Day Inspector (4 cols) */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs lg:col-span-8">
          {/* Weekday Bar */}
          <div className="grid grid-cols-7 border-b border-stone-200 bg-stone-50/80 text-center text-[11px] font-semibold uppercase tracking-wider text-stone-400">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => (
              <div
                key={d}
                className={`py-2.5 ${i === 5 || i === 6 ? "text-[#A16207]" : ""}`}
              >
                {d}
              </div>
            ))}
          </div>

          {/* Seamless 1px Hairline Grid */}
          <div className="grid grid-cols-7 bg-stone-200 gap-px">
            {Array.from({ length: totalCells }).map((_, cellIdx) => {
              const day = cellIdx - firstWeekday + 1;
              if (day < 1 || day > daysInMonth) {
                return <div key={`pad-${cellIdx}`} className="min-h-[92px] bg-stone-50/60" />;
              }

              const iso = `${month}-${String(day).padStart(2, "0")}`;
              const summary = getDaySummary(iso);
              const isSelected = iso === selectedDate;
              const isToday = iso === todayIso;
              const dow = cellIdx % 7;
              const isWeekend = dow === 5 || dow === 6;

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedDate(iso)}
                  className={`flex min-h-[92px] flex-col justify-between p-2.5 text-left transition ${
                    isSelected
                      ? "bg-amber-50/80 ring-2 ring-inset ring-[#1C1917]"
                      : isWeekend
                        ? "bg-[#FCFBF8] hover:bg-stone-50"
                        : "bg-white hover:bg-stone-50/80"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`tabular-nums inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                        isToday
                          ? "bg-[#1C1917] text-amber-300"
                          : "text-[#1C1917]"
                      }`}
                    >
                      {day}
                    </span>
                  </div>

                  {/* Minimalist Status Bars */}
                  <div className="mt-2 space-y-1">
                    {summary.unitStatuses.map((us) => {
                      const barStyle =
                        us.state === "booked"
                          ? us.unit.isGold
                            ? "bg-[#A16207] text-white"
                            : "bg-[#0F766E] text-white"
                          : us.state === "pending"
                            ? "bg-amber-200 text-amber-950"
                            : us.state === "blocked"
                              ? "bg-rose-100 text-rose-800 line-through"
                              : "bg-stone-100 text-stone-500";

                      return (
                        <div
                          key={us.unit.id}
                          className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${barStyle}`}
                        >
                          {selectedUnitId === "all"
                            ? `${us.unit.shortName.replace(" Villa", "")} · ${
                                us.state === "available"
                                  ? "Open"
                                  : us.state === "booked"
                                    ? us.label
                                    : us.state === "pending"
                                      ? "Hold"
                                      : "Blocked"
                              }`
                            : us.label}
                        </div>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Minimal Legend Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 bg-stone-50/60 px-4 py-2.5 text-[11px] text-stone-500">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-stone-200" /> Open
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#A16207]" /> Gold Booked
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#0F766E]" /> Green Booked
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-amber-300" /> Pending Hold
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-rose-200" /> Blocked
              </span>
            </div>
            <Link
              href="/availability"
              target="_blank"
              className="inline-flex items-center gap-1 font-semibold text-[#A16207] hover:underline"
            >
              <Sparkles className="h-3 w-3" /> FB Poster View ↗
            </Link>
          </div>
        </div>

        {/* Sleek Day Inspector Card */}
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs lg:col-span-4">
          <div className="border-b border-stone-100 bg-[#1C1917] px-5 py-4 text-white">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-widest text-amber-300/90">
              <span>Selected Day</span>
              <span>
                {selectedDayInfo.availableCount}/{selectedDayInfo.total} Open
              </span>
            </div>
            <div className="font-display mt-1 text-xl font-bold">
              {formatLongDate(selectedDate)}
            </div>
          </div>

          <div className="divide-y divide-stone-100">
            {selectedDayInfo.unitStatuses.map((item) => (
              <div key={item.unit.id} className="space-y-2.5 p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        item.unit.isGold ? "bg-[#A16207]" : "bg-[#0F766E]"
                      }`}
                    />
                    <span className="font-semibold text-[#1C1917]">{item.unit.name}</span>
                  </div>
                  {item.state === "available" ? (
                    <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                      Open
                    </span>
                  ) : item.state === "blocked" ? (
                    <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                      Blocked
                    </span>
                  ) : item.booking ? (
                    <BookingStatusBadge status={item.booking.status} />
                  ) : null}
                </div>

                <p className="text-xs leading-relaxed text-stone-500">{item.note}</p>

                {item.isSameDayTurnover && (
                  <div className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-900">
                    <Clock className="h-3.5 w-3.5 text-[#A16207]" />
                    Same-day turnover (11 AM → 2 PM • No late checkout)
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {item.state === "available" && (
                    <>
                      <Link
                        href={`/bookings?new=1&unit_id=${item.unit.id}&check_in=${selectedDate}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#1C1917] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-stone-800"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" /> Book {item.unit.shortName}
                      </Link>
                      <button
                        type="button"
                        onClick={() => openBlockModalFor(selectedDate, item.unit.id)}
                        className="rounded-full border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50"
                      >
                        Block
                      </button>
                    </>
                  )}
                  {item.block && (
                    <button
                      onClick={() => handleDeleteBlock(item.block!.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-rose-200 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Unblock Date
                    </button>
                  )}
                  {item.booking &&
                    item.booking.status === "pending" &&
                    item.booking.hold_expires_at &&
                    new Date(item.booking.hold_expires_at).getTime() < Date.now() && (
                      <div className="flex w-full flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800">
                        <span className="font-semibold">Expired Hold</span>
                        <button
                          type="button"
                          onClick={() => handleCancelHold(item.booking!.id)}
                          className="rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
                        >
                          Cancel Hold
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExtendHold(item.booking!.id)}
                          className="rounded-full border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          +24h Extend
                        </button>
                      </div>
                    )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Clean Block Dates Modal */}
      {showBlockModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setShowBlockModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/50 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleCreateBlock}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#1C1917]">
                Block Villa Dates
              </h2>
              <button
                type="button"
                onClick={() => setShowBlockModal(false)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <select
                required
                value={blockForm.rentable_unit_id}
                onChange={(e) =>
                  setBlockForm({ ...blockForm, rentable_unit_id: e.target.value })
                }
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              >
                <option value="">Select Villa...</option>
                {allUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-stone-500">From</label>
                  <input
                    required
                    type="date"
                    value={blockForm.start_date}
                    onChange={(e) =>
                      setBlockForm({ ...blockForm, start_date: e.target.value })
                    }
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-stone-500">To (Exclusive)</label>
                  <input
                    required
                    type="date"
                    value={blockForm.end_date}
                    onChange={(e) =>
                      setBlockForm({ ...blockForm, end_date: e.target.value })
                    }
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <select
                value={blockForm.reason}
                onChange={(e) => setBlockForm({ ...blockForm, reason: e.target.value })}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              >
                <option value="maintenance">Maintenance</option>
                <option value="repair">Repair</option>
                <option value="owner_use">Owner Personal Use</option>
                <option value="other">Other</option>
              </select>

              <input
                placeholder="Note (e.g., Pool cleaning / Family stay)"
                value={blockForm.notes}
                onChange={(e) => setBlockForm({ ...blockForm, notes: e.target.value })}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowBlockModal(false)}
                className="rounded-full border border-stone-200 px-4 py-2 text-xs font-semibold text-stone-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#1C1917] px-5 py-2 text-xs font-semibold text-white hover:bg-stone-800"
              >
                Save Block
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
