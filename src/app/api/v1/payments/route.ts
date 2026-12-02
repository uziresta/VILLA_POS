import type { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  apiError,
  mapDbError,
  ok,
  paginated,
  parsePagination,
  requireAuth,
  writeAuditLog,
} from "@/lib/api-helpers";
import { demoRecordPayment, isDemoMode, readDemoDb } from "@/lib/demo-store";
import { derivePaymentStatus } from "@/lib/money";
import { hasPermission } from "@/lib/rbac";
import { createPaymentSchema } from "@/lib/validation";

async function recomputeBookingPaymentStatus(
  supabase: SupabaseClient,
  bookingId: string
) {
  const [bookingRes, txRes] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, status, total_amount_centavos, deposit_required_centavos, payment_deadline")
      .eq("id", bookingId)
      .single(),
    supabase
      .from("payment_transactions")
      .select("entry_type, amount_centavos, verification_status")
      .eq("booking_id", bookingId),
  ]);

  if (!bookingRes.data) return;

  const derived = derivePaymentStatus({
    totalAmountCentavos: bookingRes.data.total_amount_centavos,
    depositRequiredCentavos: bookingRes.data.deposit_required_centavos,
    paymentDeadline: bookingRes.data.payment_deadline,
    bookingStatus: bookingRes.data.status,
    transactions: txRes.data ?? [],
  });

  await supabase
    .from("bookings")
    .update({ payment_status: derived.paymentStatus })
    .eq("id", bookingId);
}

export async function GET(request: NextRequest) {
  if (isDemoMode()) {
    const db = readDemoDb();
    const items = db.payments.map((p) => {
      const b = db.bookings.find((x) => x.id === p.booking_id);
      const g = b ? db.guests.find((x) => x.id === b.guest_id) : null;
      return {
        ...p,
        booking: b
          ? { booking_ref: b.booking_ref, guest: g ? { full_name: g.full_name } : null }
          : null,
      };
    });
    return paginated(items, { page: 1, page_size: 50, total: items.length });
  }

  const auth = await requireAuth("payments:read");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;
  const sp = request.nextUrl.searchParams;
  const { page, pageSize, from, to } = parsePagination(sp);

  let query = supabase
    .from("payment_transactions")
    .select(
      "*, booking:bookings(id, booking_ref, total_amount_centavos, payment_status, guest:guests(full_name))",
      { count: "exact" }
    )
    .order("paid_at", { ascending: false })
    .range(from, to);

  const bookingId = sp.get("booking_id");
  const entryType = sp.get("entry_type");
  const verificationStatus = sp.get("verification_status");
  const dateFrom = sp.get("from");
  const dateTo = sp.get("to");

  if (bookingId) query = query.eq("booking_id", bookingId);
  if (entryType) query = query.eq("entry_type", entryType);
  if (verificationStatus) query = query.eq("verification_status", verificationStatus);
  if (dateFrom) query = query.gte("paid_at", `${dateFrom}T00:00:00+08:00`);
  if (dateTo) query = query.lte("paid_at", `${dateTo}T23:59:59+08:00`);

  const { data, count, error } = await query;
  if (error) return mapDbError(error);

  return paginated(data ?? [], { page, page_size: pageSize, total: count ?? 0 });
}

export async function POST(request: NextRequest) {
  if (isDemoMode()) {
    const body = await request.json().catch(() => null);
    const parsed = createPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, "VALIDATION_ERROR", "Invalid payment payload.", parsed.error.flatten());
    }
    const tx = demoRecordPayment(readDemoDb(), parsed.data);
    return ok(tx, 201);
  }

  const auth = await requireAuth("payments:record");
  if ("response" in auth) return auth.response;

  const { supabase, staff } = auth.ctx;
  const idempotencyKey = request.headers.get("Idempotency-Key")?.trim() || null;

  if (idempotencyKey) {
    const { data: existing } = await supabase
      .from("payment_transactions")
      .select("*")
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    if (existing) return ok(existing, 200);
  }

  const body = await request.json().catch(() => null);
  const parsed = createPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid payment payload.", parsed.error.flatten());
  }

  // Only roles with payments:verify can immediately mark a payment as verified
  const canVerify = hasPermission(staff.role, "payments:verify");
  const verificationStatus = canVerify
    ? parsed.data.verification_status
    : "pending_verification";

  const { data, error } = await supabase
    .from("payment_transactions")
    .insert({
      booking_id: parsed.data.booking_id ?? null,
      entry_type: parsed.data.entry_type,
      amount_centavos: parsed.data.amount_centavos,
      payment_method: parsed.data.payment_method,
      reference_number: parsed.data.reference_number ?? null,
      paid_at: parsed.data.paid_at ?? new Date().toISOString(),
      proof_storage_path: parsed.data.proof_storage_path ?? null,
      verification_status: verificationStatus,
      verified_by: verificationStatus === "verified" ? staff.id : null,
      verified_at: verificationStatus === "verified" ? new Date().toISOString() : null,
      notes: parsed.data.notes ?? null,
      idempotency_key: idempotencyKey,
      recorded_by: staff.id,
    })
    .select("*")
    .single();

  if (error) return mapDbError(error);

  if (data.booking_id) {
    await recomputeBookingPaymentStatus(supabase, data.booking_id);
  }

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: `payment.${data.entry_type}_recorded`,
    entityType: "payment_transaction",
    entityId: data.id,
    afterData: data,
  });

  return ok(data, 201);
}
