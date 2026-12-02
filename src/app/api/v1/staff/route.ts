import { mapDbError, ok, requireAuth } from "@/lib/api-helpers";
import { isDemoMode, readDemoDb } from "@/lib/demo-store";

export async function GET() {
  if (isDemoMode()) {
    return ok(readDemoDb().staffList);
  }

  const auth = await requireAuth("staff:manage");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;
  const { data, error } = await supabase
    .from("staff_profiles")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) return mapDbError(error);
  return ok(data ?? []);
}
