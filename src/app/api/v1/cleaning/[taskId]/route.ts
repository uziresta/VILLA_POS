import type { NextRequest } from "next/server";
import { apiError, mapDbError, ok, requireAuth, writeAuditLog } from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";
import { updateCleaningTaskSchema } from "@/lib/validation";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ taskId: string }> }
) {
  const { taskId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateCleaningTaskSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid cleaning task update.", parsed.error.flatten());
  }

  if (isDemoMode()) {
    const db = readDemoDb();
    const task = db.cleaningTasks.find((t) => t.id === taskId);
    if (!task) return apiError(404, "NOT_FOUND", "Cleaning task not found.");
    Object.assign(task, parsed.data);
    task.updated_at = new Date().toISOString();
    if (parsed.data.status === "completed" && !task.completed_at) {
      task.completed_at = task.updated_at;
    }
    writeDemoDb(db);
    return ok(task);
  }

  const auth = await requireAuth("cleaning:write");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const payload: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.status === "completed") {
    payload.completed_at = new Date().toISOString();
  }

  const { data, error } = await supabase
    .from("cleaning_tasks")
    .update(payload)
    .eq("id", taskId)
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "cleaning_task.updated",
    entityType: "cleaning_task",
    entityId: taskId,
    afterData: data,
  });

  return ok(data);
}
