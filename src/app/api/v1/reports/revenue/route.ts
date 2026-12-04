import type { NextRequest } from "next/server";
import { apiError, mapDbError, ok, requireAuth } from "@/lib/api-helpers";
import { isDemoMode, readDemoDb } from "@/lib/demo-store";
import {
  CONFIRMED_REVENUE_BOOKING_STATUSES,
  computePortfolioKpis,
  reconcileBookingsAndPayments,
  type KpiBookingInput,
  type KpiExpenseInput,
  type KpiPaymentInput,
  type ReconcileBookingInput,
} from "@/lib/finance-kpis";
import { parseIsoDateUtc } from "@/lib/money";
import type {
  BookingStatus,
  PaymentEntryType,
  PaymentStatus,
  PaymentVerificationStatus,
} from "@/lib/types";

function toSafeInt(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  const truncated = Math.trunc(n);
  return Number.isSafeInteger(truncated) ? truncated : fallback;
}

function toSafeNonNegInt(value: unknown, fallback = 0): number {
  return Math.max(0, toSafeInt(value, fallback));
}

function normalizeCurrency(code: string | null | undefined): string {
  return code && code.trim().length > 0 ? code.trim().toUpperCase() : "PHP";
}

function formatKpisPayload(kpis: ReturnType<typeof computePortfolioKpis>) {
  return {
    adr_centavos: kpis.adrCentavos,
    revpar_centavos: kpis.revParCentavos,
    occupancy_rate_percent: kpis.occupancyRatePercent,
    average_length_of_stay: kpis.averageLengthOfStay,
    cancellation_rate_percent: kpis.cancellationRatePercent,
    nights_sold: kpis.nightsSold,
    available_unit_nights: kpis.availableUnitNights,
    gross_booked_centavos: kpis.grossBookedCentavos,
  };
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const from = sp.get("from");
  const to = sp.get("to");

  if (isDemoMode()) {
    if (!from || !to) return apiError(400, "VALIDATION_ERROR", "from and to are required.");
    const db = readDemoDb();
    const activeBookings = db.bookings.filter(
      (b) =>
        (b.status === "confirmed" || b.status === "checked_in" || b.status === "checked_out") &&
        b.check_in_date <= to &&
        b.check_out_date >= from
    );
    const verified = db.payments.filter((p) => p.verification_status === "verified");
    const periodExpenses = db.expenses.filter(
      (e) => e.expense_date >= from && e.expense_date <= to
    );
    let gross = 0;
    let refunds = 0;
    let totalExpenses = 0;
    const byCategory = new Map<string, number>();
    const byProp = new Map<
      string,
      {
        property_id: string;
        property_name: string;
        bookings_count: number;
        nights_sold: number;
        booked_value_centavos: number;
        gross_collected_centavos: number;
        refunds_centavos: number;
        expenses_centavos: number;
      }
    >();

    for (const p of db.properties) {
      byProp.set(p.id, {
        property_id: p.id,
        property_name: p.name,
        bookings_count: 0,
        nights_sold: 0,
        booked_value_centavos: 0,
        gross_collected_centavos: 0,
        refunds_centavos: 0,
        expenses_centavos: 0,
      });
    }
    for (const b of activeBookings) {
      const row = byProp.get(b.property_id);
      if (row) {
        row.bookings_count += 1;
        row.nights_sold += b.nights;
        row.booked_value_centavos += b.total_amount_centavos;
      }
    }
    for (const tx of verified) {
      const b = db.bookings.find((x) => x.id === tx.booking_id);
      const row = b ? byProp.get(b.property_id) : undefined;
      if (tx.entry_type === "payment") {
        gross += tx.amount_centavos;
        if (row) row.gross_collected_centavos += tx.amount_centavos;
      } else if (tx.entry_type === "refund") {
        refunds += tx.amount_centavos;
        if (row) row.refunds_centavos += tx.amount_centavos;
      }
    }
    for (const e of periodExpenses) {
      totalExpenses += e.amount_centavos;
      byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount_centavos);
      const row = byProp.get(e.property_id);
      if (row) row.expenses_centavos += e.amount_centavos;
    }
    const totalDays = Math.max(
      1,
      toSafeNonNegInt(
        Math.round((parseIsoDateUtc(to).getTime() - parseIsoDateUtc(from).getTime()) / 86_400_000) + 1,
        1
      )
    );
    const activeUnits = toSafeNonNegInt(db.units.filter((u) => u.is_active).length);
    const nightsSold = Array.from(byProp.values()).reduce((s, r) => s + r.nights_sold, 0);
    const netRevenue = gross - refunds;

    const periodBookings = db.bookings.filter(
      (b) => b.check_in_date <= to && b.check_out_date >= from
    );
    const kpiBookings: KpiBookingInput[] = periodBookings.map((b) => ({
      id: b.id,
      booking_ref: b.booking_ref,
      status: b.status,
      nights: toSafeNonNegInt(b.nights),
      currency_code: normalizeCurrency(b.currency_code),
      total_amount_centavos: toSafeInt(b.total_amount_centavos),
    }));
    const kpiPayments: KpiPaymentInput[] = db.payments.map((p) => ({
      id: p.id,
      booking_id: p.booking_id,
      entry_type: p.entry_type,
      amount_centavos: toSafeInt(p.amount_centavos),
      currency_code: normalizeCurrency(p.currency_code),
      verification_status: p.verification_status,
    }));
    const kpiExpenses: KpiExpenseInput[] = periodExpenses.map((e) => ({
      id: e.id,
      amount_centavos: toSafeInt(e.amount_centavos),
      currency_code: normalizeCurrency(e.currency_code),
    }));

    const portfolioKpis = computePortfolioKpis({
      bookings: kpiBookings,
      payments: kpiPayments,
      expenses: kpiExpenses,
      activeUnitCount: activeUnits,
      periodDays: totalDays,
      currencyCode: "PHP",
    });

    const reconcileBookings: ReconcileBookingInput[] = db.bookings.map((b) => ({
      id: b.id,
      booking_ref: b.booking_ref,
      status: b.status,
      currency_code: normalizeCurrency(b.currency_code),
      total_amount_centavos: toSafeInt(b.total_amount_centavos),
      deposit_required_centavos: toSafeInt(b.deposit_required_centavos),
      payment_deadline: b.payment_deadline ?? null,
      payment_status: b.payment_status,
    }));
    const reconciliation = reconcileBookingsAndPayments(reconcileBookings, kpiPayments);

    return ok({
      from,
      to,
      currency_code: "PHP",
      gross_collected_centavos: gross,
      total_refunds_centavos: refunds,
      net_revenue_centavos: netRevenue,
      total_expenses_centavos: totalExpenses,
      estimated_noi_centavos: netRevenue - totalExpenses,
      bookings_count: activeBookings.length,
      nights_sold: nightsSold,
      active_units_count: activeUnits,
      occupancy_rate_percent: activeUnits > 0 ? Math.min(100, Math.round((nightsSold / (totalDays * activeUnits)) * 1000) / 10) : 0,
      kpis: formatKpisPayload(portfolioKpis),
      reconciliation,
      expenses_by_category: Array.from(byCategory.entries()).map(([category, amount_centavos]) => ({
        category,
        amount_centavos,
      })),
      by_property: Array.from(byProp.values()).map((r) => ({
        ...r,
        net_revenue_centavos: r.gross_collected_centavos - r.refunds_centavos,
        estimated_noi_centavos:
          r.gross_collected_centavos - r.refunds_centavos - r.expenses_centavos,
      })),
    });
  }

  const auth = await requireAuth("reports:revenue");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;
  const propertyId = sp.get("property_id");

  if (!from || !to || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return apiError(400, "VALIDATION_ERROR", "from and to query params (YYYY-MM-DD) are required.");
  }
  if (to < from) {
    return apiError(400, "VALIDATION_ERROR", "to date must be on or after from date.");
  }

  let bookingsQuery = supabase
    .from("bookings")
    .select(
      "id, booking_ref, property_id, status, source, check_in_date, check_out_date, nights, currency_code, total_amount_centavos, deposit_required_centavos, payment_deadline, payment_status, property:properties(id, code, name)"
    )
    .lte("check_in_date", to)
    .gte("check_out_date", from);

  if (propertyId) bookingsQuery = bookingsQuery.eq("property_id", propertyId);

  let paymentsQuery = supabase
    .from("payment_transactions")
    .select("id, booking_id, entry_type, amount_centavos, currency_code, verification_status, booking:bookings(property_id, source)")
    .eq("verification_status", "verified")
    .gte("paid_at", `${from}T00:00:00+08:00`)
    .lte("paid_at", `${to}T23:59:59+08:00`);

  let unitsQuery = supabase
    .from("rentable_units")
    .select("id, property_id")
    .eq("is_active", true);

  let expensesQuery = supabase
    .from("expenses")
    .select("id, property_id, category, amount_centavos, currency_code")
    .gte("expense_date", from)
    .lte("expense_date", to);

  if (propertyId) {
    unitsQuery = unitsQuery.eq("property_id", propertyId);
    expensesQuery = expensesQuery.eq("property_id", propertyId);
  }

  const [bookingsRes, paymentsRes, unitsRes, expensesRes] = await Promise.all([
    bookingsQuery,
    paymentsQuery,
    unitsQuery,
    expensesQuery,
  ]);

  if (bookingsRes.error) return mapDbError(bookingsRes.error);
  if (paymentsRes.error) return mapDbError(paymentsRes.error);
  if (unitsRes.error) return mapDbError(unitsRes.error);
  if (expensesRes.error) return mapDbError(expensesRes.error);

  const allPeriodBookings = bookingsRes.data ?? [];
  const confirmedBookings = allPeriodBookings.filter((b) =>
    CONFIRMED_REVENUE_BOOKING_STATUSES.has(b.status as BookingStatus)
  );

  const periodBookingIds = allPeriodBookings.map((b) => b.id);
  let reconcilePaymentsData: Array<{
    id: string;
    booking_id: string;
    entry_type: string;
    amount_centavos: number;
    currency_code: string | null;
    verification_status: string;
  }> = [];

  if (periodBookingIds.length > 0) {
    const reconcilePaymentsRes = await supabase
      .from("payment_transactions")
      .select("id, booking_id, entry_type, amount_centavos, currency_code, verification_status")
      .in("booking_id", periodBookingIds);

    if (reconcilePaymentsRes.error) return mapDbError(reconcilePaymentsRes.error);
    reconcilePaymentsData = reconcilePaymentsRes.data ?? [];
  }

  let grossCollected = 0;
  let totalRefunds = 0;
  let totalExpenses = 0;
  const expensesByCategory = new Map<string, number>();
  const byProperty = new Map<
    string,
    {
      property_id: string;
      property_name: string;
      bookings_count: number;
      nights_sold: number;
      booked_value_centavos: number;
      gross_collected_centavos: number;
      refunds_centavos: number;
      expenses_centavos: number;
    }
  >();

  for (const b of confirmedBookings) {
    const prop = Array.isArray(b.property) ? b.property[0] : b.property;
    const key = b.property_id;
    const entry = byProperty.get(key) ?? {
      property_id: key,
      property_name: prop?.name ?? "Unknown Property",
      bookings_count: 0,
      nights_sold: 0,
      booked_value_centavos: 0,
      gross_collected_centavos: 0,
      refunds_centavos: 0,
      expenses_centavos: 0,
    };
    entry.bookings_count += 1;
    entry.nights_sold += b.nights ?? 0;
    entry.booked_value_centavos += b.total_amount_centavos ?? 0;
    byProperty.set(key, entry);
  }

  const filteredPeriodPayments: KpiPaymentInput[] = [];
  for (const p of paymentsRes.data ?? []) {
    const bookingObj = Array.isArray(p.booking) ? p.booking[0] : p.booking;
    if (propertyId && bookingObj?.property_id !== propertyId) continue;

    filteredPeriodPayments.push({
      id: p.id,
      booking_id: p.booking_id,
      entry_type: p.entry_type as PaymentEntryType,
      amount_centavos: toSafeInt(p.amount_centavos),
      currency_code: normalizeCurrency(p.currency_code),
      verification_status: p.verification_status as PaymentVerificationStatus,
    });

    if (p.entry_type === "payment") {
      grossCollected += p.amount_centavos;
      if (bookingObj?.property_id && byProperty.has(bookingObj.property_id)) {
        byProperty.get(bookingObj.property_id)!.gross_collected_centavos += p.amount_centavos;
      }
    } else if (p.entry_type === "refund") {
      totalRefunds += p.amount_centavos;
      if (bookingObj?.property_id && byProperty.has(bookingObj.property_id)) {
        byProperty.get(bookingObj.property_id)!.refunds_centavos += p.amount_centavos;
      }
    }
  }

  for (const e of expensesRes.data ?? []) {
    totalExpenses += e.amount_centavos;
    expensesByCategory.set(
      e.category,
      (expensesByCategory.get(e.category) ?? 0) + e.amount_centavos
    );
    if (byProperty.has(e.property_id)) {
      byProperty.get(e.property_id)!.expenses_centavos += e.amount_centavos;
    }
  }

  const totalDays = Math.max(
    1,
    toSafeNonNegInt(
      Math.round(
        (parseIsoDateUtc(to).getTime() - parseIsoDateUtc(from).getTime()) /
          86_400_000
      ) + 1,
      1
    )
  );
  const unitCount = toSafeNonNegInt((unitsRes.data ?? []).length);
  const totalAvailableUnitNights = Math.max(1, totalDays * unitCount);
  const totalNightsSold = Array.from(byProperty.values()).reduce(
    (sum, item) => sum + item.nights_sold,
    0
  );
  const occupancyRatePercent =
    unitCount > 0
      ? Math.min(100, Math.round((totalNightsSold / totalAvailableUnitNights) * 1000) / 10)
      : 0;
  const netRevenue = grossCollected - totalRefunds;

  const kpiBookings: KpiBookingInput[] = allPeriodBookings.map((b) => ({
    id: b.id,
    booking_ref: b.booking_ref ?? b.id,
    status: b.status as BookingStatus,
    nights: toSafeNonNegInt(b.nights),
    currency_code: normalizeCurrency(b.currency_code),
    total_amount_centavos: toSafeInt(b.total_amount_centavos),
  }));
  const kpiExpenses: KpiExpenseInput[] = (expensesRes.data ?? []).map((e) => ({
    id: e.id,
    amount_centavos: toSafeInt(e.amount_centavos),
    currency_code: normalizeCurrency(e.currency_code),
  }));

  const portfolioKpis = computePortfolioKpis({
    bookings: kpiBookings,
    payments: filteredPeriodPayments,
    expenses: kpiExpenses,
    activeUnitCount: unitCount,
    periodDays: totalDays,
    currencyCode: "PHP",
  });

  const reconcileBookings: ReconcileBookingInput[] = allPeriodBookings.map((b) => ({
    id: b.id,
    booking_ref: b.booking_ref ?? b.id,
    status: b.status as BookingStatus,
    currency_code: normalizeCurrency(b.currency_code),
    total_amount_centavos: toSafeInt(b.total_amount_centavos),
    deposit_required_centavos: toSafeInt(b.deposit_required_centavos),
    payment_deadline: b.payment_deadline ?? null,
    payment_status: (b.payment_status ?? "unpaid") as PaymentStatus,
  }));
  const reconcilePayments: KpiPaymentInput[] = reconcilePaymentsData.map((p) => ({
    id: p.id,
    booking_id: p.booking_id,
    entry_type: p.entry_type as PaymentEntryType,
    amount_centavos: toSafeInt(p.amount_centavos),
    currency_code: normalizeCurrency(p.currency_code),
    verification_status: p.verification_status as PaymentVerificationStatus,
  }));
  const reconciliation = reconcileBookingsAndPayments(reconcileBookings, reconcilePayments);

  return ok({
    from,
    to,
    currency_code: "PHP",
    gross_collected_centavos: grossCollected,
    total_refunds_centavos: totalRefunds,
    net_revenue_centavos: netRevenue,
    total_expenses_centavos: totalExpenses,
    estimated_noi_centavos: netRevenue - totalExpenses,
    bookings_count: confirmedBookings.length,
    nights_sold: totalNightsSold,
    active_units_count: unitCount,
    occupancy_rate_percent: occupancyRatePercent,
    kpis: formatKpisPayload(portfolioKpis),
    reconciliation,
    expenses_by_category: Array.from(expensesByCategory.entries()).map(
      ([category, amount_centavos]) => ({ category, amount_centavos })
    ),
    by_property: Array.from(byProperty.values()).map((row) => ({
      ...row,
      net_revenue_centavos: row.gross_collected_centavos - row.refunds_centavos,
      estimated_noi_centavos:
        row.gross_collected_centavos - row.refunds_centavos - row.expenses_centavos,
    })),
  });
}
