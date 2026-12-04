import { z } from "zod";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");

const nonNegInt = z.number().int().min(0);

export const createPropertySchema = z.object({
  code: z.string().trim().min(2).max(24),
  name: z.string().trim().min(2).max(120),
  property_type: z.string().trim().min(2).max(50).default("villa"),
  address: z.string().trim().min(3).max(300),
  description: z.string().trim().max(2000).nullable().optional(),
  amenities: z.array(z.string().trim().min(1)).default([]),
  house_rules: z.string().trim().max(2000).nullable().optional(),
  timezone: z.string().trim().default("Asia/Manila"),
  default_check_in_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).default("14:00"),
  default_check_out_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).default("11:00"),
});

export const updatePropertySchema = createPropertySchema.partial().extend({
  is_active: z.boolean().optional(),
});

export const paxPricingTierSchema = z
  .object({
    label: z.string().trim().min(1).max(60),
    min_guests: z.number().int().min(1).max(200),
    max_guests: z.number().int().min(1).max(200),
    rooms_included: z.number().int().min(1).max(50).nullable().optional(),
    weekday_rate_centavos: nonNegInt,
    weekend_rate_centavos: nonNegInt.nullable().optional(),
  })
  .refine((t) => t.max_guests >= t.min_guests, {
    message: "max_guests must be >= min_guests",
    path: ["max_guests"],
  });

export const createUnitSchema = z.object({
  code: z.string().trim().min(1).max(24),
  name: z.string().trim().min(2).max(120),
  unit_type: z.string().trim().min(2).max(50).default("whole_property"),
  description: z.string().trim().max(2000).nullable().optional(),
  max_guests: z.number().int().min(1).max(200),
  bedrooms: z.number().int().min(0).max(50).default(1),
  bathrooms: z.number().min(0).max(50).default(1),
  bed_config: z.string().trim().max(200).nullable().optional(),
  amenities: z.array(z.string().trim().min(1)).default([]),
  base_nightly_rate_centavos: nonNegInt,
  weekend_nightly_rate_centavos: nonNegInt.nullable().optional(),
  holiday_nightly_rate_centavos: nonNegInt.nullable().optional(),
  cleaning_fee_centavos: nonNegInt.default(0),
  security_deposit_centavos: nonNegInt.default(0),
  extra_guest_fee_centavos: nonNegInt.default(0),
  pricing_tiers: z.array(paxPricingTierSchema).default([]),
});

export const updateUnitSchema = createUnitSchema.partial().extend({
  is_active: z.boolean().optional(),
});

export const createGuestSchema = z.object({
  full_name: z.string().trim().min(2).max(150),
  email: z.string().trim().email().nullable().optional(),
  phone: z.string().trim().min(6).max(30).nullable().optional(),
  emergency_contact_name: z.string().trim().max(150).nullable().optional(),
  emergency_contact_phone: z.string().trim().max(30).nullable().optional(),
  preferences: z.string().trim().max(1000).nullable().optional(),
  internal_notes: z.string().trim().max(2000).nullable().optional(),
});

export const updateGuestSchema = z.object({
  full_name: z.string().trim().min(2).max(150).optional(),
  email: z.string().trim().email().nullable().optional(),
  phone: z.string().trim().min(6).max(30).nullable().optional(),
  emergency_contact_name: z.string().trim().max(150).nullable().optional(),
  emergency_contact_phone: z.string().trim().max(30).nullable().optional(),
  preferences: z.string().trim().max(1000).nullable().optional(),
  internal_notes: z.string().trim().max(2000).nullable().optional(),
  is_flagged: z.boolean().optional(),
  flag_reason: z.string().trim().max(500).nullable().optional(),
});

