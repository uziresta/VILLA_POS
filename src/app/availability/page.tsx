"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Check, Copy } from "lucide-react";
import { computeBookingQuote, formatPhp } from "@/lib/money";
import type { PaxPricingTier } from "@/lib/types";

interface PublicUnit {
  id: string;
  property_name: string;
  unit_name: string;
  max_guests: number;
  bedrooms: number;
  bathrooms: number;
  base_nightly_rate_centavos: number;
  weekend_nightly_rate_centavos: number | null;
  cleaning_fee_centavos: number;
  extra_guest_fee_centavos: number;
  pricing_tiers: PaxPricingTier[];
  check_in_time: string;
  check_out_time: string;
}

interface UnavailableRange {
  unit_id: string;
  start_date: string;
  end_date: string;
}

function getMonthMeta(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const start = `${ym}-01`;
  const end = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  return { start, end, daysInMonth, firstWeekday };
}

export default function PublicAvailabilityPage() {
  const now = new Date();
  const defaultYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [month, setMonth] = useState(defaultYm);
  const [businessName, setBusinessName] = useState("VILLA_POS");
  const [units, setUnits] = useState<PublicUnit[]>([]);
  const [unavailable, setUnavailable] = useState<UnavailableRange[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [pax, setPax] = useState("2");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const { start, end } = getMonthMeta(month);
    const res = await fetch(`/api/public/availability?start=${start}&end=${end}`);
    const json = await res.json();
    if (!res.ok) return;
    setBusinessName(json.data.business_name ?? "VILLA_POS");
    const list: PublicUnit[] = json.data.units ?? [];
    setUnits(list);
    setUnavailable(json.data.unavailable ?? []);
    if (list.length > 0 && !selectedUnitId) {
      setSelectedUnitId(list[0].id);
    }
  }, [month, selectedUnitId]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedUnit = units.find((u) => u.id === selectedUnitId) ?? units[0];
  const { daysInMonth, firstWeekday } = getMonthMeta(month);

  function isDateUnavailable(unitId: string, iso: string): boolean {
    return unavailable.some(
      (r) => r.unit_id === unitId && r.start_date <= iso && r.end_date > iso
    );
  }

  let estimateText = "";
  let quoteTotal: string | null = null;
  if (selectedUnit && checkIn && checkOut && checkOut > checkIn) {
    try {
      const q = computeBookingQuote({
        checkInDate: checkIn,
        checkOutDate: checkOut,
        baseNightlyRateCentavos: selectedUnit.base_nightly_rate_centavos,
        weekendNightlyRateCentavos: selectedUnit.weekend_nightly_rate_centavos,
        cleaningFeeCentavos: selectedUnit.cleaning_fee_centavos,
        extraGuestFeePerNightCentavos: selectedUnit.extra_guest_fee_centavos,
        guestCount: Number(pax) || 10,
        pricingTiers: selectedUnit.pricing_tiers,
      });
      quoteTotal = formatPhp(q.totalAmountCentavos);
      estimateText = `Hi! I'd like to inquire about ${selectedUnit.property_name} — ${selectedUnit.unit_name} for ${checkIn} to ${checkOut} (${q.nights} nights, 2:00 PM check-in / 11:00 AM check-out) for ${pax} pax${q.appliedTierLabel ? ` (${q.appliedTierLabel})` : ""}. Estimated total: ${quoteTotal}. Is it still available?`;
    } catch {
      quoteTotal = null;
    }
  }

  async function copyInquiry() {
    if (!estimateText) return;
    await navigator.clipboard.writeText(estimateText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">{businessName}</h1>
              <p className="text-xs text-slate-500">
                22-Hour Stay (Check-in 2:00 PM • Check-out 11:00 AM) • Message us on Facebook to book
              </p>
            </div>
          </div>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        {/* Unit Selector */}
        <div className="grid gap-3 sm:grid-cols-2">
          {units.map((u) => {
            const active = selectedUnit?.id === u.id;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => setSelectedUnitId(u.id)}
                className={`rounded-xl border p-4 text-left transition ${
                  active
                    ? "border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-600"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="font-semibold text-slate-900">
                  {u.property_name} — {u.unit_name}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  Up to {u.max_guests} guests • {u.bedrooms} BR • {u.bathrooms} BA
                </div>
                <div className="mt-2 text-xs font-semibold text-emerald-700">
                  From {formatPhp(u.base_nightly_rate_centavos)}/night
                </div>
              </button>
            );
          })}
        </div>

        {/* Read-Only Calendar */}
        {selectedUnit && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                {selectedUnit.property_name} — {selectedUnit.unit_name}
              </h2>
              <div className="flex items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-sm bg-emerald-100 ring-1 ring-emerald-400" />
                  Available
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-sm bg-rose-100 ring-1 ring-rose-400" />
                  Unavailable
                </span>
              </div>
            </div>

            <div className="mb-2 grid grid-cols-7 text-center text-xs font-semibold uppercase text-slate-400">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: firstWeekday }).map((_, i) => (
                <div key={`e-${i}`} className="h-14 rounded-lg bg-slate-50" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const iso = `${month}-${String(day).padStart(2, "0")}`;
                const busy = isDateUnavailable(selectedUnit.id, iso);
                return (
                  <div
                    key={iso}
                    className={`flex h-14 flex-col items-center justify-center rounded-lg border text-xs ${
                      busy
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-emerald-200 bg-emerald-50/70 text-emerald-800"
                    }`}
                  >
                    <span className="font-bold">{day}</span>
                    <span className="text-[10px]">{busy ? "Booked" : "Open"}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Guest Rate Estimator & Copy for FB */}
        {selectedUnit && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Estimate Your Stay & Message Us on Facebook
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-slate-500">Check-in</label>
                <input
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
                <label className="mb-1 block text-xs text-slate-500">Check-out</label>
                <input
                  type="date"
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">Guests (Max {selectedUnit.max_guests})</label>
                <input
                  type="number"
                  min={1}
                  max={selectedUnit.max_guests}
                  value={pax}
                  onChange={(e) => setPax(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {quoteTotal && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 p-4">
                <div>
                  <div className="text-xs text-emerald-700">Estimated Total</div>
                  <div className="text-xl font-bold text-emerald-900">{quoteTotal}</div>
                </div>
                <button
                  type="button"
                  onClick={copyInquiry}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? "Copied for Facebook!" : "Copy Inquiry for FB Messenger"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
