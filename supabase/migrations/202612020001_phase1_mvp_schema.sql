-- ============================================================================
-- VILLA_POS Phase 1 (MVP) Database Schema Migration
-- Target: Supabase (PostgreSQL 15+)
-- Reference: docs/contracts/phase1-database-schema.md
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ----------------------------------------------------------------------------
-- 1. Enums
-- ----------------------------------------------------------------------------
CREATE TYPE user_role AS ENUM (
  'owner',
  'property_manager',
  'booking_staff',
  'finance_staff',
  'cleaner',
  'maintenance_staff'
);

CREATE TYPE booking_status AS ENUM (
  'inquiry',
  'pending',
  'confirmed',
  'checked_in',
  'checked_out',
  'cancelled',
  'no_show'
);

CREATE TYPE booking_source AS ENUM (
  'direct',
  'walk_in',
  'airbnb',
  'booking_com',
  'facebook',
  'phone',
  'email',
  'other'
);

CREATE TYPE payment_status AS ENUM (
  'unpaid',
  'deposit_paid',
  'partially_paid',
  'fully_paid',
  'refunded',
  'overdue'
);

CREATE TYPE payment_entry_type AS ENUM (
  'payment',
  'refund',
  'adjustment'
);

CREATE TYPE payment_verification_status AS ENUM (
  'pending_verification',
  'verified',
  'rejected'
);

CREATE TYPE calendar_block_reason AS ENUM (
  'maintenance',
  'owner_use',
  'repair',
  'other'
);

-- ----------------------------------------------------------------------------
-- 2. Utility Trigger Functions
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 3. Core Tables
-- ----------------------------------------------------------------------------

-- 3.1 staff_profiles (1:1 with auth.users)
CREATE TABLE staff_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  role user_role NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_staff_profiles_updated_at
  BEFORE UPDATE ON staff_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3.2 system_settings (singleton row)
