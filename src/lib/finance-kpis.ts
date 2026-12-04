import { derivePaymentStatus, parseIsoDateUtc } from "./money";
import type {
  Booking,
  BookingStatus,
  Expense,
  PaymentStatus,
  PaymentTransaction,
} from "./types";

/**
 * Booking statuses that represent confirmed/realized stays for booked revenue
 * and occupancy calculations. Inquiries, pending holds, cancellations, and
 * no-shows are intentionally excluded.
 */
export const CONFIRMED_REVENUE_BOOKING_STATUSES: ReadonlySet<BookingStatus> = new Set([
  "confirmed",
  "checked_in",
  "checked_out",
]);

export type KpiBookingInput = Pick<
  Booking,
  "id" | "booking_ref" | "status" | "nights" | "currency_code" | "total_amount_centavos"
>;

export type KpiPaymentInput = Pick<
  PaymentTransaction,
  "id" | "booking_id" | "entry_type" | "amount_centavos" | "currency_code" | "verification_status"
>;

export type KpiExpenseInput = Pick<Expense, "id" | "amount_centavos" | "currency_code">;

export interface PortfolioKpiInput {
  bookings: readonly KpiBookingInput[];
  payments: readonly KpiPaymentInput[];
  expenses: readonly KpiExpenseInput[];
  activeUnitCount: number;
  periodDays: number;
  blockedUnitNights?: number;
  currencyCode?: string;
}

export interface PortfolioKpis {
  currencyCode: string;
  grossBookedCentavos: number;
  grossCollectedCentavos: number;
  totalRefundsCentavos: number;
  netReceiptsCentavos: number;
  totalExpensesCentavos: number;
  estimatedNoiCentavos: number;
  nightsSold: number;
  availableUnitNights: number;
  occupancyRatePercent: number;
  adrCentavos: number;
  revParCentavos: number;
  cancellationRatePercent: number;
  averageLengthOfStay: number;
}

export type ReconcileBookingInput = Pick<
  Booking,
  | "id"
  | "booking_ref"
  | "status"
  | "currency_code"
  | "total_amount_centavos"
  | "deposit_required_centavos"
  | "payment_deadline"
  | "payment_status"
>;

export type ReconciliationIssueCode =
  | "overpaid"
  | "unverified_payments_pending"
  | "cancelled_with_unrefunded_balance"
  | "status_mismatch";

export interface ReconciliationIssue {
  code: ReconciliationIssueCode;
  bookingId: string;
  bookingRef: string;
  severity: "warning" | "error";
  message: string;
  expectedPaymentStatus?: PaymentStatus;
  actualPaymentStatus?: PaymentStatus;
  bookingTotalCentavos: number;
  verifiedNetPaidCentavos: number;
  pendingVerificationCentavos: number;
}

export interface ReconciliationReport {
  bookingsChecked: number;
  paymentsChecked: number;
  issueCount: number;
  issuesByCode: Record<ReconciliationIssueCode, number>;
  issues: ReconciliationIssue[];
  orphanPaymentIds: string[];
}

function assertIntegerCentavos(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${label} must be a safe integer in centavos (received ${value})`);
  }
}

function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer (received ${value})`);
  }
}

function assertSingleCurrency(
  expectedCurrency: string,
  records: ReadonlyArray<{ currency_code: string }>,
  recordLabel: string
): void {
  for (const record of records) {
    if (record.currency_code !== expectedCurrency) {
      throw new Error(
        `Mixed currencies are not allowed without an explicit FX rate: expected ${expectedCurrency}, found ${record.currency_code} in ${recordLabel}`
      );
    }
  }
}

/**
 * Compute integer-centavo portfolio financial & occupancy KPIs.
 *
 * Monetary values are strictly integer centavos (never floating-point money).
 * Percentage rates and average length of stay are rounded to 2 decimal places.
 */
