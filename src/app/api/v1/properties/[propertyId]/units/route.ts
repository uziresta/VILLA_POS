import crypto from "crypto";
import type { NextRequest } from "next/server";
import {
  apiError,
  mapDbError,
  ok,
  requireAuth,
  writeAuditLog,
} from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";
import { createUnitSchema } from "@/lib/validation";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ propertyId: string }> }
) {
  if (isDemoMode()) {
    const { propertyId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = createUnitSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, "VALIDATION_ERROR", "Invalid rentable unit payload.", parsed.error.flatten());
    }
    const db = readDemoDb();
    const now = new Date().toISOString();
    const unit = {
      id: crypto.randomUUID(),
      property_id: propertyId,
      ...parsed.data,
      code: parsed.data.code.toUpperCase(),
      description: parsed.data.description ?? null,
      bed_config: parsed.data.bed_config ?? null,
      weekend_nightly_rate_centavos: parsed.data.weekend_nightly_rate_centavos ?? null,
      holiday_nightly_rate_centavos: parsed.data.holiday_nightly_rate_centavos ?? null,
      is_active: true,
      archived_at: null,
      created_at: now,
      updated_at: now,
    };
    db.units.push(unit);
    writeDemoDb(db);
    return ok(unit, 201);
  }

  const auth = await requireAuth("properties:write");
  if ("response" in auth) return auth.response;

  const { propertyId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = createUnitSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid rentable unit payload.", parsed.error.flatten());
  }

  const { supabase, staff } = auth.ctx;
  const { data, error } = await supabase
    .from("rentable_units")
    .insert({
      ...parsed.data,
      property_id: propertyId,
      code: parsed.data.code.toUpperCase(),
    })
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "rentable_unit.created",
    entityType: "rentable_unit",
    entityId: data.id,
    afterData: data,
  });

  return ok(data, 201);
}
