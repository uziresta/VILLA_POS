import type {
  BookingStatus,
  PaxPricingTier,
  PaymentEntryType,
  PaymentStatus,
  PaymentVerificationStatus,
  PeakDateRange,
} from "./types";

/**
 * Format integer centavos as PHP currency (e.g., 150000 -> "₱1,500.00").
 */
export function formatPhp(centavos: number): string {
  const isNegative = centavos < 0;
  const abs = Math.abs(Math.trunc(centavos));
  const pesos = Math.floor(abs / 100);
  const rem = abs % 100;
  const formatted = `${pesos.toLocaleString("en-PH")}.${String(rem).padStart(2, "0")}`;
  return `${isNegative ? "-" : ""}₱${formatted}`;
}

/**
 * Convert a decimal peso string/number from UI input into integer centavos safely.
 */
export function pesosToCentavos(pesosInput: string | number): number {
  const str = String(pesosInput).trim().replace(/,/g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(str)) {
    throw new Error(`Invalid peso amount: "${pesosInput}"`);
  }
  const isNegative = str.startsWith("-");
  const clean = isNegative ? str.slice(1) : str;
  const [whole, frac = ""] = clean.split(".");
  const centavos = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return isNegative ? -centavos : centavos;
}

export interface PricingQuoteInput {
  checkInDate: string; // YYYY-MM-DD
  checkOutDate: string; // YYYY-MM-DD
  baseNightlyRateCentavos: number;
  weekendNightlyRateCentavos?: number | null;
  holidayNightlyRateCentavos?: number | null;
  peakDates?: PeakDateRange[];
  cleaningFeeCentavos?: number;
  extraGuestFeeCentavos?: number;
  extraGuestFeePerNightCentavos?: number;
  guestCount?: number;
  pricingTiers?: PaxPricingTier[];
  selectedTierLabel?: string | null;
  discountCentavos?: number;
  taxCentavos?: number;
}

export interface PricingQuote {
  nights: number;
  peakNights?: number;
  appliedTierLabel: string | null;
  roomsIncluded?: number | null;
  nightlyRateSnapshotCentavos: number;
  nightsSubtotalCentavos: number;
  cleaningFeeCentavos: number;
  extraGuestFeeCentavos: number;
  discountCentavos: number;
  taxCentavos: number;
  totalAmountCentavos: number;
}

/**
 * Resolve matching pax pricing tier for a given guest count.
 */
export function resolvePaxTier(
  pricingTiers: PaxPricingTier[] | undefined,
  guestCount: number | undefined,
  selectedTierLabel?: string | null
): { tier: PaxPricingTier | null; excessGuests: number } {
  if (!pricingTiers || pricingTiers.length === 0) {
    return { tier: null, excessGuests: 0 };
  }
  if (selectedTierLabel) {
    const manual = pricingTiers.find((t) => t.label === selectedTierLabel);
    if (manual) {
      const excess =
        guestCount && guestCount > manual.max_guests
          ? guestCount - manual.max_guests
          : 0;
      return { tier: manual, excessGuests: excess };
    }
  }
  if (!guestCount || guestCount <= 0) {
    return { tier: null, excessGuests: 0 };
  }
  const sorted = [...pricingTiers].sort((a, b) => a.max_guests - b.max_guests);
  const exact = sorted.find(
    (t) => guestCount >= t.min_guests && guestCount <= t.max_guests
  );
  if (exact) return { tier: exact, excessGuests: 0 };

  // If guestCount is below first tier's min_guests, use the lowest tier
  if (guestCount < sorted[0].min_guests) {
    return { tier: sorted[0], excessGuests: 0 };
  }
  // If guestCount exceeds highest tier's max_guests, use highest tier + excess pax
  const highest = sorted[sorted.length - 1];
  return {
    tier: highest,
    excessGuests: Math.max(0, guestCount - highest.max_guests),
  };
}

/**
 * Compute server-side booking pricing snapshot using integer centavos only.
 * Supports pax-tiered weekday/weekend rates + excess pax fees.
 * Weekend nights are Friday (5) and Saturday (6) in UTC date arithmetic for YYYY-MM-DD.
 */