export const createBookingSchema = z
  .object({
    rentable_unit_id: z.string().uuid(),
    guest_id: z.string().uuid().optional(),
    guest_name: z.string().trim().min(1).max(150).optional(),
    status: z.enum(["inquiry", "pending", "confirmed"]).default("confirmed"),
    source: z
      .enum([
        "direct",
        "walk_in",
        "airbnb",
        "booking_com",
        "facebook",
        "phone",
        "email",
        "other",
      ])
      .default("direct"),
    check_in_date: isoDate,
    check_out_date: isoDate,
    guest_count: z.number().int().min(1).max(100).default(1),
    total_amount_centavos: nonNegInt.optional(),
    discount_centavos: nonNegInt.default(0),
    tax_centavos: nonNegInt.default(0),
    deposit_required_centavos: nonNegInt.default(0),
    payment_deadline: z.string().datetime().nullable().optional(),
    hold_hours: z.number().int().min(1).max(168).optional(),
    selected_tier_label: z.string().trim().max(60).nullable().optional(),
    special_requests: z.string().trim().max(1000).nullable().optional(),
    internal_notes: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((d) => Boolean(d.guest_id || d.guest_name), {
    message: "Guest name is required",
    path: ["guest_name"],
  })
  .refine((d) => d.check_out_date > d.check_in_date, {
    message: "check_out_date must be after check_in_date",
    path: ["check_out_date"],
  });

export const updateBookingSchema = z
  .object({
    rentable_unit_id: z.string().uuid().optional(),
    guest_name: z.string().trim().min(1).max(150).optional(),
    check_in_date: isoDate.optional(),
    check_out_date: isoDate.optional(),
    guest_count: z.number().int().min(1).max(100).optional(),
    total_amount_centavos: nonNegInt.optional(),
    payment_status: z.enum(["unpaid", "fully_paid"]).optional(),
    discount_centavos: nonNegInt.optional(),
    tax_centavos: nonNegInt.optional(),
    deposit_required_centavos: nonNegInt.optional(),
    payment_deadline: z.string().datetime().nullable().optional(),
    extend_hold_hours: z.number().int().min(1).max(168).optional(),
    special_requests: z.string().trim().max(1000).nullable().optional(),
    internal_notes: z.string().trim().max(2000).nullable().optional(),
  })
  .refine(
    (d) =>
      !d.check_in_date || !d.check_out_date || d.check_out_date > d.check_in_date,
    {
      message: "check_out_date must be after check_in_date",
      path: ["check_out_date"],
    }
  );

export const transitionBookingSchema = z.object({
  status: z.enum([
    "inquiry",
    "pending",
    "confirmed",
    "checked_in",
    "checked_out",
    "cancelled",
    "no_show",
  ]),
  reason: z.string().trim().max(500).nullable().optional(),
});

export const createCalendarBlockSchema = z
  .object({
    rentable_unit_id: z.string().uuid(),
    start_date: isoDate,
    end_date: isoDate,
    reason: z.enum(["maintenance", "owner_use", "repair", "other"]).default("other"),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((d) => d.end_date > d.start_date, {
    message: "end_date must be after start_date",
    path: ["end_date"],
  });

export const createPaymentSchema = z
  .object({
    booking_id: z.string().uuid().nullable().optional(),
    entry_type: z.enum(["payment", "refund", "adjustment"]).default("payment"),
    amount_centavos: z.number().int().min(1),
    payment_method: z.string().trim().min(2).max(50),
    reference_number: z.string().trim().max(120).nullable().optional(),
    paid_at: z.string().datetime().optional(),
    proof_storage_path: z.string().trim().max(500).nullable().optional(),
    verification_status: z
      .enum(["pending_verification", "verified"])
      .default("verified"),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .refine((d) => d.entry_type === "adjustment" || Boolean(d.booking_id), {
    message: "booking_id is required for payments and refunds",
    path: ["booking_id"],
  });

export const verifyPaymentSchema = z.object({
  verification_status: z.enum(["verified", "rejected"]),
  notes: z.string().trim().max(1000).nullable().optional(),
});

// Phase 2 — Operations Schemas
export const expenseCategoryEnum = z.enum([
  "electricity",
  "water",
  "caretaker",
  "cleaning",
  "laundry",
  "utilities",
  "internet",
  "repairs_maintenance",
  "supplies_toiletries",
  "staff_payments",
  "rent_mortgage",
  "marketing",
  "other",
]);

export const createExpenseSchema = z.object({
  property_id: z.string().uuid().nullable().optional(),
  maintenance_request_id: z.string().uuid().nullable().optional(),
  category: expenseCategoryEnum,
  description: z.string().trim().min(1).max(300).optional(),
  amount_centavos: z.number().int().min(1),
  expense_date: isoDate,
  vendor: z.string().trim().max(150).nullable().optional(),
  receipt_storage_path: z.string().trim().max(500).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const createCleaningTaskSchema = z.object({
  rentable_unit_id: z.string().uuid(),
  booking_id: z.string().uuid().nullable().optional(),
  scheduled_date: isoDate,
  assigned_to: z.string().uuid().nullable().optional(),
  assigned_name: z.string().trim().max(120).nullable().optional(),
  status: z
    .enum(["not_scheduled", "scheduled", "in_progress", "completed", "issue_reported"])
    .default("scheduled"),
  checklist: z
    .array(z.object({ label: z.string().trim().min(1), done: z.boolean() }))
    .default([
      { label: "Change bed linens & pillowcases", done: false },
      { label: "Sanitize bathroom & restock toiletries", done: false },
      { label: "Sweep, mop floors & wipe surfaces", done: false },
      { label: "Check AC, lights & appliances", done: false },
      { label: "Empty trash bins & lock windows", done: false },
    ]),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const updateCleaningTaskSchema = z.object({
  scheduled_date: isoDate.optional(),
  assigned_to: z.string().uuid().nullable().optional(),
  assigned_name: z.string().trim().max(120).nullable().optional(),
  status: z
    .enum(["not_scheduled", "scheduled", "in_progress", "completed", "issue_reported"])
    .optional(),
  checklist: z
    .array(z.object({ label: z.string().trim().min(1), done: z.boolean() }))
    .optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const createMaintenanceSchema = z.object({
  property_id: z.string().uuid(),
  rentable_unit_id: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  assigned_to: z.string().uuid().nullable().optional(),
  assigned_contractor: z.string().trim().max(150).nullable().optional(),
  cost_centavos: nonNegInt.default(0),
});

export const updateMaintenanceSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
  assigned_to: z.string().uuid().nullable().optional(),
  assigned_contractor: z.string().trim().max(150).nullable().optional(),
  cost_centavos: nonNegInt.optional(),
  resolution_notes: z.string().trim().max(2000).nullable().optional(),
});

export const updateTemplateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  subject: z.string().trim().max(200).nullable().optional(),
  body: z.string().trim().min(5).max(4000).optional(),
  is_active: z.boolean().optional(),
});

export const updateStaffSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  role: z
    .enum([
      "owner",
      "property_manager",
      "booking_staff",
      "finance_staff",
      "cleaner",
      "maintenance_staff",
    ])
    .optional(),
  is_active: z.boolean().optional(),
});

export const peakDateRangeSchema = z
  .object({
    label: z.string().trim().min(1).max(80),
    start_date: isoDate,
    end_date: isoDate,
  })
  .refine((r) => r.end_date >= r.start_date, {
    message: "end_date must be on or after start_date",
    path: ["end_date"],
  });

export const updateSettingsSchema = z.object({
  business_name: z.string().trim().min(2).max(120).optional(),
  contact_email: z.string().trim().email().nullable().optional(),
  contact_phone: z.string().trim().max(30).nullable().optional(),
  default_hold_hours: z.number().int().min(1).max(168).optional(),
  booking_ref_prefix: z.string().trim().min(2).max(10).optional(),
  default_cancellation_policy: z.string().trim().max(2000).nullable().optional(),
  peak_dates: z.array(peakDateRangeSchema).optional(),
});
