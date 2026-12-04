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
import { computeBookingQuote, derivePaymentStatus, parseIsoDateUtc } from "@/lib/money";
import { updateBookingSchema } from "@/lib/validation";

function countNights(checkIn: string, checkOut: string): number {
  return Math.max(
    1,
    Math.round(
      (parseIsoDateUtc(checkOut).getTime() - parseIsoDateUtc(checkIn).getTime()) /
        86_400_000
    )
  );
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ bookingId: string }> }
) {
  const { bookingId } = await context.params;

  if (isDemoMode()) {
    const db = readDemoDb();
    const b = db.bookings.find((x) => x.id === bookingId);
    if (!b) return apiError(404, "NOT_FOUND", "Booking not found.");
    const transactions = db.payments.filter((p) => p.booking_id === bookingId);
    const paymentSummary = derivePaymentStatus({
      totalAmountCentavos: b.total_amount_centavos,
      depositRequiredCentavos: b.deposit_required_centavos,
      paymentDeadline: b.payment_deadline,
      bookingStatus: b.status,
      transactions,
    });
    return ok({ ...enrichBooking(db, b), payment_summary: paymentSummary, payments: transactions });
  }

  const auth = await requireAuth("bookings:read");
  if ("response" in auth) return auth.response;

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

    if (parsed.data.guest_name !== undefined) {
      const guest = db.guests.find((g) => g.id === b.guest_id);
      if (guest) {
        guest.full_name = parsed.data.guest_name.trim();
        guest.updated_at = new Date().toISOString();
      }
    }

    const nights = countNights(nextCheckIn, nextCheckOut);
    if (parsed.data.total_amount_centavos !== undefined) {
      b.nightly_rate_snapshot_centavos = Math.round(parsed.data.total_amount_centavos / nights);
      b.nights_subtotal_centavos = parsed.data.total_amount_centavos;
      b.cleaning_fee_centavos = 0;
      b.extra_guest_fee_centavos = 0;
      b.discount_centavos = 0;
      b.tax_centavos = 0;
      b.total_amount_centavos = parsed.data.total_amount_centavos;
    } else if (
      parsed.data.rentable_unit_id !== undefined ||
      parsed.data.check_in_date !== undefined ||
      parsed.data.check_out_date !== undefined ||
      parsed.data.guest_count !== undefined ||
      parsed.data.discount_centavos !== undefined ||
      parsed.data.tax_centavos !== undefined
    ) {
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
      b.nightly_rate_snapshot_centavos = quote.nightlyRateSnapshotCentavos;
      b.nights_subtotal_centavos = quote.nightsSubtotalCentavos;
      b.cleaning_fee_centavos = quote.cleaningFeeCentavos;
      b.extra_guest_fee_centavos = quote.extraGuestFeeCentavos;
      b.discount_centavos = quote.discountCentavos;
      b.tax_centavos = quote.taxCentavos;
      b.total_amount_centavos = quote.totalAmountCentavos;
    }

    b.property_id = unit.property_id;
    b.rentable_unit_id = nextUnitId;
    b.check_in_date = nextCheckIn;
    b.check_out_date = nextCheckOut;
    b.nights = nights;
    b.guest_count = nextGuestCount;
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

    if (parsed.data.payment_status !== undefined) {
      b.payment_status = parsed.data.payment_status;
    } else {
      const txs = db.payments.filter((p) => p.booking_id === b.id);
      if (txs.length > 0) {
        const derived = derivePaymentStatus({
          totalAmountCentavos: b.total_amount_centavos,
          depositRequiredCentavos: b.deposit_required_centavos,
          paymentDeadline: b.payment_deadline,
          bookingStatus: b.status,
          transactions: txs,
        });
        b.payment_status = derived.paymentStatus;
      }
    }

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

  if (parsed.data.guest_name !== undefined) {
    const { error: guestUpdateErr } = await supabase
      .from("guests")
      .update({ full_name: parsed.data.guest_name.trim() })
      .eq("id", before.guest_id);
    if (guestUpdateErr) return mapDbError(guestUpdateErr);
  }

  const updatePayload: Record<string, unknown> = { ...parsed.data };
  delete updatePayload.extend_hold_hours;
  delete updatePayload.guest_name;
  if (parsed.data.extend_hold_hours !== undefined && before.status === "pending") {
    updatePayload.hold_expires_at = new Date(
      Date.now() + parsed.data.extend_hold_hours * 3600_000
    ).toISOString();
  }

  const needsUnitLookup =
    parsed.data.rentable_unit_id !== undefined ||
    parsed.data.guest_count !== undefined ||
    (parsed.data.total_amount_centavos === undefined &&
      (parsed.data.check_in_date !== undefined ||
        parsed.data.check_out_date !== undefined ||
        parsed.data.discount_centavos !== undefined ||
        parsed.data.tax_centavos !== undefined));

  if (parsed.data.total_amount_centavos !== undefined) {
    if (parsed.data.rentable_unit_id !== undefined) {
      const { data: unit } = await supabase
        .from("rentable_units")
        .select("property_id, max_guests")
        .eq("id", nextUnitId)
        .single();
      if (!unit) return apiError(404, "NOT_FOUND", "Rentable unit not found.");
      updatePayload.property_id = unit.property_id;
    }
    const nights = countNights(nextCheckIn, nextCheckOut);
    updatePayload.nightly_rate_snapshot_centavos = Math.round(
      parsed.data.total_amount_centavos / nights
    );
    updatePayload.nights_subtotal_centavos = parsed.data.total_amount_centavos;
    updatePayload.cleaning_fee_centavos = 0;
    updatePayload.extra_guest_fee_centavos = 0;
    updatePayload.discount_centavos = 0;
    updatePayload.tax_centavos = 0;
    updatePayload.total_amount_centavos = parsed.data.total_amount_centavos;
  } else if (needsUnitLookup) {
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

  // Keep payment_status consistent if ledger transactions exist and caller didn't toggle payment_status directly
  if (
    parsed.data.payment_status === undefined &&
    (updatePayload.total_amount_centavos !== undefined ||
      updatePayload.deposit_required_centavos !== undefined)
  ) {
    const { data: txs } = await supabase
      .from("payment_transactions")
      .select("entry_type, amount_centavos, verification_status")
      .eq("booking_id", bookingId);
    if ((txs ?? []).length > 0) {
      const derived = derivePaymentStatus({
        totalAmountCentavos: Number(
          updatePayload.total_amount_centavos ?? before.total_amount_centavos
        ),
        depositRequiredCentavos: Number(
          updatePayload.deposit_required_centavos ?? before.deposit_required_centavos
        ),
        paymentDeadline: (updatePayload.payment_deadline as string | null) ?? before.payment_deadline,
        bookingStatus: before.status,
        transactions: txs ?? [],
      });
      updatePayload.payment_status = derived.paymentStatus;
    }
  }

  const { data, error } = await supabase
    .from("bookings")
    .update(updatePayload)
    .eq("id", bookingId)
    .select(
      "*, property:properties(id, code, name), rentable_unit:rentable_units(id, code, name), guest:guests(id, full_name, email, phone)"
    )
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action:
      parsed.data.payment_status === "fully_paid"
        ? "booking.marked_paid"
        : parsed.data.payment_status === "unpaid"
          ? "booking.marked_unpaid"
          : "booking.updated",
    entityType: "booking",
    entityId: bookingId,
    beforeData: before,
    afterData: data,
  });

  return ok(data);
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ bookingId: string }> }
) {
  const { bookingId } = await context.params;

  if (isDemoMode()) {
    const db = readDemoDb();
    const b = db.bookings.find((x) => x.id === bookingId);
    if (!b) return apiError(404, "NOT_FOUND", "Booking not found.");

    const hasPayments = db.payments.some((p) => p.booking_id === bookingId);
    if (hasPayments) {
      b.status = "cancelled";
      b.cancelled_at = new Date().toISOString();
      b.cancellation_reason = "Deleted by owner (payments preserved)";
    } else {
      db.bookings = db.bookings.filter((x) => x.id !== bookingId);
    }
    writeDemoDb(db);
    return ok({ deleted: true, id: bookingId, preserved_payments: hasPayments });
  }

  const auth = await requireAuth("bookings:write");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const [{ data: before }, { count: paymentsCount }] = await Promise.all([
    supabase.from("bookings").select("*").eq("id", bookingId).single(),
    supabase
      .from("payment_transactions")
      .select("id", { count: "exact", head: true })
      .eq("booking_id", bookingId),
  ]);

  if (!before) return apiError(404, "NOT_FOUND", "Booking not found.");

  // If historical payment ledger rows reference this booking, cancel to release calendar lock without breaking FK RESTRICT.
  if ((paymentsCount ?? 0) > 0) {
    const { error: cancelErr } = await supabase
      .from("bookings")
      .update({
        status: "cancelled",
        cancelled_at: new Date().toISOString(),
        cancellation_reason: "Deleted by owner (historical payments preserved)",
      })
      .eq("id", bookingId);
    if (cancelErr) return mapDbError(cancelErr);

    await writeAuditLog(supabase, {
      actorId: staff.id,
      action: "booking.cancelled_on_delete",
      entityType: "booking",
      entityId: bookingId,
      beforeData: before,
    });
    return ok({ deleted: true, id: bookingId, preserved_payments: true });
  }

  const { error } = await supabase.from("bookings").delete().eq("id", bookingId);
  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "booking.deleted",
    entityType: "booking",
    entityId: bookingId,
    beforeData: before,
  });

  return ok({ deleted: true, id: bookingId, preserved_payments: false });
}
