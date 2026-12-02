import type { NextRequest } from "next/server";
import {
  apiError,
  mapDbError,
  ok,
  requireAuth,
  writeAuditLog,
} from "@/lib/api-helpers";
import { derivePaymentStatus } from "@/lib/money";
import { verifyPaymentSchema } from "@/lib/validation";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ paymentId: string }> }
) {
  const auth = await requireAuth("payments:verify");
  if ("response" in auth) return auth.response;

  const { paymentId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = verifyPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid verification payload.", parsed.error.flatten());
  }

  const { supabase, staff } = auth.ctx;
  const { data: before } = await supabase
    .from("payment_transactions")
    .select("*")
    .eq("id", paymentId)
    .single();

  if (!before) return apiError(404, "NOT_FOUND", "Payment transaction not found.");

  const { data, error } = await supabase
    .from("payment_transactions")
    .update({
      verification_status: parsed.data.verification_status,
      verified_by: staff.id,
      verified_at: new Date().toISOString(),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
    })
    .eq("id", paymentId)
    .select("*")
    .single();

  if (error) return mapDbError(error);

  if (data.booking_id) {
    const [bookingRes, txRes] = await Promise.all([
      supabase
        .from("bookings")
        .select("id, status, total_amount_centavos, deposit_required_centavos, payment_deadline")
        .eq("id", data.booking_id)
        .single(),
      supabase
        .from("payment_transactions")
        .select("entry_type, amount_centavos, verification_status")
        .eq("booking_id", data.booking_id),
    ]);

    if (bookingRes.data) {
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
        .eq("id", data.booking_id);
    }
  }

  await writeAuditLog(supabase, {
    actorId: staff.id,
    action: `payment.${parsed.data.verification_status}`,
    entityType: "payment_transaction",
    entityId: paymentId,
    beforeData: { verification_status: before.verification_status },
    afterData: { verification_status: data.verification_status },
  });

  return ok(data);
}
