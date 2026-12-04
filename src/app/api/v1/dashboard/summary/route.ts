import type { NextRequest } from "next/server";
import { ok, requireAuth } from "@/lib/api-helpers";
import { enrichBooking, isDemoMode, readDemoDb } from "@/lib/demo-store";
import { addIsoDays, getManilaTodayIso, parseIsoDateUtc } from "@/lib/money";

const REVENUE_STATUSES = new Set(["confirmed", "checked_in", "checked_out"]);

function getMonthBounds(todayIso: string) {
  const monthStart = `${todayIso.slice(0, 7)}-01`;
  const [y, m] = todayIso.split("-").map(Number);
  const nextMonthStart = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  return { monthStart, nextMonthStart };
}

function getWeekdayShort(isoDate: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: "UTC",
  }).format(parseIsoDateUtc(isoDate));
}

interface NormalizedStay {
  id: string;
  booking_ref: string;
  property_id: string;
  rentable_unit_id: string;
  status: string;
  payment_status: string;
  check_in_date: string;
  check_out_date: string;
  total_amount_centavos: number;
  special_requests?: string | null;
  guest_name: string;
  property_name: string;
  unit_name: string;
}

interface BlockWindow {
  rentable_unit_id: string;
  start_date: string;
  end_date: string;
}

function buildVillaBoards(params: {
  today: string;
  units: Array<{ id: string; property_id: string; name: string; property_name: string; bedrooms: number }>;
  stays: NormalizedStay[];
  blocks: BlockWindow[];
}) {
  const weekDates = Array.from({ length: 7 }, (_, i) => addIsoDays(params.today, i));

  return params.units.map((u) => {
    const unitStays = params.stays
      .filter((s) => s.rentable_unit_id === u.id)
      .sort((a, b) => a.check_in_date.localeCompare(b.check_in_date));
    const unitBlocks = params.blocks.filter((blk) => blk.rentable_unit_id === u.id);

    const currentStay =
      unitStays.find((s) => s.check_in_date <= params.today && s.check_out_date > params.today) ??
      null;
    const nextStay =
      unitStays.find((s) => s.check_in_date > params.today) ?? null;

    const week = weekDates.map((iso) => {
      const stay = unitStays.find((s) => s.check_in_date <= iso && s.check_out_date > iso);
      const blocked = unitBlocks.some((blk) => blk.start_date <= iso && blk.end_date > iso);
      return {
        date: iso,
        day_short: getWeekdayShort(iso),
        day_num: iso.slice(8, 10),
        status: blocked ? "blocked" : stay ? "booked" : "available",
        guest_name: stay?.guest_name ?? null,
      };
    });

    const isGold =
      u.property_name.toLowerCase().includes("gold") || u.name.toLowerCase().includes("gold");

    return {
      property_id: u.property_id,
      unit_id: u.id,
      name: u.property_name,
      unit_label: u.name,
      bedrooms: u.bedrooms,
      is_gold: isGold,
      occupied_today: Boolean(currentStay),
      current_booking: currentStay
        ? {
            id: currentStay.id,
            booking_ref: currentStay.booking_ref,
            guest_name: currentStay.guest_name,
            check_in_date: currentStay.check_in_date,
            check_out_date: currentStay.check_out_date,
            total_amount_centavos: currentStay.total_amount_centavos,
            payment_status: currentStay.payment_status,
          }
        : null,
      next_booking: nextStay
        ? {
            id: nextStay.id,
            booking_ref: nextStay.booking_ref,
            guest_name: nextStay.guest_name,
            check_in_date: nextStay.check_in_date,
            check_out_date: nextStay.check_out_date,
            total_amount_centavos: nextStay.total_amount_centavos,
            payment_status: nextStay.payment_status,
          }
        : null,
      week,
    };
  });
}

function pickFirst<T>(val: T | T[] | null | undefined): T | undefined {
  return Array.isArray(val) ? val[0] : (val ?? undefined);
}