CREATE TABLE system_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  business_name TEXT NOT NULL DEFAULT 'VILLA_POS',
  contact_email TEXT,
  contact_phone TEXT,
  currency_code CHAR(3) NOT NULL DEFAULT 'PHP',
  timezone TEXT NOT NULL DEFAULT 'Asia/Manila',
  default_hold_hours INTEGER NOT NULL DEFAULT 24 CHECK (default_hold_hours > 0),
  booking_ref_prefix TEXT NOT NULL DEFAULT 'VPOS',
  default_cancellation_policy TEXT,
  updated_by UUID REFERENCES staff_profiles(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO system_settings (id, business_name, currency_code, timezone, default_hold_hours, booking_ref_prefix)
VALUES (1, 'VILLA_POS', 'PHP', 'Asia/Manila', 24, 'VPOS')
ON CONFLICT (id) DO NOTHING;

CREATE TRIGGER trg_system_settings_updated_at
  BEFORE UPDATE ON system_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3.3 properties
CREATE TABLE properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  property_type TEXT NOT NULL DEFAULT 'villa',
  address TEXT NOT NULL,
  latitude NUMERIC(9, 6),
  longitude NUMERIC(9, 6),
  description TEXT,
  amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
  house_rules TEXT,
  timezone TEXT NOT NULL DEFAULT 'Asia/Manila',
  default_check_in_time TIME NOT NULL DEFAULT '14:00',
  default_check_out_time TIME NOT NULL DEFAULT '12:00',
  is_active BOOLEAN NOT NULL DEFAULT true,
  archived_at TIMESTAMPTZ,
  created_by UUID REFERENCES staff_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_properties_updated_at
  BEFORE UPDATE ON properties
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3.4 rentable_units
CREATE TABLE rentable_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  unit_type TEXT NOT NULL DEFAULT 'room',
  description TEXT,
  max_guests INTEGER NOT NULL CHECK (max_guests > 0),
  bedrooms INTEGER NOT NULL DEFAULT 1 CHECK (bedrooms >= 0),
  bathrooms NUMERIC(3, 1) NOT NULL DEFAULT 1 CHECK (bathrooms >= 0),
  bed_config TEXT,
  amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
  base_nightly_rate_centavos BIGINT NOT NULL CHECK (base_nightly_rate_centavos >= 0),
  weekend_nightly_rate_centavos BIGINT CHECK (weekend_nightly_rate_centavos >= 0),
  holiday_nightly_rate_centavos BIGINT CHECK (holiday_nightly_rate_centavos >= 0),
  cleaning_fee_centavos BIGINT NOT NULL DEFAULT 0 CHECK (cleaning_fee_centavos >= 0),
  security_deposit_centavos BIGINT NOT NULL DEFAULT 0 CHECK (security_deposit_centavos >= 0),
  extra_guest_fee_centavos BIGINT NOT NULL DEFAULT 0 CHECK (extra_guest_fee_centavos >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (property_id, code)
);

CREATE TRIGGER trg_rentable_units_updated_at
  BEFORE UPDATE ON rentable_units
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3.5 property_photos
CREATE TABLE property_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  rentable_unit_id UUID REFERENCES rentable_units(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  caption TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_cover BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.6 guests
CREATE TABLE guests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  preferences TEXT,
  internal_notes TEXT,
  is_flagged BOOLEAN NOT NULL DEFAULT false,
  flag_reason TEXT,
  created_by UUID REFERENCES staff_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
);

CREATE TRIGGER trg_guests_updated_at
  BEFORE UPDATE ON guests
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3.7 bookings
CREATE SEQUENCE IF NOT EXISTS booking_ref_seq START 1;

CREATE OR REPLACE FUNCTION generate_booking_ref()
RETURNS TEXT AS $$
DECLARE
  prefix TEXT;
  seq_num BIGINT;
BEGIN
  SELECT booking_ref_prefix INTO prefix FROM system_settings WHERE id = 1;
  IF prefix IS NULL OR prefix = '' THEN
    prefix := 'VPOS';
  END IF;
  seq_num := nextval('booking_ref_seq');
  RETURN prefix || '-' || to_char(now() AT TIME ZONE 'Asia/Manila', 'YYYYMM') || '-' || lpad(seq_num::text, 4, '0');
END;
$$ LANGUAGE plpgsql;

CREATE TABLE bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_ref TEXT NOT NULL UNIQUE DEFAULT generate_booking_ref(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  rentable_unit_id UUID NOT NULL REFERENCES rentable_units(id) ON DELETE RESTRICT,
  guest_id UUID NOT NULL REFERENCES guests(id) ON DELETE RESTRICT,
  status booking_status NOT NULL DEFAULT 'pending',
  source booking_source NOT NULL DEFAULT 'direct',
  check_in_date DATE NOT NULL,
  check_out_date DATE NOT NULL,
  nights INTEGER GENERATED ALWAYS AS (check_out_date - check_in_date) STORED,
  guest_count INTEGER NOT NULL CHECK (guest_count > 0),
  currency_code CHAR(3) NOT NULL DEFAULT 'PHP',
  nightly_rate_snapshot_centavos BIGINT NOT NULL CHECK (nightly_rate_snapshot_centavos >= 0),
  nights_subtotal_centavos BIGINT NOT NULL CHECK (nights_subtotal_centavos >= 0),
  cleaning_fee_centavos BIGINT NOT NULL DEFAULT 0 CHECK (cleaning_fee_centavos >= 0),
  extra_guest_fee_centavos BIGINT NOT NULL DEFAULT 0 CHECK (extra_guest_fee_centavos >= 0),
  discount_centavos BIGINT NOT NULL DEFAULT 0 CHECK (discount_centavos >= 0),
  tax_centavos BIGINT NOT NULL DEFAULT 0 CHECK (tax_centavos >= 0),
  total_amount_centavos BIGINT NOT NULL CHECK (total_amount_centavos >= 0),
  deposit_required_centavos BIGINT NOT NULL DEFAULT 0 CHECK (deposit_required_centavos >= 0),
  payment_deadline TIMESTAMPTZ,
  payment_status payment_status NOT NULL DEFAULT 'unpaid',
  hold_expires_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  cancellation_reason TEXT,
  special_requests TEXT,
  internal_notes TEXT,
  idempotency_key TEXT UNIQUE,
  created_by UUID REFERENCES staff_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (check_out_date > check_in_date)
);

CREATE TRIGGER trg_bookings_updated_at
  BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3.8 calendar_blocks
CREATE TABLE calendar_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  rentable_unit_id UUID NOT NULL REFERENCES rentable_units(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason calendar_block_reason NOT NULL DEFAULT 'other',
  notes TEXT,
  created_by UUID REFERENCES staff_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date > start_date)
);

-- 3.9 unit_availability_locks (Double-Booking Prevention Guard)
CREATE TABLE unit_availability_locks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rentable_unit_id UUID NOT NULL REFERENCES rentable_units(id) ON DELETE CASCADE,
  stay_range DATERANGE NOT NULL,
  booking_id UUID UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  calendar_block_id UUID UNIQUE REFERENCES calendar_blocks(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (booking_id IS NOT NULL AND calendar_block_id IS NULL)
    OR (booking_id IS NULL AND calendar_block_id IS NOT NULL)
  ),
  CHECK (NOT isempty(stay_range)),
  EXCLUDE USING gist (
    rentable_unit_id WITH =,
    stay_range WITH &&
  )
);

-- Ensure property_id always matches rentable_unit.property_id
CREATE OR REPLACE FUNCTION enforce_unit_property_match()
RETURNS TRIGGER AS $$
DECLARE
  unit_prop_id UUID;
