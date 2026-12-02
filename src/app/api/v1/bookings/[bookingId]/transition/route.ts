import type { NextRequest } from "next/server";
import {
  apiError,
  mapDbError,
  ok,
  requireAuth,
  writeAuditLog,
} from "@/lib/api-helpers";
import { canTransitionBookingStatus } from "@/lib/booking-rules";
import { demoTransitionBooking, isDemoMode, readDemoDb } from "@/lib/demo-store";
import { transitionBookingSchema } from "@/lib/validation";
import type { BookingStatus } from "@/lib/types";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ bookingId: string }> }
) {
  if (isDemoMode()) {
    const { bookingId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = transitionBookingSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, "VALIDATION_ERROR", "Invalid transition payload.", parsed.error.flatten());
    }
    const res = demoTransitionBooking(readDemoDb(), bookingId, parsed.data.status, parsed.data.reason);
    if (res.error) return apiError(res.error.status, res.error.code, res.error.message);
    return ok(res.booking);
  }

  const auth = await requireAuth("bookings:write");
  if ("response" in auth) return auth.response;

  const { bookingId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = transitionBookingSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid transition payload.", parsed.error.flatten());
  }

  const { supabase, staff } = auth.ctx;
  const { data: before } = await supabase
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .single();

  if (!before) return apiError(404, "NOT_FOUND", "Booking not found.");

  const fromStatus = before.status as BookingStatus;
  const toStatus = parsed.data.status;

  if (!canTransitionBookingStatus(fromStatus, toStatus)) {
    return apiError(
      422,
      "INVALID_STATE_TRANSITION",
      `Cannot transition booking from '${fromStatus}' to '${toStatus}'.`
    );
  }

  const updatePayload: Record<string, unknown> = { status: toStatus };
  if (toStatus === "confirmed") {
    updatePayload.hold_expires_at = null;
  } else if (toStatus === "cancelled") {
    updatePayload.cancelled_at = new Date().toISOString();
    updatePayload.cancellation_reason = parsed.data.reason ?? null;
  } else if (toStatus === "pending" && !before.hold_expires_at) {
    updatePayload.hold_expires_at = new Date(Date.now() + 24 * 3600_000).toISOString();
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
    action: "booking.status_changed",
    entityType: "booking",
    entityId: bookingId,
    beforeData: { status: fromStatus },
    afterData: { status: toStatus, reason: parsed.data.reason ?? null },
  });

  return ok(data);
}
