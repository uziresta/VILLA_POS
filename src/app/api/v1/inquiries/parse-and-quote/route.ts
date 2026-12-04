import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, ok, requireAuth } from "@/lib/api-helpers";
import { checkDemoConflicts, isDemoMode, readDemoDb } from "@/lib/demo-store";
import { parseFbInquiryText } from "@/lib/fb-inquiry-parser";
import { computeBookingQuote, formatPhp } from "@/lib/money";

const parseQuoteSchema = z.object({
  raw_text: z.string().max(4000).default(""),
  check_in_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  check_out_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  guest_count: z.number().int().min(1).max(100).nullable().optional(),
  discount_centavos: z.number().int().min(0).default(0),
  rentable_unit_id: z.string().uuid().nullable().optional(),
  selected_tier_label: z.string().max(60).nullable().optional(),
  guest_name: z.string().max(150).nullable().optional(),
});

interface UnitOption {
  unit_id: string;
  property_id: string;
  property_name: string;
  unit_name: string;
  unit_code: string;
  bedrooms: number;
  max_guests: number;
  pricing_tiers: Array<{
    label: string;
    min_guests: number;
    max_guests: number;
    rooms_included?: number | null;
    weekday_rate_centavos: number;
    weekend_rate_centavos?: number | null;
  }>;
  capacity_ok: boolean;
  available: boolean;
  conflicts_count: number;
  quote: ReturnType<typeof computeBookingQuote> | null;
  suggested_reply: string;
}

