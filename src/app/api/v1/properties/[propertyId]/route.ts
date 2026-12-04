import type { NextRequest } from "next/server";
import {
  apiError,
  mapDbError,
  ok,
  requireAuth,
  writeAuditLog,
} from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";
import { updatePropertySchema } from "@/lib/validation";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ propertyId: string }> }
) {
  const { propertyId } = await context.params;
  if (isDemoMode()) {
    const db = readDemoDb();
    const prop = db.properties.find((p) => p.id === propertyId);
    if (!prop) return apiError(404, "NOT_FOUND", "Property not found.");
    return ok({
      ...prop,
      rentable_units: db.units.filter((u) => u.property_id === propertyId),
    });
  }

  const auth = await requireAuth("properties:read");
  if ("response" in auth) return auth.response;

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
  const { propertyId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updatePropertySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid property update.", parsed.error.flatten());
  }

  if (isDemoMode()) {
    const db = readDemoDb();
    const prop = db.properties.find((p) => p.id === propertyId);
    if (!prop) return apiError(404, "NOT_FOUND", "Property not found.");
    const now = new Date().toISOString();
    Object.assign(prop, {
      ...parsed.data,
      ...(typeof parsed.data.code === "string"
        ? { code: parsed.data.code.toUpperCase() }
        : {}),
      ...(parsed.data.is_active === false ? { archived_at: now } : {}),
      ...(parsed.data.is_active === true ? { archived_at: null } : {}),
      updated_at: now,
    });
    if (typeof parsed.data.is_active === "boolean") {
      for (const u of db.units) {
        if (u.property_id === propertyId) {
          u.is_active = parsed.data.is_active;
          u.archived_at = parsed.data.is_active ? null : now;
          u.updated_at = now;
        }
      }
    }
    writeDemoDb(db);
    return ok(prop);
  }

  const auth = await requireAuth("properties:write");
  if ("response" in auth) return auth.response;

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
  const now = new Date().toISOString();
  if (parsed.data.is_active === false && before.is_active) {
    updatePayload.archived_at = now;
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

  // Keep child rentable_units active state in sync when archiving/restoring a villa
  if (typeof parsed.data.is_active === "boolean") {
    await supabase
      .from("rentable_units")
      .update({
        is_active: parsed.data.is_active,
        archived_at: parsed.data.is_active ? null : now,
      })
      .eq("property_id", propertyId);
  }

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

/**
 * Permanently delete a property & its units ONLY if it has zero bookings.
 * Properties with booking history must be archived via PATCH { is_active: false }.
 */
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ propertyId: string }> }
) {
  const { propertyId } = await context.params;

  if (isDemoMode()) {
    const db = readDemoDb();
    const idx = db.properties.findIndex((p) => p.id === propertyId);
    if (idx === -1) return apiError(404, "NOT_FOUND", "Property not found.");
    const hasBookings = db.bookings.some((b) => b.property_id === propertyId);
    if (hasBookings) {
      return apiError(
        409,
        "HAS_BOOKINGS",
        "This villa has booking history and cannot be deleted. Archive it instead."
      );
    }
    db.units = db.units.filter((u) => u.property_id !== propertyId);
    db.blocks = db.blocks.filter((blk) => blk.property_id !== propertyId);
    db.properties.splice(idx, 1);
    writeDemoDb(db);
    return ok({ deleted: true, id: propertyId });
  }

  const auth = await requireAuth("properties:write");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const { data: before } = await supabase
    .from("properties")
    .select("*")
    .eq("id", propertyId)
    .single();

  if (!before) return apiError(404, "NOT_FOUND", "Property not found.");

  const { count } = await supabase
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("property_id", propertyId);

  if ((count ?? 0) > 0) {
    return apiError(
      409,
      "HAS_BOOKINGS",
      "This villa has booking history and cannot be deleted. Archive it instead."
    );
  }

  // Delete child calendar blocks & rentable units first, then property
  await supabase.from("calendar_blocks").delete().eq("property_id", propertyId);
  await supabase.from("rentable_units").delete().eq("property_id", propertyId);
  const { error } = await supabase.from("properties").delete().eq("id", propertyId);

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "property.deleted",
    entityType: "property",
    entityId: propertyId,
    beforeData: before,
  });

  return ok({ deleted: true, id: propertyId });
}
