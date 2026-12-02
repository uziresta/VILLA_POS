import type { NextRequest } from "next/server";
import {
  apiError,
  mapDbError,
  ok,
  requireAuth,
  writeAuditLog,
} from "@/lib/api-helpers";
import { updatePropertySchema } from "@/lib/validation";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ propertyId: string }> }
) {
  const auth = await requireAuth("properties:read");
  if ("response" in auth) return auth.response;

  const { propertyId } = await context.params;
  const { supabase } = auth.ctx;

  const { data, error } = await supabase
    .from("properties")
    .select("*, rentable_units(*), property_photos(*)")
    .eq("id", propertyId)
    .single();

  if (error) {
    if (error.code === "PGRST116") return apiError(404, "NOT_FOUND", "Property not found.");
    return mapDbError(error);
  }
  return ok(data);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ propertyId: string }> }
) {
  const auth = await requireAuth("properties:write");
  if ("response" in auth) return auth.response;

  const { propertyId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updatePropertySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid property update.", parsed.error.flatten());
  }

  const { supabase, staff } = auth.ctx;
  const { data: before } = await supabase
    .from("properties")
    .select("*")
    .eq("id", propertyId)
    .single();

  if (!before) return apiError(404, "NOT_FOUND", "Property not found.");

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
    .from("properties")
    .update(updatePayload)
    .eq("id", propertyId)
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "property.updated",
    entityType: "property",
    entityId: propertyId,
    beforeData: before,
    afterData: data,
  });

  return ok(data);
}
