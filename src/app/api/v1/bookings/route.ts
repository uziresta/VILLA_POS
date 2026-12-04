import type { NextRequest } from "next/server";
import {
  apiError,
  mapDbError,
  ok,
  paginated,
  parsePagination,
  requireAuth,
  writeAuditLog,
} from "@/lib/api-helpers";
import {
  demoCreateBooking,
  enrichBooking,
  isDemoMode,
  readDemoDb,
} from "@/lib/demo-store";
import { computeBookingQuote } from "@/lib/money";
import { createBookingSchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  if (isDemoMode()) {
    const db = readDemoDb();
    const status = request.nextUrl.searchParams.get("status");
    const propertyId = request.nextUrl.searchParams.get("property_id");
    const unitId = request.nextUrl.searchParams.get("unit_id");
    const paymentStatus = request.nextUrl.searchParams.get("payment_status");
    const dateOn = request.nextUrl.searchParams.get("date");
    const items = db.bookings
      .filter((b) => {
        if (status && b.status !== status) return false;
        if (!status && (b.status === "cancelled" || b.status === "no_show")) return false;
        if (propertyId && b.property_id !== propertyId) return false;
        if (unitId && b.rentable_unit_id !== unitId) return false;
        if (paymentStatus === "paid" && b.payment_status !== "fully_paid") return false;
        if (paymentStatus === "unpaid" && b.payment_status === "fully_paid") return false;
        if (paymentStatus && paymentStatus !== "paid" && paymentStatus !== "unpaid" && b.payment_status !== paymentStatus) return false;
        if (dateOn && !(b.check_in_date <= dateOn && b.check_out_date > dateOn)) return false;
        return true;
      })
      .sort((a, b) => b.check_in_date.localeCompare(a.check_in_date))
      .map((b) => enrichBooking(db, b));
    return paginated(items, { page: 1, page_size: 100, total: items.length });
  }

  const auth = await requireAuth("bookings:read");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;
  const sp = request.nextUrl.searchParams;
  const { page, pageSize, from, to } = parsePagination(sp);

  let query = supabase
    .from("bookings")
    .select(
      "*, property:properties(id, code, name), rentable_unit:rentable_units(id, code, name), guest:guests(id, full_name, email, phone)",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  const propertyId = sp.get("property_id");
  const unitId = sp.get("unit_id");
  const status = sp.get("status");
  const paymentStatus = sp.get("payment_status");
  const source = sp.get("source");
  const checkInFrom = sp.get("check_in_from");
  const checkInTo = sp.get("check_in_to");
  const dateOn = sp.get("date");
  const search = sp.get("search")?.trim();

  if (propertyId) query = query.eq("property_id", propertyId);
  if (unitId) query = query.eq("rentable_unit_id", unitId);
  if (status) {
    query = query.eq("status", status);
  } else {
    query = query.not("status", "in", "(cancelled,no_show)");
  }
  if (paymentStatus === "paid") query = query.eq("payment_status", "fully_paid");
  else if (paymentStatus === "unpaid") query = query.neq("payment_status", "fully_paid");
  else if (paymentStatus) query = query.eq("payment_status", paymentStatus);
  if (source) query = query.eq("source", source);
  if (dateOn && /^\d{4}-\d{2}-\d{2}$/.test(dateOn)) {
    query = query.lte("check_in_date", dateOn).gt("check_out_date", dateOn);
  }
  if (checkInFrom) query = query.gte("check_in_date", checkInFrom);
  if (checkInTo) query = query.lte("check_in_date", checkInTo);
  if (search) query = query.ilike("booking_ref", `%${search}%`);

  const { data, count, error } = await query;
  if (error) return mapDbError(error);

  return paginated(data ?? [], { page, page_size: pageSize, total: count ?? 0 });
}

export async function POST(request: NextRequest) {
  if (isDemoMode()) {
    const body = await request.json().catch(() => null);
    const parsed = createBookingSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, "VALIDATION_ERROR", "Invalid booking payload.", parsed.error.flatten());
    }
    const res = demoCreateBooking(readDemoDb(), parsed.data);
    if (res.error) return apiError(res.error.status, res.error.code, res.error.message);
    return ok(res.booking, 201);
  }

  const auth = await requireAuth("bookings:write");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const idempotencyKey = request.headers.get("Idempotency-Key")?.trim() || null;

  if (idempotencyKey) {
    const { data: existing } = await supabase
      .from("bookings")
      .select("*")
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    if (existing) return ok(existing, 200);
  }

  const body = await request.json().catch(() => null);
  const parsed = createBookingSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid booking payload.", parsed.error.flatten());
  }

  const input = parsed.data;

  // Fetch unit for pricing & capacity validation
  const { data: unit, error: unitErr } = await supabase
    .from("rentable_units")
    .select("*")
    .eq("id", input.rentable_unit_id)
    .single();

  if (unitErr || !unit || !unit.is_active) {
    return apiError(404, "NOT_FOUND", "Active rentable unit not found.");
  }

  if (input.guest_count > unit.max_guests) {
    return apiError(
      400,
      "VALIDATION_ERROR",
      `Guest count (${input.guest_count}) exceeds unit capacity (${unit.max_guests}).`
    );
  }

  // Resolve or create minimal guest row when guest_name is supplied directly
  let guestId = input.guest_id;
  if (!guestId && input.guest_name) {
    let { data: createdGuest, error: guestErr } = await supabase
      .from("guests")
      .insert({
        full_name: input.guest_name.trim(),
        email: null,
        phone: null,
        created_by: staff.id,
      })
      .select("id")
      .single();

    // shortcut: fallback phone "-" when migration 0006 has not dropped guests email/phone CHECK yet; remove after 0006 is applied
    if (guestErr?.code === "23514") {
      const retry = await supabase
        .from("guests")
        .insert({
          full_name: input.guest_name.trim(),
          email: null,
          phone: "-",
          created_by: staff.id,
        })
        .select("id")
        .single();
      createdGuest = retry.data;
      guestErr = retry.error;
    }

    if (guestErr || !createdGuest) {
      return mapDbError(guestErr ?? { message: "Failed to create guest record." });
    }
    guestId = createdGuest.id;
  }

  if (!guestId) {
    return apiError(400, "VALIDATION_ERROR", "Guest name is required.");
  }

  const { data: settingsRow } = await supabase
    .from("system_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  // Compute quote or apply owner-entered booking price directly
  const quote = computeBookingQuote({
    checkInDate: input.check_in_date,
    checkOutDate: input.check_out_date,
    baseNightlyRateCentavos: unit.base_nightly_rate_centavos,
    weekendNightlyRateCentavos: unit.weekend_nightly_rate_centavos,
    holidayNightlyRateCentavos: unit.holiday_nightly_rate_centavos,
    peakDates: Array.isArray(settingsRow?.peak_dates) ? settingsRow.peak_dates : [],
    cleaningFeeCentavos: unit.cleaning_fee_centavos,
    extraGuestFeePerNightCentavos: unit.extra_guest_fee_centavos,
    guestCount: input.guest_count,
    pricingTiers: unit.pricing_tiers,
    selectedTierLabel: input.selected_tier_label,
    discountCentavos: input.discount_centavos,
    taxCentavos: input.tax_centavos,
  });

  const hasCustomPrice = input.total_amount_centavos !== undefined;
  const totalAmountCentavos = hasCustomPrice
    ? input.total_amount_centavos!
    : quote.totalAmountCentavos;
  const nightsSubtotalCentavos = hasCustomPrice
    ? totalAmountCentavos
    : quote.nightsSubtotalCentavos;
  const nightlyRateSnapshotCentavos = hasCustomPrice
    ? Math.round(totalAmountCentavos / Math.max(1, quote.nights))
    : quote.nightlyRateSnapshotCentavos;

  const roomAccessNote =
    !hasCustomPrice && quote.roomsIncluded != null
      ? quote.roomsIncluded < unit.bedrooms
        ? `Rooms Open: ${quote.roomsIncluded} of ${unit.bedrooms} Bedrooms`
        : `Rooms Open: All ${quote.roomsIncluded} Bedrooms`
      : null;
  const combinedSpecialRequests = [roomAccessNote, input.special_requests]
    .filter(Boolean)
    .join(" | ") || null;

  // Compute pending hold expiration if status === 'pending'
  let holdExpiresAt: string | null = null;
  if (input.status === "pending") {
    const holdHours =
      input.hold_hours !== undefined
        ? input.hold_hours
        : (settingsRow?.default_hold_hours ?? 24);
    holdExpiresAt = new Date(Date.now() + holdHours * 3600_000).toISOString();
  }

  const { data, error } = await supabase
    .from("bookings")
    .insert({
      property_id: unit.property_id,
      rentable_unit_id: unit.id,
      guest_id: guestId,
      status: input.status,
      source: input.source,
      check_in_date: input.check_in_date,
      check_out_date: input.check_out_date,
      guest_count: input.guest_count,
      nightly_rate_snapshot_centavos: nightlyRateSnapshotCentavos,
      nights_subtotal_centavos: nightsSubtotalCentavos,
      cleaning_fee_centavos: hasCustomPrice ? 0 : quote.cleaningFeeCentavos,
      extra_guest_fee_centavos: hasCustomPrice ? 0 : quote.extraGuestFeeCentavos,
      discount_centavos: hasCustomPrice ? 0 : quote.discountCentavos,
      tax_centavos: hasCustomPrice ? 0 : quote.taxCentavos,
      total_amount_centavos: totalAmountCentavos,
      deposit_required_centavos: input.deposit_required_centavos,
      payment_deadline: input.payment_deadline ?? null,
      hold_expires_at: holdExpiresAt,
      special_requests: combinedSpecialRequests,
      internal_notes: input.internal_notes ?? null,
      idempotency_key: idempotencyKey,
      created_by: staff.id,
    })
    .select(
      "*, property:properties(id, code, name), rentable_unit:rentable_units(id, code, name), guest:guests(id, full_name, email, phone)"
    )
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "booking.created",
    entityType: "booking",
    entityId: data.id,
    afterData: data,
  });

  return ok(data, 201);
}
