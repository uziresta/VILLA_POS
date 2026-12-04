import type { NextRequest } from "next/server";
import {
  apiError,
  mapDbError,
  ok,
  requireAuth,
  writeAuditLog,
} from "@/lib/api-helpers";
import { isLockingBookingStatus } from "@/lib/booking-rules";
import {
  checkDemoConflicts,
  enrichBooking,
  isDemoMode,
  readDemoDb,
  writeDemoDb,
} from "@/lib/demo-store";
import { computeBookingQuote, derivePaymentStatus } from "@/lib/money";
import { updateBookingSchema } from "@/lib/validation";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ bookingId: string }> }
) {
  const auth = await requireAuth("bookings:read");
  if ("response" in auth) return auth.response;

  const { bookingId } = await context.params;
  const { supabase } = auth.ctx;

  const [bookingRes, paymentsRes, auditRes] = await Promise.all([
    supabase
      .from("bookings")
      .select(
        "*, property:properties(*), rentable_unit:rentable_units(*), guest:guests(*)"
      )
      .eq("id", bookingId)
      .single(),
    supabase
      .from("payment_transactions")
      .select("*")
      .eq("booking_id", bookingId)
      .order("paid_at", { ascending: false }),
    supabase
      .from("audit_logs")
      .select("*")
      .eq("entity_type", "booking")
      .eq("entity_id", bookingId)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  if (bookingRes.error) {
    if (bookingRes.error.code === "PGRST116") {
      return apiError(404, "NOT_FOUND", "Booking not found.");
    }
    return mapDbError(bookingRes.error);
  }

  const booking = bookingRes.data;
  const transactions = paymentsRes.data ?? [];
  const paymentSummary = derivePaymentStatus({
    totalAmountCentavos: booking.total_amount_centavos,
    depositRequiredCentavos: booking.deposit_required_centavos,
    paymentDeadline: booking.payment_deadline,
    bookingStatus: booking.status,
    transactions,
  });

  return ok({
    ...booking,
    payment_summary: paymentSummary,
    payments: transactions,
    audit_history: auditRes.data ?? [],
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ bookingId: string }> }
) {
  const { bookingId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateBookingSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid booking update payload.", parsed.error.flatten());
  }

  if (isDemoMode()) {
    const db = readDemoDb();
    const b = db.bookings.find((x) => x.id === bookingId);
    if (!b) return apiError(404, "NOT_FOUND", "Booking not found.");

    const nextUnitId = parsed.data.rentable_unit_id ?? b.rentable_unit_id;
    const nextCheckIn = parsed.data.check_in_date ?? b.check_in_date;
    const nextCheckOut = parsed.data.check_out_date ?? b.check_out_date;
    const nextGuestCount = parsed.data.guest_count ?? b.guest_count;

    if (nextCheckOut <= nextCheckIn) {
      return apiError(400, "VALIDATION_ERROR", "check_out_date must be after check_in_date.");
    }

    const unit = db.units.find((u) => u.id === nextUnitId);
    if (!unit) return apiError(404, "NOT_FOUND", "Rentable unit not found.");
    if (nextGuestCount > unit.max_guests) {
      return apiError(
        400,
        "VALIDATION_ERROR",
        `Guest count (${nextGuestCount}) exceeds unit capacity (${unit.max_guests}).`
      );
    }

    if (isLockingBookingStatus(b.status)) {
      const conflicts = checkDemoConflicts(db, nextUnitId, nextCheckIn, nextCheckOut, bookingId);
      if (conflicts.length > 0) {
        return apiError(
          409,
          "BOOKING_DATE_CONFLICT",
          "The selected villa is not available for the new dates."
        );
      }
    }

    const quote = computeBookingQuote({
      checkInDate: nextCheckIn,
      checkOutDate: nextCheckOut,
      baseNightlyRateCentavos: unit.base_nightly_rate_centavos,
      weekendNightlyRateCentavos: unit.weekend_nightly_rate_centavos,
      holidayNightlyRateCentavos: unit.holiday_nightly_rate_centavos,
      peakDates: db.settings.peak_dates ?? [],
      cleaningFeeCentavos: unit.cleaning_fee_centavos,
      extraGuestFeePerNightCentavos: unit.extra_guest_fee_centavos,
      guestCount: nextGuestCount,
      pricingTiers: unit.pricing_tiers,
      discountCentavos: parsed.data.discount_centavos ?? b.discount_centavos,
      taxCentavos: parsed.data.tax_centavos ?? b.tax_centavos,
    });

    b.property_id = unit.property_id;
    b.rentable_unit_id = nextUnitId;
    b.check_in_date = nextCheckIn;
    b.check_out_date = nextCheckOut;
    b.nights = quote.nights;
    b.guest_count = nextGuestCount;
    b.nightly_rate_snapshot_centavos = quote.nightlyRateSnapshotCentavos;
    b.nights_subtotal_centavos = quote.nightsSubtotalCentavos;
    b.cleaning_fee_centavos = quote.cleaningFeeCentavos;
    b.extra_guest_fee_centavos = quote.extraGuestFeeCentavos;
    b.discount_centavos = quote.discountCentavos;
    b.tax_centavos = quote.taxCentavos;
    b.total_amount_centavos = quote.totalAmountCentavos;
    if (parsed.data.deposit_required_centavos !== undefined) {
      b.deposit_required_centavos = parsed.data.deposit_required_centavos;
    }
    if (parsed.data.special_requests !== undefined) {
      b.special_requests = parsed.data.special_requests;
    }
    if (parsed.data.internal_notes !== undefined) {
      b.internal_notes = parsed.data.internal_notes;
    }
    if (parsed.data.extend_hold_hours !== undefined && b.status === "pending") {
      b.hold_expires_at = new Date(
        Date.now() + parsed.data.extend_hold_hours * 3600_000
      ).toISOString();
    }
    b.updated_at = new Date().toISOString();

    const derived = derivePaymentStatus({
      totalAmountCentavos: b.total_amount_centavos,
      depositRequiredCentavos: b.deposit_required_centavos,
      paymentDeadline: b.payment_deadline,
      bookingStatus: b.status,
      transactions: db.payments.filter((p) => p.booking_id === b.id),
    });
    b.payment_status = derived.paymentStatus;

    writeDemoDb(db);
    return ok(enrichBooking(db, b));
  }

  const auth = await requireAuth("bookings:write");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const { data: before } = await supabase
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .single();

  if (!before) return apiError(404, "NOT_FOUND", "Booking not found.");

  const nextUnitId = parsed.data.rentable_unit_id ?? before.rentable_unit_id;
  const nextCheckIn = parsed.data.check_in_date ?? before.check_in_date;
  const nextCheckOut = parsed.data.check_out_date ?? before.check_out_date;
  const nextGuestCount = parsed.data.guest_count ?? before.guest_count;

  if (nextCheckOut <= nextCheckIn) {
    return apiError(400, "VALIDATION_ERROR", "check_out_date must be after check_in_date.");
  }

  const pricingChanged =
    parsed.data.rentable_unit_id !== undefined ||
    parsed.data.check_in_date !== undefined ||
    parsed.data.check_out_date !== undefined ||
    parsed.data.discount_centavos !== undefined ||
    parsed.data.tax_centavos !== undefined;

  const updatePayload: Record<string, unknown> = { ...parsed.data };
  delete updatePayload.extend_hold_hours;
  if (parsed.data.extend_hold_hours !== undefined && before.status === "pending") {
    updatePayload.hold_expires_at = new Date(
      Date.now() + parsed.data.extend_hold_hours * 3600_000
    ).toISOString();
  }

  if (pricingChanged || parsed.data.guest_count !== undefined) {
    const [{ data: unit }, { data: settingsRow }] = await Promise.all([
      supabase.from("rentable_units").select("*").eq("id", nextUnitId).single(),
      supabase.from("system_settings").select("*").eq("id", 1).maybeSingle(),
    ]);

    if (!unit) return apiError(404, "NOT_FOUND", "Rentable unit not found.");
    if (nextGuestCount > unit.max_guests) {
      return apiError(
        400,
        "VALIDATION_ERROR",
        `Guest count (${nextGuestCount}) exceeds unit capacity (${unit.max_guests}).`
      );
    }

    const quote = computeBookingQuote({
      checkInDate: nextCheckIn,
      checkOutDate: nextCheckOut,
      baseNightlyRateCentavos: unit.base_nightly_rate_centavos,
      weekendNightlyRateCentavos: unit.weekend_nightly_rate_centavos,
      holidayNightlyRateCentavos: unit.holiday_nightly_rate_centavos,
      peakDates: Array.isArray(settingsRow?.peak_dates) ? settingsRow.peak_dates : [],
      cleaningFeeCentavos: unit.cleaning_fee_centavos,
      extraGuestFeePerNightCentavos: unit.extra_guest_fee_centavos,
      guestCount: nextGuestCount,
      pricingTiers: unit.pricing_tiers,
      discountCentavos: parsed.data.discount_centavos ?? before.discount_centavos,
      taxCentavos: parsed.data.tax_centavos ?? before.tax_centavos,
    });

    updatePayload.property_id = unit.property_id;
    updatePayload.nightly_rate_snapshot_centavos = quote.nightlyRateSnapshotCentavos;
    updatePayload.nights_subtotal_centavos = quote.nightsSubtotalCentavos;
    updatePayload.cleaning_fee_centavos = quote.cleaningFeeCentavos;
    updatePayload.extra_guest_fee_centavos = quote.extraGuestFeeCentavos;
    updatePayload.total_amount_centavos = quote.totalAmountCentavos;
  }

  const { data, error } = await supabase
    .from("bookings")
    .update(updatePayload)
    .eq("id", bookingId)
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "booking.updated",
    entityType: "booking",
    entityId: bookingId,
    beforeData: before,
    afterData: data,
  });

  return ok(data);
}
