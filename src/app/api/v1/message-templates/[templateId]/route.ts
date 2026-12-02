import type { NextRequest } from "next/server";
import { apiError, mapDbError, ok, requireAuth, writeAuditLog } from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";
import { updateTemplateSchema } from "@/lib/validation";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ templateId: string }> }
) {
  const { templateId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid template payload.", parsed.error.flatten());
  }

  if (isDemoMode()) {
    const db = readDemoDb();
    const tpl = db.messageTemplates.find((t) => t.id === templateId);
    if (!tpl) return apiError(404, "NOT_FOUND", "Template not found.");
    Object.assign(tpl, parsed.data);
    tpl.updated_at = new Date().toISOString();
    writeDemoDb(db);
    return ok(tpl);
  }

  const auth = await requireAuth("templates:write");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const { data, error } = await supabase
    .from("message_templates")
    .update({ ...parsed.data, updated_by: staff.id })
    .eq("id", templateId)
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "message_template.updated",
    entityType: "message_template",
    entityId: templateId,
    afterData: { id: templateId, name: data.name },
  });

  return ok(data);
}
