import fs from "fs";
import path from "path";
import crypto from "crypto";
import { computeBookingQuote, derivePaymentStatus } from "./money";
import { canTransitionBookingStatus, halfOpenRangesOverlap, isLockingBookingStatus } from "./booking-rules";
import type {
  Booking,
  BookingSource,
  BookingStatus,
  CalendarBlock,
  CalendarBlockReason,
  CleaningTask,
  Expense,
  Guest,
  MaintenanceRequest,
  MessageTemplate,
  PaymentEntryType,
  PaymentTransaction,
  PaymentVerificationStatus,
  Property,
  RentableUnit,
  StaffProfile,
  SystemSettings,
} from "./types";

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true" && process.env.NODE_ENV !== "production";
}

export interface DemoDb {
  staff: StaffProfile;
  staffList: StaffProfile[];
  settings: SystemSettings;
  properties: Property[];
  units: RentableUnit[];
  guests: Guest[];
  bookings: Booking[];
  blocks: CalendarBlock[];
  payments: PaymentTransaction[];
  expenses: Expense[];
  cleaningTasks: CleaningTask[];
  maintenanceRequests: MaintenanceRequest[];
  messageTemplates: MessageTemplate[];
  auditLogs: Array<{
    id: string;
    actor_id: string | null;
    action: string;
    entity_type: string;
    entity_id: string;
    created_at: string;
  }>;
  bookingSeq: number;
}

const DEMO_FILE = path.join(process.cwd(), ".demo-data.json");

