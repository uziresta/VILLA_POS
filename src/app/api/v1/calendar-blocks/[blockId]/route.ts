import type { NextRequest } from "next/server";
import {
  apiError,
  mapDbError,
  ok,
  requireAuth,
  writeAuditLog,
} from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ blockId: string }> }
) {
  if (isDemoMode()) {
    const { blockId } = await context.params;
    const db = readDemoDb();
    db.blocks = db.blocks.filter((b) => b.id !== blockId);
    writeDemoDb(db);
    return ok({ deleted: true, id: blockId });
  }

  const auth = await requireAuth("calendar_blocks:write");
  if ("response" in auth) return auth.response;

  const { blockId } = await context.params;
  const { supabase, staff } = auth.ctx;

  const { data: before } = await supabase
    .from("calendar_blocks")
    .select("*")
    .eq("id", blockId)
    .single();

  if (!before) return apiError(404, "NOT_FOUND", "Calendar block not found.");

  const { error } = await supabase.from("calendar_blocks").delete().eq("id", blockId);
  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "calendar_block.deleted",
    entityType: "calendar_block",
    entityId: blockId,
    beforeData: before,
  });

  return ok({ deleted: true, id: blockId });
}
