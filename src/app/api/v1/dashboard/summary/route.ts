import type { NextRequest } from "next/server";
import { ok, requireAuth } from "@/lib/api-helpers";
import { enrichBooking, isDemoMode, readDemoDb } from "@/lib/demo-store";
import { getManilaTodayIso } from "@/lib/money";

const REVENUE_STATUSES = new Set(["confirmed", "checked_in", "checked_out"]);

function getMonthBounds(todayIso: string) {
  const monthStart = `${todayIso.slice(0, 7)}-01`;
  const [y, m] = todayIso.split("-").map(Number);
  const nextMonthStart = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  return { monthStart, nextMonthStart };
}

export async function GET(request: NextRequest) {
  const dateParam = request.nextUrl.searchParams.get("date");
  const today =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : getManilaTodayIso();
  const { monthStart, nextMonthStart } = getMonthBounds(today);

  if (isDemoMode()) {
    const db = readDemoDb();
    const activeUnits = db.units.filter((u) => u.is_active);
    const totalUnits = activeUnits.length;

    const activeBookings = db.bookings
      .filter((b) => b.status === "pending" || b.status === "confirmed" || b.status === "checked_in")
      .map((b) => enrichBooking(db, b));

    const occupied = new Set(
      activeBookings
        .filter(
          (b) =>
            (b.status === "confirmed" || b.status === "checked_in") &&
            b.check_in_date <= today &&
            b.check_out_date > today
        )
        .map((b) => b.rentable_unit_id)
    );

    const monthlyBookings = db.bookings.filter(
      (b) =>
        REVENUE_STATUSES.has(b.status) &&
        b.check_in_date >= monthStart &&
        b.check_in_date < nextMonthStart
    );
    const paidMonthlyBookings = monthlyBookings.filter((b) => b.payment_status === "fully_paid");
    const unpaidMonthlyCount = monthlyBookings.length - paidMonthlyBookings.length;
    const monthlyRevenue = paidMonthlyBookings.reduce((s, b) => s + b.total_amount_centavos, 0);
    const monthlyExpenses = db.expenses
      .filter((e) => e.expense_date >= monthStart && e.expense_date < nextMonthStart)
      .reduce((s, e) => s + e.amount_centavos, 0);

    const upcoming = activeBookings
      .filter((b) => b.check_out_date > today)
      .sort((a, b) => a.check_in_date.localeCompare(b.check_in_date))
      .slice(0, 10);

    return ok({
      date: today,
      month: today.slice(0, 7),
      total_properties: db.properties.filter((p) => p.is_active).length,
      total_units: totalUnits,
      available_units_today: Math.max(0, totalUnits - occupied.size),
      occupied_units_today: occupied.size,
      check_ins_today: activeBookings.filter(
        (b) => b.check_in_date === today && (b.status === "confirmed" || b.status === "checked_in")
      ).length,
      check_outs_today: activeBookings.filter(
        (b) => b.check_out_date === today && (b.status === "confirmed" || b.status === "checked_in")
      ).length,
      monthly_bookings_count: paidMonthlyBookings.length,
      monthly_unpaid_count: unpaidMonthlyCount,
      monthly_revenue_centavos: monthlyRevenue,
      monthly_net_revenue_centavos: monthlyRevenue,
      monthly_expenses_centavos: monthlyExpenses,
      monthly_net_profit_centavos: monthlyRevenue - monthlyExpenses,
      occupancy_rate_percent:
        totalUnits > 0 ? Math.round((occupied.size / totalUnits) * 1000) / 10 : 0,
      upcoming_reservations: upcoming,
    });
  }

  const auth = await requireAuth("dashboard:read");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;

  const [propertiesRes, unitsRes, activeBookingsRes, monthBookingsRes, monthExpensesRes] =
    await Promise.all([
      supabase.from("properties").select("id", { count: "exact", head: true }).eq("is_active", true),
      supabase.from("rentable_units").select("id", { count: "exact", head: true }).eq("is_active", true),
      supabase
        .from("bookings")
        .select(
          "id, booking_ref, status, payment_status, check_in_date, check_out_date, rentable_unit_id, total_amount_centavos, special_requests, guest:guests(full_name), rentable_unit:rentable_units(name), property:properties(name)"
        )
        .in("status", ["pending", "confirmed", "checked_in"])
        .gt("check_out_date", today)
        .order("check_in_date", { ascending: true }),
      supabase
        .from("bookings")
        .select("id, payment_status, total_amount_centavos")
        .in("status", ["confirmed", "checked_in", "checked_out"])
        .gte("check_in_date", monthStart)
        .lt("check_in_date", nextMonthStart),
      supabase
        .from("expenses")
        .select("amount_centavos")
        .gte("expense_date", monthStart)
        .lt("expense_date", nextMonthStart),
    ]);

  const totalProperties = propertiesRes.count ?? 0;
  const totalUnits = unitsRes.count ?? 0;
  const bookings = activeBookingsRes.data ?? [];

  const occupiedUnitIds = new Set<string>();
  let checkInsToday = 0;
  let checkOutsToday = 0;

  for (const b of bookings) {
    const isConfirmedStay = b.status === "confirmed" || b.status === "checked_in";
    if (isConfirmedStay && b.check_in_date <= today && b.check_out_date > today) {
      occupiedUnitIds.add(b.rentable_unit_id);
    }
    if (isConfirmedStay && b.check_in_date === today) checkInsToday++;
    if (isConfirmedStay && b.check_out_date === today) checkOutsToday++;
  }

  const monthlyBookings = monthBookingsRes.data ?? [];
  const paidMonthlyBookings = monthlyBookings.filter((b) => b.payment_status === "fully_paid");
  const unpaidMonthlyCount = monthlyBookings.length - paidMonthlyBookings.length;
  const monthlyRevenue = paidMonthlyBookings.reduce(
    (sum, b) => sum + (b.total_amount_centavos ?? 0),
    0
  );
  const monthlyExpenses = (monthExpensesRes.data ?? []).reduce(
    (sum, e) => sum + (e.amount_centavos ?? 0),
    0
  );

  const occupiedUnitsToday = occupiedUnitIds.size;
  const availableUnitsToday = Math.max(0, totalUnits - occupiedUnitsToday);
  const occupancyRatePercent =
    totalUnits > 0 ? Math.round((occupiedUnitsToday / totalUnits) * 1000) / 10 : 0;

  return ok({
    date: today,
    month: today.slice(0, 7),
    total_properties: totalProperties,
    total_units: totalUnits,
    available_units_today: availableUnitsToday,
    occupied_units_today: occupiedUnitsToday,
    check_ins_today: checkInsToday,
    check_outs_today: checkOutsToday,
    monthly_bookings_count: paidMonthlyBookings.length,
    monthly_unpaid_count: unpaidMonthlyCount,
    monthly_revenue_centavos: monthlyRevenue,
    monthly_net_revenue_centavos: monthlyRevenue,
    monthly_expenses_centavos: monthlyExpenses,
    monthly_net_profit_centavos: monthlyRevenue - monthlyExpenses,
    occupancy_rate_percent: occupancyRatePercent,
    upcoming_reservations: bookings.slice(0, 10),
  });
}
