"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Ban,
  CalendarPlus,
  Camera,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { EditBookingModal } from "@/components/EditBookingModal";
import { addIsoDays, formatPhp, getManilaTodayIso } from "@/lib/money";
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

function formatCompactPhp(centavos: number): string {
  const pesos = Math.round(centavos / 100);
  return `₱${pesos.toLocaleString("en-PH")}`;
}

export default function CalendarPage() {
  const todayIso = getManilaTodayIso();
  const defaultYm = todayIso.slice(0, 7);

  const [month, setMonth] = useState(defaultYm);
  const [selectedUnitId, setSelectedUnitId] = useState<string>("all");
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [properties, setProperties] = useState<Property[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [blocks, setBlocks] = useState<CalendarBlock[]>([]);
  const [activeBooking, setActiveBooking] = useState<Booking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showBlockModal, setShowBlockModal] = useState(false);

  const [blockForm, setBlockForm] = useState({
    rentable_unit_id: "",
    start_date: todayIso,
    end_date: addIsoDays(todayIso, 1),
    reason: "maintenance",
    notes: "",
  });

  const load = useCallback(async () => {
    setError(null);
    const { start, end } = getMonthBounds(month);
    const [propRes, calRes] = await Promise.all([
      fetch("/api/v1/properties?include_units=true", { cache: "no-store" }),
      fetch(`/api/v1/calendar?start=${start}&end=${end}`, { cache: "no-store" }),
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

  // Refresh automatically when returning to this tab
  useEffect(() => {
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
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
              shortName: p.name.replace(" Villa", ""),
              isGold: p.name.toLowerCase().includes("gold") || u.name.toLowerCase().includes("gold"),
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

        if (block) {
          return {
            unit,
            state: "blocked" as const,
            label: block.reason.replace("_", " "),
            priceText: "",
            note: block.notes || "Unavailable (blocked date)",
            block,
            booking: undefined,
          };
        }
        if (booking) {
          const guestFirst = booking.guest?.full_name?.split(" ")[0] ?? "Guest";
          return {
            unit,
            state: "booked" as const,
            label: guestFirst,
            priceText: formatCompactPhp(booking.total_amount_centavos),
            note: booking.special_requests || `${booking.check_in_date} → ${booking.check_out_date}`,
            booking,
            block: undefined,
          };
        }
        return {
          unit,
          state: "available" as const,
          label: "Open",
          priceText: "",
          note: "Available",
          booking: undefined,
          block: undefined,
        };
      });

      const availableCount = unitStatuses.filter((s) => s.state === "available").length;
      return { unitStatuses, availableCount, total: unitStatuses.length };
    },
    [filteredUnits, bookings, blocks]
  );

  function openBlockModalFor(dateIso: string, unitId?: string) {
    setBlockForm({
      rentable_unit_id: unitId ?? allUnits[0]?.id ?? "",
      start_date: dateIso,
      end_date: addIsoDays(dateIso, 1),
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

  const selectedDayInfo = getDaySummary(selectedDate);
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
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
          {/* Villa Filter */}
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
              All Villas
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
                {u.propertyName}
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

          <Link
            href="/availability"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1C1917] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-stone-800"
          >
            <Camera className="h-3.5 w-3.5" /> Screenshot View
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Calendar Grid (8 cols) + Day Inspector (4 cols) */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs lg:col-span-8">
          <div className="grid grid-cols-7 border-b border-stone-200 bg-stone-50/80 text-center text-[11px] font-semibold uppercase tracking-wider text-stone-400">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => (
              <div
                key={d}
                className={`py-2.5 ${i === 0 || i === 5 || i === 6 ? "text-[#A16207]" : ""}`}
              >
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-px bg-stone-200">
            {Array.from({ length: totalCells }).map((_, cellIdx) => {
              const day = cellIdx - firstWeekday + 1;
              if (day < 1 || day > daysInMonth) {
                return <div key={`pad-${cellIdx}`} className="min-h-[96px] bg-stone-50/60" />;
              }

              const iso = `${month}-${String(day).padStart(2, "0")}`;
              const summary = getDaySummary(iso);
              const isSelected = iso === selectedDate;
              const isToday = iso === todayIso;
              const dow = cellIdx % 7;
              const isWeekend = dow === 0 || dow === 5 || dow === 6;

              return (
                <div
                  key={iso}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedDate(iso)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedDate(iso);
                    }
                  }}
                  className={`flex min-h-[96px] cursor-pointer flex-col justify-between p-2 text-left transition ${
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
                        isToday ? "bg-[#1C1917] text-amber-300" : "text-[#1C1917]"
                      }`}
                    >
                      {day}
                    </span>
                    {summary.availableCount === 0 && (
                      <span className="text-[9px] font-semibold uppercase tracking-wide text-stone-400">
                        Full
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 space-y-1">
                    {summary.unitStatuses.map((us) => {
                      if (us.booking) {
                        return (
                          <button
                            key={us.unit.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDate(iso);
                              setActiveBooking(us.booking!);
                            }}
                            title={`${us.unit.propertyName}: ${us.booking.guest?.full_name ?? "Guest"} — ${formatPhp(us.booking.total_amount_centavos)}`}
                            className={`block w-full truncate rounded px-1.5 py-0.5 text-left text-[10px] font-medium transition hover:opacity-90 ${
                              us.unit.isGold
                                ? "bg-[#A16207] text-white"
                                : "bg-[#0F766E] text-white"
                            }`}
                          >
                            {selectedUnitId === "all"
                              ? `${us.unit.shortName} · ${us.label} · ${us.priceText}`
                              : `${us.label} · ${us.priceText}`}
                          </button>
                        );
                      }

                      if (us.state === "blocked") {
                        return (
                          <div
                            key={us.unit.id}
                            className="truncate rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-800 line-through"
                          >
                            {selectedUnitId === "all"
                              ? `${us.unit.shortName} · Unavailable`
                              : "Unavailable"}
                          </div>
                        );
                      }

                      return (
                        <div
                          key={us.unit.id}
                          className="truncate rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500"
                        >
                          {selectedUnitId === "all" ? `${us.unit.shortName} · Open` : "Open"}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t border-stone-200 bg-stone-50/60 px-4 py-2.5 text-[11px] text-stone-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-stone-200" /> Open
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#A16207]" /> Gold Villa Booked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0F766E]" /> Green Villa Booked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-200" /> Unavailable / Blocked
            </span>
          </div>
        </div>

        {/* Day Inspector */}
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
                    <span className="font-semibold text-[#1C1917]">{item.unit.propertyName}</span>
                  </div>
                  {item.state === "available" ? (
                    <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                      Open
                    </span>
                  ) : item.state === "blocked" ? (
                    <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                      Unavailable
                    </span>
                  ) : (
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
                      Booked
                    </span>
                  )}
                </div>

                {item.booking ? (
                  <div className="space-y-1.5 rounded-xl border border-stone-200/80 bg-stone-50/70 p-3 text-xs">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold text-stone-900">
                        {item.booking.guest?.full_name ?? "Guest"}
                      </span>
                      <span className="tabular-nums font-bold text-[#0F766E]">
                        {formatPhp(item.booking.total_amount_centavos)}
                      </span>
                    </div>
                    <div className="tabular-nums text-[11px] text-stone-500">
                      {item.booking.check_in_date} → {item.booking.check_out_date} ({item.booking.nights}n)
                    </div>
                    {item.booking.special_requests && (
                      <p className="text-[11px] text-stone-600">{item.booking.special_requests}</p>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveBooking(item.booking!)}
                      className="mt-1 inline-flex items-center gap-1 rounded-full border border-stone-300 bg-white px-3 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
                    >
                      <Pencil className="h-3 w-3" /> View / Edit Booking
                    </button>
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed text-stone-500">{item.note}</p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {item.state === "available" && (
                    <>
                      <Link
                        href={`/bookings?new=1&unit_id=${item.unit.id}&check_in=${selectedDate}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#1C1917] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-stone-800"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" /> Book {item.unit.propertyName}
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
                      type="button"
                      onClick={() => handleDeleteBlock(item.block!.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-rose-200 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Unblock Date
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Booking Details / Edit / Delete Modal */}
      {activeBooking && (
        <EditBookingModal
          booking={activeBooking}
          units={allUnits}
          onClose={() => setActiveBooking(null)}
          onSaved={load}
        />
      )}

      {/* Block Dates Modal */}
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
                    {u.propertyName}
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
                      setBlockForm({
                        ...blockForm,
                        start_date: e.target.value,
                        end_date:
                          e.target.value && blockForm.end_date <= e.target.value
                            ? addIsoDays(e.target.value, 1)
                            : blockForm.end_date,
                      })
                    }
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-stone-500">To (Exclusive)</label>
                  <input
                    required
                    type="date"
                    min={blockForm.start_date ? addIsoDays(blockForm.start_date, 1) : undefined}
                    value={blockForm.end_date}
                    onChange={(e) => setBlockForm({ ...blockForm, end_date: e.target.value })}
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
                placeholder="Note (optional)"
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
