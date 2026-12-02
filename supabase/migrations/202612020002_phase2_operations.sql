-- ============================================================================
-- VILLA_POS Phase 2 (Operations) Additive Schema Migration
-- Target: Supabase (PostgreSQL 15+)
-- Reference: docs/decisions/ADR-002-phase2-operations.md
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Phase 2 Enums
-- ----------------------------------------------------------------------------
CREATE TYPE expense_category AS ENUM (
  'cleaning',
  'laundry',
  'utilities',
  'internet',
  'repairs_maintenance',
  'supplies_toiletries',
  'staff_payments',
  'rent_mortgage',
  'marketing',
  'other'
);

CREATE TYPE cleaning_task_status AS ENUM (
  'not_scheduled',
  'scheduled',
  'in_progress',
  'completed',
  'issue_reported'
);

CREATE TYPE maintenance_priority AS ENUM (
  'low',
  'medium',
  'high',
  'urgent'
);

CREATE TYPE maintenance_status AS ENUM (
  'open',
  'in_progress',
  'resolved',
  'closed'
);

-- ----------------------------------------------------------------------------
-- 2. Tables
-- ----------------------------------------------------------------------------

-- 2.1 cleaning_tasks
CREATE TABLE cleaning_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  rentable_unit_id UUID NOT NULL REFERENCES rentable_units(id) ON DELETE RESTRICT,
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  scheduled_date DATE NOT NULL,
  assigned_to UUID REFERENCES staff_profiles(id) ON DELETE SET NULL,
  assigned_name TEXT,
  status cleaning_task_status NOT NULL DEFAULT 'scheduled',
  checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
  completed_at TIMESTAMPTZ,
  proof_storage_paths JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  created_by UUID REFERENCES staff_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_cleaning_tasks_updated_at
  BEFORE UPDATE ON cleaning_tasks
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_cleaning_tasks_unit_property_match
  BEFORE INSERT OR UPDATE OF rentable_unit_id, property_id ON cleaning_tasks
  FOR EACH ROW EXECUTE FUNCTION enforce_unit_property_match();

