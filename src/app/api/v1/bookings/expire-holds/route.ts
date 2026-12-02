import { mapDbError, ok, requireAuth, writeAuditLog } from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";

export async function POST() {
  if (isDemoMode()) {
    const db = readDemoDb();
    const nowIso = new Date().toISOString();
    const expiredIds: string[] = [];
    for (const b of db.bookings) {
      if (b.status === "pending" && b.hold_expires_at && b.hold_expires_at < nowIso) {
        b.status = "cancelled";
        b.cancelled_at = nowIso;
        b.cancellation_reason = "hold_expired";
        expiredIds.push(b.id);
      }
    }
    if (expiredIds.length > 0) writeDemoDb(db);
    return ok({ expired_count: expiredIds.length, booking_ids: expiredIds });
  }

  const auth = await requireAuth("bookings:write");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const nowIso = new Date().toISOString();

  const { data: expired, error: findErr } = await supabase
    .from("bookings")
    .select("id, booking_ref")
    .eq("status", "pending")
    .not("hold_expires_at", "is", null)
    .lt("hold_expires_at", nowIso);

  if (findErr) return mapDbError(findErr);
  if (!expired || expired.length === 0) {
    return ok({ expired_count: 0, booking_ids: [] });
  }

  const ids = expired.map((b) => b.id);
  const { error: updateErr } = await supabase
    .from("bookings")
    .update({
      status: "cancelled",
      cancelled_at: nowIso,
      cancellation_reason: "hold_expired",
    })
    .in("id", ids);

  if (updateErr) return mapDbError(updateErr);

  for (const b of expired) {
    await writeAuditLog(supabase, {
      actorId: staff.id,
      action: "booking.hold_expired",
      entityType: "booking",
      entityId: b.id,
      beforeData: { status: "pending" },
      afterData: { status: "cancelled", cancellation_reason: "hold_expired" },
    });
  }

  return ok({ expired_count: ids.length, booking_ids: ids });
}
