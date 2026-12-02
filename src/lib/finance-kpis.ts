import { derivePaymentStatus } from "./money";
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
