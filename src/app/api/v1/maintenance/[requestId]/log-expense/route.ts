import crypto from "crypto";
import type { NextRequest } from "next/server";
import { apiError, mapDbError, ok, requireAuth, writeAuditLog } from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ requestId: string }> }
) {
  const { requestId } = await context.params;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());

  if (isDemoMode()) {
    const db = readDemoDb();
    const reqObj = db.maintenanceRequests.find((m) => m.id === requestId);
    if (!reqObj) return apiError(404, "NOT_FOUND", "Maintenance request not found.");
    if (reqObj.cost_centavos <= 0) {
      return apiError(400, "VALIDATION_ERROR", "Maintenance request has zero cost.");
    }
    if (db.expenses.some((e) => e.maintenance_request_id === requestId)) {
      return apiError(409, "DUPLICATE_RECORD", "Expense already logged for this maintenance request.");
    }
    const now = new Date().toISOString();
    const exp = {
      id: crypto.randomUUID(),
      property_id: reqObj.property_id,
      maintenance_request_id: reqObj.id,
      category: "repairs_maintenance" as const,
      description: `Maintenance: ${reqObj.title}`,
      amount_centavos: reqObj.cost_centavos,
      currency_code: "PHP",
      expense_date: today,
      vendor: reqObj.assigned_contractor,
      receipt_storage_path: null,
      notes: reqObj.resolution_notes,
      recorded_by: db.staff.id,
      created_at: now,
      updated_at: now,
    };
    db.expenses.unshift(exp);
    db.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_id: db.staff.id,
      action: "maintenance.logged_as_expense",
      entity_type: "expense",
      entity_id: exp.id,
      created_at: now,
    });
    writeDemoDb(db);
    return ok(exp, 201);
  }

  const auth = await requireAuth("expenses:write");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const { data: reqObj } = await supabase
    .from("maintenance_requests")
    .select("*")
    .eq("id", requestId)
    .single();

  if (!reqObj) return apiError(404, "NOT_FOUND", "Maintenance request not found.");
  if (reqObj.cost_centavos <= 0) {
    return apiError(400, "VALIDATION_ERROR", "Maintenance request has zero cost.");
  }

  const { data, error } = await supabase
    .from("expenses")
    .insert({
      property_id: reqObj.property_id,
      maintenance_request_id: reqObj.id,
      category: "repairs_maintenance",
      description: `Maintenance: ${reqObj.title}`,
      amount_centavos: reqObj.cost_centavos,
      expense_date: today,
      vendor: reqObj.assigned_contractor,
      notes: reqObj.resolution_notes,
      recorded_by: staff.id,
    })
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "maintenance.logged_as_expense",
    entityType: "expense",
    entityId: data.id,
    afterData: data,
  });

  return ok(data, 201);
}
