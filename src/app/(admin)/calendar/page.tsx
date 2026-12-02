"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Ban, CalendarPlus, CheckCircle2, Info, Trash2 } from "lucide-react";
import { BookingStatusBadge } from "@/components/StatusBadge";
import type { Booking, CalendarBlock, Property } from "@/lib/types";

function getMonthBounds(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const start = `${ym}-01`;
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0=Sun
  return { start, end: next, daysInMonth, firstWeekday };
}

export default function CalendarPage() {
  const now = new Date();
  const defaultYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [month, setMonth] = useState(defaultYm);
  const [selectedUnitId, setSelectedUnitId] = useState<string>("all");
  const [selectedDate, setSelectedDate] = useState<string>(
    now.toISOString().slice(0, 10)
  );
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

  const { daysInMonth, firstWeekday } = getMonthBounds(month);

  function getDaySummary(isoDate: string) {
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
        (b) =>
          b.rentable_unit_id === unit.id &&
          b.check_out_date === isoDate
      );
      const isSameDayTurnover = Boolean(
        checkingOutToday && booking && booking.check_in_date === isoDate
      );

      if (block) {
        return {
          unit,
          state: "blocked" as const,
          label: `Blocked (${block.reason.replace("_", " ")})`,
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
          label: `${booking.guest?.full_name ?? booking.booking_ref} (${booking.status.replace("_", " ")})`,
          note: booking.internal_notes || booking.special_requests || `Ref ${booking.booking_ref}`,
          booking,
          block: undefined,
          isSameDayTurnover,
        };
      }
      return {
        unit,
        state: "available" as const,
        label: "Available",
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Availability Calendar</h1>
          <p className="text-sm text-slate-500">
            Click any date to inspect unit availability and notes (Available, Pending, Booked, or Blocked).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedUnitId}
            onChange={(e) => setSelectedUnitId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="all">Both Villas ({allUnits.length})</option>
            {allUnits.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-emerald-100 ring-1 ring-emerald-400" /> Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-sky-100 ring-1 ring-sky-400" /> Booked / Confirmed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-amber-100 ring-1 ring-amber-400" /> Pending Hold
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-rose-100 ring-1 ring-rose-400" /> Blocked (Maintenance/Owner)
        </span>
      </div>

      {/* Monthly Calendar Grid + Selected Day Details */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-2">
          <div className="mb-2 grid grid-cols-7 text-center text-xs font-semibold uppercase text-slate-400">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <div key={`empty-${i}`} className="h-20 rounded-lg bg-slate-50/50" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = `${month}-${String(day).padStart(2, "0")}`;
              const summary = getDaySummary(iso);
              const isSelected = iso === selectedDate;

              let cellBg = "bg-emerald-50/70 border-emerald-200 hover:bg-emerald-100/70";
              let statusText =
                summary.total === 1
                  ? "Available"
                  : `${summary.availableCount}/${summary.total} avail`;

              if (summary.total > 0 && summary.availableCount === 0) {
                if (summary.blockedCount > 0 && summary.bookedCount === 0 && summary.pendingCount === 0) {
                  cellBg = "bg-rose-50 border-rose-200 hover:bg-rose-100/70";
                  statusText = "Blocked";
                } else if (summary.pendingCount > 0 && summary.bookedCount === 0) {
                  cellBg = "bg-amber-50 border-amber-200 hover:bg-amber-100/70";
                  statusText = "Pending";
                } else {
                  cellBg = "bg-sky-50 border-sky-200 hover:bg-sky-100/70";
                  statusText = summary.total === 1 ? "Booked" : "Full";
                }
              } else if (summary.bookedCount > 0 || summary.pendingCount > 0 || summary.blockedCount > 0) {
                cellBg = "bg-amber-50/50 border-amber-200 hover:bg-amber-100/50";
              }

              const firstNote = summary.unitStatuses.find((s) => s.state !== "available")?.note;

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedDate(iso)}
                  className={`flex h-20 flex-col justify-between rounded-lg border p-1.5 text-left transition ${cellBg} ${
                    isSelected ? "ring-2 ring-emerald-600" : ""
                  }`}
                >
                  <span className="text-xs font-bold text-slate-800">{day}</span>
                  <div className="space-y-0.5">
                    <div className="truncate text-[10px] font-semibold text-slate-700">
                      {statusText}
                    </div>
                    {firstNote && (
                      <div className="truncate text-[9px] text-slate-500">
                        {firstNote}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Day Inspector Panel */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <div className="text-xs font-semibold uppercase text-slate-400">
                Selected Date
              </div>
              <div className="text-lg font-bold text-slate-900">{selectedDate}</div>
            </div>
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
              {selectedDayInfo.availableCount}/{selectedDayInfo.total} Available
            </span>
          </div>

          <div className="mt-4 space-y-3">
            {selectedDayInfo.unitStatuses.map((item) => (
              <div
                key={item.unit.id}
                className="rounded-lg border border-slate-200 p-3 text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-slate-900">
                    {item.unit.name}
                  </div>
                  {item.state === "available" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" /> Available
                    </span>
                  ) : item.state === "blocked" ? (
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                      Blocked
                    </span>
                  ) : item.booking ? (
                    <BookingStatusBadge status={item.booking.status} />
                  ) : null}
                </div>
                <div className="mt-1.5 flex items-start gap-1.5 text-xs text-slate-600">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>{item.note}</span>
                </div>
                {item.isSameDayTurnover && (
                  <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                    Same-Day Turnover (11:00 AM → 2:00 PM • 3h cleaning • No late checkout)
                  </div>
                )}
                {item.state === "available" && (
                  <Link
                    href={`/bookings?new=1&unit_id=${item.unit.id}&check_in=${selectedDate}`}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" /> Book {item.unit.name.split(" (")[0]} →
                  </Link>
                )}
                {item.block && (
                  <button
                    onClick={() => handleDeleteBlock(item.block!.id)}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline"
                  >
                    <Trash2 className="h-3 w-3" /> Remove Block
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Block Dates Form with Notes */}
      <form
        onSubmit={handleCreateBlock}
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-6"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 sm:col-span-6">
          <Ban className="h-4 w-4 text-rose-600" /> Block Dates with Availability Note
        </div>
        <select
          required
          value={blockForm.rentable_unit_id}
          onChange={(e) => setBlockForm({ ...blockForm, rentable_unit_id: e.target.value })}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
        >
          <option value="">Select Property / Unit...</option>
          {allUnits.map((u) => (
            <option key={u.id} value={u.id}>
              {u.propertyName} — {u.name}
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
