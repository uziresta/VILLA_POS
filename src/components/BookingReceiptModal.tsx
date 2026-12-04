"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Printer, X } from "lucide-react";
import { formatPhp } from "@/lib/money";
import { BookingStatusBadge, PaymentStatusBadge } from "@/components/StatusBadge";
import type { Booking } from "@/lib/types";

interface BookingReceiptModalProps {
  booking: Booking;
  onClose: () => void;
}

function formatStatusLabel(status: string): string {
  return status
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function buildFbSummaryText(booking: Booking): string {
  const guestName = booking.guest?.full_name ?? "Guest";
  const guestContact = [booking.guest?.phone, booking.guest?.email]
    .filter(Boolean)
    .join(" / ");
  const propertyName = booking.property?.name ?? "—";
  const unitName = booking.rentable_unit?.name ?? "—";

  const lines: string[] = [
    "VILLA_POS — Booking Confirmation & Slip",
    `Booking Ref: ${booking.booking_ref}`,
    `Status: ${formatStatusLabel(booking.status)} | Payment: ${formatStatusLabel(booking.payment_status)}`,
    "",
    `Guest: ${guestName}`,
  ];

  if (guestContact) {
    lines.push(`Contact: ${guestContact}`);
  }

  lines.push(
    `Property: ${propertyName}`,
    `Unit: ${unitName}`,
    `Check-in: ${booking.check_in_date} (2:00 PM)`,
    `Check-out: ${booking.check_out_date} (11:00 AM)`,
    `Stay: ${booking.nights} night(s) • 22-Hour Stay • ${booking.guest_count} guest(s)`,
    "",
    "Price Breakdown (PHP):",
    `• Nights Subtotal (${booking.nights}n): ${formatPhp(booking.nights_subtotal_centavos)}`,
    `• Cleaning Fee: ${formatPhp(booking.cleaning_fee_centavos)}`
  );

  if (booking.extra_guest_fee_centavos > 0) {
    lines.push(
      `• Extra Guest Fee: ${formatPhp(booking.extra_guest_fee_centavos)}`
    );
  }
  if (booking.tax_centavos > 0) {
    lines.push(`• Taxes & Fees: ${formatPhp(booking.tax_centavos)}`);
  }
  if (booking.discount_centavos > 0) {
    lines.push(`• Discount: -${formatPhp(booking.discount_centavos)}`);
  }

  lines.push(`Total Amount: ${formatPhp(booking.total_amount_centavos)}`);

  if (booking.deposit_required_centavos > 0) {
    lines.push(
      `Deposit Required: ${formatPhp(booking.deposit_required_centavos)}`
    );
  }

  if (booking.special_requests) {
    lines.push("", `Package / Notes: ${booking.special_requests}`);
  }

  lines.push("", "Thank you for booking with Gold & Green Villas!");

  return lines.join("\n");
}

export function BookingReceiptModal({
  booking,
  onClose,
}: BookingReceiptModalProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  async function handleCopySummary() {
    setCopyError(false);
    const text = buildFbSummaryText(booking);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError(true);
    }
  }

  const guestContact = [booking.guest?.phone, booking.guest?.email]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-receipt-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-xs sm:p-6 print:static print:block print:bg-white print:p-0 print:backdrop-blur-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl print:max-h-none print:max-w-none print:rounded-none print:border-0 print:shadow-none"
      >
        {/* Scrollable receipt slip area */}
        <div className="overflow-y-auto print:overflow-visible">
          {/* Branded Header */}
          <div className="border-b border-slate-200 bg-emerald-700 px-5 py-4 text-white print:bg-white print:text-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-100 print:text-slate-500">
                  Official Booking Slip &amp; Payment Receipt
                </p>
                <h2
                  id="booking-receipt-title"
                  className="mt-0.5 text-lg font-bold leading-snug"
                >
                  VILLA_POS — Booking Confirmation &amp; Slip
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close booking slip"
                className="rounded-lg p-1 text-emerald-100 hover:bg-emerald-600 hover:text-white print:hidden"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-800/60 px-3 py-2 print:border print:border-slate-200 print:bg-slate-50">
              <div>
                <span className="text-[11px] uppercase tracking-wide text-emerald-200 print:text-slate-500">
                  Booking Ref
                </span>
                <p className="font-mono text-sm font-bold tracking-wide text-white print:text-slate-900">
                  {booking.booking_ref}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <BookingStatusBadge status={booking.status} />
                <PaymentStatusBadge status={booking.payment_status} />
              </div>
            </div>
          </div>

          {/* Slip Body */}
          <div className="space-y-5 p-5 text-sm text-slate-700">
            {/* Guest & Property Details */}
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Guest
                </p>
                <p className="mt-0.5 font-semibold text-slate-900">
                  {booking.guest?.full_name ?? "—"}
                </p>
                <p className="mt-0.5 break-words text-xs text-slate-500">
                  {guestContact || "No contact on file"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Property &amp; Unit
                </p>
                <p className="mt-0.5 font-semibold text-slate-900">
                  {booking.property?.name ?? "—"}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {booking.rentable_unit?.name ?? "—"}
                </p>
              </div>
            </div>

            {/* Stay Details */}
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Check-in
                </p>
                <p className="mt-0.5 font-semibold text-slate-900">
                  {booking.check_in_date}
                </p>
                <p className="text-[11px] font-medium text-emerald-700">2:00 PM</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Check-out
                </p>
                <p className="mt-0.5 font-semibold text-slate-900">
                  {booking.check_out_date}
                </p>
                <p className="text-[11px] font-medium text-rose-700">11:00 AM</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Nights
                </p>
                <p className="mt-0.5 font-semibold text-slate-900">
                  {booking.nights} {booking.nights === 1 ? "night" : "nights"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Guests
                </p>
                <p className="mt-0.5 font-semibold text-slate-900">
                  {booking.guest_count}{" "}
                  {booking.guest_count === 1 ? "guest" : "guests"}
                </p>
              </div>
            </div>

            {/* Price Breakdown */}
            <div className="rounded-xl border border-slate-200 p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Price Breakdown (PHP)
              </p>
              <dl className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">
                    Nights subtotal ({booking.nights}{" "}
                    {booking.nights === 1 ? "night" : "nights"})
                  </dt>
                  <dd className="font-medium text-slate-900">
                    {formatPhp(booking.nights_subtotal_centavos)}
                  </dd>
                </div>

                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Cleaning fee</dt>
                  <dd className="font-medium text-slate-900">
                    {formatPhp(booking.cleaning_fee_centavos)}
                  </dd>
                </div>

                {booking.extra_guest_fee_centavos > 0 && (
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-600">Extra guest fee</dt>
                    <dd className="font-medium text-slate-900">
                      {formatPhp(booking.extra_guest_fee_centavos)}
                    </dd>
                  </div>
                )}

                {booking.tax_centavos > 0 && (
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-600">Taxes &amp; fees</dt>
                    <dd className="font-medium text-slate-900">
                      {formatPhp(booking.tax_centavos)}
                    </dd>
                  </div>
                )}

                {booking.discount_centavos > 0 && (
                  <div className="flex items-center justify-between text-emerald-700">
                    <dt>Discount</dt>
                    <dd className="font-medium">
                      -{formatPhp(booking.discount_centavos)}
                    </dd>
                  </div>
                )}

                <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
                  <dt>Total Amount</dt>
                  <dd>{formatPhp(booking.total_amount_centavos)}</dd>
                </div>

                {booking.deposit_required_centavos > 0 && (
                  <div className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                    <dt>Deposit Required</dt>
                    <dd>{formatPhp(booking.deposit_required_centavos)}</dd>
                  </div>
                )}
              </dl>
            </div>

            {booking.special_requests && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
                <span className="font-semibold text-slate-700">
                  Special Requests:{" "}
                </span>
                {booking.special_requests}
              </div>
            )}

            <p className="text-center text-[11px] text-slate-400">
              Please present your Booking Ref ({booking.booking_ref}) upon
              check-in.
            </p>
          </div>
        </div>

        {/* Action Footer (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5 print:hidden">
          {copyError && (
            <span className="mr-auto text-xs text-rose-600">
              Clipboard access denied.
            </span>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Summary for FB
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
