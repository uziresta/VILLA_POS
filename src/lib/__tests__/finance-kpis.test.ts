import { describe, expect, it } from "vitest";
import {
  buildTwoVillaAnalytics,
  computePortfolioKpis,
  reconcileBookingsAndPayments,
  type KpiBookingInput,
  type KpiExpenseInput,
  type KpiPaymentInput,
  type ReconcileBookingInput,
} from "../finance-kpis";

describe("computePortfolioKpis — Integer-Centavo Portfolio KPIs", () => {
  it("computes revenue, cash flow, NOI, occupancy, ADR, RevPAR, cancellation rate, and ALOS", () => {
    const bookings: KpiBookingInput[] = [
      // Confirmed/realized stays (included in grossBookedCentavos & nightsSold)
      {
        id: "b-1",
        booking_ref: "VPOS-202612-0001",
        status: "checked_out",
        nights: 3,
        currency_code: "PHP",
        total_amount_centavos: 1_800_000, // ₱18,000.00
      },
      {
        id: "b-2",
        booking_ref: "VPOS-202612-0002",
        status: "checked_in",
        nights: 2,
        currency_code: "PHP",
        total_amount_centavos: 1_200_000, // ₱12,000.00
      },
      {
        id: "b-3",
        booking_ref: "VPOS-202612-0003",
        status: "confirmed",
        nights: 4,
        currency_code: "PHP",
        total_amount_centavos: 2_400_000, // ₱24,000.00
      },
      // Excluded from booked revenue & occupancy
      {
        id: "b-4",
        booking_ref: "VPOS-202612-0004",
        status: "pending",
        nights: 2,
        currency_code: "PHP",
        total_amount_centavos: 1_000_000,
      },
      {
        id: "b-5",
        booking_ref: "VPOS-202612-0005",
        status: "cancelled",
        nights: 3,
        currency_code: "PHP",
        total_amount_centavos: 1_500_000,
      },
      {
        id: "b-6",
        booking_ref: "VPOS-202612-0006",
        status: "inquiry",
        nights: 2,
        currency_code: "PHP",
        total_amount_centavos: 900_000,
      },
    ];

    const payments: KpiPaymentInput[] = [
      {
        id: "p-1",
        booking_id: "b-1",
        entry_type: "payment",
        amount_centavos: 1_800_000,
        currency_code: "PHP",
        verification_status: "verified",
      },
      {
        id: "p-2",
        booking_id: "b-2",
        entry_type: "payment",
        amount_centavos: 1_200_000,
        currency_code: "PHP",
        verification_status: "verified",
      },
      {
        id: "p-3",
        booking_id: "b-3",
        entry_type: "payment",
        amount_centavos: 1_000_000,
        currency_code: "PHP",
        verification_status: "verified",
      },
      {
        id: "p-4",
        booking_id: "b-5",
        entry_type: "payment",
        amount_centavos: 500_000,
        currency_code: "PHP",
        verification_status: "verified",
      },
      {
        id: "p-5",
        booking_id: "b-5",
        entry_type: "refund",
        amount_centavos: 500_000,
        currency_code: "PHP",
        verification_status: "verified",
      },
      // Must be excluded (unverified / rejected)
      {
        id: "p-6",
        booking_id: "b-3",
        entry_type: "payment",
        amount_centavos: 1_400_000,
        currency_code: "PHP",
        verification_status: "pending_verification",
      },
      {
        id: "p-7",
        booking_id: "b-4",
        entry_type: "payment",
        amount_centavos: 300_000,
        currency_code: "PHP",
        verification_status: "rejected",
      },
    ];

    const expenses: KpiExpenseInput[] = [
      { id: "e-1", amount_centavos: 450_000, currency_code: "PHP" },
      { id: "e-2", amount_centavos: 250_000, currency_code: "PHP" },
    ];

    // 2 active units * 10 days = 20 gross unit-nights, minus 2 blocked = 18 available
    const kpis = computePortfolioKpis({
      bookings,
      payments,
      expenses,
      activeUnitCount: 2,
      periodDays: 10,
      blockedUnitNights: 2,
    });

    expect(kpis.currencyCode).toBe("PHP");
    expect(kpis.grossBookedCentavos).toBe(5_400_000); // 1.8M + 1.2M + 2.4M
    expect(kpis.grossCollectedCentavos).toBe(4_500_000); // 1.8M + 1.2M + 1.0M + 0.5M
    expect(kpis.totalRefundsCentavos).toBe(500_000);
    expect(kpis.netReceiptsCentavos).toBe(4_000_000); // 4.5M - 0.5M
    expect(kpis.totalExpensesCentavos).toBe(700_000);
    expect(kpis.estimatedNoiCentavos).toBe(3_300_000); // 4.0M - 0.7M
    expect(kpis.nightsSold).toBe(9); // 3 + 2 + 4
    expect(kpis.availableUnitNights).toBe(18); // (2 * 10) - 2
    expect(kpis.occupancyRatePercent).toBe(50); // 9 / 18 = 50%
    expect(kpis.adrCentavos).toBe(600_000); // 5,400,000 / 9 = ₱6,000.00
    expect(kpis.revParCentavos).toBe(300_000); // 5,400,000 / 18 = ₱3,000.00
    // Reservation pipeline excludes inquiry (b-6): 5 bookings, 1 cancelled = 20%
    expect(kpis.cancellationRatePercent).toBe(20);
    // 9 nights / 3 confirmed bookings = 3.00
    expect(kpis.averageLengthOfStay).toBe(3);
  });

  it("reduces availableUnitNights by blockedUnitNights and clamps at zero", () => {
    const bookings: KpiBookingInput[] = [
      {
        id: "b-1",
        booking_ref: "VPOS-202612-0010",
        status: "confirmed",
        nights: 5,
        currency_code: "PHP",
        total_amount_centavos: 2_500_000,
      },
    ];

    const withBlocks = computePortfolioKpis({
      bookings,
      payments: [],
      expenses: [],
      activeUnitCount: 1,
      periodDays: 10,
      blockedUnitNights: 4,
    });
    expect(withBlocks.availableUnitNights).toBe(6);
    expect(withBlocks.occupancyRatePercent).toBe(83.33); // 5 / 6 = 83.33%
    expect(withBlocks.adrCentavos).toBe(500_000);
    expect(withBlocks.revParCentavos).toBe(416_667); // Math.round(2,500,000 / 6)

    const fullyBlocked = computePortfolioKpis({
      bookings: [],
      payments: [],
      expenses: [],
      activeUnitCount: 1,
      periodDays: 7,
      blockedUnitNights: 10, // exceeds gross unit-nights
    });
    expect(fullyBlocked.availableUnitNights).toBe(0);
    expect(fullyBlocked.occupancyRatePercent).toBe(0);
    expect(fullyBlocked.adrCentavos).toBe(0);
    expect(fullyBlocked.revParCentavos).toBe(0);
  });

  it("includes verified adjustments in netReceiptsCentavos and handles negative NOI", () => {
    const kpis = computePortfolioKpis({
      bookings: [],
      payments: [
        {
          id: "p-1",
          booking_id: "b-1",
          entry_type: "payment",
          amount_centavos: 100_000,
          currency_code: "PHP",
          verification_status: "verified",
        },
        {
          id: "p-2",
          booking_id: "b-1",
          entry_type: "adjustment",
          amount_centavos: -25_000,
          currency_code: "PHP",
          verification_status: "verified",
        },
      ],
      expenses: [{ id: "e-1", amount_centavos: 200_000, currency_code: "PHP" }],
      activeUnitCount: 1,
      periodDays: 30,
    });

    expect(kpis.grossCollectedCentavos).toBe(100_000);
    expect(kpis.totalRefundsCentavos).toBe(0);
    expect(kpis.netReceiptsCentavos).toBe(75_000);
    expect(kpis.estimatedNoiCentavos).toBe(-125_000);
  });

  it("rejects mixed currencies and floating-point centavo inputs", () => {
    expect(() =>
      computePortfolioKpis({
        bookings: [
          {
            id: "b-usd",
            booking_ref: "VPOS-202612-0099",
            status: "confirmed",
            nights: 2,
            currency_code: "USD",
            total_amount_centavos: 50_000,
          },
        ],
        payments: [],
        expenses: [],
        activeUnitCount: 1,
        periodDays: 30,
      })
    ).toThrow(/Mixed currencies/);

    expect(() =>
      computePortfolioKpis({
        bookings: [
          {
            id: "b-float",
            booking_ref: "VPOS-202612-0098",
            status: "confirmed",
            nights: 2,
            currency_code: "PHP",
            total_amount_centavos: 1500.5,
          },
        ],
        payments: [],
        expenses: [],
        activeUnitCount: 1,
        periodDays: 30,
      })
    ).toThrow(/safe integer in centavos/);
  });
});

