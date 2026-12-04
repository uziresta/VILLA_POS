import type { NextRequest } from "next/server";
import { ok, requireAuth } from "@/lib/api-helpers";
import { enrichBooking, isDemoMode, readDemoDb } from "@/lib/demo-store";
import { buildFbFollowUpQueue } from "@/lib/followup-queue";
import type { Booking } from "@/lib/types";

function getManilaTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function GET(request: NextRequest) {
  const dateParam = request.nextUrl.searchParams.get("date");
  const today =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : getManilaTodayIso();

  if (isDemoMode()) {
    const db = readDemoDb();
    const activeBookings = db.bookings
      .filter((b) => b.status === "pending" || b.status === "confirmed" || b.status === "checked_in")
      .map((b) => enrichBooking(db, b));
    const occupied = new Set(
      activeBookings
        .filter((b) => (b.status === "confirmed" || b.status === "checked_in") && b.check_in_date <= today && b.check_out_date > today)
        .map((b) => b.rentable_unit_id)
    );
    const totalUnits = db.units.filter((u) => u.is_active).length;
    const gross = db.payments
      .filter((p) => p.verification_status === "verified" && p.entry_type === "payment")
      .reduce((s, p) => s + p.amount_centavos, 0);
    const refunds = db.payments
      .filter((p) => p.verification_status === "verified" && p.entry_type === "refund")
      .reduce((s, p) => s + p.amount_centavos, 0);
    const monthlyExpenses = db.expenses.reduce((s, e) => s + e.amount_centavos, 0);

    const checkInUnitsToday = new Set(
      activeBookings
        .filter((b) => b.check_in_date === today && (b.status === "confirmed" || b.status === "checked_in"))
        .map((b) => b.rentable_unit_id)
    );
    const demoAlerts: Array<{ type: string; message: string; booking_id?: string }> = [];
    for (const b of activeBookings) {
      if (
        b.check_out_date === today &&
        (b.status === "confirmed" || b.status === "checked_in") &&
        checkInUnitsToday.has(b.rentable_unit_id)
      ) {
        demoAlerts.push({
          type: "same_day_turnover",
          message: `Same-Day Turnover (11:00 AM → 2:00 PM, 3h cleaning window): ${b.property?.name ?? ""} ${b.rentable_unit?.name ?? ""} — No late check-out allowed.`,
          booking_id: b.id,
        });
      }
    }

    const nowIso = new Date().toISOString();
    const expiredHolds = activeBookings
      .filter((b) => b.status === "pending" && b.hold_expires_at && b.hold_expires_at < nowIso)
      .map((b) => ({
        id: b.id,
        booking_ref: b.booking_ref,
        guest_name: b.guest?.full_name ?? "Guest",
        unit_name: b.rentable_unit?.name ?? b.property?.name ?? "Villa",
        check_in_date: b.check_in_date,
        check_out_date: b.check_out_date,
        hold_expires_at: b.hold_expires_at!,
      }));

    const followUpQueue = buildFbFollowUpQueue({
      bookings: activeBookings,
      todayIso: today,
      nowIso,
    });

    return ok({
      date: today,
      total_properties: db.properties.filter((p) => p.is_active).length,
      total_units: totalUnits,
      available_units_today: Math.max(0, totalUnits - occupied.size),
      occupied_units_today: occupied.size,
      check_ins_today: activeBookings.filter((b) => b.check_in_date === today && (b.status === "confirmed" || b.status === "checked_in")).length,
      check_outs_today: activeBookings.filter((b) => b.check_out_date === today && (b.status === "confirmed" || b.status === "checked_in")).length,
      pending_bookings_count: activeBookings.filter((b) => b.status === "pending").length,
      unpaid_or_partial_bookings_count: activeBookings.filter((b) => b.payment_status !== "fully_paid" && b.payment_status !== "refunded").length,
      monthly_gross_revenue_centavos: gross,
      monthly_refunds_centavos: refunds,
      monthly_net_revenue_centavos: gross - refunds,
      monthly_expenses_centavos: monthlyExpenses,
      occupancy_rate_percent: totalUnits > 0 ? Math.round((occupied.size / totalUnits) * 1000) / 10 : 0,
      upcoming_reservations: activeBookings.filter((b) => b.check_in_date >= today).slice(0, 10),
      recent_activity: db.auditLogs.slice(0, 10),
      alerts: demoAlerts,
      expired_holds: expiredHolds,
      follow_up_queue: followUpQueue,
    });
  }

  const auth = await requireAuth("dashboard:read");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;

  const monthStart = `${today.slice(0, 7)}-01`;
  const [y, m] = today.split("-").map(Number);
  const nextMonthDate = new Date(Date.UTC(y, m, 1));
  const nextMonthStart = nextMonthDate.toISOString().slice(0, 10);

  const [
    propertiesRes,
    unitsRes,
    activeBookingsRes,
    monthlyPaymentsRes,
    auditRes,
  ] = await Promise.all([
    supabase.from("properties").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.from("rentable_units").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase
      .from("bookings")
      .select(
        "id, booking_ref, status, payment_status, check_in_date, check_out_date, rentable_unit_id, total_amount_centavos, deposit_required_centavos, hold_expires_at, guest:guests(full_name), rentable_unit:rentable_units(name), property:properties(name)"
      )
      .in("status", ["pending", "confirmed", "checked_in"])
      .order("check_in_date", { ascending: true }),
    supabase
      .from("payment_transactions")
      .select("entry_type, amount_centavos")
      .eq("verification_status", "verified")
      .gte("paid_at", `${monthStart}T00:00:00+08:00`)
      .lt("paid_at", `${nextMonthStart}T00:00:00+08:00`),
    supabase
      .from("audit_logs")
      .select("id, action, entity_type, entity_id, created_at")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const totalProperties = propertiesRes.count ?? 0;
  const totalUnits = unitsRes.count ?? 0;
  const bookings = activeBookingsRes.data ?? [];

  const occupiedUnitIds = new Set<string>();
  let checkInsToday = 0;
  let checkOutsToday = 0;
  let pendingCount = 0;
  let unpaidOrPartialCount = 0;

  const nowIso = new Date().toISOString();
  const alerts: Array<{ type: string; message: string; booking_id?: string }> = [];

  for (const b of bookings) {
    if (b.check_in_date <= today && b.check_out_date > today && (b.status === "confirmed" || b.status === "checked_in")) {
      occupiedUnitIds.add(b.rentable_unit_id);
    }
    if (b.check_in_date === today && (b.status === "confirmed" || b.status === "checked_in")) {
      checkInsToday++;
    }
    if (b.check_out_date === today && (b.status === "confirmed" || b.status === "checked_in")) {
      checkOutsToday++;
    }
    if (b.status === "pending") {
      pendingCount++;
      if (b.hold_expires_at && b.hold_expires_at < nowIso) {
        alerts.push({
          type: "expired_hold",
          message: `Pending booking ${b.booking_ref} hold has expired.`,
          booking_id: b.id,
        });
      }
    }
    if (
      b.payment_status === "unpaid" ||
      b.payment_status === "partially_paid" ||
      b.payment_status === "deposit_paid" ||
      b.payment_status === "overdue"
    ) {
      unpaidOrPartialCount++;
      if (b.payment_status === "overdue") {
        alerts.push({
          type: "overdue_payment",
          message: `Booking ${b.booking_ref} has an overdue balance.`,
          booking_id: b.id,
        });
      }
    }
  }

  let monthlyGross = 0;
  let monthlyRefunds = 0;
  for (const p of monthlyPaymentsRes.data ?? []) {
    if (p.entry_type === "payment") monthlyGross += p.amount_centavos;
    else if (p.entry_type === "refund") monthlyRefunds += p.amount_centavos;
  }

  const occupiedUnitsToday = occupiedUnitIds.size;
  const availableUnitsToday = Math.max(0, totalUnits - occupiedUnitsToday);
  const occupancyRatePercent =
    totalUnits > 0 ? Math.round((occupiedUnitsToday / totalUnits) * 1000) / 10 : 0;

  const upcomingReservations = bookings
    .filter((b) => b.check_in_date >= today)
    .slice(0, 10);

  const pickFirst = <T,>(val: T | T[] | null | undefined): T | undefined => {
    if (Array.isArray(val)) return val[0];
    return val ?? undefined;
  };

  const normalizedBookings = bookings.map((b) => ({
    ...b,
    deposit_required_centavos: b.deposit_required_centavos ?? 0,
    guest: pickFirst(b.guest),
    rentable_unit: pickFirst(b.rentable_unit),
    property: pickFirst(b.property),
  })) as unknown as Booking[];

  const expiredHolds = normalizedBookings
    .filter((b) => b.status === "pending" && b.hold_expires_at && b.hold_expires_at < nowIso)
    .map((b) => ({
      id: b.id,
      booking_ref: b.booking_ref,
      guest_name: b.guest?.full_name ?? "Guest",
      unit_name: b.rentable_unit?.name ?? b.property?.name ?? "Villa",
      check_in_date: b.check_in_date,
      check_out_date: b.check_out_date,
      hold_expires_at: b.hold_expires_at!,
    }));

  const followUpQueue = buildFbFollowUpQueue({
    bookings: normalizedBookings,
    todayIso: today,
    nowIso,
  });

  return ok({
    date: today,
    total_properties: totalProperties,
    total_units: totalUnits,
    available_units_today: availableUnitsToday,
    occupied_units_today: occupiedUnitsToday,
    check_ins_today: checkInsToday,
    check_outs_today: checkOutsToday,
    pending_bookings_count: pendingCount,
    unpaid_or_partial_bookings_count: unpaidOrPartialCount,
    monthly_gross_revenue_centavos: monthlyGross,
    monthly_refunds_centavos: monthlyRefunds,
    monthly_net_revenue_centavos: monthlyGross - monthlyRefunds,
    occupancy_rate_percent: occupancyRatePercent,
    upcoming_reservations: upcomingReservations,
    recent_activity: auditRes.data ?? [],
    alerts,
    expired_holds: expiredHolds,
    follow_up_queue: followUpQueue,
  });
}
