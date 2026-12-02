import type { NextRequest } from "next/server";
import {
  apiError,
  mapDbError,
  ok,
  requireAuth,
  writeAuditLog,
} from "@/lib/api-helpers";
import { updateGuestSchema } from "@/lib/validation";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ guestId: string }> }
) {
  const auth = await requireAuth("guests:read");
  if ("response" in auth) return auth.response;

  const { guestId } = await context.params;
  const { supabase } = auth.ctx;

  const [guestRes, bookingsRes] = await Promise.all([
    supabase.from("guests").select("*").eq("id", guestId).single(),
    supabase
      .from("bookings")
      .select(
        "id, booking_ref, status, payment_status, check_in_date, check_out_date, nights, total_amount_centavos, property:properties(name), rentable_unit:rentable_units(name)"
      )
      .eq("guest_id", guestId)
      .order("check_in_date", { ascending: false }),
  ]);

  if (guestRes.error) {
    if (guestRes.error.code === "PGRST116") {
      return apiError(404, "NOT_FOUND", "Guest not found.");
    }
    return mapDbError(guestRes.error);
  }

  return ok({
    ...guestRes.data,
    bookings: bookingsRes.data ?? [],
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ guestId: string }> }
) {
  const auth = await requireAuth("guests:write");
  if ("response" in auth) return auth.response;

  const { guestId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateGuestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid guest update payload.", parsed.error.flatten());
  }

  const { supabase, staff } = auth.ctx;
  const updatePayload = {
    ...parsed.data,
    ...(parsed.data.email ? { email: parsed.data.email.toLowerCase() } : {}),
  };

  const { data, error } = await supabase
    .from("guests")
    .update(updatePayload)
    .eq("id", guestId)
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "guest.updated",
    entityType: "guest",
    entityId: guestId,
    afterData: { id: guestId, is_flagged: data.is_flagged },
  });

  return ok(data);
}
