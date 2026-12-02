export type UserRole =
  | "owner"
  | "property_manager"
  | "booking_staff"
  | "finance_staff"
  | "cleaner"
  | "maintenance_staff";

export type BookingStatus =
  | "inquiry"
  | "pending"
  | "confirmed"
  | "checked_in"
  | "checked_out"
  | "cancelled"
  | "no_show";

export type BookingSource =
  | "direct"
  | "walk_in"
  | "airbnb"
  | "booking_com"
  | "facebook"
  | "phone"
  | "email"
  | "other";

export type PaymentStatus =
  | "unpaid"
  | "deposit_paid"
  | "partially_paid"
  | "fully_paid"
  | "refunded"
  | "overdue";

export type PaymentEntryType = "payment" | "refund" | "adjustment";

export type PaymentVerificationStatus =
  | "pending_verification"
  | "verified"
  | "rejected";

export type CalendarBlockReason =
  | "maintenance"
  | "owner_use"
  | "repair"
  | "other";

export interface StaffProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Property {
  id: string;
  code: string;
  name: string;
  property_type: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  description: string | null;
  amenities: string[];
  house_rules: string | null;
  timezone: string;
  default_check_in_time: string;
  default_check_out_time: string;
  is_active: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  rentable_units?: RentableUnit[];
}

export interface RentableUnit {
  id: string;
  property_id: string;
  code: string;
  name: string;
  unit_type: string;
  description: string | null;
  max_guests: number;
  bedrooms: number;
  bathrooms: number;
  bed_config: string | null;
  amenities: string[];
  base_nightly_rate_centavos: number;
  weekend_nightly_rate_centavos: number | null;
  holiday_nightly_rate_centavos: number | null;
  cleaning_fee_centavos: number;
  security_deposit_centavos: number;
  extra_guest_fee_centavos: number;
  is_active: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Guest {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  preferences: string | null;
  internal_notes: string | null;
  is_flagged: boolean;
  flag_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface Booking {
  id: string;
  booking_ref: string;
  property_id: string;
  rentable_unit_id: string;
  guest_id: string;
  status: BookingStatus;
  source: BookingSource;
  check_in_date: string;
  check_out_date: string;
  nights: number;
  guest_count: number;
  currency_code: string;
  nightly_rate_snapshot_centavos: number;
  nights_subtotal_centavos: number;
  cleaning_fee_centavos: number;
  extra_guest_fee_centavos: number;
  discount_centavos: number;
  tax_centavos: number;
  total_amount_centavos: number;
  deposit_required_centavos: number;
  payment_deadline: string | null;
  payment_status: PaymentStatus;
  hold_expires_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  special_requests: string | null;
  internal_notes: string | null;
  created_at: string;
  updated_at: string;
  property?: Pick<Property, "id" | "code" | "name">;
  rentable_unit?: Pick<RentableUnit, "id" | "code" | "name">;
  guest?: Pick<Guest, "id" | "full_name" | "email" | "phone">;
}

export interface CalendarBlock {
  id: string;
  property_id: string;
  rentable_unit_id: string;
  start_date: string;
  end_date: string;
  reason: CalendarBlockReason;
  notes: string | null;
  created_at: string;
}

export interface PaymentTransaction {
  id: string;
  booking_id: string | null;
  entry_type: PaymentEntryType;
  amount_centavos: number;
  currency_code: string;
  payment_method: string;
  reference_number: string | null;
  paid_at: string;
  proof_storage_path: string | null;
  verification_status: PaymentVerificationStatus;
  verified_by: string | null;
  verified_at: string | null;
  notes: string | null;
  recorded_by: string;
  created_at: string;
}