BEGIN
  SELECT property_id INTO unit_prop_id
  FROM rentable_units
  WHERE id = NEW.rentable_unit_id;

  IF unit_prop_id IS NULL THEN
    RAISE EXCEPTION 'Rentable unit % does not exist', NEW.rentable_unit_id;
  END IF;

  NEW.property_id := unit_prop_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_bookings_unit_property_match
  BEFORE INSERT OR UPDATE OF rentable_unit_id, property_id ON bookings
  FOR EACH ROW EXECUTE FUNCTION enforce_unit_property_match();

CREATE TRIGGER trg_calendar_blocks_unit_property_match
  BEFORE INSERT OR UPDATE OF rentable_unit_id, property_id ON calendar_blocks
  FOR EACH ROW EXECUTE FUNCTION enforce_unit_property_match();

-- Sync locking bookings -> unit_availability_locks
CREATE OR REPLACE FUNCTION sync_booking_availability_lock()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM unit_availability_locks WHERE booking_id = OLD.id;
    RETURN OLD;
  END IF;

  IF NEW.status IN ('pending', 'confirmed', 'checked_in') THEN
    INSERT INTO unit_availability_locks (rentable_unit_id, stay_range, booking_id)
    VALUES (NEW.rentable_unit_id, daterange(NEW.check_in_date, NEW.check_out_date, '[)'), NEW.id)
    ON CONFLICT (booking_id) DO UPDATE
      SET rentable_unit_id = EXCLUDED.rentable_unit_id,
          stay_range = EXCLUDED.stay_range;
  ELSE
    DELETE FROM unit_availability_locks WHERE booking_id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_sync_booking_availability_lock
  AFTER INSERT OR UPDATE OF rentable_unit_id, check_in_date, check_out_date, status OR DELETE
  ON bookings
  FOR EACH ROW EXECUTE FUNCTION sync_booking_availability_lock();

-- Sync calendar_blocks -> unit_availability_locks
CREATE OR REPLACE FUNCTION sync_calendar_block_availability_lock()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM unit_availability_locks WHERE calendar_block_id = OLD.id;
    RETURN OLD;
  END IF;

  INSERT INTO unit_availability_locks (rentable_unit_id, stay_range, calendar_block_id)
  VALUES (NEW.rentable_unit_id, daterange(NEW.start_date, NEW.end_date, '[)'), NEW.id)
  ON CONFLICT (calendar_block_id) DO UPDATE
    SET rentable_unit_id = EXCLUDED.rentable_unit_id,
        stay_range = EXCLUDED.stay_range;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_sync_calendar_block_availability_lock
  AFTER INSERT OR UPDATE OF rentable_unit_id, start_date, end_date OR DELETE
  ON calendar_blocks
  FOR EACH ROW EXECUTE FUNCTION sync_calendar_block_availability_lock();

-- 3.10 payment_transactions (append-only financial ledger)
CREATE TABLE payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES bookings(id) ON DELETE RESTRICT,
  entry_type payment_entry_type NOT NULL,
  amount_centavos BIGINT NOT NULL CHECK (amount_centavos > 0),
  currency_code CHAR(3) NOT NULL DEFAULT 'PHP',
  payment_method TEXT NOT NULL,
  reference_number TEXT,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  proof_storage_path TEXT,
  verification_status payment_verification_status NOT NULL DEFAULT 'verified',
  verified_by UUID REFERENCES staff_profiles(id),
  verified_at TIMESTAMPTZ,
  notes TEXT,
  idempotency_key TEXT UNIQUE,
  recorded_by UUID NOT NULL REFERENCES staff_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (booking_id IS NOT NULL OR entry_type = 'adjustment')
);

