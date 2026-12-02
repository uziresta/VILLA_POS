"use client";

import { useCallback, useEffect, useState } from "react";
import { Ban, Trash2 } from "lucide-react";
import { BookingStatusBadge } from "@/components/StatusBadge";
import type { Booking, CalendarBlock, Property } from "@/lib/types";

function getMonthBounds(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const start = `${ym}-01`;
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  return { start, end: next };
}

export default function CalendarPage() {
  const now = new Date();
  const defaultYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [month, setMonth] = useState(defaultYm);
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

  const allUnits = properties.flatMap((p) =>
    (p.rentable_units ?? []).map((u) => ({
      ...u,
      propertyName: p.name,
    }))
  );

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
    setBlockForm({ rentable_unit_id: "", start_date: "", end_date: "", reason: "maintenance", notes: "" });
    load();
  }

  async function handleDeleteBlock(blockId: string) {
    const res = await fetch(`/api/v1/calendar-blocks/${blockId}`, { method: "DELETE" });
    if (res.ok) load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Availability Calendar</h1>
          <p className="text-sm text-slate-500">
            Combined view of active holds, confirmed bookings, and manual date blocks.
          </p>
        </div>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        />
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <form
        onSubmit={handleCreateBlock}
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-6"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 sm:col-span-6">
          <Ban className="h-4 w-4 text-rose-600" /> Block Dates Manually (Prevents New Bookings)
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
      </form>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5 text-sm font-semibold text-slate-900">
            Bookings in {month} ({bookings.length})
          </div>
          <div className="divide-y divide-slate-100">
            {bookings.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-400">
                No active bookings for this month.
              </div>
            ) : (
              bookings.map((b) => (
                <div key={b.id} className="flex items-center justify-between px-5 py-3 text-sm">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {b.property?.name} — {b.rentable_unit?.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {b.booking_ref} • {b.guest?.full_name} • {b.check_in_date} → {b.check_out_date}
                    </div>
                  </div>
                  <BookingStatusBadge status={b.status} />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5 text-sm font-semibold text-slate-900">
            Manual Date Blocks in {month} ({blocks.length})
          </div>
          <div className="divide-y divide-slate-100">
            {blocks.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-400">
                No blocked dates for this month.
              </div>
            ) : (
              blocks.map((blk) => (
                <div key={blk.id} className="flex items-center justify-between px-5 py-3 text-sm">
                  <div>
                    <div className="font-semibold capitalize text-slate-900">
                      {blk.reason.replace("_", " ")}
                    </div>
                    <div className="text-xs text-slate-500">
                      {blk.start_date} → {blk.end_date} {blk.notes ? `• ${blk.notes}` : ""}
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteBlock(blk.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Remove block"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