export function computeBookingQuote(input: PricingQuoteInput): PricingQuote {
  const start = parseIsoDateUtc(input.checkInDate);
  const end = parseIsoDateUtc(input.checkOutDate);
  const diffDays = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  if (diffDays <= 0) {
    throw new Error("check_out_date must be after check_in_date");
  }

  const { tier, excessGuests } = resolvePaxTier(
    input.pricingTiers,
    input.guestCount,
    input.selectedTierLabel
  );
  const weekdayRate = tier ? tier.weekday_rate_centavos : input.baseNightlyRateCentavos;
  const weekendRate = tier
    ? tier.weekend_rate_centavos ?? tier.weekday_rate_centavos
    : input.weekendNightlyRateCentavos ?? input.baseNightlyRateCentavos;

  const holidayRate = input.holidayNightlyRateCentavos ?? null;
  const peakRanges = input.peakDates ?? [];

  let nightsSubtotal = 0;
  let peakNights = 0;
  for (let i = 0; i < diffDays; i++) {
    const d = new Date(start.getTime() + i * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    const isPeak =
      holidayRate != null &&
      peakRanges.some((r) => r.start_date <= iso && iso <= r.end_date);
    if (isPeak) {
      nightsSubtotal += holidayRate;
      peakNights += 1;
    } else {
      const dayOfWeek = d.getUTCDay(); // 0=Sun, 1-4=Mon-Thu (weekday), 5-6=Fri-Sat (weekend)
      const isWeekend = dayOfWeek === 5 || dayOfWeek === 6 || dayOfWeek === 0;
      nightsSubtotal += isWeekend ? weekendRate : weekdayRate;
    }
  }

  const cleaning = input.cleaningFeeCentavos ?? 0;
  const excessCharge =
    excessGuests > 0 && input.extraGuestFeePerNightCentavos
      ? excessGuests * input.extraGuestFeePerNightCentavos * diffDays
      : 0;
  const extraGuest = (input.extraGuestFeeCentavos ?? 0) + excessCharge;
  const discount = input.discountCentavos ?? 0;
  const tax = input.taxCentavos ?? 0;

  const total = Math.max(0, nightsSubtotal + cleaning + extraGuest - discount + tax);
  const avgNightly = Math.round(nightsSubtotal / diffDays);

  return {
    nights: diffDays,
    peakNights,
    appliedTierLabel: tier
      ? excessGuests > 0
        ? `${tier.label} + ${excessGuests} extra pax`
        : tier.label
      : null,
    roomsIncluded: tier?.rooms_included ?? null,
    nightlyRateSnapshotCentavos: avgNightly,
    nightsSubtotalCentavos: nightsSubtotal,
    cleaningFeeCentavos: cleaning,
    extraGuestFeeCentavos: extraGuest,
    discountCentavos: discount,
    taxCentavos: tax,
    totalAmountCentavos: total,
  };
}

export function parseIsoDateUtc(dateStr: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error(`Invalid ISO date: ${dateStr}`);
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/**
 * Current calendar date (YYYY-MM-DD) in Asia/Manila timezone.
 */
export function getManilaTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Add whole days to a YYYY-MM-DD ISO string using UTC arithmetic (DST-safe).
 */
export function addIsoDays(isoDate: string, days: number): string {
  const d = parseIsoDateUtc(isoDate);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export interface PaymentLedgerRow {
  entry_type: PaymentEntryType;
  amount_centavos: number;
  verification_status: PaymentVerificationStatus;
}

/**
 * Derive bookings.payment_status strictly from verified ledger rows.
 */
export function derivePaymentStatus(params: {
  totalAmountCentavos: number;
  depositRequiredCentavos: number;
  paymentDeadline: string | null;
  bookingStatus: BookingStatus;
  transactions: PaymentLedgerRow[];
  now?: Date;
}): {
  paymentStatus: PaymentStatus;
  verifiedPaidCentavos: number;
  verifiedRefundedCentavos: number;
  netPaidCentavos: number;
  balanceDueCentavos: number;
} {
  let verifiedPaid = 0;
  let verifiedRefunded = 0;
  let verifiedAdjustments = 0;

  for (const tx of params.transactions) {
    if (tx.verification_status !== "verified") continue;
    if (tx.entry_type === "payment") verifiedPaid += tx.amount_centavos;
    else if (tx.entry_type === "refund") verifiedRefunded += tx.amount_centavos;
    else if (tx.entry_type === "adjustment") verifiedAdjustments += tx.amount_centavos;
  }

  const netPaid = verifiedPaid - verifiedRefunded + verifiedAdjustments;
  const balanceDue = Math.max(0, params.totalAmountCentavos - netPaid);
  const now = params.now ?? new Date();
  const isActiveBooking =
    params.bookingStatus === "pending" ||
    params.bookingStatus === "confirmed" ||
    params.bookingStatus === "checked_in";
  const isOverdue =
    isActiveBooking &&
    params.paymentDeadline != null &&
    new Date(params.paymentDeadline).getTime() < now.getTime() &&
    balanceDue > 0;

  let paymentStatus: PaymentStatus;
  if (verifiedRefunded > 0 && netPaid <= 0) {
    paymentStatus = "refunded";
  } else if (params.totalAmountCentavos > 0 && netPaid >= params.totalAmountCentavos) {
    paymentStatus = "fully_paid";
  } else if (isOverdue) {
    paymentStatus = "overdue";
  } else if (
    params.depositRequiredCentavos > 0 &&
    netPaid >= params.depositRequiredCentavos
  ) {
    paymentStatus = "deposit_paid";
  } else if (netPaid > 0) {
    paymentStatus = "partially_paid";
  } else {
    paymentStatus = "unpaid";
  }

  return {
    paymentStatus,
    verifiedPaidCentavos: verifiedPaid,
    verifiedRefundedCentavos: verifiedRefunded,
    netPaidCentavos: netPaid,
    balanceDueCentavos: balanceDue,
  };
}
