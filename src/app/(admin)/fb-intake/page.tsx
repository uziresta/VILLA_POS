"use client";

import { useState } from "react";
import {
  AlertCircle,
  CalendarPlus,
  Check,
  CheckCircle2,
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
  max_guests: number;
  capacity_ok: boolean;
  available: boolean;
  conflicts_count: number;
  quote: {
    nights: number;
    nightsSubtotalCentavos: number;
    cleaningFeeCentavos: number;
    totalAmountCentavos: number;
  } | null;
  suggested_reply: string;
}

export default function FbIntakePage() {
  const [rawText, setRawText] = useState("");
  const [guestName, setGuestName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guestCount, setGuestCount] = useState("2");
  const [discountPhp, setDiscountPhp] = useState("0");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [options, setOptions] = useState<UnitQuoteOption[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [replyText, setReplyText] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function runParseAndQuote(useManualOverrides = false) {
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const payload = useManualOverrides
        ? {
            raw_text: rawText,
            guest_name: guestName || null,
            check_in_date: checkIn || null,
            check_out_date: checkOut || null,
            guest_count: Number(guestCount) || 2,
            discount_centavos: pesosToCentavos(discountPhp || "0"),
            rentable_unit_id: selectedUnitId || null,
          }
        : { raw_text: rawText };

      const res = await fetch("/api/v1/inquiries/parse-and-quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to parse inquiry");

      const data = json.data;
      setWarnings(data.extracted?.warnings ?? []);
      if (!useManualOverrides) {
        setGuestName(data.resolved.guest_name ?? "");
        setPhone(data.resolved.phone ?? "");
        setEmail(data.resolved.email ?? "");
        setCheckIn(data.resolved.check_in_date ?? "");
        setCheckOut(data.resolved.check_out_date ?? "");
        setGuestCount(String(data.resolved.guest_count ?? 2));
      }

      const unitList: UnitQuoteOption[] = data.unit_options ?? [];
      setOptions(unitList);

      const recId = data.resolved.recommended_unit_id ?? unitList[0]?.unit_id ?? "";
      setSelectedUnitId(recId);
      const chosen = unitList.find((u) => u.unit_id === recId) ?? unitList[0];
      setReplyText(chosen?.suggested_reply ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error parsing inquiry");
    } finally {
      setLoading(false);
    }
  }

  function selectUnit(opt: UnitQuoteOption) {
    setSelectedUnitId(opt.unit_id);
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
      setError("Please select a unit and valid check-in / check-out dates first.");
      return;
    }
    if (!guestName.trim() || (!phone.trim() && !email.trim())) {
      setError("Please enter the guest's name and either a phone number or email.");
      return;
    }

    try {
      // 1. Create guest record
      const gRes = await fetch("/api/v1/guests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: guestName.trim(),
          phone: phone.trim() || null,
          email: email.trim() || null,
          internal_notes: "Created via FB Quick Quote",
        }),
      });
      const gJson = await gRes.json();
      if (!gRes.ok) throw new Error(gJson?.error?.message ?? "Failed to create guest");

      // 2. Create booking with source = 'facebook'
      const bRes = await fetch("/api/v1/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          rentable_unit_id: selectedUnitId,
          guest_id: gJson.data.id,
          status,
          source: "facebook",
          check_in_date: checkIn,
          check_out_date: checkOut,
          guest_count: Number(guestCount) || 2,
          discount_centavos: pesosToCentavos(discountPhp || "0"),
          internal_notes: rawText ? `FB Inquiry: ${rawText.slice(0, 300)}` : null,
        }),
      });
      const bJson = await bRes.json();
      if (!bRes.ok) throw new Error(bJson?.error?.message ?? "Failed to create booking");

      setSuccess(
        `Created ${status.toUpperCase()} Facebook booking ${bJson.data.booking_ref} (${formatPhp(bJson.data.total_amount_centavos)})!`
      );
      runParseAndQuote(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create booking");
    }
  }

  function loadSample() {
    setRawText(
      "Hi ma'am available ba Gold Villa Dec 15-16 for 20 pax? Name: Juan Cruz 0917-555-1234"
    );
  }

  const selectedOption = options.find((o) => o.unit_id === selectedUnitId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="FB Quick Quote & Booking"
        description="Paste a Facebook Messenger inquiry to check availability, copy a PHP quote reply, or book in 1 click."
        actions={
          <button type="button" onClick={loadSample} className={BTN_SECONDARY}>
            Load Sample FB Chat
          </button>
        }
      />

      {error && <AlertBanner variant="error" message={error} />}
      {success && <AlertBanner variant="success" message={success} />}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: Paste & Extracted Fields */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-500">
              1. Paste Guest&apos;s Facebook Message
            </label>
            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="e.g. Hi ma'am, available ba Main Villa Dec 15-17 for 8 pax? Juan Cruz 0917..."
              className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
            <button
              type="button"
              disabled={loading || !rawText.trim()}
              onClick={() => runParseAndQuote(false)}
              className="mt-2 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {loading ? "Checking..." : "Parse & Check Availability"}
            </button>
          </div>

          {warnings.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <div className="mb-1 flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-3.5 w-3.5" /> Review Extracted Details:
              </div>
              {warnings.map((w, i) => (
                <div key={i}>• {w}</div>
              ))}
            </div>
          )}

          <div className="border-t border-slate-100 pt-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-slate-500">
                2. Confirm / Edit Details
              </span>
              <button
                type="button"
                onClick={() => runParseAndQuote(true)}
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                Recalculate Quote →
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                placeholder="Guest Full Name"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Phone (+639...)"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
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
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="date"
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={1}
                placeholder="Guests (pax)"
                value={guestCount}
                onChange={(e) => setGuestCount(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                placeholder="Email (optional)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Discount (PHP, optional — e.g. 1000)"
                value={discountPhp}
                onChange={(e) => setDiscountPhp(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
              />
            </div>
          </div>
        </div>

        {/* Right: Availability Results + Copyable FB Reply + 1-Click Book */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3 text-xs font-semibold uppercase text-slate-500">
              3. Unit Availability & Live PHP Quotes
            </div>
            {options.length === 0 ? (
              <p className="text-sm text-slate-400">
                Paste a Facebook message or pick dates and click &ldquo;Parse & Check Availability&rdquo;.
              </p>
            ) : (
              <div className="space-y-2">
                {options.map((opt) => {
                  const isSelected = opt.unit_id === selectedUnitId;
                  return (
                    <button
                      key={opt.unit_id}
                      type="button"
                      onClick={() => selectUnit(opt)}
                      className={`flex w-full items-center justify-between rounded-lg border p-3 text-left transition ${
                        isSelected
                          ? "border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-600"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          {opt.property_name} — {opt.unit_name}
                        </div>
                        <div className="text-xs text-slate-500">
                          Max {opt.max_guests} pax
                          {opt.quote ? ` • ${opt.quote.nights} night(s)` : ""}
                        </div>
                      </div>
                      <div className="text-right">
                        {opt.available && opt.capacity_ok ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" /> Available
                          </span>
                        ) : !opt.available ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                            <XCircle className="h-3 w-3" /> Occupied/Blocked
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            Over Capacity
                          </span>
                        )}
                        {opt.quote && (
                          <div className="mt-1 text-sm font-bold text-slate-900">
                            {formatPhp(opt.quote.totalAmountCentavos)}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {replyText && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-500">
                  4. Ready-to-Copy FB Messenger Reply
                </span>
                <button
                  type="button"
                  onClick={copyReply}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied!" : "Copy Reply for FB"}
                </button>
              </div>
              <textarea
                rows={7}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm text-slate-800"
              />

              {selectedOption?.available && selectedOption?.capacity_ok && (
                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => createBookingFromInquiry("pending")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-600"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" /> Log as Pending Hold (FB)
                  </button>
                  <button
                    type="button"
                    onClick={() => createBookingFromInquiry("confirmed")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" /> Log as Confirmed Booking (FB)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
