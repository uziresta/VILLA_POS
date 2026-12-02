import type { NextRequest } from "next/server";
import { mapDbError, paginated, parsePagination, requireAuth } from "@/lib/api-helpers";
import { isDemoMode, readDemoDb } from "@/lib/demo-store";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const entityType = sp.get("entity_type");

  if (isDemoMode()) {
    const db = readDemoDb();
    const items = db.auditLogs.filter(
      (row) => !entityType || row.entity_type === entityType
    );
    return paginated(items, { page: 1, page_size: 100, total: items.length });
  }

  const auth = await requireAuth("audit:read");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;
  const { page, pageSize, from, to } = parsePagination(sp);

  let query = supabase
    .from("audit_logs")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (entityType) query = query.eq("entity_type", entityType);

  const { data, count, error } = await query;
  if (error) return mapDbError(error);

  return paginated(data ?? [], { page, page_size: pageSize, total: count ?? 0 });
}