-- 2.2 maintenance_requests
CREATE TABLE maintenance_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  rentable_unit_id UUID REFERENCES rentable_units(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  priority maintenance_priority NOT NULL DEFAULT 'medium',
  status maintenance_status NOT NULL DEFAULT 'open',
  assigned_to UUID REFERENCES staff_profiles(id) ON DELETE SET NULL,
  assigned_contractor TEXT,
  cost_centavos BIGINT NOT NULL DEFAULT 0 CHECK (cost_centavos >= 0),
  currency_code CHAR(3) NOT NULL DEFAULT 'PHP',
  photo_storage_paths JSONB NOT NULL DEFAULT '[]'::jsonb,
  resolution_notes TEXT,
  resolved_at TIMESTAMPTZ,
  created_by UUID REFERENCES staff_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_maintenance_requests_updated_at
  BEFORE UPDATE ON maintenance_requests
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2.3 expenses
CREATE TABLE expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  maintenance_request_id UUID UNIQUE REFERENCES maintenance_requests(id) ON DELETE SET NULL,
  category expense_category NOT NULL,
  description TEXT NOT NULL,
  amount_centavos BIGINT NOT NULL CHECK (amount_centavos > 0),
  currency_code CHAR(3) NOT NULL DEFAULT 'PHP',
  expense_date DATE NOT NULL,
  vendor TEXT,
  receipt_storage_path TEXT,
  notes TEXT,
  recorded_by UUID NOT NULL REFERENCES staff_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_expenses_updated_at
  BEFORE UPDATE ON expenses
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2.4 message_templates
CREATE TABLE message_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  subject TEXT,
  body TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_by UUID REFERENCES staff_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_message_templates_updated_at
  BEFORE UPDATE ON message_templates
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Default 9 templates per ADMIN_FEATURE_PLAN.md
INSERT INTO message_templates (slug, name, category, subject, body)
VALUES
  ('inquiry_response', 'Inquiry Response', 'inquiry', 'Availability & Rates for {{property_name}}', 'Hi {{guest_name}}, thank you for inquiring about {{property_name}} ({{unit_name}}) for {{check_in_date}} to {{check_out_date}}. Total estimated rate is {{total_amount}}. Let us know if you would like us to place a 24-hour hold!'),
  ('booking_confirmation', 'Booking Confirmation', 'booking', 'Booking Confirmed: {{booking_ref}}', 'Hi {{guest_name}}, your booking {{booking_ref}} at {{property_name}} — {{unit_name}} is confirmed! Check-in: {{check_in_date}}, Check-out: {{check_out_date}}. Total: {{total_amount}}.'),
  ('payment_instructions', 'Payment Instructions', 'payment', 'Payment Details for Booking {{booking_ref}}', 'Hi {{guest_name}}, to confirm booking {{booking_ref}}, please settle the deposit/balance of {{balance_due}} and send your payment reference so we can verify it.'),
  ('payment_reminder', 'Payment Reminder', 'payment', 'Friendly Payment Reminder: {{booking_ref}}', 'Hi {{guest_name}}, this is a reminder that booking {{booking_ref}} ({{check_in_date}}–{{check_out_date}}) has a remaining balance of {{balance_due}}. Please let us know once settled.'),
  ('pre_arrival', 'Pre-Arrival Instructions', 'arrival', 'Getting Ready for Your Stay at {{property_name}}', 'Hi {{guest_name}}, we look forward to welcoming you on {{check_in_date}} at {{property_name}} ({{unit_name}}). Please share your estimated arrival time so our team can prepare.'),
  ('check_in_instructions', 'Check-in Instructions', 'arrival', 'Check-in Details for {{booking_ref}}', 'Hi {{guest_name}}, welcome to {{property_name}}! Your unit {{unit_name}} will be ready for check-in on {{check_in_date}}. Please present booking ref {{booking_ref}} upon arrival.'),
  ('checkout_reminder', 'Checkout Reminder', 'departure', 'Checkout Reminder for {{unit_name}}', 'Hi {{guest_name}}, friendly reminder that checkout for {{unit_name}} is on {{check_out_date}}. Please double-check personal belongings and leave keys as instructed.'),
  ('thank_you', 'Thank-You Message', 'post_stay', 'Thank You for Staying at {{property_name}}!', 'Hi {{guest_name}}, thank you for staying with us at {{property_name}}! We hope you had a wonderful stay and look forward to hosting you again.'),
  ('review_request', 'Review Request', 'post_stay', 'How Was Your Stay at {{property_name}}?', 'Hi {{guest_name}}, thank you again for choosing {{property_name}} ({{booking_ref}}). We would love to hear your feedback or a quick review of your stay!')
ON CONFLICT (slug) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX idx_expenses_property_date ON expenses (property_id, expense_date DESC);
CREATE INDEX idx_expenses_category ON expenses (category);
CREATE INDEX idx_cleaning_scheduled ON cleaning_tasks (scheduled_date, status);
CREATE INDEX idx_cleaning_assigned ON cleaning_tasks (assigned_to, status);
CREATE INDEX idx_maintenance_status_priority ON maintenance_requests (status, priority);
CREATE INDEX idx_maintenance_assigned ON maintenance_requests (assigned_to, status);

-- ----------------------------------------------------------------------------
-- 4. Row Level Security
-- ----------------------------------------------------------------------------
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleaning_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE maintenance_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_templates ENABLE ROW LEVEL SECURITY;

-- Expenses: owner, property_manager, finance_staff
CREATE POLICY expenses_read ON expenses
  FOR SELECT USING (current_staff_role() IN ('owner', 'property_manager', 'finance_staff'));

CREATE POLICY expenses_write ON expenses
  FOR ALL USING (current_staff_role() IN ('owner', 'property_manager', 'finance_staff'))
  WITH CHECK (current_staff_role() IN ('owner', 'property_manager', 'finance_staff'));

-- Cleaning tasks: owner/property_manager all; cleaner assigned only
CREATE POLICY cleaning_read ON cleaning_tasks
  FOR SELECT USING (
    current_staff_role() IN ('owner', 'property_manager', 'booking_staff')
    OR (current_staff_role() = 'cleaner' AND assigned_to = auth.uid())
  );

CREATE POLICY cleaning_write ON cleaning_tasks
  FOR ALL USING (
    current_staff_role() IN ('owner', 'property_manager')
    OR (current_staff_role() = 'cleaner' AND assigned_to = auth.uid())
  )
  WITH CHECK (
    current_staff_role() IN ('owner', 'property_manager')
    OR (current_staff_role() = 'cleaner' AND assigned_to = auth.uid())
  );

-- Maintenance requests: owner/property_manager all; maintenance_staff assigned only
CREATE POLICY maintenance_read ON maintenance_requests
  FOR SELECT USING (
    current_staff_role() IN ('owner', 'property_manager', 'finance_staff')
    OR (current_staff_role() = 'maintenance_staff' AND assigned_to = auth.uid())
  );

CREATE POLICY maintenance_write ON maintenance_requests
  FOR ALL USING (
    current_staff_role() IN ('owner', 'property_manager')
    OR (current_staff_role() = 'maintenance_staff' AND assigned_to = auth.uid())
  )
  WITH CHECK (
    current_staff_role() IN ('owner', 'property_manager')
    OR (current_staff_role() = 'maintenance_staff' AND assigned_to = auth.uid())
  );

-- Message templates: active staff read; owner/property_manager write
CREATE POLICY templates_read ON message_templates
  FOR SELECT USING (current_staff_role() IS NOT NULL);

CREATE POLICY templates_write ON message_templates
  FOR ALL USING (current_staff_role() IN ('owner', 'property_manager'))
  WITH CHECK (current_staff_role() IN ('owner', 'property_manager'));
