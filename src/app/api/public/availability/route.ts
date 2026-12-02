import type { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { apiError, ok } from "@/lib/api-helpers";
import { halfOpenRangesOverlap, isLockingBookingStatus } from "@/lib/booking-rules";
import { isDemoMode, readDemoDb } from "@/lib/demo-store";

/**
 * Public, read-only availability endpoint for guests visiting from Facebook.
 * PRIVACY RULE: Never return guest names, emails, phones, booking refs, or internal notes.
 * Returns only active units + anonymous unavailable [start_date, end_date) intervals.
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const start = sp.get("start");
  const end = sp.get("end");

  if (!start || !end || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    return apiError(400, "VALIDATION_ERROR", "start and end query params (YYYY-MM-DD) are required.");
  }

  if (isDemoMode()) {
    const db = readDemoDb();
    const units = db.units
      .filter((u) => u.is_active)
      .map((u) => {
        const prop = db.properties.find((p) => p.id === u.property_id && p.is_active);
        if (!prop) return null;
        return {
          id: u.id,
          property_name: prop.name,
          unit_name: u.name,
          max_guests: u.max_guests,
          bedrooms: u.bedrooms,
          bathrooms: u.bathrooms,
          base_nightly_rate_centavos: u.base_nightly_rate_centavos,
          weekend_nightly_rate_centavos: u.weekend_nightly_rate_centavos,
          cleaning_fee_centavos: u.cleaning_fee_centavos,
          extra_guest_fee_centavos: u.extra_guest_fee_centavos,
          pricing_tiers: u.pricing_tiers ?? [],
          check_in_time: prop.default_check_in_time,
          check_out_time: prop.default_check_out_time,
        };
      })
      .filter(Boolean);

    const unavailable = [
      ...db.bookings
        .filter(
          (b) =>
            isLockingBookingStatus(b.status) &&
            halfOpenRangesOverlap(b.check_in_date, b.check_out_date, start, end)
        )
        .map((b) => ({
          unit_id: b.rentable_unit_id,
          start_date: b.check_in_date,
          end_date: b.check_out_date,
        })),
      ...db.blocks
        .filter((blk) => halfOpenRangesOverlap(blk.start_date, blk.end_date, start, end))
        .map((blk) => ({
          unit_id: blk.rentable_unit_id,
          start_date: blk.start_date,
          end_date: blk.end_date,
        })),
    ];

    return ok({
      business_name: db.settings.business_name,
      start,
      end,
      units,
      unavailable,
    });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return apiError(503, "NOT_CONFIGURED", "Public availability service is not configured.");
  }

  // Server-only service client returning strictly sanitized public availability
  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const [settingsRes, unitsRes, bookingsRes, blocksRes] = await Promise.all([
    supabase.from("system_settings").select("business_name").eq("id", 1).maybeSingle(),
    supabase
      .from("rentable_units")
      .select(
        "id, name, max_guests, bedrooms, bathrooms, base_nightly_rate_centavos, weekend_nightly_rate_centavos, cleaning_fee_centavos, extra_guest_fee_centavos, pricing_tiers, property:properties(name, is_active, default_check_in_time, default_check_out_time)"
      )
      .eq("is_active", true),
    supabase
      .from("bookings")
      .select("rentable_unit_id, check_in_date, check_out_date")
      .in("status", ["pending", "confirmed", "checked_in"])
      .lt("check_in_date", end)
      .gt("check_out_date", start),
    supabase
      .from("calendar_blocks")
      .select("rentable_unit_id, start_date, end_date")
      .lt("start_date", end)
      .gt("end_date", start),
  ]);

  const units = (unitsRes.data ?? [])
    .map((u) => {
      const prop = Array.isArray(u.property) ? u.property[0] : u.property;
      if (!prop || !prop.is_active) return null;
      return {
        id: u.id,
        property_name: prop.name,
        unit_name: u.name,
        max_guests: u.max_guests,
        bedrooms: u.bedrooms,
        bathrooms: u.bathrooms,
        base_nightly_rate_centavos: u.base_nightly_rate_centavos,
        weekend_nightly_rate_centavos: u.weekend_nightly_rate_centavos,
        cleaning_fee_centavos: u.cleaning_fee_centavos,
        extra_guest_fee_centavos: u.extra_guest_fee_centavos ?? 0,
        pricing_tiers: u.pricing_tiers ?? [],
        check_in_time: prop.default_check_in_time,
        check_out_time: prop.default_check_out_time,
      };
    })
    .filter(Boolean);

  const unavailable = [
    ...(bookingsRes.data ?? []).map((b) => ({
      unit_id: b.rentable_unit_id,
      start_date: b.check_in_date,
      end_date: b.check_out_date,
    })),
    ...(blocksRes.data ?? []).map((blk) => ({
      unit_id: blk.rentable_unit_id,
      start_date: blk.start_date,
      end_date: blk.end_date,
    })),
  ];

  return ok({
    business_name: settingsRes.data?.business_name ?? "VILLA_POS",
    start,
    end,
    units,
    unavailable,
  });
}
