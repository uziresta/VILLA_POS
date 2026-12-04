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
  const updatePayload = { ...parsed.data, updated_by: staff.id };
  let { data, error } = await supabase
    .from("system_settings")
    .update(updatePayload)
    .eq("id", 1)
    .select("*")
    .single();

  // Fallback if migration 202612040005_peak_dates.sql hasn't been applied yet
  const isMissingPeakDatesCol =
    error &&
    (error.code === "PGRST204" || error.code === "42703") &&
    (error.message ?? "").includes("peak_dates");

  if (isMissingPeakDatesCol) {
    const requestedPeaks = parsed.data.peak_dates ?? [];
    if (requestedPeaks.length > 0) {
      return apiError(
        500,
        "SCHEMA_MIGRATION_REQUIRED",
        "Holiday / Peak Dates cannot be saved yet because the 'peak_dates' column is missing in Supabase. Run migration 202612040005_peak_dates.sql in the Supabase SQL Editor."
      );
    }

    const { peak_dates: _omit, ...fallbackPayload } = updatePayload;
    void _omit;
    const retry = await supabase
      .from("system_settings")
      .update(fallbackPayload)
      .eq("id", 1)
      .select("*")
      .single();
    data = retry.data;
    error = retry.error;
  }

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
