import type { NextRequest } from "next/server";
import { apiError, mapDbError, ok, requireAuth, writeAuditLog } from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";
import { updateMaintenanceSchema } from "@/lib/validation";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ requestId: string }> }
) {
  const { requestId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateMaintenanceSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid maintenance update payload.", parsed.error.flatten());
  }

  if (isDemoMode()) {
    const db = readDemoDb();
    const item = db.maintenanceRequests.find((m) => m.id === requestId);
    if (!item) return apiError(404, "NOT_FOUND", "Maintenance request not found.");
    Object.assign(item, parsed.data);
    item.updated_at = new Date().toISOString();
    if (parsed.data.status === "resolved" && !item.resolved_at) {
      item.resolved_at = item.updated_at;
    }
    writeDemoDb(db);
    return ok(item);
  }

  const auth = await requireAuth("maintenance:write");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const payload: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.status === "resolved") {
    payload.resolved_at = new Date().toISOString();
  }

  const { data, error } = await supabase
    .from("maintenance_requests")
    .update(payload)
    .eq("id", requestId)
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "maintenance.updated",
    entityType: "maintenance_request",
    entityId: requestId,
    afterData: data,
  });

  return ok(data);
}
