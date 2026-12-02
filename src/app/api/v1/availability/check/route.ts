import type { NextRequest } from "next/server";
import { apiError, mapDbError, ok, requireAuth } from "@/lib/api-helpers";
import { checkDemoConflicts, isDemoMode, readDemoDb } from "@/lib/demo-store";
import { computeBookingQuote } from "@/lib/money";

export async function GET(request: NextRequest) {
  if (isDemoMode()) {
    const sp = request.nextUrl.searchParams;
    const unitId = sp.get("unit_id");
    const checkIn = sp.get("check_in");
    const checkOut = sp.get("check_out");
    if (!unitId || !checkIn || !checkOut || checkOut <= checkIn) {
      return apiError(400, "VALIDATION_ERROR", "Valid unit_id, check_in, and check_out are required.");
    }
    const db = readDemoDb();
    const unit = db.units.find((u) => u.id === unitId);
    if (!unit) return apiError(404, "NOT_FOUND", "Rentable unit not found.");
    const conflicts = checkDemoConflicts(db, unitId, checkIn, checkOut, sp.get("exclude_booking_id") ?? undefined);
    const guestCount = Number(sp.get("guest_count") ?? "10") || 10;
    const quote = computeBookingQuote({
      checkInDate: checkIn,
      checkOutDate: checkOut,
      baseNightlyRateCentavos: unit.base_nightly_rate_centavos,
      weekendNightlyRateCentavos: unit.weekend_nightly_rate_centavos,
      cleaningFeeCentavos: unit.cleaning_fee_centavos,
      extraGuestFeePerNightCentavos: unit.extra_guest_fee_centavos,
      guestCount,
      pricingTiers: unit.pricing_tiers,
    });
    return ok({ available: conflicts.length === 0 && unit.is_active, unit_is_active: unit.is_active, conflicts, quote });
  }

  const auth = await requireAuth("calendar:read");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;
  const sp = request.nextUrl.searchParams;
  const unitId = sp.get("unit_id");
  const checkIn = sp.get("check_in");
  const checkOut = sp.get("check_out");
  const excludeBookingId = sp.get("exclude_booking_id");

  if (!unitId || !checkIn || !checkOut) {
    return apiError(400, "VALIDATION_ERROR", "unit_id, check_in, and check_out are required.");
  }
  if (checkOut <= checkIn) {
    return apiError(400, "VALIDATION_ERROR", "check_out must be after check_in.");
  }

  const { data: unit, error: unitErr } = await supabase
    .from("rentable_units")
    .select("*")
    .eq("id", unitId)
    .single();

  if (unitErr || !unit) {
    return apiError(404, "NOT_FOUND", "Rentable unit not found.");
  }

  let bookingsQuery = supabase
    .from("bookings")
    .select("id, booking_ref, status, check_in_date, check_out_date")
    .eq("rentable_unit_id", unitId)
    .in("status", ["pending", "confirmed", "checked_in"])
    .lt("check_in_date", checkOut)
    .gt("check_out_date", checkIn);

  if (excludeBookingId) {
    bookingsQuery = bookingsQuery.neq("id", excludeBookingId);
  }

  const blocksQuery = supabase
    .from("calendar_blocks")
    .select("id, reason, start_date, end_date")
    .eq("rentable_unit_id", unitId)
    .lt("start_date", checkOut)
    .gt("end_date", checkIn);

  const [bookingsRes, blocksRes] = await Promise.all([bookingsQuery, blocksQuery]);
  if (bookingsRes.error) return mapDbError(bookingsRes.error);
  if (blocksRes.error) return mapDbError(blocksRes.error);

  const conflicts = [
    ...(bookingsRes.data ?? []).map((b) => ({ type: "booking", ...b })),
    ...(blocksRes.data ?? []).map((blk) => ({ type: "calendar_block", ...blk })),
  ];

  const guestCount = Number(sp.get("guest_count") ?? "10") || 10;
  const quote = computeBookingQuote({
    checkInDate: checkIn,
    checkOutDate: checkOut,
    baseNightlyRateCentavos: unit.base_nightly_rate_centavos,
    weekendNightlyRateCentavos: unit.weekend_nightly_rate_centavos,
    cleaningFeeCentavos: unit.cleaning_fee_centavos,
    extraGuestFeePerNightCentavos: unit.extra_guest_fee_centavos,
    guestCount,
    pricingTiers: unit.pricing_tiers,
  });

  return ok({
    available: conflicts.length === 0 && unit.is_active,
    unit_is_active: unit.is_active,
    conflicts,
    quote,
  });
}
