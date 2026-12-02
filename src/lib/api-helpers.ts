import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "./supabase/server";
import { hasPermission, type Permission } from "./rbac";
import type { StaffProfile } from "./types";

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ data }, { status });
}

export function paginated<T>(
  data: T[],
  meta: { page: number; page_size: number; total: number }
) {
  return NextResponse.json({
    data,
    meta: {
      ...meta,
      total_pages: Math.max(1, Math.ceil(meta.total / meta.page_size)),
    },
  });
}

export function apiError(
  status: number,
  code: string,
  message: string,
  details?: unknown
) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status }
  );
}

export interface AuthContext {
  supabase: SupabaseClient;
  staff: StaffProfile;
}

export async function requireAuth(
  permission?: Permission
): Promise<{ ctx: AuthContext } | { response: NextResponse }> {
  let supabase: SupabaseClient;
  try {
    supabase = await createSupabaseServerClient();
  } catch (err) {
    return {
      response: apiError(
        503,
        "SUPABASE_NOT_CONFIGURED",
        err instanceof Error ? err.message : "Supabase environment not configured"
      ),
    };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      response: apiError(401, "UNAUTHORIZED", "Authentication required."),
    };
  }

  const { data: staff, error: profileError } = await supabase
    .from("staff_profiles")
    .select("*")
    .eq("id", user.id)
    .single<StaffProfile>();

  if (profileError || !staff || !staff.is_active) {
    return {
      response: apiError(
        403,
        "FORBIDDEN",
        "Your account is inactive or lacks an assigned staff profile."
      ),
    };
  }

  if (permission && !hasPermission(staff.role, permission)) {
    return {
      response: apiError(
        403,
        "FORBIDDEN",
        `Role '${staff.role}' does not have permission '${permission}'.`
      ),
    };
  }

  return { ctx: { supabase, staff } };
}

export function sanitizeSearchTerm(raw: string | null): string {
  if (!raw) return "";
  return raw
    .slice(0, 100)
    .replace(/[,()%*\\'"`]/g, "")
    .trim();
}

export function mapDbError(err: { code?: string; message?: string }) {
  if (err.code === "23P01") {
    return apiError(
      409,
      "BOOKING_DATE_CONFLICT",
      "The selected unit is not available for the requested dates."
    );
  }
  if (err.code === "23505") {
    return apiError(
      409,
      "DUPLICATE_RECORD",
      "A record with this unique identifier already exists."
    );
  }
  if (err.code === "23503") {
    return apiError(400, "INVALID_REFERENCE", "Referenced record does not exist.");
  }
  console.error("[VILLA_POS DB Error]", err.code ?? "UNKNOWN", err.message ?? "");
  const message =
    process.env.NODE_ENV === "production"
      ? "An unexpected database error occurred."
      : err.message ?? "Unexpected database error.";
  return apiError(500, "DATABASE_ERROR", message);
}

export async function writeAuditLog(
  supabase: SupabaseClient,
  params: {
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    beforeData?: unknown;
    afterData?: unknown;
  }
) {
  const { error } = await supabase.from("audit_logs").insert({
    actor_id: params.actorId,
    action: params.action,
    entity_type: params.entityType,
    entity_id: params.entityId,
    before_data: params.beforeData ?? null,
    after_data: params.afterData ?? null,
  });
  if (error) {
    console.error("[VILLA_POS Audit Log Failure]", params.action, error.message);
  }
}

export function parsePagination(searchParams: URLSearchParams) {
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number(searchParams.get("page_size") ?? "25") || 25)
  );
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  return { page, pageSize, from, to };
}