function buildSuggestedReply(params: {
  guestName: string;
  propertyName: string;
  unitName: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  available: boolean;
  capacityOk: boolean;
  maxGuests: number;
  totalBedrooms: number;
  quote: ReturnType<typeof computeBookingQuote> | null;
  holdHours: number;
}) {
  const greeting = params.guestName ? `Hi ${params.guestName}!` : "Hi!";
  if (!params.available) {
    return `${greeting} Thank you for messaging us! Unfortunately, ${params.propertyName} — ${params.unitName} is already booked/blocked for ${params.checkIn} to ${params.checkOut}. Would you like to check nearby dates or one of our other available units?`;
  }
  if (!params.capacityOk) {
    return `${greeting} ${params.propertyName} — ${params.unitName} is available for ${params.checkIn} to ${params.checkOut}, however its max capacity is ${params.maxGuests} guests (you asked for ${params.guestCount}). Let us know if you'd like a larger unit or multiple units!`;
  }
  if (!params.quote) {
    return `${greeting} Thank you for inquiring about ${params.propertyName} — ${params.unitName}! Please share your target check-in and check-out dates so we can send you an exact quote.`;
  }
  const roomsText =
    params.quote.roomsIncluded != null
      ? params.quote.roomsIncluded < params.totalBedrooms
        ? ` (${params.quote.roomsIncluded} of ${params.totalBedrooms} Rooms Open)`
        : ` (All ${params.quote.roomsIncluded} Rooms Open)`
      : "";
  return `${greeting} Yes, ${params.propertyName} — ${params.unitName} is AVAILABLE for ${params.checkIn} to ${params.checkOut} (${params.quote.nights} night${params.quote.nights > 1 ? "s" : ""}, ${params.guestCount} pax)!

Schedule: Check-in 2:00 PM • Check-out 11:00 AM next day (22-Hour Stay)

Rate Breakdown:${params.quote.appliedTierLabel ? `\n• Package: ${params.quote.appliedTierLabel}${roomsText}` : roomsText ? `\n• Rooms Included:${roomsText}` : ""}
• Stay (${params.quote.nights}n): ${formatPhp(params.quote.nightsSubtotalCentavos)}${params.quote.extraGuestFeeCentavos > 0 ? `\n• Extra Pax Fee: ${formatPhp(params.quote.extraGuestFeeCentavos)}` : ""}${params.quote.cleaningFeeCentavos > 0 ? `\n• Cleaning Fee: ${formatPhp(params.quote.cleaningFeeCentavos)}` : ""}${params.quote.discountCentavos > 0 ? `\n• Discount: -${formatPhp(params.quote.discountCentavos)}` : ""}
• Total: ${formatPhp(params.quote.totalAmountCentavos)}

Would you like us to place a ${params.holdHours}-hour pending hold while you settle the reservation deposit?`;
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsedBody = parseQuoteSchema.safeParse(body);
  if (!parsedBody.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid inquiry payload.", parsedBody.error.flatten());
  }

  const input = parsedBody.data;

  if (isDemoMode()) {
    const db = readDemoDb();
    const activeUnits = db.units.filter((u) => u.is_active);
    const candidates = activeUnits.map((u) => ({
      id: u.id,
      name: u.name,
      code: u.code,
      propertyName: db.properties.find((p) => p.id === u.property_id)?.name ?? "Property",
    }));

    const extracted = parseFbInquiryText(input.raw_text, candidates);
    const checkIn = input.check_in_date ?? extracted.checkInDate;
    const checkOut = input.check_out_date ?? extracted.checkOutDate;
    const guestCount = input.guest_count ?? extracted.guestCount ?? 2;
    const guestName = input.guest_name ?? extracted.guestName ?? "";
    const holdHours = db.settings.default_hold_hours ?? 24;

    const options: UnitOption[] = activeUnits.map((u) => {
      const propName = db.properties.find((p) => p.id === u.property_id)?.name ?? "Property";
      const hasValidDates = Boolean(checkIn && checkOut && checkOut > checkIn);
      const conflicts = hasValidDates
        ? checkDemoConflicts(db, u.id, checkIn!, checkOut!)
        : [];
      const available = hasValidDates ? conflicts.length === 0 : true;
      const capacityOk = guestCount <= u.max_guests;
      const quote = hasValidDates
        ? computeBookingQuote({
            checkInDate: checkIn!,
            checkOutDate: checkOut!,
            baseNightlyRateCentavos: u.base_nightly_rate_centavos,
            weekendNightlyRateCentavos: u.weekend_nightly_rate_centavos,
            holidayNightlyRateCentavos: u.holiday_nightly_rate_centavos,
            peakDates: db.settings.peak_dates ?? [],
            cleaningFeeCentavos: u.cleaning_fee_centavos,
            extraGuestFeePerNightCentavos: u.extra_guest_fee_centavos,
            guestCount,
            pricingTiers: u.pricing_tiers,
            selectedTierLabel:
              input.rentable_unit_id === u.id ? input.selected_tier_label : null,
            discountCentavos: input.discount_centavos,
          })
        : null;

      return {
        unit_id: u.id,
        property_id: u.property_id,
        property_name: propName,
        unit_name: u.name,
        unit_code: u.code,
        bedrooms: u.bedrooms,
        max_guests: u.max_guests,
        pricing_tiers: u.pricing_tiers ?? [],
        capacity_ok: capacityOk,
        available,
        conflicts_count: conflicts.length,
        quote,
        suggested_reply: buildSuggestedReply({
          guestName,
          propertyName: propName,
          unitName: u.name,
          checkIn: checkIn ?? "",
          checkOut: checkOut ?? "",
          guestCount,
          available,
          capacityOk,
          maxGuests: u.max_guests,
          totalBedrooms: u.bedrooms,
          quote,
          holdHours,
        }),
      };
    });

    return ok({
      extracted,
      resolved: {
        guest_name: guestName || null,
        phone: extracted.phone,
        email: extracted.email,
        check_in_date: checkIn,
        check_out_date: checkOut,
        guest_count: guestCount,
        recommended_unit_id: input.rentable_unit_id ?? extracted.unitHint ?? options.find((o) => o.available && o.capacity_ok)?.unit_id ?? null,
      },
      unit_options: options,
    });
  }

  const auth = await requireAuth("bookings:read");
  if ("response" in auth) return auth.response;
  const { supabase } = auth.ctx;

  const [unitsRes, settingsRes] = await Promise.all([
    supabase
      .from("rentable_units")
      .select("*, property:properties(id, name)")
      .eq("is_active", true),
    supabase.from("system_settings").select("*").eq("id", 1).maybeSingle(),
  ]);

  const activeUnits = unitsRes.data ?? [];
  const holdHours = settingsRes.data?.default_hold_hours ?? 24;
  const peakDates = Array.isArray(settingsRes.data?.peak_dates) ? settingsRes.data.peak_dates : [];
  const candidates = activeUnits.map((u) => {
    const prop = Array.isArray(u.property) ? u.property[0] : u.property;
    return { id: u.id, name: u.name, code: u.code, propertyName: prop?.name ?? "Property" };
  });

  const extracted = parseFbInquiryText(input.raw_text, candidates);
  const checkIn = input.check_in_date ?? extracted.checkInDate;
  const checkOut = input.check_out_date ?? extracted.checkOutDate;
  const guestCount = input.guest_count ?? extracted.guestCount ?? 2;
  const guestName = input.guest_name ?? extracted.guestName ?? "";
  const hasValidDates = Boolean(checkIn && checkOut && checkOut > checkIn);

  const [bookingsRes, blocksRes] = hasValidDates
    ? await Promise.all([
        supabase
          .from("bookings")
          .select("rentable_unit_id")
          .in("status", ["pending", "confirmed", "checked_in"])
          .lt("check_in_date", checkOut!)
          .gt("check_out_date", checkIn!),
        supabase
          .from("calendar_blocks")
          .select("rentable_unit_id")
          .lt("start_date", checkOut!)
          .gt("end_date", checkIn!),
      ])
    : [{ data: [] }, { data: [] }];

  const conflictCounts = new Map<string, number>();
  for (const b of bookingsRes.data ?? []) {
    conflictCounts.set(b.rentable_unit_id, (conflictCounts.get(b.rentable_unit_id) ?? 0) + 1);
  }
  for (const blk of blocksRes.data ?? []) {
    conflictCounts.set(blk.rentable_unit_id, (conflictCounts.get(blk.rentable_unit_id) ?? 0) + 1);
  }

  const options: UnitOption[] = activeUnits.map((u) => {
    const prop = Array.isArray(u.property) ? u.property[0] : u.property;
    const propName = prop?.name ?? "Property";
    const conflicts = conflictCounts.get(u.id) ?? 0;
    const available = hasValidDates ? conflicts === 0 : true;
    const capacityOk = guestCount <= u.max_guests;
    const quote = hasValidDates
      ? computeBookingQuote({
          checkInDate: checkIn!,
          checkOutDate: checkOut!,
          baseNightlyRateCentavos: u.base_nightly_rate_centavos,
          weekendNightlyRateCentavos: u.weekend_nightly_rate_centavos,
          holidayNightlyRateCentavos: u.holiday_nightly_rate_centavos,
          peakDates,
          cleaningFeeCentavos: u.cleaning_fee_centavos,
          extraGuestFeePerNightCentavos: u.extra_guest_fee_centavos,
          guestCount,
          pricingTiers: u.pricing_tiers,
          selectedTierLabel:
            input.rentable_unit_id === u.id ? input.selected_tier_label : null,
          discountCentavos: input.discount_centavos,
        })
      : null;

    return {
      unit_id: u.id,
      property_id: u.property_id,
      property_name: propName,
      unit_name: u.name,
      unit_code: u.code,
      bedrooms: u.bedrooms,
      max_guests: u.max_guests,
      pricing_tiers: u.pricing_tiers ?? [],
      capacity_ok: capacityOk,
      available,
      conflicts_count: conflicts,
      quote,
      suggested_reply: buildSuggestedReply({
        guestName,
        propertyName: propName,
        unitName: u.name,
        checkIn: checkIn ?? "",
        checkOut: checkOut ?? "",
        guestCount,
        available,
        capacityOk,
        maxGuests: u.max_guests,
        totalBedrooms: u.bedrooms,
        quote,
        holdHours,
      }),
    };
  });

  return ok({
    extracted,
    resolved: {
      guest_name: guestName || null,
      phone: extracted.phone,
      email: extracted.email,
      check_in_date: checkIn,
      check_out_date: checkOut,
      guest_count: guestCount,
      recommended_unit_id:
        input.rentable_unit_id ??
        extracted.unitHint ??
        options.find((o) => o.available && o.capacity_ok)?.unit_id ??
        null,
    },
    unit_options: options,
  });
}