export function computePortfolioKpis(input: PortfolioKpiInput): PortfolioKpis {
  const currencyCode = input.currencyCode ?? "PHP";
  const blockedUnitNights = input.blockedUnitNights ?? 0;

  assertNonNegativeInteger(input.activeUnitCount, "activeUnitCount");
  assertNonNegativeInteger(input.periodDays, "periodDays");
  assertNonNegativeInteger(blockedUnitNights, "blockedUnitNights");

  assertSingleCurrency(currencyCode, input.bookings, "bookings");
  assertSingleCurrency(currencyCode, input.payments, "payments");
  assertSingleCurrency(currencyCode, input.expenses, "expenses");

  let grossBookedCentavos = 0;
  let nightsSold = 0;
  let confirmedBookingCount = 0;
  let reservationPipelineCount = 0;
  let cancelledCount = 0;

  for (const booking of input.bookings) {
    assertIntegerCentavos(booking.total_amount_centavos, `booking ${booking.booking_ref} total_amount_centavos`);
    assertNonNegativeInteger(booking.nights, `booking ${booking.booking_ref} nights`);

    if (booking.status !== "inquiry") {
      reservationPipelineCount += 1;
    }
    if (booking.status === "cancelled") {
      cancelledCount += 1;
    }
    if (CONFIRMED_REVENUE_BOOKING_STATUSES.has(booking.status)) {
      grossBookedCentavos += booking.total_amount_centavos;
      nightsSold += booking.nights;
      confirmedBookingCount += 1;
    }
  }

  let grossCollectedCentavos = 0;
  let totalRefundsCentavos = 0;
  let verifiedAdjustmentsCentavos = 0;

  for (const payment of input.payments) {
    assertIntegerCentavos(payment.amount_centavos, `payment ${payment.id} amount_centavos`);
    if (payment.verification_status !== "verified") {
      continue;
    }
    if (payment.entry_type === "payment") {
      grossCollectedCentavos += payment.amount_centavos;
    } else if (payment.entry_type === "refund") {
      totalRefundsCentavos += payment.amount_centavos;
    } else if (payment.entry_type === "adjustment") {
      verifiedAdjustmentsCentavos += payment.amount_centavos;
    }
  }

  const netReceiptsCentavos =
    grossCollectedCentavos - totalRefundsCentavos + verifiedAdjustmentsCentavos;

  let totalExpensesCentavos = 0;
  for (const expense of input.expenses) {
    assertIntegerCentavos(expense.amount_centavos, `expense ${expense.id} amount_centavos`);
    totalExpensesCentavos += expense.amount_centavos;
  }

  const estimatedNoiCentavos = netReceiptsCentavos - totalExpensesCentavos;

  const grossUnitNights = input.activeUnitCount * input.periodDays;
  const availableUnitNights = Math.max(0, grossUnitNights - blockedUnitNights);

  const occupancyRatePercent =
    availableUnitNights > 0
      ? Math.round((nightsSold * 10000) / availableUnitNights) / 100
      : 0;

  const adrCentavos =
    nightsSold > 0 ? Math.round(grossBookedCentavos / nightsSold) : 0;

  const revParCentavos =
    availableUnitNights > 0
      ? Math.round(grossBookedCentavos / availableUnitNights)
      : 0;

  const cancellationRatePercent =
    reservationPipelineCount > 0
      ? Math.round((cancelledCount * 10000) / reservationPipelineCount) / 100
      : 0;

  const averageLengthOfStay =
    confirmedBookingCount > 0
      ? Math.round((nightsSold * 100) / confirmedBookingCount) / 100
      : 0;

  return {
    currencyCode,
    grossBookedCentavos,
    grossCollectedCentavos,
    totalRefundsCentavos,
    netReceiptsCentavos,
    totalExpensesCentavos,
    estimatedNoiCentavos,
    nightsSold,
    availableUnitNights,
    occupancyRatePercent,
    adrCentavos,
    revParCentavos,
    cancellationRatePercent,
    averageLengthOfStay,
  };
}

/**
 * Reconcile bookings against payment ledger transactions without mutating any
 * source records. Flags discrepancies for Finance Staff / Owner review:
 * - `overpaid`: verified net paid exceeds booking total
 * - `unverified_payments_pending`: one or more linked transactions await verification
 * - `cancelled_with_unrefunded_balance`: cancelled booking still holds positive verified net cash
 * - `status_mismatch`: stored `payment_status` differs from ledger-derived status
 */
