import { describe, expect, it } from "vitest";
import {
  addIsoDays,
  computeBookingQuote,
  derivePaymentStatus,
  formatPhp,
  getManilaTodayIso,
  pesosToCentavos,
} from "../money";
import {
  canTransitionBookingStatus,
  halfOpenRangesOverlap,
  isLockingBookingStatus,
} from "../booking-rules";
import { hasPermission } from "../rbac";
import { buildCsv, escapeCsvCell } from "../csv";
import { renderMessageTemplate } from "../templates";
import { parseFbInquiryText } from "../fb-inquiry-parser";
import { sanitizeSearchTerm } from "../api-helpers";

describe("Money & PHP Centavo Pricing", () => {
  it("formats and parses centavos without floating point drift", () => {
    expect(formatPhp(150000)).toBe("₱1,500.00");
    expect(formatPhp(-25050)).toBe("-₱250.50");
    expect(pesosToCentavos("1500.50")).toBe(150050);
    expect(pesosToCentavos("1,200")).toBe(120000);
    // 2026-12-03 18:00 UTC is already 2026-12-04 02:00 in Asia/Manila
    expect(getManilaTodayIso(new Date("2026-12-03T18:00:00Z"))).toBe("2026-12-04");
    expect(addIsoDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("computes weekday vs weekend rates and cleaning fee accurately", () => {
    // 2026-12-03 (Thu) to 2026-12-06 (Sun) = Thu (weekday), Fri (weekend), Sat (weekend)
    const quote = computeBookingQuote({
      checkInDate: "2026-12-03",
      checkOutDate: "2026-12-06",
      baseNightlyRateCentavos: 500000,
      weekendNightlyRateCentavos: 650000,
      cleaningFeeCentavos: 80000,
      discountCentavos: 30000,
    });
    expect(quote.nights).toBe(3);
    expect(quote.nightsSubtotalCentavos).toBe(500000 + 650000 + 650000);
    expect(quote.totalAmountCentavos).toBe(1800000 + 80000 - 30000);
  });

  it("applies pax-tiered rates (10 pax vs 20 pax) and excess pax fees", () => {
    const tiers = [
      { label: "Up to 10 pax", min_guests: 1, max_guests: 10, weekday_rate_centavos: 1200000, weekend_rate_centavos: 1500000 },
      { label: "11-20 pax", min_guests: 11, max_guests: 20, weekday_rate_centavos: 1800000, weekend_rate_centavos: 2200000 },
    ];
    // 2026-12-03 (Thu weekday) -> 2026-12-04
    const q10 = computeBookingQuote({
      checkInDate: "2026-12-03",
      checkOutDate: "2026-12-04",
      baseNightlyRateCentavos: 1200000,
      guestCount: 10,
      pricingTiers: tiers,
    });
    expect(q10.appliedTierLabel).toBe("Up to 10 pax");
    expect(q10.totalAmountCentavos).toBe(1200000);

    // 2026-12-04 (Fri weekend) -> 2026-12-05 for 20 pax
    const q20 = computeBookingQuote({
      checkInDate: "2026-12-04",
      checkOutDate: "2026-12-05",
      baseNightlyRateCentavos: 1200000,
      guestCount: 20,
      pricingTiers: tiers,
    });
    expect(q20.appliedTierLabel).toBe("11-20 pax");
    expect(q20.totalAmountCentavos).toBe(2200000);

    // 2026-12-06 (Sun = Fri-Sun weekend!) -> 2026-12-07 for 20 pax
    const qSun = computeBookingQuote({
      checkInDate: "2026-12-06",
      checkOutDate: "2026-12-07",
      baseNightlyRateCentavos: 1200000,
      guestCount: 20,
      pricingTiers: tiers,
    });
    expect(qSun.totalAmountCentavos).toBe(2200000);

    // 22 pax = 20-pax tier + 2 extra pax * ₱500
    const q22 = computeBookingQuote({
      checkInDate: "2026-12-03",
      checkOutDate: "2026-12-04",
      baseNightlyRateCentavos: 1200000,
      guestCount: 22,
      pricingTiers: tiers,
      extraGuestFeePerNightCentavos: 50000,
    });
    expect(q22.appliedTierLabel).toBe("11-20 pax + 2 extra pax");
    expect(q22.extraGuestFeeCentavos).toBe(100000);
    expect(q22.totalAmountCentavos).toBe(1900000);
  });

  it("applies holiday / peak-date rate overrides on matching nights", () => {
    // 2026-12-23 (Wed, normal), 2026-12-24 (Thu, peak), 2026-12-25 (Fri, peak)
    const q = computeBookingQuote({
      checkInDate: "2026-12-23",
      checkOutDate: "2026-12-26",
      baseNightlyRateCentavos: 1000000,
      weekendNightlyRateCentavos: 1300000,
      holidayNightlyRateCentavos: 2500000,
      peakDates: [
        { label: "Christmas", start_date: "2026-12-24", end_date: "2026-12-25" },
      ],
    });
    expect(q.nights).toBe(3);
    expect(q.peakNights).toBe(2);
    expect(q.nightsSubtotalCentavos).toBe(1000000 + 2500000 + 2500000);
    expect(q.totalAmountCentavos).toBe(6000000);
  });

  it("supports lock-off rooms_included and manual room-package tier override", () => {
    const tiers = [
      { label: "Up to 10 pax", min_guests: 1, max_guests: 10, rooms_included: 3, weekday_rate_centavos: 1000000, weekend_rate_centavos: 1300000 },
      { label: "All 5 Rooms", min_guests: 11, max_guests: 20, rooms_included: 5, weekday_rate_centavos: 1600000, weekend_rate_centavos: 1900000 },
    ];
    // 6 guests auto-selects 3-room package
    const autoQuote = computeBookingQuote({
      checkInDate: "2026-12-03",
      checkOutDate: "2026-12-04",
      baseNightlyRateCentavos: 1000000,
      guestCount: 6,
      pricingTiers: tiers,
    });
    expect(autoQuote.roomsIncluded).toBe(3);
    expect(autoQuote.totalAmountCentavos).toBe(1000000);

    // 6 guests manually upgrading to "All 5 Rooms"
    const upgradeQuote = computeBookingQuote({
      checkInDate: "2026-12-03",
      checkOutDate: "2026-12-04",
      baseNightlyRateCentavos: 1000000,
      guestCount: 6,
      pricingTiers: tiers,
      selectedTierLabel: "All 5 Rooms",
    });
    expect(upgradeQuote.roomsIncluded).toBe(5);
    expect(upgradeQuote.totalAmountCentavos).toBe(1600000);
  });

  it("derives payment statuses strictly from verified ledger rows", () => {
    const unpaid = derivePaymentStatus({
      totalAmountCentavos: 1000000,
      depositRequiredCentavos: 300000,
      paymentDeadline: null,
      bookingStatus: "confirmed",
      transactions: [
        { entry_type: "payment", amount_centavos: 500000, verification_status: "pending_verification" },
      ],
    });
    expect(unpaid.paymentStatus).toBe("unpaid");

    const depositPaid = derivePaymentStatus({
      totalAmountCentavos: 1000000,
      depositRequiredCentavos: 300000,
      paymentDeadline: null,
      bookingStatus: "confirmed",
      transactions: [
        { entry_type: "payment", amount_centavos: 300000, verification_status: "verified" },
      ],
    });
    expect(depositPaid.paymentStatus).toBe("deposit_paid");
    expect(depositPaid.balanceDueCentavos).toBe(700000);

    const refunded = derivePaymentStatus({
      totalAmountCentavos: 1000000,
      depositRequiredCentavos: 300000,
      paymentDeadline: null,
      bookingStatus: "cancelled",
      transactions: [
        { entry_type: "payment", amount_centavos: 300000, verification_status: "verified" },
        { entry_type: "refund", amount_centavos: 300000, verification_status: "verified" },
      ],
    });
    expect(refunded.paymentStatus).toBe("refunded");
    expect(refunded.netPaidCentavos).toBe(0);
  });
});

describe("Booking Invariants & Half-Open Dates", () => {
  it("allows same-day turnover (check-out == next check-in)", () => {
    expect(
      halfOpenRangesOverlap("2026-12-01", "2026-12-03", "2026-12-03", "2026-12-05")
    ).toBe(false);
    expect(
      halfOpenRangesOverlap("2026-12-01", "2026-12-04", "2026-12-03", "2026-12-05")
    ).toBe(true);
  });

  it("enforces pending/confirmed/checked_in locking and valid transitions", () => {
    expect(isLockingBookingStatus("pending")).toBe(true);
    expect(isLockingBookingStatus("confirmed")).toBe(true);
    expect(isLockingBookingStatus("checked_in")).toBe(true);
    expect(isLockingBookingStatus("inquiry")).toBe(false);
    expect(isLockingBookingStatus("cancelled")).toBe(false);

    expect(canTransitionBookingStatus("pending", "confirmed")).toBe(true);
    expect(canTransitionBookingStatus("confirmed", "checked_in")).toBe(true);
    expect(canTransitionBookingStatus("cancelled", "confirmed")).toBe(false);
    expect(canTransitionBookingStatus("checked_out", "checked_in")).toBe(false);
  });
});

describe("RBAC Matrix", () => {
  it("enforces role boundaries", () => {
    expect(hasPermission("owner", "staff:manage")).toBe(true);
    expect(hasPermission("booking_staff", "bookings:write")).toBe(true);
    expect(hasPermission("booking_staff", "payments:verify")).toBe(false);
    expect(hasPermission("finance_staff", "payments:verify")).toBe(true);
    expect(hasPermission("finance_staff", "bookings:write")).toBe(false);
    expect(hasPermission("cleaner", "payments:read")).toBe(false);
    expect(hasPermission("cleaner", "cleaning:write")).toBe(true);
    expect(hasPermission("finance_staff", "expenses:write")).toBe(true);
  });
});

describe("Phase 2 — CSV Export & Message Templates", () => {
  it("sanitizes spreadsheet formula injection and quotes commas", () => {
    expect(escapeCsvCell("=SUM(A1:A5)")).toBe("'=SUM(A1:A5)");
    expect(escapeCsvCell("Tagaytay, Cavite")).toBe('"Tagaytay, Cavite"');
    const csv = buildCsv(["Name", "Amount"], [["Villa A", "1500.00"]]);
    expect(csv.startsWith("\uFEFFName,Amount\r\n")).toBe(true);
  });

  it("renders message template placeholders and preserves unknown ones", () => {
    const out = renderMessageTemplate("Hi {{guest_name}}, ref {{booking_ref}} ({{unknown_var}})", {
      guest_name: "Alex",
      booking_ref: "VPOS-202612-0001",
    });
    expect(out).toBe("Hi Alex, ref VPOS-202612-0001 ({{unknown_var}})");
  });
});

describe("Phase 3 — FB Inquiry Parser", () => {
  it("extracts dates, pax, PH phone, name, and unit hint from Filipino/English FB chat", () => {
    const ref = new Date("2026-12-02T00:00:00Z");
    const parsed = parseFbInquiryText(
      "Hi ma'am available ba Main Villa Dec 15-17 for 8 pax? Name: Juan Cruz 0917-555-1234",
      [{ id: "u-main", name: "Main Villa", code: "MAIN" }],
      ref
    );
    expect(parsed.checkInDate).toBe("2026-12-15");
    expect(parsed.checkOutDate).toBe("2026-12-17");
    expect(parsed.guestCount).toBe(8);
    expect(parsed.phone).toBe("+639175551234");
    expect(parsed.guestName).toBe("Juan Cruz");
    expect(parsed.unitHint).toBe("u-main");
    expect(parsed.warnings).toHaveLength(0);
  });

  it("flags warnings when dates or contact details are missing", () => {
    const parsed = parseFbInquiryText("Magkano po overnight stay?", [], new Date("2026-12-02T00:00:00Z"));
    expect(parsed.checkInDate).toBeNull();
    expect(parsed.warnings.length).toBeGreaterThanOrEqual(2);
  });
});

describe("Security Hardening — Input Sanitization", () => {
  it("strips PostgREST filter metacharacters from search queries", () => {
    expect(sanitizeSearchTerm("Juan,id.eq.1,full_name.ilike.%")).toBe("Juanid.eq.1full_name.ilike.");
    expect(sanitizeSearchTerm("  Villa (Main) *'\"  ")).toBe("Villa Main");
    expect(sanitizeSearchTerm(null)).toBe("");
  });
});
