import type { NextRequest } from "next/server";
import {
  apiError,
  mapDbError,
  ok,
  requireAuth,
  writeAuditLog,
} from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";
import { updateUnitSchema } from "@/lib/validation";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ unitId: string }> }
) {
  const { unitId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateUnitSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid unit update payload.", parsed.error.flatten());
  }

  if (isDemoMode()) {
    const db = readDemoDb();
    const unit = db.units.find((u) => u.id === unitId);
    if (!unit) return apiError(404, "NOT_FOUND", "Rentable unit not found.");
    Object.assign(unit, {
      ...parsed.data,
      ...(typeof parsed.data.code === "string"
        ? { code: parsed.data.code.toUpperCase() }
        : {}),
      updated_at: new Date().toISOString(),
    });
    writeDemoDb(db);
    return ok(unit);
  }

  const auth = await requireAuth("properties:write");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const { data: before } = await supabase
    .from("rentable_units")
    .select("*")
    .eq("id", unitId)
    .single();

  if (!before) return apiError(404, "NOT_FOUND", "Rentable unit not found.");

  const updatePayload: Record<string, unknown> = { ...parsed.data };
  if (typeof parsed.data.code === "string") {
    updatePayload.code = parsed.data.code.toUpperCase();
  }
  if (parsed.data.is_active === false && before.is_active) {
    updatePayload.archived_at = new Date().toISOString();
  } else if (parsed.data.is_active === true) {
    updatePayload.archived_at = null;
  }

  const { data, error } = await supabase
    .from("rentable_units")
    .update(updatePayload)
    .eq("id", unitId)
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "rentable_unit.updated",
    entityType: "rentable_unit",
    entityId: unitId,
    beforeData: before,
    afterData: data,
  });

  return ok(data);
}