export function reconcileBookingsAndPayments(
  bookings: readonly ReconcileBookingInput[],
  payments: readonly KpiPaymentInput[],
  options?: { now?: Date }
): ReconciliationReport {
  const now = options?.now ?? new Date();
  const bookingById = new Map<string, ReconcileBookingInput>();
  for (const booking of bookings) {
    assertIntegerCentavos(booking.total_amount_centavos, `booking ${booking.booking_ref} total_amount_centavos`);
    assertIntegerCentavos(booking.deposit_required_centavos, `booking ${booking.booking_ref} deposit_required_centavos`);
    bookingById.set(booking.id, booking);
  }

  const paymentsByBookingId = new Map<string, KpiPaymentInput[]>();
  const orphanPaymentIds: string[] = [];

  for (const payment of payments) {
    assertIntegerCentavos(payment.amount_centavos, `payment ${payment.id} amount_centavos`);
    if (!payment.booking_id || !bookingById.has(payment.booking_id)) {
      orphanPaymentIds.push(payment.id);
      continue;
    }
    const list = paymentsByBookingId.get(payment.booking_id);
    if (list) {
      list.push(payment);
    } else {
      paymentsByBookingId.set(payment.booking_id, [payment]);
    }
  }

  const issues: ReconciliationIssue[] = [];
  const issuesByCode: Record<ReconciliationIssueCode, number> = {
    overpaid: 0,
    unverified_payments_pending: 0,
    cancelled_with_unrefunded_balance: 0,
    status_mismatch: 0,
  };

  for (const booking of bookings) {
    const linkedPayments = paymentsByBookingId.get(booking.id) ?? [];

    const derived = derivePaymentStatus({
      totalAmountCentavos: booking.total_amount_centavos,
      depositRequiredCentavos: booking.deposit_required_centavos,
      paymentDeadline: booking.payment_deadline,
      bookingStatus: booking.status,
      transactions: linkedPayments,
      now,
    });

    let pendingVerificationCount = 0;
    let pendingVerificationCentavos = 0;
    for (const tx of linkedPayments) {
      if (tx.verification_status === "pending_verification") {
        pendingVerificationCount += 1;
        pendingVerificationCentavos += tx.amount_centavos;
      }
    }

    if (derived.netPaidCentavos > booking.total_amount_centavos) {
      const overpaymentCentavos = derived.netPaidCentavos - booking.total_amount_centavos;
      issuesByCode.overpaid += 1;
      issues.push({
        code: "overpaid",
        bookingId: booking.id,
        bookingRef: booking.booking_ref,
        severity: "error",
        message: `Verified net paid (${derived.netPaidCentavos} centavos) exceeds booking total (${booking.total_amount_centavos} centavos) by ${overpaymentCentavos} centavos.`,
        bookingTotalCentavos: booking.total_amount_centavos,
        verifiedNetPaidCentavos: derived.netPaidCentavos,
        pendingVerificationCentavos,
      });
    }

    if (pendingVerificationCount > 0) {
      issuesByCode.unverified_payments_pending += 1;
      issues.push({
        code: "unverified_payments_pending",
        bookingId: booking.id,
        bookingRef: booking.booking_ref,
        severity: "warning",
        message: `${pendingVerificationCount} payment transaction(s) totaling ${pendingVerificationCentavos} centavos are pending verification.`,
        bookingTotalCentavos: booking.total_amount_centavos,
        verifiedNetPaidCentavos: derived.netPaidCentavos,
        pendingVerificationCentavos,
      });
    }

    if (booking.status === "cancelled" && derived.netPaidCentavos > 0) {
      issuesByCode.cancelled_with_unrefunded_balance += 1;
      issues.push({
        code: "cancelled_with_unrefunded_balance",
        bookingId: booking.id,
        bookingRef: booking.booking_ref,
        severity: "error",
        message: `Cancelled booking still has ${derived.netPaidCentavos} centavos in unrefunded verified balance.`,
        bookingTotalCentavos: booking.total_amount_centavos,
        verifiedNetPaidCentavos: derived.netPaidCentavos,
        pendingVerificationCentavos,
      });
    }

    if (booking.payment_status !== derived.paymentStatus) {
      issuesByCode.status_mismatch += 1;
      issues.push({
        code: "status_mismatch",
        bookingId: booking.id,
        bookingRef: booking.booking_ref,
        severity: "error",
        message: `Stored payment_status "${booking.payment_status}" does not match ledger-derived status "${derived.paymentStatus}".`,
        expectedPaymentStatus: derived.paymentStatus,
        actualPaymentStatus: booking.payment_status,
        bookingTotalCentavos: booking.total_amount_centavos,
        verifiedNetPaidCentavos: derived.netPaidCentavos,
        pendingVerificationCentavos,
      });
    }
  }

  return {
    bookingsChecked: bookings.length,
    paymentsChecked: payments.length,
    issueCount: issues.length,
    issuesByCode,
    issues,
    orphanPaymentIds,
  };
}

