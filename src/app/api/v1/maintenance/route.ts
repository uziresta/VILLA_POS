import crypto from "crypto";
import type { NextRequest } from "next/server";
import { apiError, mapDbError, ok, requireAuth, writeAuditLog } from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";
import { createMaintenanceSchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const status = request.nextUrl.searchParams.get("status");

  if (isDemoMode()) {
    const db = readDemoDb();
    const loggedIds = new Set(
      db.expenses.map((e) => e.maintenance_request_id).filter(Boolean)
    );
    const items = db.maintenanceRequests
      .filter((m) => !status || m.status === status)
      .map((m) => {
        const prop = db.properties.find((p) => p.id === m.property_id);
        const unit = m.rentable_unit_id
          ? db.units.find((u) => u.id === m.rentable_unit_id)
          : undefined;
        return {
          ...m,
          expense_logged: loggedIds.has(m.id),
          property: prop ? { id: prop.id, code: prop.code, name: prop.name } : undefined,
          rentable_unit: unit ? { id: unit.id, code: unit.code, name: unit.name } : undefined,
        };
      });
    return ok(items);
  }

  const auth = await requireAuth("maintenance:read");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  let query = supabase
    .from("maintenance_requests")
    .select(
      "*, property:properties(id, code, name), rentable_unit:rentable_units(id, code, name), expenses(id)"
    )
    .order("created_at", { ascending: false });

  if (status) query = query.eq("status", status);
  if (staff.role === "maintenance_staff") query = query.eq("assigned_to", staff.id);

  const { data, error } = await query;
  if (error) return mapDbError(error);

  const enriched = (data ?? []).map((row) => {
    const { expenses, ...rest } = row;
    return { ...rest, expense_logged: Array.isArray(expenses) && expenses.length > 0 };
  });
  return ok(enriched);
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = createMaintenanceSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid maintenance request payload.", parsed.error.flatten());
  }

  if (isDemoMode()) {
    const db = readDemoDb();
    const now = new Date().toISOString();
    const reqObj = {
      id: crypto.randomUUID(),
      property_id: parsed.data.property_id,
      rentable_unit_id: parsed.data.rentable_unit_id ?? null,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      priority: parsed.data.priority,
      status: "open" as const,
      assigned_to: parsed.data.assigned_to ?? null,
      assigned_contractor: parsed.data.assigned_contractor ?? null,
      cost_centavos: parsed.data.cost_centavos,
      currency_code: "PHP",
      resolution_notes: null,
      resolved_at: null,
      created_at: now,
      updated_at: now,
    };
    db.maintenanceRequests.unshift(reqObj);
    db.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_id: db.staff.id,
      action: "maintenance.created",
      entity_type: "maintenance_request",
      entity_id: reqObj.id,
      created_at: now,
    });
    writeDemoDb(db);
    return ok(reqObj, 201);
  }

  const auth = await requireAuth("maintenance:write");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const { data, error } = await supabase
    .from("maintenance_requests")
    .insert({ ...parsed.data, created_by: staff.id })
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "maintenance.created",
    entityType: "maintenance_request",
    entityId: data.id,
    afterData: data,
  });

  return ok(data, 201);
}
