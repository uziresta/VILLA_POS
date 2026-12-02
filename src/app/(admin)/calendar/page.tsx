"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Ban,
  Calendar as CalendarIcon,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  Sparkles,
  Trash2,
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
  return { start, end: next, daysInMonth, firstWeekday, monthLabel, year: y, monthNum: m };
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
    year: "numeric",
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

  const [blockForm, setBlockForm] = useState({
    rentable_unit_id: "",
    start_date: "",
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
      properties.flatMap((p) =>
        (p.rentable_units ?? []).map((u) => ({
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
            chipLabel: block.reason.replace("_", " "),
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
            chipLabel: booking.guest?.full_name?.split(" ")[0] ?? booking.booking_ref,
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
          chipLabel: "Open",
          note: checkingOutToday
            ? `11:00 AM checkout (${checkingOutToday.booking_ref}) • Ready for 2:00 PM check-in`
            : "Open for 2:00 PM check-in",
          booking: undefined,
          block: undefined,
          isSameDayTurnover: false,
        };
      });

      const availableCount = unitStatuses.filter((s) => s.state === "available").length;
      const blockedCount = unitStatuses.filter((s) => s.state === "blocked").length;
      const pendingCount = unitStatuses.filter((s) => s.state === "pending").length;
      const bookedCount = unitStatuses.filter((s) => s.state === "booked").length;

      return {
        unitStatuses,
        availableCount,
        blockedCount,
        pendingCount,
        bookedCount,
        total: unitStatuses.length,
      };
    },
    [filteredUnits, bookings, blocks]
  );

  // Month-level quick counts
  const monthStats = useMemo(() => {
    let openUnitNights = 0;
    let bookedUnitNights = 0;
    let pendingUnitNights = 0;
    let blockedUnitNights = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${month}-${String(d).padStart(2, "0")}`;
      const s = getDaySummary(iso);
      openUnitNights += s.availableCount;
      bookedUnitNights += s.bookedCount;
      pendingUnitNights += s.pendingCount;
      blockedUnitNights += s.blockedCount;
    }
    return { openUnitNights, bookedUnitNights, pendingUnitNights, blockedUnitNights };
  }, [daysInMonth, month, getDaySummary]);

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
    setBlockForm({
      rentable_unit_id: "",
      start_date: "",
      end_date: "",
      reason: "maintenance",
      notes: "",
    });
    load();
  }

  async function handleDeleteBlock(blockId: string) {
    const res = await fetch(`/api/v1/calendar-blocks/${blockId}`, {
      method: "DELETE",
    });
    if (res.ok) load();
  }

  const selectedDayInfo = getDaySummary(selectedDate);

  return (
    <div className="space-y-6">
      {/* Tropical Luxury Obsidian & Gold Command Header */}
      <div className="rounded-2xl border border-stone-800 bg-gradient-to-r from-[#1C1917] via-[#292524] to-[#134E4A] p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-amber-300">
              <CalendarIcon className="h-3.5 w-3.5" /> Gold &amp; Green Villas • Live Schedule
            </div>
            <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-white">
              {monthLabel}
            </h1>
            <p className="mt-1 text-xs text-stone-300">
              22-Hour Stay • Check-in 2:00 PM / Check-out 11:00 AM • Click any day to book or add notes
            </p>
          </div>

          {/* Month Stepper */}
          <div className="flex items-center gap-1.5 rounded-xl bg-white/10 p-1 backdrop-blur-xs">
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
              className="rounded-lg p-2 text-white/80 hover:bg-white/15 hover:text-white"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMonth(defaultYm);
                setSelectedDate(todayIso);
              }}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              className="rounded-lg p-2 text-white/80 hover:bg-white/15 hover:text-white"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Villa Filter Pills + Month Stat Chips */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedUnitId("all")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedUnitId === "all"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "bg-white/10 text-white/80 hover:bg-white/20"
              }`}
            >
              Both Villas
            </button>
            {allUnits.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => setSelectedUnitId(u.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  selectedUnitId === u.id
                    ? u.isGold
                      ? "bg-amber-400 text-amber-950 shadow-xs"
                      : "bg-emerald-400 text-emerald-950 shadow-xs"
                    : "bg-white/10 text-white/80 hover:bg-white/20"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    u.isGold ? "bg-amber-500" : "bg-emerald-400"
                  }`}
                />
                {u.shortName}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-emerald-200">
              {monthStats.openUnitNights} Open
            </span>
            <span className="rounded-full bg-sky-500/20 px-2.5 py-1 text-sky-200">
              {monthStats.bookedUnitNights} Booked
            </span>
            <span className="rounded-full bg-amber-500/20 px-2.5 py-1 text-amber-200">
              {monthStats.pendingUnitNights} Pending
            </span>
            <span className="rounded-full bg-rose-500/20 px-2.5 py-1 text-rose-200">
              {monthStats.blockedUnitNights} Blocked
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Calendar Grid + Day Inspector */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 lg:col-span-8">
          {/* Weekday Headers */}
          <div className="mb-2.5 grid grid-cols-7 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, idx) => (
              <div
                key={d}
                className={`py-1.5 ${idx === 5 || idx === 6 ? "text-amber-600" : ""}`}
              >
                {d}
              </div>
            ))}
          </div>

          {/* Day Cells */}
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[88px] rounded-xl bg-slate-50/70" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = `${month}-${String(day).padStart(2, "0")}`;
              const summary = getDaySummary(iso);
              const isSelected = iso === selectedDate;
              const isToday = iso === todayIso;
              const dow = (firstWeekday + idx) % 7;
              const isWeekend = dow === 5 || dow === 6;

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedDate(iso)}
                  className={`group flex min-h-[88px] flex-col justify-between rounded-xl border p-2 text-left transition duration-150 hover:-translate-y-0.5 hover:shadow-md ${
                    isSelected
                      ? "border-slate-900 bg-slate-50 ring-2 ring-slate-900/80"
                      : isWeekend
                        ? "border-amber-200/70 bg-amber-50/25 hover:border-amber-300"
                        : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                        isToday
                          ? "bg-emerald-600 text-white"
                          : isSelected
                            ? "bg-slate-900 text-white"
                            : "text-slate-800"
                      }`}
                    >
                      {day}
                    </span>
                    {isToday && (
                      <span className="text-[9px] font-bold uppercase text-emerald-700">
                        Today
                      </span>
                    )}
                  </div>

                  {/* Per-villa visual status pills inside each day */}
                  <div className="mt-1.5 space-y-1">
                    {summary.unitStatuses.map((us) => {
                      const pillClass =
                        us.state === "booked"
                          ? "bg-sky-600 text-white"
                          : us.state === "pending"
                            ? "bg-amber-400 text-amber-950"
                            : us.state === "blocked"
                              ? "bg-rose-500 text-white"
                              : "bg-emerald-100 text-emerald-800";

                      return (
                        <div
                          key={us.unit.id}
                          className={`flex items-center justify-between gap-1 truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${pillClass}`}
                        >
                          <span className="truncate">
                            {selectedUnitId === "all"
                              ? us.unit.shortName.replace(" Villa", "")
                              : us.chipLabel}
                          </span>
                          {selectedUnitId === "all" && (
                            <span className="opacity-85">
                              {us.state === "available"
                                ? "✓"
                                : us.state === "booked"
                                  ? "●"
                                  : us.state === "pending"
                                    ? "◐"
                                    : "✕"}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Polished Day Inspector Panel */}
        <div className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs lg:col-span-4">
          <div className="bg-[#1C1917] px-5 py-4 text-white">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-amber-300/90">
                Selected Date
              </span>
              <span className="rounded-full bg-teal-500/20 px-2.5 py-0.5 text-xs font-bold text-teal-200">
                {selectedDayInfo.availableCount}/{selectedDayInfo.total} Open
              </span>
            </div>
            <div className="font-display mt-1 text-lg font-bold">{formatLongDate(selectedDate)}</div>
          </div>

          <div className="flex-1 space-y-3 p-4">
            {selectedDayInfo.unitStatuses.map((item) => (
              <div
                key={item.unit.id}
                className={`rounded-xl border border-slate-200 border-l-4 bg-slate-50/50 p-3.5 text-sm ${
                  item.unit.isGold ? "border-l-amber-500" : "border-l-emerald-600"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-slate-900">{item.unit.name}</div>
                  {item.state === "available" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" /> Open
                    </span>
                  ) : item.state === "blocked" ? (
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                      Blocked
                    </span>
                  ) : item.booking ? (
                    <BookingStatusBadge status={item.booking.status} />
                  ) : null}
                </div>

                <div className="mt-2 flex items-start gap-1.5 text-xs text-slate-600">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>{item.note}</span>
                </div>

                {item.isSameDayTurnover && (
                  <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    Same-Day Turnover (11 AM → 2 PM • No late checkout)
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  {item.state === "available" && (
                    <Link
                      href={`/bookings?new=1&unit_id=${item.unit.id}&check_in=${selectedDate}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" /> Book {item.unit.shortName} →
                    </Link>
                  )}
                  {item.block && (
                    <button
                      onClick={() => handleDeleteBlock(item.block!.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove Block
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-slate-100 bg-slate-50 px-4 py-3 text-center">
            <Link
              href="/availability"
              target="_blank"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
            >
              <Sparkles className="h-3.5 w-3.5" /> Open Facebook Poster View ↗
            </Link>
          </div>
        </div>
      </div>

      {/* Block Dates Form */}
      <form
        onSubmit={handleCreateBlock}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-6"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 sm:col-span-6">
          <Ban className="h-4 w-4 text-rose-600" /> Block Dates with Availability Note
        </div>
        <select
          required
          value={blockForm.rentable_unit_id}
          onChange={(e) => setBlockForm({ ...blockForm, rentable_unit_id: e.target.value })}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
        >
          <option value="">Select Villa...</option>
          {allUnits.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        <input
          required
          type="date"
          value={blockForm.start_date}
          onChange={(e) => setBlockForm({ ...blockForm, start_date: e.target.value })}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          required
          type="date"
          value={blockForm.end_date}
          onChange={(e) => setBlockForm({ ...blockForm, end_date: e.target.value })}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          value={blockForm.reason}
          onChange={(e) => setBlockForm({ ...blockForm, reason: e.target.value })}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="maintenance">Maintenance</option>
          <option value="repair">Repair</option>
          <option value="owner_use">Owner Use</option>
          <option value="other">Other</option>
        </select>
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Block Dates
        </button>
        <input
          placeholder="Availability note (e.g., Pool cleaning / Owner family stay)"
          value={blockForm.notes}
          onChange={(e) => setBlockForm({ ...blockForm, notes: e.target.value })}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-6"
        />
      </form>
    </div>
  );
}
