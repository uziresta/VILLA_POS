"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Home,
  Sparkles,
  Users,
} from "lucide-react";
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
  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
  return { start, end, daysInMonth, firstWeekday, monthLabel, year: y, monthNum: m };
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
  const bannerGradient = isGoldVilla
    ? "from-[#1C1917] via-[#78350F] to-[#A16207]"
    : "from-[#1C1917] via-[#134E4A] to-[#0F766E]";
  const accentPill = isGoldVilla
    ? "bg-amber-400/15 text-amber-100 border-amber-300/35"
    : "bg-teal-400/15 text-teal-100 border-teal-300/35";

  // Build list of open dates for 1-click FB post caption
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
                `• ${t.label}: ${formatPhp(t.weekday_rate_centavos)}${
                  t.weekend_rate_centavos
                    ? ` (Wknd ${formatPhp(t.weekend_rate_centavos)})`
                    : ""
                }`
            )
            .join("\n")
        : `• Overnight Rate: ${formatPhp(selectedUnit.base_nightly_rate_centavos)}`;

    const caption = `${monthLabel.toUpperCase()} AVAILABILITY — ${selectedUnit.unit_name}\n(${selectedUnit.bedrooms} Rooms • Up to ${selectedUnit.max_guests} Pax • 22-Hour Stay: 2:00 PM Check-in / 11:00 AM Check-out)\n\nOPEN DATES: ${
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
    <div className="min-h-screen bg-[#FAFAF9] px-4 py-6">
      <div className="mx-auto max-w-3xl space-y-5">
        {/* Controls Toolbar (hidden in FB Screenshot Mode, except exit pill) */}
        {screenshotMode ? (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setScreenshotMode(false)}
              className="rounded-full bg-slate-900/80 px-4 py-1.5 text-xs font-semibold text-white shadow hover:bg-slate-900"
            >
              Exit Screenshot Mode
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              {units.map((u) => {
                const active = selectedUnit?.id === u.id;
                const gold = u.unit_name.toLowerCase().includes("gold");
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setSelectedUnitId(u.id)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      active
                        ? gold
                          ? "bg-amber-500 text-white shadow-xs"
                          : "bg-emerald-600 text-white shadow-xs"
                        : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {u.unit_name}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setMonth((m) => shiftMonth(m, -1))}
                  className="rounded-md p-1 text-slate-600 hover:bg-white"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-2 text-xs font-bold text-slate-700">{monthLabel}</span>
                <button
                  type="button"
                  onClick={() => setMonth((m) => shiftMonth(m, 1))}
                  className="rounded-md p-1 text-slate-600 hover:bg-white"
                  aria-label="Next month"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={copyFbCaption}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {copiedCaption ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedCaption ? "Caption Copied!" : "Copy FB Caption"}
              </button>
              <button
                type="button"
                onClick={() => setScreenshotMode(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Camera className="h-3.5 w-3.5" /> FB Screenshot Mode
              </button>
            </div>
          </div>
        )}

        {/* ================================================================
            FACEBOOK-READY AVAILABILITY POSTER CARD
           ================================================================ */}
        {selectedUnit && (
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
            {/* Branded Luxury Header */}
            <div className={`bg-gradient-to-br ${bannerGradient} px-6 py-7 text-white`}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-200/90">
                    <Sparkles className="h-3.5 w-3.5" /> {businessName} • Live Availability
                  </div>
                  <h1 className="font-display mt-1.5 text-3xl font-bold tracking-tight sm:text-4xl">
                    {selectedUnit.unit_name}
                  </h1>
                  <div className="mt-2.5 flex flex-wrap gap-2 text-xs font-semibold">
                    <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 ${accentPill}`}>
                      <Home className="h-3.5 w-3.5" /> {selectedUnit.bedrooms} Rooms • {selectedUnit.bathrooms} Baths
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 ${accentPill}`}>
                      <Users className="h-3.5 w-3.5" /> Up to {selectedUnit.max_guests} Pax
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 ${accentPill}`}>
                      <Clock className="h-3.5 w-3.5" /> 22h Stay • 2:00 PM In / 11:00 AM Out
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/20 bg-white/10 px-5 py-3 text-right backdrop-blur-xs">
                  <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200/90">
                    Calendar
                  </div>
                  <div className="font-display text-2xl font-bold">{monthLabel}</div>
                </div>
              </div>
            </div>

            {/* Calendar Body */}
            <div className="p-5 sm:p-6">
              {/* High-contrast Legend */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3.5 w-3.5 rounded-md border-2 border-emerald-400 bg-emerald-50" />
                    Available
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3.5 w-3.5 rounded-md bg-rose-500" />
                    Booked
                  </span>
                </div>
                <div className="text-xs font-semibold text-emerald-700">
                  {openDays.length} open date{openDays.length === 1 ? "" : "s"} left in {monthLabel}
                </div>
              </div>

              {/* Weekday Headers */}
              <div className="mb-2 grid grid-cols-7 text-center text-xs font-bold uppercase tracking-wider text-slate-400">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => (
                  <div
                    key={d}
                    className={`py-1 ${i === 5 || i === 6 ? "text-amber-600" : ""}`}
                  >
                    {d}
                  </div>
                ))}
              </div>

              {/* Days Grid */}
              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: firstWeekday }).map((_, i) => (
                  <div key={`e-${i}`} className="h-16 rounded-xl bg-slate-50/70" />
                ))}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const day = idx + 1;
                  const iso = `${month}-${String(day).padStart(2, "0")}`;
                  const busy = isDateUnavailable(selectedUnit.id, iso);
                  const dow = (firstWeekday + idx) % 7;
                  const isWeekend = dow === 5 || dow === 6;

                  return (
                    <div
                      key={iso}
                      className={`flex h-16 flex-col items-center justify-center rounded-xl border-2 transition ${
                        busy
                          ? "border-rose-500 bg-rose-500 text-white shadow-xs"
                          : isWeekend
                            ? "border-emerald-300 bg-emerald-50/90 text-emerald-950"
                            : "border-emerald-200 bg-white text-slate-900"
                      }`}
                    >
                      <span
                        className={`text-base font-extrabold leading-none ${
                          busy ? "line-through decoration-white/70" : ""
                        }`}
                      >
                        {day}
                      </span>
                      <span
                        className={`mt-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                          busy
                            ? "bg-rose-700/60 text-white"
                            : isWeekend
                              ? "bg-emerald-200/80 text-emerald-900"
                              : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {busy ? "Booked" : "Open"}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Pax Rate Bar inside the Poster */}
              {selectedUnit.pricing_tiers.length > 0 && (
                <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Overnight 22-Hour Rates (PHP)
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {selectedUnit.pricing_tiers.map((t, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-center"
                      >
                        <div className="text-xs font-bold text-slate-700">{t.label}</div>
                        <div className="mt-0.5 text-sm font-extrabold text-emerald-700">
                          {formatPhp(t.weekday_rate_centavos)}
                        </div>
                        {t.weekend_rate_centavos != null && (
                          <div className="text-[10px] font-medium text-amber-700">
                            Fri–Sat: {formatPhp(t.weekend_rate_centavos)}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Branded Poster Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-800 bg-[#1C1917] px-6 py-4 text-xs text-stone-100">
              <span className="font-semibold tracking-wide text-amber-200">
                Message us on Facebook to reserve your date!
              </span>
              <span className="text-stone-400">Updated: {updatedLabel}</span>
            </div>
          </div>
        )}

        {/* Guest Rate Estimator (hidden in FB Screenshot Mode) */}
        {selectedUnit && !screenshotMode && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Estimate Your Stay &amp; Message Us on Facebook
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-slate-500">Check-in (2:00 PM)</label>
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
                <label className="mb-1 block text-xs text-slate-500">Check-out (11:00 AM)</label>
                <input
                  type="date"
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">
                  Guests (Max {selectedUnit.max_guests})
                </label>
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
                  {copiedInquiry ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copiedInquiry ? "Copied for Facebook!" : "Copy Inquiry for FB Messenger"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
