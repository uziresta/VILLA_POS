import crypto from "crypto";
import type { NextRequest } from "next/server";
import {
  apiError,
  mapDbError,
  ok,
  requireAuth,
  sanitizeSearchTerm,
  writeAuditLog,
} from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";
import { createPropertySchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  if (isDemoMode()) {
    const db = readDemoDb();
    const data = db.properties.map((p) => ({
      ...p,
      rentable_units: db.units.filter((u) => u.property_id === p.id),
    }));
    return ok(data);
  }

  const auth = await requireAuth("properties:read");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;
  const includeUnits =
    request.nextUrl.searchParams.get("include_units") !== "false";
  const isActiveParam = request.nextUrl.searchParams.get("is_active");
  const search = sanitizeSearchTerm(request.nextUrl.searchParams.get("search"));

  let query = supabase
    .from("properties")
    .select(includeUnits ? "*, rentable_units(*)" : "*")
    .order("name", { ascending: true });

  if (isActiveParam === "true") query = query.eq("is_active", true);
  if (isActiveParam === "false") query = query.eq("is_active", false);
  if (search) query = query.or(`name.ilike.%${search}%,code.ilike.%${search}%`);

  const { data, error } = await query;
  if (error) return mapDbError(error);
  return ok(data ?? []);
}

export async function POST(request: NextRequest) {
  if (isDemoMode()) {
    const body = await request.json().catch(() => null);
    const parsed = createPropertySchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, "VALIDATION_ERROR", "Invalid property payload.", parsed.error.flatten());
    }
    const db = readDemoDb();
    const now = new Date().toISOString();
    const prop = {
      id: crypto.randomUUID(),
      ...parsed.data,
      code: parsed.data.code.toUpperCase(),
      latitude: null,
      longitude: null,
      description: parsed.data.description ?? null,
      house_rules: parsed.data.house_rules ?? null,
      is_active: true,
      archived_at: null,
      created_at: now,
      updated_at: now,
    };
    db.properties.push(prop);
    writeDemoDb(db);
    return ok(prop, 201);
  }

  const auth = await requireAuth("properties:write");
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createPropertySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid property payload.", parsed.error.flatten());
  }

  const { supabase, staff } = auth.ctx;
  const { data, error } = await supabase
    .from("properties")
    .insert({
      ...parsed.data,
      code: parsed.data.code.toUpperCase(),
      created_by: staff.id,
    })
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "property.created",
    entityType: "property",
    entityId: data.id,
    afterData: data,
  });

  return ok(data, 201);
}