export async function GET(request: NextRequest) {
  const dateParam = request.nextUrl.searchParams.get("date");
  const today =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : getManilaTodayIso();
  const { monthStart, nextMonthStart } = getMonthBounds(today);
  const weekEnd = addIsoDays(today, 7);

  if (isDemoMode()) {
    const db = readDemoDb();
    const activeUnits = db.units
      .filter((u) => u.is_active)
      .map((u) => ({
        id: u.id,
        property_id: u.property_id,
        name: u.name,
        bedrooms: u.bedrooms,
        property_name: db.properties.find((p) => p.id === u.property_id)?.name ?? u.name,
      }));
    const totalUnits = activeUnits.length;

    const activeBookings = db.bookings
      .filter((b) => b.status === "pending" || b.status === "confirmed" || b.status === "checked_in")
      .map((b) => enrichBooking(db, b));

    const normalizedStays: NormalizedStay[] = activeBookings.map((b) => ({
      id: b.id,
      booking_ref: b.booking_ref,
      property_id: b.property_id,
      rentable_unit_id: b.rentable_unit_id,
      status: b.status,
      payment_status: b.payment_status,
      check_in_date: b.check_in_date,
      check_out_date: b.check_out_date,
      total_amount_centavos: b.total_amount_centavos,
      special_requests: b.special_requests,
      guest_name: b.guest?.full_name ?? "Guest",
      property_name: b.property?.name ?? "Villa",
      unit_name: b.rentable_unit?.name ?? "Villa",
    }));

    const villas = buildVillaBoards({
      today,
      units: activeUnits,
      stays: normalizedStays,
      blocks: db.blocks,
    });

    const occupied = villas.filter((v) => v.occupied_today).length;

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

    const unpaidBookings = normalizedStays
      .filter((s) => REVENUE_STATUSES.has(s.status) && s.payment_status !== "fully_paid")
      .sort((a, b) => a.check_in_date.localeCompare(b.check_in_date))
      .slice(0, 6);

    const upcoming = activeBookings
      .filter((b) => b.check_out_date > today)
      .sort((a, b) => a.check_in_date.localeCompare(b.check_in_date))
      .slice(0, 10);

    return ok({
      date: today,
      month: today.slice(0, 7),
      total_properties: db.properties.filter((p) => p.is_active).length,
      total_units: totalUnits,
      available_units_today: Math.max(0, totalUnits - occupied),
      occupied_units_today: occupied,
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
        totalUnits > 0 ? Math.round((occupied / totalUnits) * 1000) / 10 : 0,
      villas,
      unpaid_bookings: unpaidBookings,
      upcoming_reservations: upcoming,
    });
  }

  const auth = await requireAuth("dashboard:read");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;

  const [unitsRes, activeBookingsRes, weekBlocksRes, monthBookingsRes, monthExpensesRes] =
    await Promise.all([
      supabase
        .from("rentable_units")
        .select("id, property_id, name, bedrooms, property:properties(id, name, is_active)")
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("bookings")
        .select(
          "id, booking_ref, property_id, rentable_unit_id, status, payment_status, check_in_date, check_out_date, total_amount_centavos, special_requests, guest:guests(full_name), rentable_unit:rentable_units(name), property:properties(name)"
        )
        .in("status", ["pending", "confirmed", "checked_in"])
        .gt("check_out_date", today)
        .order("check_in_date", { ascending: true }),
      supabase
        .from("calendar_blocks")
        .select("rentable_unit_id, start_date, end_date")
        .lt("start_date", weekEnd)
        .gt("end_date", today),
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

  const activeUnits = (unitsRes.data ?? [])
    .map((u) => {
      const prop = pickFirst(u.property);
      if (!prop || !prop.is_active) return null;
      return {
        id: u.id,
        property_id: u.property_id,
        name: u.name,
        bedrooms: u.bedrooms ?? 0,
        property_name: prop.name,
      };
    })
    .filter((u): u is NonNullable<typeof u> => Boolean(u));

  const bookings = activeBookingsRes.data ?? [];
  const normalizedStays: NormalizedStay[] = bookings.map((b) => ({
    id: b.id,
    booking_ref: b.booking_ref,
    property_id: b.property_id,
    rentable_unit_id: b.rentable_unit_id,
    status: b.status,
    payment_status: b.payment_status ?? "unpaid",
    check_in_date: b.check_in_date,
    check_out_date: b.check_out_date,
    total_amount_centavos: b.total_amount_centavos ?? 0,
    special_requests: b.special_requests,
    guest_name: pickFirst(b.guest)?.full_name ?? "Guest",
    property_name: pickFirst(b.property)?.name ?? "Villa",
    unit_name: pickFirst(b.rentable_unit)?.name ?? "Villa",
  }));

  const villas = buildVillaBoards({
    today,
    units: activeUnits,
    stays: normalizedStays,
    blocks: weekBlocksRes.data ?? [],
  });

  const totalUnits = activeUnits.length;
  const occupiedUnitsToday = villas.filter((v) => v.occupied_today).length;
  let checkInsToday = 0;
  let checkOutsToday = 0;
  for (const b of normalizedStays) {
    const isConfirmedStay = b.status === "confirmed" || b.status === "checked_in";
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

  const unpaidBookings = normalizedStays
    .filter((s) => REVENUE_STATUSES.has(s.status) && s.payment_status !== "fully_paid")
    .slice(0, 6);

  return ok({
    date: today,
    month: today.slice(0, 7),
    total_properties: new Set(activeUnits.map((u) => u.property_id)).size,
    total_units: totalUnits,
    available_units_today: Math.max(0, totalUnits - occupiedUnitsToday),
    occupied_units_today: occupiedUnitsToday,
    check_ins_today: checkInsToday,
    check_outs_today: checkOutsToday,
    monthly_bookings_count: paidMonthlyBookings.length,
    monthly_unpaid_count: unpaidMonthlyCount,
    monthly_revenue_centavos: monthlyRevenue,
    monthly_net_revenue_centavos: monthlyRevenue,
    monthly_expenses_centavos: monthlyExpenses,
    monthly_net_profit_centavos: monthlyRevenue - monthlyExpenses,
    occupancy_rate_percent:
      totalUnits > 0 ? Math.round((occupiedUnitsToday / totalUnits) * 1000) / 10 : 0,
    villas,
    unpaid_bookings: unpaidBookings,
    upcoming_reservations: bookings.slice(0, 10),
  });
}
