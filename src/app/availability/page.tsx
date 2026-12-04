"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
} from "lucide-react";
import { getManilaTodayIso } from "@/lib/money";

interface PublicUnit {
  id: string;
  property_name: string;
  unit_name: string;
  max_guests: number;
  bedrooms: number;
  bathrooms: number;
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
  const defaultYm = getManilaTodayIso().slice(0, 7);
  const [month, setMonth] = useState(defaultYm);
  const [businessName, setBusinessName] = useState("Gold & Green Villas");
  const [units, setUnits] = useState<PublicUnit[]>([]);
  const [unavailable, setUnavailable] = useState<UnavailableRange[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState("");
  const [screenshotMode, setScreenshotMode] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [savingImage, setSavingImage] = useState(false);
  const [savedImage, setSavedImage] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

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

  const openDays: number[] = [];
  if (selectedUnit) {
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${month}-${String(day).padStart(2, "0")}`;
      if (!isDateUnavailable(selectedUnit.id, iso)) openDays.push(day);
    }
  }

  async function copyFbCaption() {
    if (!selectedUnit) return;
    const caption = `${monthLabel.toUpperCase()} AVAILABILITY — ${selectedUnit.unit_name}\n(${selectedUnit.bedrooms} Rooms • Up to ${selectedUnit.max_guests} Pax • 22-Hour Stay: 2:00 PM In / 11:00 AM Out)\n\nOPEN DATES: ${
      openDays.length > 0 ? openDays.join(", ") : "Fully Booked"
    }\n\nMessage us here on Facebook for rates and to reserve your date!`;

    await navigator.clipboard.writeText(caption);
    setCopiedCaption(true);
    setTimeout(() => setCopiedCaption(false), 2000);
  }

  async function downloadScreenshot() {
    if (!cardRef.current || !selectedUnit || savingImage) return;
    setSavingImage(true);
    setDownloadError(null);
    try {
      const dataUrl = await toPng(cardRef.current, {
        pixelRatio: 2,
        cacheBust: true,
      });
      const slug = selectedUnit.unit_name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const link = document.createElement("a");
      link.download = `${slug || "villa"}-${month}-availability.png`;
      link.href = dataUrl;
      link.click();
      setSavedImage(true);
      setTimeout(() => setSavedImage(false), 2000);
    } catch {
      setDownloadError("Unable to save screenshot image. Please try again.");
    } finally {
      setSavingImage(false);
    }
  }

  const updatedLabel = new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "Asia/Manila",
  }).format(new Date());

  return (
    <div className="min-h-screen bg-[#F5F4F0] px-4 py-8">
      <div className="mx-auto max-w-xl space-y-6">
        {/* Clean Floating Toolbar (hidden in FB Screenshot Mode) */}
        {screenshotMode ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={downloadScreenshot}
              disabled={savingImage}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0F766E] px-4 py-1.5 text-xs font-semibold text-white shadow-md hover:bg-[#115E59] disabled:opacity-60"
            >
              {savedImage ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {savingImage ? "Saving..." : savedImage ? "Saved PNG" : "Save PNG"}
            </button>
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
                onClick={downloadScreenshot}
                disabled={savingImage || !selectedUnit}
                className="inline-flex items-center gap-1 rounded-full bg-[#0F766E] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#115E59] disabled:opacity-60"
              >
                {savedImage ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <Download className="h-3 w-3" />
                )}
                {savingImage ? "Saving..." : savedImage ? "Saved" : "Save PNG"}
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

        {downloadError && (
          <p className="text-center text-xs font-medium text-rose-600">
            {downloadError}
          </p>
        )}

        {/* ================================================================
            EDITORIAL FACEBOOK 4:5 PORTRAIT POSTER CARD
           ================================================================ */}
        {selectedUnit && (
          <div
            ref={cardRef}
            className="overflow-hidden rounded-[28px] border border-stone-200/90 bg-white shadow-xl"
          >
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
      </div>
    </div>
  );
}