describe("reconcileBookingsAndPayments — Discrepancy Detection", () => {
  const fixedNow = new Date("2026-12-10T04:00:00Z");

  it("returns zero issues for clean reconciled bookings", () => {
    const bookings: ReconcileBookingInput[] = [
      {
        id: "b-clean",
        booking_ref: "VPOS-202612-0100",
        status: "confirmed",
        currency_code: "PHP",
        total_amount_centavos: 1_000_000,
        deposit_required_centavos: 300_000,
        payment_deadline: "2026-12-15T00:00:00Z",
        payment_status: "fully_paid",
      },
    ];
    const payments: KpiPaymentInput[] = [
      {
        id: "p-clean",
        booking_id: "b-clean",
        entry_type: "payment",
        amount_centavos: 1_000_000,
        currency_code: "PHP",
        verification_status: "verified",
      },
    ];

    const report = reconcileBookingsAndPayments(bookings, payments, { now: fixedNow });
    expect(report.bookingsChecked).toBe(1);
    expect(report.paymentsChecked).toBe(1);
    expect(report.issueCount).toBe(0);
    expect(report.issues).toHaveLength(0);
    expect(report.orphanPaymentIds).toHaveLength(0);
  });

  it("flags overpaid, unverified_payments_pending, cancelled_with_unrefunded_balance, status_mismatch, and orphan payments without mutating inputs", () => {
    const bookings: ReconcileBookingInput[] = [
      // 1. Overpaid booking (verified paid 1,200,000 > total 1,000,000)
      {
        id: "b-overpaid",
        booking_ref: "VPOS-202612-0201",
        status: "confirmed",
        currency_code: "PHP",
        total_amount_centavos: 1_000_000,
        deposit_required_centavos: 300_000,
        payment_deadline: null,
        payment_status: "fully_paid",
      },
      // 2. Unverified payment pending
      {
        id: "b-unverified",
        booking_ref: "VPOS-202612-0202",
        status: "pending",
        currency_code: "PHP",
        total_amount_centavos: 800_000,
        deposit_required_centavos: 300_000,
        payment_deadline: "2026-12-20T00:00:00Z",
        payment_status: "unpaid",
      },
      // 3. Cancelled booking with unrefunded verified deposit + status_mismatch (stored unpaid, ledger deposit_paid)
      {
        id: "b-cancelled-cash",
        booking_ref: "VPOS-202612-0203",
        status: "cancelled",
        currency_code: "PHP",
        total_amount_centavos: 1_000_000,
        deposit_required_centavos: 300_000,
        payment_deadline: null,
        payment_status: "unpaid",
      },
    ];

    const payments: KpiPaymentInput[] = [
      {
        id: "p-over-1",
        booking_id: "b-overpaid",
        entry_type: "payment",
        amount_centavos: 1_200_000,
        currency_code: "PHP",
        verification_status: "verified",
      },
      {
        id: "p-pend-1",
        booking_id: "b-unverified",
        entry_type: "payment",
        amount_centavos: 300_000,
        currency_code: "PHP",
        verification_status: "pending_verification",
      },
      {
        id: "p-cancel-1",
        booking_id: "b-cancelled-cash",
        entry_type: "payment",
        amount_centavos: 300_000,
        currency_code: "PHP",
        verification_status: "verified",
      },
      {
        id: "p-orphan-1",
        booking_id: null,
        entry_type: "payment",
        amount_centavos: 150_000,
        currency_code: "PHP",
        verification_status: "verified",
      },
    ];

    const bookingsSnapshot = JSON.stringify(bookings);
    const paymentsSnapshot = JSON.stringify(payments);

    const report = reconcileBookingsAndPayments(bookings, payments, { now: fixedNow });

    // Inputs must never be silently modified
    expect(JSON.stringify(bookings)).toBe(bookingsSnapshot);
    expect(JSON.stringify(payments)).toBe(paymentsSnapshot);

    expect(report.issuesByCode.overpaid).toBe(1);
    expect(report.issuesByCode.unverified_payments_pending).toBe(1);
    expect(report.issuesByCode.cancelled_with_unrefunded_balance).toBe(1);
    expect(report.issuesByCode.status_mismatch).toBe(1);
    expect(report.issueCount).toBe(4);
    expect(report.orphanPaymentIds).toEqual(["p-orphan-1"]);

    const mismatch = report.issues.find((i) => i.code === "status_mismatch");
    expect(mismatch?.bookingId).toBe("b-cancelled-cash");
    expect(mismatch?.actualPaymentStatus).toBe("unpaid");
    expect(mismatch?.expectedPaymentStatus).toBe("deposit_paid");
  });
});

