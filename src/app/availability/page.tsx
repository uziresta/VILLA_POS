"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
} from "lucide-react";
import { computeBookingQuote, formatPhp } from "@/lib/money";
import type { PaxPricingTier, PeakDateRange } from "@/lib/types";

interface PublicUnit {
  id: string;
  property_name: string;
  unit_name: string;
  max_guests: number;
  bedrooms: number;
  bathrooms: number;
  base_nightly_rate_centavos: number;
  weekend_nightly_rate_centavos: number | null;
  holiday_nightly_rate_centavos: number | null;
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
  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
  return { start, end, daysInMonth, firstWeekday, monthLabel };
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default function PublicAvailabilityPage() {
  const now = new Date();
  const defaultYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [month, setMonth] = useState(defaultYm);
  const [businessName, setBusinessName] = useState("Gold & Green Villas");
  const [peakDates, setPeakDates] = useState<PeakDateRange[]>([]);
  const [units, setUnits] = useState<PublicUnit[]>([]);
  const [unavailable, setUnavailable] = useState<UnavailableRange[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState("");
  const [screenshotMode, setScreenshotMode] = useState(false);
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [pax, setPax] = useState("10");
  const [copiedInquiry, setCopiedInquiry] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);

  const load = useCallback(async () => {
    const { start, end } = getMonthMeta(month);
    const res = await fetch(`/api/public/availability?start=${start}&end=${end}`);
    const json = await res.json();
    if (!res.ok) return;
    setBusinessName(json.data.business_name ?? "Gold & Green Villas");
    setPeakDates(Array.isArray(json.data.peak_dates) ? json.data.peak_dates : []);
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
  const { daysInMonth, firstWeekday, monthLabel } = getMonthMeta(month);

  function isDateUnavailable(unitId: string, iso: string): boolean {
    return unavailable.some(
      (r) => r.unit_id === unitId && r.start_date <= iso && r.end_date > iso
    );
  }

  const isGoldVilla = selectedUnit?.unit_name.toLowerCase().includes("gold");

  const openDays: number[] = [];
  if (selectedUnit) {
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${month}-${String(day).padStart(2, "0")}`;
      if (!isDateUnavailable(selectedUnit.id, iso)) openDays.push(day);
    }
  }

  async function copyFbCaption() {
    if (!selectedUnit) return;
    const tiersText =
      selectedUnit.pricing_tiers.length > 0
        ? selectedUnit.pricing_tiers
            .map(
              (t) =>
                `• ${t.label}${t.rooms_included ? ` (${t.rooms_included} Rooms)` : ""}: ${formatPhp(t.weekday_rate_centavos)}${
                  t.weekend_rate_centavos
                    ? ` (Fri–Sun ${formatPhp(t.weekend_rate_centavos)})`
                    : ""
                }`
            )
            .join("\n")
        : `• Overnight Rate: ${formatPhp(selectedUnit.base_nightly_rate_centavos)}`;

    const caption = `${monthLabel.toUpperCase()} AVAILABILITY — ${selectedUnit.unit_name}\n(${selectedUnit.bedrooms} Rooms • Up to ${selectedUnit.max_guests} Pax • 22-Hour Stay: 2:00 PM In / 11:00 AM Out)\n\nOPEN DATES: ${
      openDays.length > 0 ? openDays.join(", ") : "Fully Booked"
    }\n\nRATES:\n${tiersText}\n\nMessage us here on Facebook to reserve your date!`;

    await navigator.clipboard.writeText(caption);
    setCopiedCaption(true);
    setTimeout(() => setCopiedCaption(false), 2000);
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
        holidayNightlyRateCentavos: selectedUnit.holiday_nightly_rate_centavos,
        peakDates,
        cleaningFeeCentavos: selectedUnit.cleaning_fee_centavos,
        extraGuestFeePerNightCentavos: selectedUnit.extra_guest_fee_centavos,
        guestCount: Number(pax) || 10,
        pricingTiers: selectedUnit.pricing_tiers,
      });
      quoteTotal = formatPhp(q.totalAmountCentavos);
      estimateText = `Hi! I'd like to inquire about ${selectedUnit.unit_name} for ${checkIn} to ${checkOut} (${q.nights} night(s), 2:00 PM check-in / 11:00 AM check-out) for ${pax} pax${
        q.appliedTierLabel ? ` (${q.appliedTierLabel})` : ""
      }. Estimated total: ${quoteTotal}. Is it still available?`;
    } catch {
      quoteTotal = null;
    }
  }

  async function copyInquiry() {
    if (!estimateText) return;
    await navigator.clipboard.writeText(estimateText);
    setCopiedInquiry(true);
    setTimeout(() => setCopiedInquiry(false), 1800);
  }

  const updatedLabel = new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(now);

  return (
    <div className="min-h-screen bg-[#F5F4F0] px-4 py-8">
      <div className="mx-auto max-w-xl space-y-6">
        {/* Clean Floating Toolbar (hidden in FB Screenshot Mode) */}
        {screenshotMode ? (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setScreenshotMode(false)}
              className="rounded-full bg-[#1C1917] px-4 py-1.5 text-xs font-semibold text-white shadow-md hover:bg-stone-800"
            >
              Exit Screenshot Mode
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-3xl border border-stone-200 bg-white px-3 py-2 shadow-2xs">
            <div className="flex flex-wrap items-center gap-1">
              {units.map((u) => {
                const active = selectedUnit?.id === u.id;
                const gold = u.unit_name.toLowerCase().includes("gold");
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setSelectedUnitId(u.id)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? gold
                          ? "bg-[#A16207] text-white"
                          : "bg-[#0F766E] text-white"
                        : "text-stone-600 hover:bg-stone-100"
                    }`}
                  >
                    {u.unit_name.split(" (")[0]}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <div className="inline-flex items-center rounded-full border border-stone-200 bg-stone-50 px-1 py-0.5">
                <button
                  type="button"
                  onClick={() => setMonth((m) => shiftMonth(m, -1))}
                  className="rounded-full p-1 text-stone-600 hover:bg-white"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-2 text-[11px] font-semibold text-stone-700">
                  {monthLabel.split(" ")[0]}
                </span>
                <button
                  type="button"
                  onClick={() => setMonth((m) => shiftMonth(m, 1))}
                  className="rounded-full p-1 text-stone-600 hover:bg-white"
                  aria-label="Next month"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={copyFbCaption}
                className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-3 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
              >
                {copiedCaption ? (
                  <Check className="h-3 w-3 text-[#0F766E]" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copiedCaption ? "Copied" : "Caption"}
              </button>
              <button
                type="button"
                onClick={() => setScreenshotMode(true)}
                className="inline-flex items-center gap-1 rounded-full bg-[#1C1917] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-stone-800"
              >
                <Camera className="h-3 w-3" /> Screenshot
              </button>
            </div>
          </div>
        )}

        {/* ================================================================
            EDITORIAL FACEBOOK 4:5 PORTRAIT POSTER CARD
           ================================================================ */}
        {selectedUnit && (
          <div className="overflow-hidden rounded-[28px] border border-stone-200/90 bg-white shadow-xl">
            {/* Editorial Luxury Top Band */}
            <div
              className={`px-8 py-8 text-center text-white ${
                isGoldVilla
                  ? "bg-gradient-to-b from-[#1C1917] to-[#451A03]"
                  : "bg-gradient-to-b from-[#1C1917] to-[#134E4A]"
              }`}
            >
              <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-amber-300/90">
                {businessName} • Availability
              </p>
              <h1 className="font-display mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                {selectedUnit.unit_name}
              </h1>
              <p className="mt-2 text-xs text-stone-300">
                {selectedUnit.bedrooms} Rooms • Up to {selectedUnit.max_guests} Pax • 22-Hour Stay (2 PM In / 11 AM Out)
              </p>
            </div>

            {/* Minimalist Calendar Section */}
            <div className="px-7 py-7">
              <div className="mb-5 flex items-baseline justify-between border-b border-stone-100 pb-3">
                <h2 className="font-display text-2xl font-bold text-[#1C1917]">
                  {monthLabel}
                </h2>
                <div className="flex items-center gap-4 text-[11px] font-medium text-stone-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full border border-stone-300 bg-white" />
                    Open
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                    Booked
                  </span>
                </div>
              </div>

              {/* Weekday Letters */}
              <div className="mb-2 grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-widest text-stone-400">
                {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                  <div key={i} className={`py-1 ${i === 0 || i === 5 || i === 6 ? "text-[#A16207]" : ""}`}>
                    {d}
                  </div>
                ))}
              </div>

              {/* Clean Circular Date Grid */}
              <div className="grid grid-cols-7 gap-y-2 text-center">
                {Array.from({ length: firstWeekday }).map((_, i) => (
                  <div key={`e-${i}`} className="h-11" />
                ))}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const day = idx + 1;
                  const iso = `${month}-${String(day).padStart(2, "0")}`;
                  const busy = isDateUnavailable(selectedUnit.id, iso);
                  const dow = (firstWeekday + idx) % 7;
                  const isWeekend = dow === 5 || dow === 6 || dow === 0;

                  return (
                    <div key={iso} className="flex h-11 items-center justify-center">
                      <span
                        className={`tabular-nums inline-flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold ${
                          busy
                            ? "bg-rose-500 text-white line-through decoration-white/70"
                            : isWeekend
                              ? "border border-amber-300 bg-amber-50/70 text-[#1C1917]"
                              : "text-[#1C1917]"
                        }`}
                      >
                        {day}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Clean Horizontal Rate Bar */}
              {selectedUnit.pricing_tiers.length > 0 ? (
                <div
                  className={`mt-7 grid divide-x divide-stone-200 rounded-2xl border border-stone-200 bg-[#FAFAF9] py-3.5 text-center ${
                    selectedUnit.pricing_tiers.length === 1
                      ? "grid-cols-1"
                      : selectedUnit.pricing_tiers.length === 2
                        ? "grid-cols-2"
                        : "grid-cols-3"
                  }`}
                >
                  {selectedUnit.pricing_tiers.slice(0, 3).map((t, i) => (
                    <div key={i} className="px-2">
                      <div className="text-[11px] font-semibold text-stone-500">{t.label}</div>
                      {t.rooms_included != null && (
                        <div className="text-[10px] font-medium text-[#0F766E]">
                          {t.rooms_included} Rooms Open
                        </div>
                      )}
                      <div className="tabular-nums mt-0.5 text-sm font-bold text-[#1C1917]">
                        {formatPhp(t.weekday_rate_centavos)}
                      </div>
                      {t.weekend_rate_centavos != null && (
                        <div className="tabular-nums text-[10px] font-medium text-[#A16207]">
                          Fri–Sun {formatPhp(t.weekend_rate_centavos)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  className={`mt-7 grid divide-x divide-stone-200 rounded-2xl border border-stone-200 bg-[#FAFAF9] py-3.5 text-center ${
                    selectedUnit.weekend_nightly_rate_centavos != null
                      ? "grid-cols-2"
                      : "grid-cols-1"
                  }`}
                >
                  <div className="px-2">
                    <div className="text-[11px] font-semibold text-stone-500">Mon–Thu Rate</div>
                    <div className="tabular-nums mt-0.5 text-sm font-bold text-[#1C1917]">
                      {formatPhp(selectedUnit.base_nightly_rate_centavos)}
                    </div>
                  </div>
                  {selectedUnit.weekend_nightly_rate_centavos != null && (
                    <div className="px-2">
                      <div className="text-[11px] font-semibold text-stone-500">Fri–Sun Rate</div>
                      <div className="tabular-nums mt-0.5 text-sm font-bold text-[#A16207]">
                        {formatPhp(selectedUnit.weekend_nightly_rate_centavos)}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Minimal Luxury Footer */}
            <div className="flex items-center justify-between border-t border-stone-100 bg-[#1C1917] px-7 py-4 text-xs">
              <span className="font-medium text-amber-200">
                Message us on Facebook to book
              </span>
              <span className="text-stone-400">Updated {updatedLabel}</span>
            </div>
          </div>
        )}

        {/* Guest Rate Estimator (hidden in Screenshot Mode) */}
        {selectedUnit && !screenshotMode && (
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-2xs space-y-4">
            <h3 className="font-display text-base font-bold text-[#1C1917]">
              Quick Rate Estimator
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-stone-500">Check-in (2 PM)</label>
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
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-stone-500">Check-out (11 AM)</label>
                <input
                  type="date"
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-stone-500">
                  Pax (Max {selectedUnit.max_guests})
                </label>
                <input
                  type="number"
                  min={1}
                  max={selectedUnit.max_guests}
                  value={pax}
                  onChange={(e) => setPax(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {quoteTotal && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50/80 px-4 py-3.5">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-900">
                    Estimated Total
                  </div>
                  <div className="tabular-nums text-xl font-bold text-[#1C1917]">
                    {quoteTotal}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={copyInquiry}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1C1917] px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800"
                >
                  {copiedInquiry ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedInquiry ? "Copied!" : "Copy Inquiry for FB"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
