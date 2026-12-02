import type { NextRequest } from "next/server";
import { apiError, mapDbError, ok, requireAuth, writeAuditLog } from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";
import { updateStaffSchema } from "@/lib/validation";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ staffId: string }> }
) {
  const { staffId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateStaffSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid staff update payload.", parsed.error.flatten());
  }

  if (isDemoMode()) {
    const db = readDemoDb();
    const member = db.staffList.find((s) => s.id === staffId);
    if (!member) return apiError(404, "NOT_FOUND", "Staff member not found.");
    Object.assign(member, parsed.data);
    member.updated_at = new Date().toISOString();
    writeDemoDb(db);
    return ok(member);
  }

  const auth = await requireAuth("staff:manage");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const { data, error } = await supabase
    .from("staff_profiles")
    .update(parsed.data)
    .eq("id", staffId)
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "staff.updated",
    entityType: "staff_profile",
    entityId: staffId,
    afterData: { role: data.role, is_active: data.is_active },
  });

  return ok(data);
}
