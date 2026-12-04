import crypto from "crypto";
import type { NextRequest } from "next/server";
import {
  apiError,
  mapDbError,
  ok,
  paginated,
  parsePagination,
  requireAuth,
  writeAuditLog,
} from "@/lib/api-helpers";
import { isDemoMode, readDemoDb, writeDemoDb } from "@/lib/demo-store";
import { createExpenseSchema } from "@/lib/validation";

const CATEGORY_LABELS: Record<string, string> = {
  electricity: "Electricity",
  water: "Water",
  caretaker: "Caretaker",
  repairs_maintenance: "Maintenance",
  other: "Other Expense",
  cleaning: "Cleaning",
  laundry: "Laundry",
  utilities: "Utilities",
  internet: "Internet",
  supplies_toiletries: "Supplies & Toiletries",
  staff_payments: "Staff Payments",
  rent_mortgage: "Rent / Mortgage",
  marketing: "Marketing",
};

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const propertyId = sp.get("property_id");
  const category = sp.get("category");
  const from = sp.get("from");
  const to = sp.get("to");

  if (isDemoMode()) {
    const db = readDemoDb();
    const items = db.expenses
      .filter((e) => {
        if (propertyId === "shared" && e.property_id !== null) return false;
        if (propertyId && propertyId !== "shared" && e.property_id !== propertyId) return false;
        if (category && e.category !== category) return false;
        if (from && e.expense_date < from) return false;
        if (to && e.expense_date > to) return false;
        return true;
      })
      .sort((a, b) => b.expense_date.localeCompare(a.expense_date))
      .map((e) => {
        const prop = e.property_id ? db.properties.find((p) => p.id === e.property_id) : null;
        return {
          ...e,
          property: prop ? { id: prop.id, code: prop.code, name: prop.name } : undefined,
        };
      });
    return paginated(items, { page: 1, page_size: 100, total: items.length });
  }

  const auth = await requireAuth("expenses:read");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;
  const { page, pageSize, from: rangeFrom, to: rangeTo } = parsePagination(sp);

  let query = supabase
    .from("expenses")
    .select("*, property:properties(id, code, name)", { count: "exact" })
    .order("expense_date", { ascending: false })
    .range(rangeFrom, rangeTo);

  if (propertyId === "shared") query = query.is("property_id", null);
  else if (propertyId) query = query.eq("property_id", propertyId);
  if (category) query = query.eq("category", category);
  if (from) query = query.gte("expense_date", from);
  if (to) query = query.lte("expense_date", to);

  const { data, count, error } = await query;
  if (error) return mapDbError(error);

  return paginated(data ?? [], { page, page_size: pageSize, total: count ?? 0 });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = createExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid expense payload.", parsed.error.flatten());
  }

  const normalizedPropertyId = parsed.data.property_id ?? null;
  const description =
    parsed.data.description?.trim() || CATEGORY_LABELS[parsed.data.category] || "Expense";

  if (isDemoMode()) {
    const db = readDemoDb();
    const now = new Date().toISOString();
    const exp = {
      id: crypto.randomUUID(),
      property_id: normalizedPropertyId,
      maintenance_request_id: parsed.data.maintenance_request_id ?? null,
      category: parsed.data.category,
      description,
      amount_centavos: parsed.data.amount_centavos,
      currency_code: "PHP",
      expense_date: parsed.data.expense_date,
      vendor: parsed.data.vendor ?? null,
      receipt_storage_path: parsed.data.receipt_storage_path ?? null,
      notes: parsed.data.notes ?? null,
      recorded_by: db.staff.id,
      created_at: now,
      updated_at: now,
    };
    db.expenses.unshift(exp);
    db.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_id: db.staff.id,
      action: "expense.created",
      entity_type: "expense",
      entity_id: exp.id,
      created_at: now,
    });
    writeDemoDb(db);
    return ok(exp, 201);
  }

  const auth = await requireAuth("expenses:write");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  let { data, error } = await supabase
    .from("expenses")
    .insert({
      ...parsed.data,
      property_id: normalizedPropertyId,
      description,
      recorded_by: staff.id,
    })
    .select("*, property:properties(id, code, name)")
    .single();

  // shortcut: map new categories to legacy enum values when migration 0006 is pending; remove after 0006 is applied
  const LEGACY_CATEGORY_FALLBACK: Record<string, string> = {
    electricity: "utilities",
    water: "utilities",
    caretaker: "staff_payments",
  };
  if (error?.code === "22P02" && LEGACY_CATEGORY_FALLBACK[parsed.data.category]) {
    const label = CATEGORY_LABELS[parsed.data.category] ?? parsed.data.category;
    const fallbackDesc = description.toLowerCase().includes(label.toLowerCase())
      ? description
      : `${label}: ${description}`;
    const retry = await supabase
      .from("expenses")
      .insert({
        ...parsed.data,
        property_id: normalizedPropertyId,
        category: LEGACY_CATEGORY_FALLBACK[parsed.data.category],
        description: fallbackDesc,
        recorded_by: staff.id,
      })
      .select("*, property:properties(id, code, name)")
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    if (error.code === "23502") {
      return apiError(
        500,
        "MIGRATION_REQUIRED",
        "Run ALTER TABLE public.expenses ALTER COLUMN property_id DROP NOT NULL; in Supabase SQL Editor to enable Shared Business expenses."
      );
    }
    return mapDbError(error);
  }

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: "expense.created",
    entityType: "expense",
    entityId: data.id,
    afterData: data,
  });

  return ok(data, 201);
}