-- 3.11 audit_logs (append-only)
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES staff_profiles(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  before_data JSONB,
  after_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 4. Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX idx_rentable_units_property_active ON rentable_units (property_id, is_active);
CREATE INDEX idx_bookings_unit_dates ON bookings (rentable_unit_id, check_in_date, check_out_date);
CREATE INDEX idx_bookings_status_dates ON bookings (status, check_in_date, check_out_date);
CREATE INDEX idx_bookings_guest ON bookings (guest_id);
CREATE INDEX idx_bookings_pending_expiry ON bookings (hold_expires_at) WHERE status = 'pending';
CREATE INDEX idx_payments_booking ON payment_transactions (booking_id, entry_type, verification_status);
CREATE INDEX idx_guests_email_lower ON guests (lower(email));
CREATE INDEX idx_guests_phone ON guests (phone);
CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. Row Level Security (Defense in Depth)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION current_staff_role()
RETURNS user_role AS $$
  SELECT role
  FROM staff_profiles
  WHERE id = auth.uid()
    AND is_active = true
  LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

ALTER TABLE staff_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE rentable_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE property_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE guests ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE unit_availability_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Active staff can read their own profile; owners can read/manage all profiles
CREATE POLICY staff_self_read ON staff_profiles
  FOR SELECT USING (id = auth.uid() OR current_staff_role() = 'owner');

CREATE POLICY staff_owner_write ON staff_profiles
  FOR ALL USING (current_staff_role() = 'owner')
  WITH CHECK (current_staff_role() = 'owner');

-- Settings: active staff read; owner write
CREATE POLICY settings_staff_read ON system_settings
  FOR SELECT USING (current_staff_role() IS NOT NULL);

CREATE POLICY settings_owner_write ON system_settings
  FOR ALL USING (current_staff_role() = 'owner')
  WITH CHECK (current_staff_role() = 'owner');

-- Properties, units, photos: active staff read; owner/property_manager write
CREATE POLICY properties_staff_read ON properties
  FOR SELECT USING (current_staff_role() IS NOT NULL);

CREATE POLICY properties_mgr_write ON properties
  FOR ALL USING (current_staff_role() IN ('owner', 'property_manager'))
  WITH CHECK (current_staff_role() IN ('owner', 'property_manager'));

CREATE POLICY units_staff_read ON rentable_units
  FOR SELECT USING (current_staff_role() IS NOT NULL);

CREATE POLICY units_mgr_write ON rentable_units
  FOR ALL USING (current_staff_role() IN ('owner', 'property_manager'))
  WITH CHECK (current_staff_role() IN ('owner', 'property_manager'));

CREATE POLICY photos_staff_read ON property_photos
  FOR SELECT USING (current_staff_role() IS NOT NULL);

CREATE POLICY photos_mgr_write ON property_photos
  FOR ALL USING (current_staff_role() IN ('owner', 'property_manager'))
  WITH CHECK (current_staff_role() IN ('owner', 'property_manager'));

-- Guests: owner, property_manager, booking_staff read/write; finance_staff read
CREATE POLICY guests_read ON guests
  FOR SELECT USING (current_staff_role() IN ('owner', 'property_manager', 'booking_staff', 'finance_staff'));

CREATE POLICY guests_write ON guests
  FOR ALL USING (current_staff_role() IN ('owner', 'property_manager', 'booking_staff'))
  WITH CHECK (current_staff_role() IN ('owner', 'property_manager', 'booking_staff'));

-- Bookings: owner, property_manager, booking_staff read/write; finance_staff read
CREATE POLICY bookings_read ON bookings
  FOR SELECT USING (current_staff_role() IN ('owner', 'property_manager', 'booking_staff', 'finance_staff'));

CREATE POLICY bookings_write ON bookings
  FOR ALL USING (current_staff_role() IN ('owner', 'property_manager', 'booking_staff'))
  WITH CHECK (current_staff_role() IN ('owner', 'property_manager', 'booking_staff'));

-- Calendar blocks & locks: active staff read; owner/property_manager/maintenance_staff write blocks
CREATE POLICY blocks_read ON calendar_blocks
  FOR SELECT USING (current_staff_role() IS NOT NULL);

CREATE POLICY blocks_write ON calendar_blocks
  FOR ALL USING (current_staff_role() IN ('owner', 'property_manager', 'maintenance_staff'))
  WITH CHECK (current_staff_role() IN ('owner', 'property_manager', 'maintenance_staff'));

CREATE POLICY locks_read ON unit_availability_locks
  FOR SELECT USING (current_staff_role() IS NOT NULL);

CREATE POLICY locks_write ON unit_availability_locks
  FOR ALL USING (current_staff_role() IN ('owner', 'property_manager', 'booking_staff', 'maintenance_staff'))
  WITH CHECK (current_staff_role() IN ('owner', 'property_manager', 'booking_staff', 'maintenance_staff'));

-- Payments: owner, property_manager, booking_staff, finance_staff read; owner/property_manager/finance_staff/booking_staff insert
CREATE POLICY payments_read ON payment_transactions
  FOR SELECT USING (current_staff_role() IN ('owner', 'property_manager', 'booking_staff', 'finance_staff'));

CREATE POLICY payments_insert ON payment_transactions
  FOR INSERT WITH CHECK (current_staff_role() IN ('owner', 'property_manager', 'booking_staff', 'finance_staff'));

CREATE POLICY payments_verify_update ON payment_transactions
  FOR UPDATE USING (current_staff_role() IN ('owner', 'property_manager', 'finance_staff'))
  WITH CHECK (current_staff_role() IN ('owner', 'property_manager', 'finance_staff'));

-- Audit logs: owner/property_manager/finance_staff read; active staff insert
CREATE POLICY audit_read ON audit_logs
  FOR SELECT USING (current_staff_role() IN ('owner', 'property_manager', 'finance_staff'));

CREATE POLICY audit_insert ON audit_logs
  FOR INSERT WITH CHECK (current_staff_role() IS NOT NULL);
