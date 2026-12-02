import type { NextRequest } from "next/server";
import { apiError, mapDbError, ok, requireAuth, writeAuditLog } from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ expenseId: string }> }
) {
  const { expenseId } = await context.params;

  if (isDemoMode()) {
    const db = readDemoDb();
    db.expenses = db.expenses.filter((e) => e.id !== expenseId);
    writeDemoDb(db);
    return ok({ deleted: true, id: expenseId });
  }

  const auth = await requireAuth("expenses:write");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const { data: before } = await supabase.from("expenses").select("*").eq("id", expenseId).single();
  if (!before) return apiError(404, "NOT_FOUND", "Expense not found.");

  const { error } = await supabase.from("expenses").delete().eq("id", expenseId);
  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "expense.deleted",
    entityType: "expense",
    entityId: expenseId,
    beforeData: before,
  });

  return ok({ deleted: true, id: expenseId });
}
