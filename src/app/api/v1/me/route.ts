import { ok, requireAuth } from "@/lib/api-helpers";
import { isDemoMode, readDemoDb } from "@/lib/demo-store";
import { getPermissionsForRole } from "@/lib/rbac";

export async function GET() {
  if (isDemoMode()) {
    const db = readDemoDb();
    return ok({
      profile: db.staff,
      permissions: getPermissionsForRole(db.staff.role),
      demo_mode: true,
    });
  }

  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  const { staff } = auth.ctx;
  return ok({
    profile: staff,
    permissions: getPermissionsForRole(staff.role),
    demo_mode: false,
  });
}
