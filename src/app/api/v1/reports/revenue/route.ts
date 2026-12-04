import type { NextRequest } from "next/server";
import { apiError, mapDbError, ok, requireAuth } from "@/lib/api-helpers";
import { isDemoMode, readDemoDb } from "@/lib/demo-store";
import { buildTwoVillaAnalytics } from "@/lib/finance-kpis";
import type { BookingStatus, PaymentStatus } from "@/lib/types";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const from = sp.get("from");
  const to = sp.get("to");
  const propertyId = sp.get("property_id") || null;

  if (!from || !to || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return apiError(400, "VALIDATION_ERROR", "from and to query params (YYYY-MM-DD) are required.");
  }
  if (to < from) {
    return apiError(400, "VALIDATION_ERROR", "to date must be on or after from date.");
  }

  if (isDemoMode()) {
    const db = readDemoDb();
    const activeProperties = db.properties.filter((p) => p.is_active).map((p) => ({
      id: p.id,
      name: p.name,
      activeUnits: db.units.filter((u) => u.property_id === p.id && u.is_active).length,
    }));

    const analytics = buildTwoVillaAnalytics({
      from,
      to,
      propertyId,
      properties: activeProperties,
      bookings: db.bookings.map((b) => ({
        id: b.id,
        property_id: b.property_id,
        status: b.status,
        payment_status: b.payment_status,
        check_in_date: b.check_in_date,
        check_out_date: b.check_out_date,
        nights: b.nights,
        total_amount_centavos: b.total_amount_centavos,
      })),
      expenses: db.expenses.map((e) => ({
        id: e.id,
        property_id: e.property_id,
        category: e.category,
        expense_date: e.expense_date,
        amount_centavos: e.amount_centavos,
      })),
    });

    return ok({
      ...analytics,
      // Keep legacy field aliases so any existing callers stay compatible
      gross_collected_centavos: analytics.total_revenue_centavos,
      total_refunds_centavos: 0,
      net_revenue_centavos: analytics.total_revenue_centavos,
      estimated_noi_centavos: analytics.net_profit_centavos,
      properties: activeProperties.map((p) => ({ id: p.id, name: p.name })),
    });
  }

  const auth = await requireAuth("reports:revenue");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;

  let bookingsQuery = supabase
    .from("bookings")
    .select("id, property_id, status, payment_status, check_in_date, check_out_date, nights, total_amount_centavos")
    .gte("check_in_date", from)
    .lte("check_in_date", to);
  if (propertyId) bookingsQuery = bookingsQuery.eq("property_id", propertyId);

  let expensesQuery = supabase
    .from("expenses")
    .select("id, property_id, category, expense_date, amount_centavos")
    .gte("expense_date", from)
    .lte("expense_date", to);
  if (propertyId) expensesQuery = expensesQuery.eq("property_id", propertyId);

  const [propsRes, unitsRes, bookingsRes, expensesRes] = await Promise.all([
    supabase.from("properties").select("id, name").eq("is_active", true).order("name"),
    supabase.from("rentable_units").select("id, property_id").eq("is_active", true),
    bookingsQuery,
    expensesQuery,
  ]);

  if (propsRes.error) return mapDbError(propsRes.error);
  if (unitsRes.error) return mapDbError(unitsRes.error);
  if (bookingsRes.error) return mapDbError(bookingsRes.error);
  if (expensesRes.error) return mapDbError(expensesRes.error);

  const unitCounts = new Map<string, number>();
  for (const u of unitsRes.data ?? []) {
    unitCounts.set(u.property_id, (unitCounts.get(u.property_id) ?? 0) + 1);
  }

  const activeProperties = (propsRes.data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    activeUnits: unitCounts.get(p.id) ?? 0,
  }));

  const analytics = buildTwoVillaAnalytics({
    from,
    to,
    propertyId,
    properties: activeProperties,
    bookings: (bookingsRes.data ?? []).map((b) => ({
      id: b.id,
      property_id: b.property_id,
      status: b.status as BookingStatus,
      payment_status: (b.payment_status ?? "unpaid") as PaymentStatus,
      check_in_date: b.check_in_date,
      check_out_date: b.check_out_date,
      nights: b.nights ?? 0,
      total_amount_centavos: b.total_amount_centavos ?? 0,
    })),
    expenses: (expensesRes.data ?? []).map((e) => ({
      id: e.id,
      property_id: e.property_id ?? null,
      category: e.category,
      expense_date: e.expense_date,
      amount_centavos: e.amount_centavos ?? 0,
    })),
  });

  return ok({
    ...analytics,
    gross_collected_centavos: analytics.total_revenue_centavos,
    total_refunds_centavos: 0,
    net_revenue_centavos: analytics.total_revenue_centavos,
    estimated_noi_centavos: analytics.net_profit_centavos,
    properties: activeProperties.map((p) => ({ id: p.id, name: p.name })),
  });
}