export interface TwoVillaPropertyInput {
  id: string;
  name: string;
  activeUnits: number;
}

export interface TwoVillaBookingInput {
  id: string;
  property_id: string;
  status: BookingStatus;
  payment_status: PaymentStatus;
  check_in_date: string;
  check_out_date: string;
  nights: number;
  total_amount_centavos: number;
}

export interface TwoVillaExpenseInput {
  id: string;
  property_id: string | null;
  category: string;
  expense_date: string;
  amount_centavos: number;
}

export interface MonthlyTrendRow {
  month: string; // YYYY-MM
  revenue_centavos: number;
  expenses_centavos: number;
  shared_expenses_centavos: number;
  net_profit_centavos: number;
  bookings_count: number;
}

export interface VillaAnalyticsRow {
  property_id: string;
  property_name: string;
  bookings_count: number;
  nights_sold: number;
  available_unit_nights: number;
  occupancy_rate_percent: number;
  revenue_centavos: number;
  expenses_centavos: number;
  net_profit_centavos: number;
}

export interface TwoVillaAnalyticsReport {
  from: string;
  to: string;
  property_id: string | null;
  currency_code: string;
  total_revenue_centavos: number;
  villa_expenses_centavos: number;
  shared_expenses_centavos: number;
  total_expenses_centavos: number;
  net_profit_centavos: number;
  bookings_count: number;
  unpaid_bookings_count: number;
  unpaid_revenue_centavos: number;
  nights_sold: number;
  available_unit_nights: number;
  occupancy_rate_percent: number;
  by_property: VillaAnalyticsRow[];
  expenses_by_category: Array<{ category: string; amount_centavos: number }>;
  monthly_trends: MonthlyTrendRow[];
}

function enumerateMonths(fromIso: string, toIso: string): string[] {
  const [fy, fm] = fromIso.slice(0, 7).split("-").map(Number);
  const [ty, tm] = toIso.slice(0, 7).split("-").map(Number);
  const months: string[] = [];
  let y = fy;
  let m = fm;
  while (y < ty || (y === ty && m <= tm)) {
    months.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    if (months.length > 120) break;
  }
  return months;
}

/**
 * Pure two-villa analytics engine.
 * - Revenue is summed from confirmed/checked-in/checked-out bookings in [from, to].
 * - Shared expenses (property_id === null) are included in combined totals when
 *   propertyId is null, never double-counted into individual villa rows, and excluded
 *   when filtering to a single villa.
 */
