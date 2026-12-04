"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarPlus,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Sparkles,
  XCircle,
} from "lucide-react";
import { formatPhp, pesosToCentavos } from "@/lib/money";
import { AlertBanner, BTN_SECONDARY, PageHeader } from "@/components/ui";

interface UnitQuoteOption {
  unit_id: string;
  property_id: string;
  property_name: string;
  unit_name: string;
  unit_code: string;
  bedrooms: number;
  max_guests: number;
  pricing_tiers: Array<{
    label: string;
    min_guests: number;
    max_guests: number;
    rooms_included?: number | null;
    weekday_rate_centavos: number;
    weekend_rate_centavos?: number | null;
  }>;
  capacity_ok: boolean;
  available: boolean;
  conflicts_count: number;
  quote: {
    nights: number;
    peakNights?: number;
    appliedTierLabel?: string | null;
    roomsIncluded?: number | null;
    nightsSubtotalCentavos: number;
    cleaningFeeCentavos: number;
    totalAmountCentavos: number;
  } | null;
  suggested_reply: string;
}

function getDefaultDates() {
  const now = new Date();
  const checkIn = now.toISOString().slice(0, 10);
  const next = new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10);
  return { checkIn, checkOut: next };
}

export default function FbIntakePage() {
  const defaults = getDefaultDates();
  const [showParser, setShowParser] = useState(false);
  const [rawText, setRawText] = useState("");
  const [guestName, setGuestName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [checkIn, setCheckIn] = useState(defaults.checkIn);
  const [checkOut, setCheckOut] = useState(defaults.checkOut);
  const [guestCount, setGuestCount] = useState("10");
  const [discountPhp, setDiscountPhp] = useState("0");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [options, setOptions] = useState<UnitQuoteOption[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [selectedTierLabel, setSelectedTierLabel] = useState<string>("");
  const [replyText, setReplyText] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const runQuote = useCallback(
    async (opts?: { fromRawText?: boolean }) => {
      setError(null);
      setSuccess(null);
      setLoading(true);
      try {
        const payload = opts?.fromRawText
          ? { raw_text: rawText }
          : {
              raw_text: "",
              guest_name: guestName || null,
              check_in_date: checkIn || null,
              check_out_date: checkOut || null,
              guest_count: Number(guestCount) || 10,
              discount_centavos: pesosToCentavos(discountPhp || "0"),
              rentable_unit_id: selectedUnitId || null,
              selected_tier_label: selectedTierLabel || null,
            };

        const res = await fetch("/api/v1/inquiries/parse-and-quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message ?? "Failed to compute quote");

        const data = json.data;
        setWarnings(data.extracted?.warnings ?? []);
        if (opts?.fromRawText) {
          setGuestName(data.resolved.guest_name ?? "");
          setPhone(data.resolved.phone ?? "");
          setEmail(data.resolved.email ?? "");
          if (data.resolved.check_in_date) setCheckIn(data.resolved.check_in_date);
          if (data.resolved.check_out_date) setCheckOut(data.resolved.check_out_date);
          if (data.resolved.guest_count) setGuestCount(String(data.resolved.guest_count));
        }

        const unitList: UnitQuoteOption[] = data.unit_options ?? [];
        setOptions(unitList);

        const recId =
          selectedUnitId && unitList.some((u) => u.unit_id === selectedUnitId)
            ? selectedUnitId
            : (data.resolved.recommended_unit_id ?? unitList[0]?.unit_id ?? "");
        setSelectedUnitId(recId);
        const chosen = unitList.find((u) => u.unit_id === recId) ?? unitList[0];
        setReplyText(chosen?.suggested_reply ?? "");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error calculating quote");
      } finally {
        setLoading(false);
      }
    },
    [rawText, guestName, checkIn, checkOut, guestCount, discountPhp, selectedUnitId, selectedTierLabel]
  );

  // Auto-calculate immediately when dates, pax, discount, or room package change
  useEffect(() => {
    if (!checkIn || !checkOut || checkOut <= checkIn) return;
    const t = setTimeout(() => {
      runQuote();
    }, 250);
    return () => clearTimeout(t);
  }, [checkIn, checkOut, guestCount, discountPhp, guestName, selectedTierLabel]); // eslint-disable-line react-hooks/exhaustive-deps

  function selectUnit(opt: UnitQuoteOption) {
    setSelectedUnitId(opt.unit_id);
    setSelectedTierLabel("");
    setReplyText(opt.suggested_reply);
    setCopied(false);
  }

  async function copyReply() {
    if (!replyText) return;
    await navigator.clipboard.writeText(replyText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function createBookingFromInquiry(status: "pending" | "confirmed") {
    setError(null);
    setSuccess(null);
    if (!selectedUnitId || !checkIn || !checkOut) {
      setError("Please select a villa and valid check-in / check-out dates first.");
      return;
    }
    if (!guestName.trim()) {
      setError("Please enter the guest's name before booking.");
      return;
    }
    if (!phone.trim() && !email.trim()) {
      setError("Please enter a phone number (or email) so we can save the guest record.");
      return;
    }

    setLoading(true);
    try {
      const guestRes = await fetch("/api/v1/guests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: guestName.trim(),
          phone: phone.trim() || null,
          email: email.trim() || null,
          internal_notes: "Created from FB Quick Quote",
        }),
      });
      const guestJson = await guestRes.json();
      if (!guestRes.ok) {
        throw new Error(guestJson?.error?.message ?? "Failed to save guest record");
      }

      const bookingRes = await fetch("/api/v1/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          rentable_unit_id: selectedUnitId,
          guest_id: guestJson.data.id,
          status,
          source: "facebook",
          check_in_date: checkIn,
          check_out_date: checkOut,
          guest_count: Number(guestCount) || 10,
          discount_centavos: pesosToCentavos(discountPhp || "0"),
          selected_tier_label: selectedTierLabel || null,
          special_requests: rawText.trim()
            ? `FB Inquiry: ${rawText.trim().slice(0, 300)}`
            : null,
        }),
      });
      const bookingJson = await bookingRes.json();
      if (!bookingRes.ok) {
        throw new Error(bookingJson?.error?.message ?? "Failed to create booking");
      }

      setSuccess(
        `Booking ${bookingJson.data.booking_ref} created as ${
          status === "pending" ? "24h Pending Hold" : "Confirmed"
        }!`
      );
      await runQuote();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create booking");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="FB Quick Quote"
        description="Pick dates & pax for instant Gold & Green Villa quotes, 1-click Copy FB Reply, and 1-click Booking."
        actions={
          <button
            type="button"
            onClick={() => setShowParser((v) => !v)}
            className={BTN_SECONDARY}
          >
            <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
            {showParser ? "Hide FB Text Parser" : "Paste FB Message"}
          </button>
        }
      />

      {error && <AlertBanner variant="error" message={error} />}
      {success && <AlertBanner variant="success" message={success} />}

      {/* Optional Collapsed Paste FB Message Parser */}
      {showParser && (
        <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3">
          <div className="text-xs font-semibold text-zinc-700">
            Paste Facebook Messenger Inquiry (auto-fills dates, pax &amp; phone)
          </div>
          <textarea
            rows={3}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="e.g., Hi! Available po ba Gold Villa on Dec 24-26 for 15 pax? Maria Santos 09171234567"
            className="w-full rounded-lg border border-zinc-300 p-2.5 text-sm focus:border-[#0F766E] focus:outline-none"
          />
          <button
            type="button"
            disabled={loading || !rawText.trim()}
            onClick={() => runQuote({ fromRawText: true })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" /> Extract Details &amp; Quote
          </button>
        </div>
      )}

      {/* Fast 1-Row Quick Calculator */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="grid gap-3 sm:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Check-in (2 PM)
            </label>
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
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Check-out (11 AM)
            </label>
            <input
              type="date"
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Guests (Pax)
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={guestCount}
              onChange={(e) => setGuestCount(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Discount (PHP)
            </label>
            <input
              value={discountPhp}
              onChange={(e) => setDiscountPhp(e.target.value)}
              placeholder="0"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Guest Name (optional)
            </label>
            <input
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="e.g. Maria"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {warnings.length > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{warnings.join(" • ")}</span>
          </div>
        )}
      </div>

      {/* Instant Villa Quotes + Copy FB Reply Split */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Instant Villa Availability & Rates */}
        <div className="space-y-3 lg:col-span-6">
          <h2 className="text-sm font-semibold text-zinc-900">
            Instant Availability &amp; Rates
          </h2>
          {options.length === 0 ? (
            <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center text-xs text-zinc-400">
              {loading ? "Calculating rates..." : "Select check-in and check-out dates above."}
            </div>
          ) : (
            <div className="space-y-3">
              {options.map((opt) => {
                const selected = opt.unit_id === selectedUnitId;
                return (
                  <button
                    key={opt.unit_id}
                    type="button"
                    onClick={() => selectUnit(opt)}
                    className={`w-full rounded-xl border p-4 text-left transition ${
                      selected
                        ? "border-[#0F766E] bg-teal-50/40 ring-1 ring-[#0F766E]"
                        : "border-zinc-200 bg-white hover:border-zinc-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-zinc-900">{opt.unit_name}</div>
                        <div className="mt-0.5 text-xs text-zinc-500">
                          Max {opt.max_guests} pax
                          {opt.quote?.appliedTierLabel ? ` • ${opt.quote.appliedTierLabel}` : ""}
                          {opt.quote?.roomsIncluded != null
                            ? ` (${opt.quote.roomsIncluded} of ${opt.bedrooms} Rooms Open)`
                            : ""}
                          {opt.quote?.peakNights ? ` • ${opt.quote.peakNights} Peak Night(s)` : ""}
                        </div>
                      </div>
                      <div className="text-right">
                        {opt.available && opt.capacity_ok ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" /> Available
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                            <XCircle className="h-3 w-3" />
                            {!opt.available ? "Booked / Blocked" : "Over Capacity"}
                          </span>
                        )}
                        {opt.quote && (
                          <div className="tabular-nums mt-1 text-base font-bold text-zinc-900">
                            {formatPhp(opt.quote.totalAmountCentavos)}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* Optional Room Package Override for the selected villa */}
              {(() => {
                const activeOpt = options.find((o) => o.unit_id === selectedUnitId);
                if (!activeOpt || activeOpt.pricing_tiers.length === 0) return null;
                return (
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Room Package ({activeOpt.unit_name})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedTierLabel("")}
                        className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                          selectedTierLabel === ""
                            ? "bg-zinc-900 text-white"
                            : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100"
                        }`}
                      >
                        Auto (by pax)
                      </button>
                      {activeOpt.pricing_tiers.map((t) => (
                        <button
                          key={t.label}
                          type="button"
                          onClick={() => setSelectedTierLabel(t.label)}
                          className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                            selectedTierLabel === t.label
                              ? "bg-[#0F766E] text-white"
                              : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
                          }`}
                        >
                          {t.label}
                          {t.rooms_included ? ` · ${t.rooms_included} Rooms` : ""}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* Right: Ready-to-Send FB Reply + 1-Click Book */}
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900">
              Ready-to-Send FB Messenger Reply
            </h2>
            <button
              type="button"
              onClick={copyReply}
              disabled={!replyText}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied!" : "Copy FB Reply"}
            </button>
          </div>

          <textarea
            rows={8}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-800 focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />

          <div className="border-t border-zinc-100 pt-4 space-y-3">
            <div className="text-xs font-semibold text-zinc-700">
              Want to lock these dates right now?
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                placeholder="Guest Full Name"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs"
              />
              <input
                placeholder="Guest Phone (e.g. 0917...)"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={loading || !selectedUnitId}
                onClick={() => createBookingFromInquiry("pending")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
              >
                <CalendarPlus className="h-3.5 w-3.5" /> Place 24h Hold
              </button>
              <button
                type="button"
                disabled={loading || !selectedUnitId}
                onClick={() => createBookingFromInquiry("confirmed")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Create Confirmed Booking
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
