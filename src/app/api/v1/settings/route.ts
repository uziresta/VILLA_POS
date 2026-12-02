import type { NextRequest } from "next/server";
import { apiError, mapDbError, ok, requireAuth, writeAuditLog } from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";
import { updateSettingsSchema } from "@/lib/validation";

export async function GET() {
  if (isDemoMode()) {
    return ok(readDemoDb().settings);
  }

  const auth = await requireAuth("settings:manage");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;
  const { data, error } = await supabase
    .from("system_settings")
    .select("*")
    .eq("id", 1)
    .single();

  if (error) return mapDbError(error);
  return ok(data);
}

export async function PATCH(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid settings payload.", parsed.error.flatten());
  }

  if (isDemoMode()) {
    const db = readDemoDb();
    Object.assign(db.settings, parsed.data);
    db.settings.updated_at = new Date().toISOString();
    writeDemoDb(db);
    return ok(db.settings);
  }

  const auth = await requireAuth("settings:manage");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const { data, error } = await supabase
    .from("system_settings")
    .update({ ...parsed.data, updated_by: staff.id })
    .eq("id", 1)
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "settings.updated",
    entityType: "system_settings",
    entityId: staff.id,
    afterData: data,
  });

  return ok(data);
}
