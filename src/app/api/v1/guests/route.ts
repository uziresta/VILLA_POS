import crypto from "crypto";
import type { NextRequest } from "next/server";
import {
  apiError,
  mapDbError,
  ok,
  paginated,
  parsePagination,
  requireAuth,
  sanitizeSearchTerm,
  writeAuditLog,
} from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";
import { createGuestSchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  if (isDemoMode()) {
    const db = readDemoDb();
    const search = request.nextUrl.searchParams.get("search")?.trim().toLowerCase() ?? "";
    const items = db.guests
      .filter(
        (g) =>
          !search ||
          g.full_name.toLowerCase().includes(search) ||
          (g.email ?? "").toLowerCase().includes(search) ||
          (g.phone ?? "").toLowerCase().includes(search)
      )
      .map((g) => ({
        ...g,
        stays_count: db.bookings.filter(
          (b) =>
            b.guest_id === g.id &&
            (b.status === "confirmed" || b.status === "checked_in" || b.status === "checked_out")
        ).length,
      }));
    return paginated(items, { page: 1, page_size: 100, total: items.length });
  }

  const auth = await requireAuth("guests:read");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;
  const sp = request.nextUrl.searchParams;
  const { page, pageSize, from, to } = parsePagination(sp);
  const search = sanitizeSearchTerm(sp.get("search"));
  const flagged = sp.get("flagged");

  let query = supabase
    .from("guests")
    .select("*, bookings(id, status)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (search) {
    query = query.or(
      `full_name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`
    );
  }
  if (flagged === "true") query = query.eq("is_flagged", true);

  const { data, count, error } = await query;
  if (error) return mapDbError(error);

  const enriched = (data ?? []).map((g) => {
    const staysCount = (g.bookings ?? []).filter(
      (b: { status: string }) =>
        b.status === "confirmed" ||
        b.status === "checked_in" ||
        b.status === "checked_out"
    ).length;
    const { bookings: _bookings, ...guest } = g;
    return { ...guest, stays_count: staysCount };
  });

  return paginated(enriched, { page, page_size: pageSize, total: count ?? 0 });
}

export async function POST(request: NextRequest) {
  if (isDemoMode()) {
    const body = await request.json().catch(() => null);
    const parsed = createGuestSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, "VALIDATION_ERROR", "Invalid guest payload.", parsed.error.flatten());
    }
    const db = readDemoDb();
    const now = new Date().toISOString();
    const guest = {
      id: crypto.randomUUID(),
      full_name: parsed.data.full_name,
      email: parsed.data.email ? parsed.data.email.toLowerCase() : null,
      phone: parsed.data.phone ?? null,
      emergency_contact_name: parsed.data.emergency_contact_name ?? null,
      emergency_contact_phone: parsed.data.emergency_contact_phone ?? null,
      preferences: parsed.data.preferences ?? null,
      internal_notes: parsed.data.internal_notes ?? null,
      is_flagged: false,
      flag_reason: null,
      created_at: now,
      updated_at: now,
    };
    db.guests.unshift(guest);
    writeDemoDb(db);
    return ok(guest, 201);
  }

  const auth = await requireAuth("guests:write");
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createGuestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid guest payload.", parsed.error.flatten());
  }

  const { supabase, staff } = auth.ctx;
  const { data, error } = await supabase
    .from("guests")
    .insert({
      ...parsed.data,
      email: parsed.data.email ? parsed.data.email.toLowerCase() : null,
      created_by: staff.id,
    })
    .select("*")
    .single();

  if (error) return mapDbError(error);

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "guest.created",
    entityType: "guest",
    entityId: data.id,
    afterData: { id: data.id, full_name: data.full_name },
  });

  return ok(data, 201);
}
