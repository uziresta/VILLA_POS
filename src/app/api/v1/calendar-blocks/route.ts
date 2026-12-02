import type { NextRequest } from "next/server";
import {
  apiError,
  mapDbError,
  ok,
  requireAuth,
  writeAuditLog,
} from "@/lib/api-helpers";
import { demoCreateBlock, isDemoMode, readDemoDb } from "@/lib/demo-store";
import { hasPermission } from "@/lib/rbac";
import { createCalendarBlockSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
  if (isDemoMode()) {
    const body = await request.json().catch(() => null);
    const parsed = createCalendarBlockSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, "VALIDATION_ERROR", "Invalid calendar block payload.", parsed.error.flatten());
    }
    const res = demoCreateBlock(readDemoDb(), parsed.data);
    if (res.error) return apiError(res.error.status, res.error.code, res.error.message);
    return ok(res.block, 201);
  }

  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const body = await request.json().catch(() => null);
  const parsed = createCalendarBlockSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid calendar block payload.", parsed.error.flatten());
  }

  const canWriteAny = hasPermission(staff.role, "calendar_blocks:write");
  const canWriteMaint = hasPermission(staff.role, "calendar_blocks:write_maintenance");

  if (!canWriteAny && !(canWriteMaint && parsed.data.reason === "maintenance")) {
    return apiError(403, "FORBIDDEN", "Insufficient permission to create this calendar block.");
  }

  const { data: unit } = await supabase
    .from("rentable_units")
    .select("id, property_id")
    .eq("id", parsed.data.rentable_unit_id)
    .single();

  if (!unit) return apiError(404, "NOT_FOUND", "Rentable unit not found.");

  const { data, error } = await supabase
    .from("calendar_blocks")
    .insert({
      ...parsed.data,
      property_id: unit.property_id,
      created_by: staff.id,
    })
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "calendar_block.created",
    entityType: "calendar_block",
    entityId: data.id,
    afterData: data,
  });

  return ok(data, 201);
}
