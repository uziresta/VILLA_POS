import { mapDbError, ok, requireAuth } from "@/lib/api-helpers";
import { isDemoMode, readDemoDb } from "@/lib/demo-store";

export async function GET() {
  if (isDemoMode()) {
    return ok(readDemoDb().messageTemplates);
  }

  const auth = await requireAuth("templates:read");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;
  const { data, error } = await supabase
    .from("message_templates")
    .select("*")
    .order("name", { ascending: true });

  if (error) return mapDbError(error);
  return ok(data ?? []);
}