describe("buildTwoVillaAnalytics — Gold, Green, Shared & Monthly Trends", () => {
  const properties = [
    { id: "prop-gold", name: "Gold Villa", activeUnits: 1 },
    { id: "prop-green", name: "Green Villa", activeUnits: 1 },
  ];

  const bookings = [
    {
      id: "b1",
      property_id: "prop-gold",
      status: "confirmed" as const,
      payment_status: "fully_paid" as const,
      check_in_date: "2026-11-10",
      check_out_date: "2026-11-12",
      nights: 2,
      total_amount_centavos: 3_000_000, // ₱30,000
    },
    {
      id: "b2",
      property_id: "prop-green",
      status: "confirmed" as const,
      payment_status: "fully_paid" as const,
      check_in_date: "2026-12-05",
      check_out_date: "2026-12-06",
      nights: 1,
      total_amount_centavos: 1_500_000, // ₱15,000
    },
    {
      id: "b-unpaid",
      property_id: "prop-green",
      status: "confirmed" as const,
      payment_status: "unpaid" as const,
      check_in_date: "2026-12-10",
      check_out_date: "2026-12-11",
      nights: 1,
      total_amount_centavos: 1_800_000, // excluded until marked Paid
    },
    {
      id: "b3",
      property_id: "prop-gold",
      status: "cancelled" as const,
      payment_status: "unpaid" as const,
      check_in_date: "2026-12-08",
      check_out_date: "2026-12-09",
      nights: 1,
      total_amount_centavos: 2_000_000, // excluded
    },
  ];

  const expenses = [
    { id: "e1", property_id: "prop-gold", category: "electricity", expense_date: "2026-11-15", amount_centavos: 500_000 },
    { id: "e2", property_id: "prop-green", category: "water", expense_date: "2026-12-06", amount_centavos: 200_000 },
    { id: "e3", property_id: null, category: "caretaker", expense_date: "2026-12-01", amount_centavos: 800_000 },
  ];

  it("includes shared expenses once in combined net profit without double-counting into individual villas", () => {
    const res = buildTwoVillaAnalytics({
      from: "2026-11-01",
      to: "2026-12-31",
      properties,
      bookings,
      expenses,
    });

    expect(res.total_revenue_centavos).toBe(4_500_000);
    expect(res.villa_expenses_centavos).toBe(700_000);
    expect(res.shared_expenses_centavos).toBe(800_000);
    expect(res.total_expenses_centavos).toBe(1_500_000);
    expect(res.net_profit_centavos).toBe(3_000_000);
    expect(res.bookings_count).toBe(2);
    expect(res.unpaid_bookings_count).toBe(1);
    expect(res.unpaid_revenue_centavos).toBe(1_800_000);

    const gold = res.by_property.find((p) => p.property_id === "prop-gold")!;
    const green = res.by_property.find((p) => p.property_id === "prop-green")!;
    expect(gold.expenses_centavos).toBe(500_000);
    expect(gold.net_profit_centavos).toBe(2_500_000);
    expect(green.expenses_centavos).toBe(200_000);
    expect(green.net_profit_centavos).toBe(1_300_000);

    expect(res.monthly_trends).toHaveLength(2);
    expect(res.monthly_trends[0]).toMatchObject({
      month: "2026-11",
      revenue_centavos: 3_000_000,
      expenses_centavos: 500_000,
      net_profit_centavos: 2_500_000,
    });
    expect(res.monthly_trends[1]).toMatchObject({
      month: "2026-12",
      revenue_centavos: 1_500_000,
      expenses_centavos: 1_000_000,
      shared_expenses_centavos: 800_000,
      net_profit_centavos: 500_000,
    });
  });

  it("excludes shared and other-villa expenses when filtered to a single villa", () => {
    const res = buildTwoVillaAnalytics({
      from: "2026-11-01",
      to: "2026-12-31",
      propertyId: "prop-gold",
      properties,
      bookings,
      expenses,
    });

    expect(res.total_revenue_centavos).toBe(3_000_000);
    expect(res.shared_expenses_centavos).toBe(0);
    expect(res.total_expenses_centavos).toBe(500_000);
    expect(res.net_profit_centavos).toBe(2_500_000);
    expect(res.by_property).toHaveLength(1);
  });
});
