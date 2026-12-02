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
import { createCleaningTaskSchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const status = request.nextUrl.searchParams.get("status");

  if (isDemoMode()) {
    const db = readDemoDb();
    const items = db.cleaningTasks
      .filter((t) => !status || t.status === status)
      .map((t) => {
        const prop = db.properties.find((p) => p.id === t.property_id);
        const unit = db.units.find((u) => u.id === t.rentable_unit_id);
        const b = t.booking_id ? db.bookings.find((x) => x.id === t.booking_id) : undefined;
        return {
          ...t,
          property: prop ? { id: prop.id, code: prop.code, name: prop.name } : undefined,
          rentable_unit: unit ? { id: unit.id, code: unit.code, name: unit.name } : undefined,
          booking: b ? { id: b.id, booking_ref: b.booking_ref, check_out_date: b.check_out_date } : undefined,
        };
      });
    return ok(items);
  }

  const auth = await requireAuth("cleaning:read");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  let query = supabase
    .from("cleaning_tasks")
    .select(
      "*, property:properties(id, code, name), rentable_unit:rentable_units(id, code, name), booking:bookings(id, booking_ref, check_out_date)"
    )
    .order("scheduled_date", { ascending: true });

  if (status) query = query.eq("status", status);
  if (staff.role === "cleaner") query = query.eq("assigned_to", staff.id);

  const { data, error } = await query;
  if (error) return mapDbError(error);
  return ok(data ?? []);
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = createCleaningTaskSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid cleaning task payload.", parsed.error.flatten());
  }

  if (isDemoMode()) {
    const db = readDemoDb();
    const unit = db.units.find((u) => u.id === parsed.data.rentable_unit_id);
    if (!unit) return apiError(404, "NOT_FOUND", "Rentable unit not found.");
    const now = new Date().toISOString();
    const task = {
      id: crypto.randomUUID(),
      property_id: unit.property_id,
      rentable_unit_id: unit.id,
      booking_id: parsed.data.booking_id ?? null,
      scheduled_date: parsed.data.scheduled_date,
      assigned_to: parsed.data.assigned_to ?? null,
      assigned_name: parsed.data.assigned_name ?? null,
      status: parsed.data.status,
      checklist: parsed.data.checklist,
      completed_at: parsed.data.status === "completed" ? now : null,
      notes: parsed.data.notes ?? null,
      created_at: now,
      updated_at: now,
    };
    db.cleaningTasks.unshift(task);
    db.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_id: db.staff.id,
      action: "cleaning_task.created",
      entity_type: "cleaning_task",
      entity_id: task.id,
      created_at: now,
    });
    writeDemoDb(db);
    return ok(task, 201);
  }

  const auth = await requireAuth("cleaning:write");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const { data: unit } = await supabase
    .from("rentable_units")
    .select("id, property_id")
    .eq("id", parsed.data.rentable_unit_id)
    .single();
  if (!unit) return apiError(404, "NOT_FOUND", "Rentable unit not found.");

  const { data, error } = await supabase
    .from("cleaning_tasks")
    .insert({
      ...parsed.data,
      property_id: unit.property_id,
      completed_at: parsed.data.status === "completed" ? new Date().toISOString() : null,
      created_by: staff.id,
    })
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "cleaning_task.created",
    entityType: "cleaning_task",
    entityId: data.id,
    afterData: data,
  });

  return ok(data, 201);
}
