import type { NextRequest } from "next/server";
import { apiError, mapDbError, ok, requireAuth } from "@/lib/api-helpers";
import { enrichBooking, isDemoMode, readDemoDb } from "@/lib/demo-store";
import { halfOpenRangesOverlap } from "@/lib/booking-rules";

export async function GET(request: NextRequest) {
  if (isDemoMode()) {
    const sp = request.nextUrl.searchParams;
    const start = sp.get("start") ?? "2000-01-01";
    const end = sp.get("end") ?? "2099-12-31";
    const db = readDemoDb();
    return ok({
      start,
      end,
      bookings: db.bookings
        .filter(
          (b) =>
            b.status !== "cancelled" &&
            b.status !== "no_show" &&
            halfOpenRangesOverlap(b.check_in_date, b.check_out_date, start, end)
        )
        .map((b) => enrichBooking(db, b)),
      blocks: db.blocks.filter((blk) =>
        halfOpenRangesOverlap(blk.start_date, blk.end_date, start, end)
      ),
    });
  }

  const auth = await requireAuth("calendar:read");
  if ("response" in auth) return auth.response;

  const { supabase } = auth.ctx;
  const sp = request.nextUrl.searchParams;
  const start = sp.get("start");
  const end = sp.get("end");
  const propertyId = sp.get("property_id");
  const unitId = sp.get("unit_id");
  const status = sp.get("status");

  if (!start || !end || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    return apiError(400, "VALIDATION_ERROR", "start and end query params (YYYY-MM-DD) are required.");
  }

  let bookingsQuery = supabase
    .from("bookings")
    .select(
      "id, booking_ref, property_id, rentable_unit_id, status, payment_status, source, check_in_date, check_out_date, nights, guest_count, total_amount_centavos, hold_expires_at, special_requests, internal_notes, guest:guests(id, full_name, phone), rentable_unit:rentable_units(id, code, name), property:properties(id, code, name)"
    )
    .lt("check_in_date", end)
    .gt("check_out_date", start)
    .order("check_in_date", { ascending: true });

  if (status) {
    bookingsQuery = bookingsQuery.eq("status", status);
  } else {
    bookingsQuery = bookingsQuery.not("status", "in", "(cancelled,no_show)");
  }
  if (propertyId) bookingsQuery = bookingsQuery.eq("property_id", propertyId);
  if (unitId) bookingsQuery = bookingsQuery.eq("rentable_unit_id", unitId);

  let blocksQuery = supabase
    .from("calendar_blocks")
    .select("*, rentable_unit:rentable_units(id, code, name), property:properties(id, code, name)")
    .lt("start_date", end)
    .gt("end_date", start)
    .order("start_date", { ascending: true });

  if (propertyId) blocksQuery = blocksQuery.eq("property_id", propertyId);
  if (unitId) blocksQuery = blocksQuery.eq("rentable_unit_id", unitId);

  const [bookingsRes, blocksRes] = await Promise.all([bookingsQuery, blocksQuery]);
  if (bookingsRes.error) return mapDbError(bookingsRes.error);
  if (blocksRes.error) return mapDbError(blocksRes.error);

  return ok({
    start,
    end,
    bookings: bookingsRes.data ?? [],
    blocks: blocksRes.data ?? [],
  });
}
