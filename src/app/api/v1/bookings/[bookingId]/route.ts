import type { NextRequest } from "next/server";
import {
  apiError,
  mapDbError,
  ok,
  requireAuth,
  writeAuditLog,
} from "@/lib/api-helpers";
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
  const auth = await requireAuth("bookings:write");
  if ("response" in auth) return auth.response;

  const { bookingId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateBookingSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid booking update payload.", parsed.error.flatten());
  }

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

  if (pricingChanged || parsed.data.guest_count !== undefined) {
    const { data: unit } = await supabase
      .from("rentable_units")
      .select("*")
      .eq("id", nextUnitId)
      .single();

    if (!unit) return apiError(404, "NOT_FOUND", "Rentable unit not found.");
    if (nextGuestCount > unit.max_guests) {
      return apiError(
        400,
        "VALIDATION_ERROR",
        `Guest count (${nextGuestCount}) exceeds unit capacity (${unit.max_guests}).`
      );
    }

    if (pricingChanged) {
      const quote = computeBookingQuote({
        checkInDate: nextCheckIn,
        checkOutDate: nextCheckOut,
        baseNightlyRateCentavos: unit.base_nightly_rate_centavos,
        weekendNightlyRateCentavos: unit.weekend_nightly_rate_centavos,
        cleaningFeeCentavos: unit.cleaning_fee_centavos,
        discountCentavos: parsed.data.discount_centavos ?? before.discount_centavos,
        taxCentavos: parsed.data.tax_centavos ?? before.tax_centavos,
      });

      updatePayload.property_id = unit.property_id;
      updatePayload.nightly_rate_snapshot_centavos = quote.nightlyRateSnapshotCentavos;
      updatePayload.nights_subtotal_centavos = quote.nightsSubtotalCentavos;
      updatePayload.cleaning_fee_centavos = quote.cleaningFeeCentavos;
      updatePayload.total_amount_centavos = quote.totalAmountCentavos;
    }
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