function isoOffset(daysOffset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function createInitialDemoDb(): DemoDb {
  const now = new Date().toISOString();
  const ownerId = "00000000-0000-4000-8000-000000000001";
  const prop1Id = "11111111-1111-4111-8111-111111111101";
  const prop2Id = "11111111-1111-4111-8111-111111111102";
  const unit1Id = "22222222-2222-4222-8222-222222222201";
  const unit2Id = "22222222-2222-4222-8222-222222222202";
  const unit3Id = "22222222-2222-4222-8222-222222222203";
  const unit4Id = "22222222-2222-4222-8222-222222222204";
  const guest1Id = "33333333-3333-4333-8333-333333333301";
  const guest2Id = "33333333-3333-4333-8333-333333333302";
  const booking1Id = "44444444-4444-4444-8444-444444444401";
  const booking2Id = "44444444-4444-4444-8444-444444444402";

  const p2 = createDefaultPhase2Data(now, ownerId, prop1Id, prop2Id, unit1Id, unit2Id);
  const ownerProfile: StaffProfile = {
    id: ownerId,
    full_name: "Demo Owner",
    email: "demo-owner@villa-pos.local",
    phone: "+639170000000",
    role: "owner",
    is_active: true,
    last_login_at: now,
    created_at: now,
    updated_at: now,
  };

  return {
    staff: ownerProfile,
    staffList: [ownerProfile],
    settings: p2.settings,
    expenses: p2.expenses,
    cleaningTasks: p2.cleaningTasks,
    maintenanceRequests: p2.maintenanceRequests,
    messageTemplates: p2.messageTemplates,
    properties: [
      {
        id: prop1Id,
        code: "GOLD",
        name: "Gold Villa",
        property_type: "villa",
        address: "Gold Villa Private Resort",
        latitude: null,
        longitude: null,
        description: "Private 6-room villa for overnight 22-hour stays (2:00 PM check-in / 11:00 AM check-out).",
        amenities: ["Private Pool", "Wi-Fi", "Karaoke", "Parking", "Kitchen"],
        house_rules: "Check-in 2:00 PM • Check-out 11:00 AM. Quiet hours after 10:00 PM.",
        timezone: "Asia/Manila",
        default_check_in_time: "14:00",
        default_check_out_time: "11:00",
        is_active: true,
        archived_at: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: prop2Id,
        code: "GREEN",
        name: "Green Villa",
        property_type: "villa",
        address: "Green Villa Private Resort",
        latitude: null,
        longitude: null,
        description: "Private 5-room villa for overnight 22-hour stays (2:00 PM check-in / 11:00 AM check-out).",
        amenities: ["Private Pool", "Wi-Fi", "Parking", "Kitchen"],
        house_rules: "Check-in 2:00 PM • Check-out 11:00 AM. Quiet hours after 10:00 PM.",
        timezone: "Asia/Manila",
        default_check_in_time: "14:00",
        default_check_out_time: "11:00",
        is_active: true,
        archived_at: null,
        created_at: now,
        updated_at: now,
      },
    ],
    units: [
      {
        id: unit1Id,
        property_id: prop1Id,
        code: "GOLD",
        name: "Gold Villa (6 Rooms)",
        unit_type: "whole_property",
        description: "Whole private villa with 6 bedrooms (editable rooms & pax tiers).",
        max_guests: 25,
        bedrooms: 6,
        bathrooms: 5,
        bed_config: "6 Bedrooms",
        amenities: ["Private Pool", "Wi-Fi", "Karaoke", "Kitchen", "Parking"],
        base_nightly_rate_centavos: 1200000,
        weekend_nightly_rate_centavos: 1500000,
        holiday_nightly_rate_centavos: null,
        cleaning_fee_centavos: 0,
        security_deposit_centavos: 300000,
        extra_guest_fee_centavos: 50000,
        pricing_tiers: [
          { label: "Up to 10 pax", min_guests: 1, max_guests: 10, rooms_included: 3, weekday_rate_centavos: 1200000, weekend_rate_centavos: 1500000 },
          { label: "11–15 pax", min_guests: 11, max_guests: 15, rooms_included: 4, weekday_rate_centavos: 1500000, weekend_rate_centavos: 1800000 },
          { label: "16–20 pax", min_guests: 16, max_guests: 20, rooms_included: 6, weekday_rate_centavos: 1800000, weekend_rate_centavos: 2200000 },
        ],
        is_active: true,
        archived_at: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: unit3Id,
        property_id: prop2Id,
        code: "GREEN",
        name: "Green Villa (5 Rooms)",
        unit_type: "whole_property",
        description: "Whole private villa with 5 bedrooms (editable rooms & pax tiers).",
        max_guests: 20,
        bedrooms: 5,
        bathrooms: 4,
        bed_config: "5 Bedrooms",
        amenities: ["Private Pool", "Wi-Fi", "Kitchen", "Parking"],
        base_nightly_rate_centavos: 1000000,
        weekend_nightly_rate_centavos: 1300000,
        holiday_nightly_rate_centavos: null,
        cleaning_fee_centavos: 0,
        security_deposit_centavos: 300000,
        extra_guest_fee_centavos: 50000,
        pricing_tiers: [
          { label: "Up to 10 pax", min_guests: 1, max_guests: 10, rooms_included: 3, weekday_rate_centavos: 1000000, weekend_rate_centavos: 1300000 },
          { label: "11–15 pax", min_guests: 11, max_guests: 15, rooms_included: 4, weekday_rate_centavos: 1300000, weekend_rate_centavos: 1600000 },
          { label: "16–20 pax", min_guests: 16, max_guests: 20, rooms_included: 5, weekday_rate_centavos: 1600000, weekend_rate_centavos: 1900000 },
        ],
        is_active: true,
        archived_at: null,
        created_at: now,
        updated_at: now,
      },
    ],
    guests: [
      {
        id: guest1Id,
        full_name: "Alex Sample Guest",
        email: "alex.sample@example.test",
        phone: "+639170000001",
        emergency_contact_name: null,
        emergency_contact_phone: null,
        preferences: "Prefers early check-in when available",
        internal_notes: "Synthetic fixture guest",
        is_flagged: false,
        flag_reason: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: guest2Id,
        full_name: "Jamie Demo Traveler",
        email: "jamie.demo@example.test",
        phone: "+639170000002",
        emergency_contact_name: null,
        emergency_contact_phone: null,
        preferences: "Requests extra towels",
        internal_notes: "Synthetic fixture guest",
        is_flagged: false,
        flag_reason: null,
        created_at: now,
        updated_at: now,
      },
    ],
    bookings: [
      {
        id: booking1Id,
        booking_ref: "VPOS-202612-0001",
        property_id: prop1Id,
        rentable_unit_id: unit1Id,
        guest_id: guest1Id,
        status: "confirmed",
        source: "direct",
        check_in_date: isoOffset(0),
        check_out_date: isoOffset(2),
        nights: 2,
        guest_count: 8,
        currency_code: "PHP",
        nightly_rate_snapshot_centavos: 1500000,
        nights_subtotal_centavos: 3000000,
        cleaning_fee_centavos: 200000,
        extra_guest_fee_centavos: 0,
        discount_centavos: 0,
        tax_centavos: 0,
        total_amount_centavos: 3200000,
        deposit_required_centavos: 1000000,
        payment_deadline: null,
        payment_status: "deposit_paid",
        hold_expires_at: null,
        cancelled_at: null,
        cancellation_reason: null,
        special_requests: "Pool heated if possible",
        internal_notes: "Sample confirmed check-in today",
        created_at: now,
        updated_at: now,
      },
      {
        id: booking2Id,
        booking_ref: "VPOS-202612-0002",
        property_id: prop2Id,
        rentable_unit_id: unit3Id,
        guest_id: guest2Id,
        status: "pending",
        source: "airbnb",
        check_in_date: isoOffset(3),
        check_out_date: isoOffset(5),
        nights: 2,
        guest_count: 3,
        currency_code: "PHP",
        nightly_rate_snapshot_centavos: 650000,
        nights_subtotal_centavos: 1300000,
        cleaning_fee_centavos: 75000,
        extra_guest_fee_centavos: 0,
        discount_centavos: 0,
        tax_centavos: 0,
        total_amount_centavos: 1375000,
        deposit_required_centavos: 500000,
        payment_deadline: null,
        payment_status: "unpaid",
        hold_expires_at: new Date(Date.now() + 24 * 3600_000).toISOString(),
        cancelled_at: null,
        cancellation_reason: null,
        special_requests: null,
        internal_notes: "Awaiting GCash deposit proof",
        created_at: now,
        updated_at: now,
      },
    ],
    blocks: [
      {
        id: "55555555-5555-4555-8555-555555555501",
        property_id: prop1Id,
        rentable_unit_id: unit2Id,
        start_date: isoOffset(5),
        end_date: isoOffset(7),
        reason: "maintenance",
        notes: "Aircon servicing",
        created_at: now,
      },
    ],
    payments: [
      {
        id: "66666666-6666-4666-8666-666666666601",
        booking_id: booking1Id,
        entry_type: "payment",
        amount_centavos: 1000000,
        currency_code: "PHP",
        payment_method: "gcash",
        reference_number: "GC-DEMO-001",
        paid_at: now,
        proof_storage_path: null,
        verification_status: "verified",
        verified_by: ownerId,
        verified_at: now,
        notes: "Initial reservation deposit",
        recorded_by: ownerId,
        created_at: now,
      },
    ],
    auditLogs: [
      {
        id: "77777777-7777-4777-8777-777777777701",
        actor_id: ownerId,
        action: "demo.initialized",
        entity_type: "system",
        entity_id: ownerId,
        created_at: now,
      },
    ],
    bookingSeq: 3,
  };
}

function createDefaultPhase2Data(now: string, ownerId: string, prop1Id: string, prop2Id: string, unit1Id: string, unit2Id: string) {
  const settings: SystemSettings = {
    id: 1,
    business_name: "Gold & Green Villas",
    contact_email: "owner@villa-pos.local",
    contact_phone: "+639170000000",
    currency_code: "PHP",
    timezone: "Asia/Manila",
    default_hold_hours: 24,
    booking_ref_prefix: "VPOS",
    default_cancellation_policy: "Free cancellation up to 7 days before check-in. Deposit non-refundable within 7 days.",
    peak_dates: [],
    updated_at: now,
  };

  const expenses: Expense[] = [
    {
      id: "88888888-8888-4888-8888-888888888801",
      property_id: prop1Id,
      maintenance_request_id: null,
      category: "utilities",
      description: "Monthly electric & water bill",
      amount_centavos: 185000,
      currency_code: "PHP",
      expense_date: isoOffset(-2),
      vendor: "Meralco / Water District",
      receipt_storage_path: null,
      notes: "Sample utility expense",
      recorded_by: ownerId,
      created_at: now,
      updated_at: now,
    },
    {
      id: "88888888-8888-4888-8888-888888888802",
      property_id: prop2Id,
      maintenance_request_id: null,
      category: "laundry",
      description: "Linens & bath towels laundry service",
      amount_centavos: 65000,
      currency_code: "PHP",
      expense_date: isoOffset(-1),
      vendor: "Urbiztondo Laundry Hub",
      receipt_storage_path: null,
      notes: null,
      recorded_by: ownerId,
      created_at: now,
      updated_at: now,
    },
  ];

  const cleaningTasks: CleaningTask[] = [
    {
      id: "99999999-9999-4999-8999-999999999901",
      property_id: prop1Id,
      rentable_unit_id: unit1Id,
      booking_id: "44444444-4444-4444-8444-444444444401",
      scheduled_date: isoOffset(2),
      assigned_to: null,
      assigned_name: "Maria (Housekeeping)",
      status: "scheduled",
      checklist: [
        { label: "Change bed linens & pillowcases", done: false },
        { label: "Sanitize bathroom & restock toiletries", done: false },
        { label: "Sweep, mop floors & wipe surfaces", done: false },
        { label: "Check pool deck & outdoor furniture", done: false },
      ],
      completed_at: null,
      notes: "Post-checkout turnover for Main Villa",
      created_at: now,
      updated_at: now,
    },
  ];

  const maintenanceRequests: MaintenanceRequest[] = [
    {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01",
      property_id: prop1Id,
      rentable_unit_id: unit2Id,
      title: "Split-type AC filter cleaning & freon check",
      description: "Cooling felt weak during last stay.",
      priority: "high",
      status: "in_progress",
      assigned_to: null,
      assigned_contractor: "CoolBreeze Tagaytay Tech",
      cost_centavos: 120000,
      currency_code: "PHP",
      resolution_notes: null,
      resolved_at: null,
      created_at: now,
      updated_at: now,
    },
  ];

  const messageTemplates: MessageTemplate[] = [
    { id: "tpl-1", slug: "inquiry_response", name: "Inquiry Response", category: "inquiry", subject: "Availability & Rates for {{property_name}}", body: "Hi {{guest_name}}, thank you for inquiring about {{property_name}} ({{unit_name}}) for {{check_in_date}} to {{check_out_date}}. Total estimated rate is {{total_amount}}. Let us know if you would like us to place a 24-hour hold!", is_active: true, updated_at: now },
    { id: "tpl-2", slug: "booking_confirmation", name: "Booking Confirmation", category: "booking", subject: "Booking Confirmed: {{booking_ref}}", body: "Hi {{guest_name}}, your booking {{booking_ref}} at {{property_name}} — {{unit_name}} is confirmed! Check-in: {{check_in_date}}, Check-out: {{check_out_date}}. Total: {{total_amount}}.", is_active: true, updated_at: now },
    { id: "tpl-3", slug: "payment_instructions", name: "Payment Instructions", category: "payment", subject: "Payment Details for Booking {{booking_ref}}", body: "Hi {{guest_name}}, to confirm booking {{booking_ref}}, please settle the deposit/balance of {{balance_due}} and send your payment reference so we can verify it.", is_active: true, updated_at: now },
    { id: "tpl-4", slug: "payment_reminder", name: "Payment Reminder", category: "payment", subject: "Friendly Payment Reminder: {{booking_ref}}", body: "Hi {{guest_name}}, this is a reminder that booking {{booking_ref}} ({{check_in_date}}–{{check_out_date}}) has a remaining balance of {{balance_due}}. Please let us know once settled.", is_active: true, updated_at: now },
    { id: "tpl-5", slug: "pre_arrival", name: "Pre-Arrival Instructions", category: "arrival", subject: "Getting Ready for Your Stay at {{property_name}}", body: "Hi {{guest_name}}, we look forward to welcoming you on {{check_in_date}} at {{property_name}} ({{unit_name}}). Please share your estimated arrival time so our team can prepare.", is_active: true, updated_at: now },
    { id: "tpl-6", slug: "check_in_instructions", name: "Check-in Instructions", category: "arrival", subject: "Check-in Details for {{booking_ref}}", body: "Hi {{guest_name}}, welcome to {{property_name}}! Your unit {{unit_name}} will be ready for check-in on {{check_in_date}}. Please present booking ref {{booking_ref}} upon arrival.", is_active: true, updated_at: now },
    { id: "tpl-7", slug: "checkout_reminder", name: "Checkout Reminder", category: "departure", subject: "Checkout Reminder for {{unit_name}}", body: "Hi {{guest_name}}, friendly reminder that checkout for {{unit_name}} is on {{check_out_date}}. Please double-check personal belongings and leave keys as instructed.", is_active: true, updated_at: now },
    { id: "tpl-8", slug: "thank_you", name: "Thank-You Message", category: "post_stay", subject: "Thank You for Staying at {{property_name}}!", body: "Hi {{guest_name}}, thank you for staying with us at {{property_name}}! We hope you had a wonderful stay and look forward to hosting you again.", is_active: true, updated_at: now },
    { id: "tpl-9", slug: "review_request", name: "Review Request", category: "post_stay", subject: "How Was Your Stay at {{property_name}}?", body: "Hi {{guest_name}}, thank you again for choosing {{property_name}} ({{booking_ref}}). We would love to hear your feedback or a quick review of your stay!", is_active: true, updated_at: now },
  ];

  return { settings, expenses, cleaningTasks, maintenanceRequests, messageTemplates };
}

export function readDemoDb(): DemoDb {
  if (!fs.existsSync(DEMO_FILE)) {
    const initial = createInitialDemoDb();
    fs.writeFileSync(DEMO_FILE, JSON.stringify(initial, null, 2), "utf-8");
    return initial;
  }
  const raw = JSON.parse(fs.readFileSync(DEMO_FILE, "utf-8")) as Partial<DemoDb>;
  const now = new Date().toISOString();
  const ownerId = raw.staff?.id ?? "00000000-0000-4000-8000-000000000001";
  const prop1Id = raw.properties?.[0]?.id ?? "11111111-1111-4111-8111-111111111101";
  const prop2Id = raw.properties?.[1]?.id ?? "11111111-1111-4111-8111-111111111102";
  const unit1Id = raw.units?.[0]?.id ?? "22222222-2222-4222-8222-222222222201";
  const unit2Id = raw.units?.[1]?.id ?? "22222222-2222-4222-8222-222222222202";
  const p2 = createDefaultPhase2Data(now, ownerId, prop1Id, prop2Id, unit1Id, unit2Id);

  let migrated = false;
  if (!raw.staffList && raw.staff) { raw.staffList = [raw.staff]; migrated = true; }
  if (!raw.settings) { raw.settings = p2.settings; migrated = true; }
  if (!raw.expenses) { raw.expenses = p2.expenses; migrated = true; }
  if (!raw.cleaningTasks) { raw.cleaningTasks = p2.cleaningTasks; migrated = true; }
  if (!raw.maintenanceRequests) { raw.maintenanceRequests = p2.maintenanceRequests; migrated = true; }
  if (!raw.messageTemplates) { raw.messageTemplates = p2.messageTemplates; migrated = true; }

  const db = raw as DemoDb;
  if (migrated) writeDemoDb(db);
  return db;
}

export function writeDemoDb(db: DemoDb) {
  fs.writeFileSync(DEMO_FILE, JSON.stringify(db, null, 2), "utf-8");
}

export function enrichBooking(db: DemoDb, b: Booking): Booking {
  const prop = db.properties.find((p) => p.id === b.property_id);
  const unit = db.units.find((u) => u.id === b.rentable_unit_id);
  const guest = db.guests.find((g) => g.id === b.guest_id);
  return {
    ...b,
    property: prop ? { id: prop.id, code: prop.code, name: prop.name } : undefined,
    rentable_unit: unit ? { id: unit.id, code: unit.code, name: unit.name } : undefined,
    guest: guest
      ? { id: guest.id, full_name: guest.full_name, email: guest.email, phone: guest.phone }
      : undefined,
  };
}

export function checkDemoConflicts(
  db: DemoDb,
  unitId: string,
  startDate: string,
  endDate: string,
  excludeBookingId?: string
) {
  const bookingConflicts = db.bookings
    .filter(
      (b) =>
        b.rentable_unit_id === unitId &&
        b.id !== excludeBookingId &&
        isLockingBookingStatus(b.status) &&
        halfOpenRangesOverlap(b.check_in_date, b.check_out_date, startDate, endDate)
    )
    .map((b) => ({
      type: "booking",
      id: b.id,
      booking_ref: b.booking_ref,
      status: b.status,
      check_in_date: b.check_in_date,
      check_out_date: b.check_out_date,
    }));

  const blockConflicts = db.blocks
    .filter(
      (blk) =>
        blk.rentable_unit_id === unitId &&
        halfOpenRangesOverlap(blk.start_date, blk.end_date, startDate, endDate)
    )
    .map((blk) => ({
      type: "calendar_block",
      id: blk.id,
      reason: blk.reason,
      start_date: blk.start_date,
      end_date: blk.end_date,
    }));

  return [...bookingConflicts, ...blockConflicts];
}

export function demoCreateBooking(
  db: DemoDb,
  input: {
    rentable_unit_id: string;
    guest_id?: string;
    guest_name?: string;
    status: BookingStatus;
    source: BookingSource;
    check_in_date: string;
    check_out_date: string;
    guest_count: number;
    total_amount_centavos?: number;
    discount_centavos: number;
    tax_centavos: number;
    deposit_required_centavos: number;
    payment_deadline?: string | null;
    hold_hours?: number;
    selected_tier_label?: string | null;
    special_requests?: string | null;
    internal_notes?: string | null;
  }
): { booking?: Booking; error?: { status: number; code: string; message: string } } {
  const unit = db.units.find((u) => u.id === input.rentable_unit_id && u.is_active);
  if (!unit) return { error: { status: 404, code: "NOT_FOUND", message: "Active rentable unit not found." } };
  if (input.guest_count > unit.max_guests) {
    return {
      error: {
        status: 400,
        code: "VALIDATION_ERROR",
        message: `Guest count (${input.guest_count}) exceeds unit capacity (${unit.max_guests}).`,
      },
    };
  }

  let guestId = input.guest_id;
  if (!guestId && input.guest_name) {
    const trimmed = input.guest_name.trim();
    const nowGuest = new Date().toISOString();
    const newGuest: Guest = {
      id: crypto.randomUUID(),
      full_name: trimmed,
      email: null,
      phone: null,
      emergency_contact_name: null,
      emergency_contact_phone: null,
      preferences: null,
      internal_notes: null,
      is_flagged: false,
      flag_reason: null,
      created_at: nowGuest,
      updated_at: nowGuest,
    };
    db.guests.unshift(newGuest);
    guestId = newGuest.id;
  }
  if (!guestId) {
    return { error: { status: 400, code: "VALIDATION_ERROR", message: "Guest name is required." } };
  }

  if (isLockingBookingStatus(input.status)) {
    const conflicts = checkDemoConflicts(
      db,
      unit.id,
      input.check_in_date,
      input.check_out_date
    );
    if (conflicts.length > 0) {
      return {
        error: {
          status: 409,
          code: "BOOKING_DATE_CONFLICT",
          message: "The selected villa is already booked or blocked for those dates.",
        },
      };
    }
  }

  const computed = computeBookingQuote({
    checkInDate: input.check_in_date,
    checkOutDate: input.check_out_date,
    baseNightlyRateCentavos: unit.base_nightly_rate_centavos,
    weekendNightlyRateCentavos: unit.weekend_nightly_rate_centavos,
    holidayNightlyRateCentavos: unit.holiday_nightly_rate_centavos,
    peakDates: db.settings.peak_dates ?? [],
    cleaningFeeCentavos: unit.cleaning_fee_centavos,
    extraGuestFeePerNightCentavos: unit.extra_guest_fee_centavos,
    guestCount: input.guest_count,
    pricingTiers: unit.pricing_tiers,
    selectedTierLabel: input.selected_tier_label,
    discountCentavos: input.discount_centavos,
    taxCentavos: input.tax_centavos,
  });

  const hasCustomPrice = input.total_amount_centavos !== undefined;
  const totalCentavos = hasCustomPrice
    ? input.total_amount_centavos!
    : computed.totalAmountCentavos;
  const nightsSubtotalCentavos = hasCustomPrice
    ? totalCentavos
    : computed.nightsSubtotalCentavos;
  const nightlySnapshotCentavos = hasCustomPrice
    ? Math.round(totalCentavos / Math.max(1, computed.nights))
    : computed.nightlyRateSnapshotCentavos;

  const now = new Date().toISOString();
  const seq = db.bookingSeq++;
  const ym = now.slice(0, 7).replace("-", "");
  const booking: Booking = {
    id: crypto.randomUUID(),
    booking_ref: `VPOS-${ym}-${String(seq).padStart(4, "0")}`,
    property_id: unit.property_id,
    rentable_unit_id: unit.id,
    guest_id: guestId,
    status: input.status,
    source: input.source,
    check_in_date: input.check_in_date,
    check_out_date: input.check_out_date,
    nights: computed.nights,
    guest_count: input.guest_count,
    currency_code: "PHP",
    nightly_rate_snapshot_centavos: nightlySnapshotCentavos,
    nights_subtotal_centavos: nightsSubtotalCentavos,
    cleaning_fee_centavos: hasCustomPrice ? 0 : computed.cleaningFeeCentavos,
    extra_guest_fee_centavos: hasCustomPrice ? 0 : computed.extraGuestFeeCentavos,
    discount_centavos: hasCustomPrice ? 0 : computed.discountCentavos,
    tax_centavos: hasCustomPrice ? 0 : computed.taxCentavos,
    total_amount_centavos: totalCentavos,
    deposit_required_centavos: input.deposit_required_centavos,
    payment_deadline: input.payment_deadline ?? null,
    payment_status: "unpaid",
    hold_expires_at:
      input.status === "pending"
        ? new Date(Date.now() + (input.hold_hours ?? 24) * 3600_000).toISOString()
        : null,
    cancelled_at: null,
    cancellation_reason: null,
    special_requests: input.special_requests ?? null,
    internal_notes: input.internal_notes ?? null,
    created_at: now,
    updated_at: now,
  };

  db.bookings.unshift(booking);
  db.auditLogs.unshift({
    id: crypto.randomUUID(),
    actor_id: db.staff.id,
    action: "booking.created",
    entity_type: "booking",
    entity_id: booking.id,
    created_at: now,
  });
  writeDemoDb(db);
  return { booking: enrichBooking(db, booking) };
}

export function demoTransitionBooking(
  db: DemoDb,
  bookingId: string,
  toStatus: BookingStatus,
  reason?: string | null
) {
  const b = db.bookings.find((x) => x.id === bookingId);
  if (!b) return { error: { status: 404, code: "NOT_FOUND", message: "Booking not found." } };
  if (!canTransitionBookingStatus(b.status, toStatus)) {
    return {
      error: {
        status: 422,
        code: "INVALID_STATE_TRANSITION",
        message: `Cannot transition booking from '${b.status}' to '${toStatus}'.`,
      },
    };
  }
  if (isLockingBookingStatus(toStatus)) {
    const conflicts = checkDemoConflicts(
      db,
      b.rentable_unit_id,
      b.check_in_date,
      b.check_out_date,
      b.id
    );
    if (conflicts.length > 0) {
      return {
        error: {
          status: 409,
          code: "BOOKING_DATE_CONFLICT",
          message: "The selected unit is not available for the requested dates.",
        },
      };
    }
  }
  const now = new Date().toISOString();
  b.status = toStatus;
  b.updated_at = now;
  if (toStatus === "confirmed") b.hold_expires_at = null;
  if (toStatus === "cancelled") {
    b.cancelled_at = now;
    b.cancellation_reason = reason ?? null;
  }
  writeDemoDb(db);
  return { booking: enrichBooking(db, b) };
}

export function demoCreateBlock(
  db: DemoDb,
  input: {
    rentable_unit_id: string;
    start_date: string;
    end_date: string;
    reason: CalendarBlockReason;
    notes?: string | null;
  }
) {
  const unit = db.units.find((u) => u.id === input.rentable_unit_id);
  if (!unit) return { error: { status: 404, code: "NOT_FOUND", message: "Rentable unit not found." } };
  const conflicts = checkDemoConflicts(db, unit.id, input.start_date, input.end_date);
  if (conflicts.length > 0) {
    return {
      error: {
        status: 409,
        code: "BOOKING_DATE_CONFLICT",
        message: "Cannot block dates: overlaps an existing booking or block.",
      },
    };
  }
  const block: CalendarBlock = {
    id: crypto.randomUUID(),
    property_id: unit.property_id,
    rentable_unit_id: unit.id,
    start_date: input.start_date,
    end_date: input.end_date,
    reason: input.reason,
    notes: input.notes ?? null,
    created_at: new Date().toISOString(),
  };
  db.blocks.push(block);
  writeDemoDb(db);
  return { block };
}

export function demoRecordPayment(
  db: DemoDb,
  input: {
    booking_id?: string | null;
    entry_type: PaymentEntryType;
    amount_centavos: number;
    payment_method: string;
    reference_number?: string | null;
    verification_status: PaymentVerificationStatus;
    notes?: string | null;
  }
) {
  const now = new Date().toISOString();
  const tx: PaymentTransaction = {
    id: crypto.randomUUID(),
    booking_id: input.booking_id ?? null,
    entry_type: input.entry_type,
    amount_centavos: input.amount_centavos,
    currency_code: "PHP",
    payment_method: input.payment_method,
    reference_number: input.reference_number ?? null,
    paid_at: now,
    proof_storage_path: null,
    verification_status: input.verification_status,
    verified_by: input.verification_status === "verified" ? db.staff.id : null,
    verified_at: input.verification_status === "verified" ? now : null,
    notes: input.notes ?? null,
    recorded_by: db.staff.id,
    created_at: now,
  };
  db.payments.unshift(tx);

  if (tx.booking_id) {
    const b = db.bookings.find((x) => x.id === tx.booking_id);
    if (b) {
      const derived = derivePaymentStatus({
        totalAmountCentavos: b.total_amount_centavos,
        depositRequiredCentavos: b.deposit_required_centavos,
        paymentDeadline: b.payment_deadline,
        bookingStatus: b.status,
        transactions: db.payments.filter((p) => p.booking_id === b.id),
      });
      b.payment_status = derived.paymentStatus;
    }
  }
  writeDemoDb(db);
  return tx;
}