export function buildTwoVillaAnalytics(params: {
  from: string;
  to: string;
  propertyId?: string | null;
  properties: readonly TwoVillaPropertyInput[];
  bookings: readonly TwoVillaBookingInput[];
  expenses: readonly TwoVillaExpenseInput[];
}): TwoVillaAnalyticsReport {
  const filterPropId = params.propertyId || null;
  const fromUtc = parseIsoDateUtc(params.from);
  const toUtc = parseIsoDateUtc(params.to);
  const periodDays = Math.max(
    1,
    Math.round((toUtc.getTime() - fromUtc.getTime()) / 86_400_000) + 1
  );

  const scopedProps = filterPropId
    ? params.properties.filter((p) => p.id === filterPropId)
    : params.properties;

  const propMap = new Map<string, VillaAnalyticsRow>();
  for (const p of scopedProps) {
    const avail = Math.max(1, p.activeUnits * periodDays);
    propMap.set(p.id, {
      property_id: p.id,
      property_name: p.name,
      bookings_count: 0,
      nights_sold: 0,
      available_unit_nights: p.activeUnits > 0 ? avail : 0,
      occupancy_rate_percent: 0,
      revenue_centavos: 0,
      expenses_centavos: 0,
      net_profit_centavos: 0,
    });
  }

  const monthMap = new Map<string, MonthlyTrendRow>();
  for (const ym of enumerateMonths(params.from, params.to)) {
    monthMap.set(ym, {
      month: ym,
      revenue_centavos: 0,
      expenses_centavos: 0,
      shared_expenses_centavos: 0,
      net_profit_centavos: 0,
      bookings_count: 0,
    });
  }

  let totalRevenue = 0;
  let totalBookings = 0;
  let totalNightsSold = 0;
  let unpaidBookingsCount = 0;
  let unpaidRevenue = 0;

  for (const b of params.bookings) {
    if (!CONFIRMED_REVENUE_BOOKING_STATUSES.has(b.status)) continue;
    if (b.check_in_date < params.from || b.check_in_date > params.to) continue;
    if (filterPropId && b.property_id !== filterPropId) continue;

    const rev = Math.max(0, Math.trunc(b.total_amount_centavos));
    if (b.payment_status !== "fully_paid") {
      unpaidBookingsCount += 1;
      unpaidRevenue += rev;
      continue;
    }

    const nights = Math.max(0, Math.trunc(b.nights));
    totalRevenue += rev;
    totalBookings += 1;
    totalNightsSold += nights;

    const propRow = propMap.get(b.property_id);
    if (propRow) {
      propRow.bookings_count += 1;
      propRow.nights_sold += nights;
      propRow.revenue_centavos += rev;
    }

    const ym = b.check_in_date.slice(0, 7);
    const mRow = monthMap.get(ym);
    if (mRow) {
      mRow.revenue_centavos += rev;
      mRow.bookings_count += 1;
    }
  }

  let villaExpenses = 0;
  let sharedExpenses = 0;
  const categoryMap = new Map<string, number>();

  for (const e of params.expenses) {
    if (e.expense_date < params.from || e.expense_date > params.to) continue;
    const isShared = e.property_id === null;
    if (filterPropId && (isShared || e.property_id !== filterPropId)) continue;

    const amt = Math.max(0, Math.trunc(e.amount_centavos));
    categoryMap.set(e.category, (categoryMap.get(e.category) ?? 0) + amt);

    if (isShared) {
      sharedExpenses += amt;
    } else {
      villaExpenses += amt;
      const propRow = propMap.get(e.property_id!);
      if (propRow) propRow.expenses_centavos += amt;
    }

    const ym = e.expense_date.slice(0, 7);
    const mRow = monthMap.get(ym);
    if (mRow) {
      mRow.expenses_centavos += amt;
      if (isShared) mRow.shared_expenses_centavos += amt;
    }
  }

  const byProperty = Array.from(propMap.values()).map((row) => ({
    ...row,
    occupancy_rate_percent:
      row.available_unit_nights > 0
        ? Math.min(100, Math.round((row.nights_sold / row.available_unit_nights) * 1000) / 10)
        : 0,
    net_profit_centavos: row.revenue_centavos - row.expenses_centavos,
  }));

  const monthlyTrends = Array.from(monthMap.values()).map((m) => ({
    ...m,
    net_profit_centavos: m.revenue_centavos - m.expenses_centavos,
  }));

  const totalUnits = scopedProps.reduce((s, p) => s + p.activeUnits, 0);
  const availableUnitNights = totalUnits * periodDays;
  const occupancyRatePercent =
    availableUnitNights > 0
      ? Math.min(100, Math.round((totalNightsSold / availableUnitNights) * 1000) / 10)
      : 0;

  const totalExpenses = villaExpenses + sharedExpenses;

  return {
    from: params.from,
    to: params.to,
    property_id: filterPropId,
    currency_code: "PHP",
    total_revenue_centavos: totalRevenue,
    villa_expenses_centavos: villaExpenses,
    shared_expenses_centavos: sharedExpenses,
    total_expenses_centavos: totalExpenses,
    net_profit_centavos: totalRevenue - totalExpenses,
    bookings_count: totalBookings,
    unpaid_bookings_count: unpaidBookingsCount,
    unpaid_revenue_centavos: unpaidRevenue,
    nights_sold: totalNightsSold,
    available_unit_nights: availableUnitNights,
    occupancy_rate_percent: occupancyRatePercent,
    by_property: byProperty,
    expenses_by_category: Array.from(categoryMap.entries())
      .map(([category, amount_centavos]) => ({ category, amount_centavos }))
      .sort((a, b) => b.amount_centavos - a.amount_centavos),
    monthly_trends: monthlyTrends,
  };
}
