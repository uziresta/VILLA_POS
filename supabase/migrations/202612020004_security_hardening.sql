-- ============================================================================
-- VILLA_POS Security Hardening Migration (H-1, H-2, H-3, H-7)
-- Reference: docs/operations/DEPLOYMENT_AND_SECURITY_AUDIT.md
-- ============================================================================

-- H-1: Pin search_path on SECURITY DEFINER function current_staff_role()
CREATE OR REPLACE FUNCTION current_staff_role()
RETURNS user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT role
  FROM public.staff_profiles
  WHERE id = auth.uid()
    AND is_active = true
  LIMIT 1;
$$;

-- H-2: Enforce append-only immutability on payment_transactions ledger columns
CREATE OR REPLACE FUNCTION enforce_payment_ledger_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.booking_id IS DISTINCT FROM OLD.booking_id
     OR NEW.entry_type IS DISTINCT FROM OLD.entry_type
     OR NEW.amount_centavos IS DISTINCT FROM OLD.amount_centavos
     OR NEW.currency_code IS DISTINCT FROM OLD.currency_code
     OR NEW.payment_method IS DISTINCT FROM OLD.payment_method
     OR NEW.paid_at IS DISTINCT FROM OLD.paid_at
     OR NEW.recorded_by IS DISTINCT FROM OLD.recorded_by THEN
    RAISE EXCEPTION 'Immutable payment ledger columns cannot be modified; record a separate adjustment or refund entry instead.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_payment_ledger_immutability ON payment_transactions;
CREATE TRIGGER trg_payment_ledger_immutability
  BEFORE UPDATE ON payment_transactions
  FOR EACH ROW EXECUTE FUNCTION enforce_payment_ledger_immutability();

-- H-3: Split FOR ALL policies on cleaning_tasks & maintenance_requests
DROP POLICY IF EXISTS cleaning_write ON cleaning_tasks;
CREATE POLICY cleaning_mgr_insert_delete ON cleaning_tasks
  FOR INSERT WITH CHECK (current_staff_role() IN ('owner', 'property_manager'));
CREATE POLICY cleaning_mgr_delete ON cleaning_tasks
  FOR DELETE USING (current_staff_role() IN ('owner', 'property_manager'));
CREATE POLICY cleaning_update ON cleaning_tasks
  FOR UPDATE
  USING (
    current_staff_role() IN ('owner', 'property_manager')
    OR (current_staff_role() = 'cleaner' AND assigned_to = auth.uid())
  )
  WITH CHECK (
    current_staff_role() IN ('owner', 'property_manager')
    OR (current_staff_role() = 'cleaner' AND assigned_to = auth.uid())
  );

DROP POLICY IF EXISTS maintenance_write ON maintenance_requests;
CREATE POLICY maintenance_mgr_insert ON maintenance_requests
  FOR INSERT WITH CHECK (current_staff_role() IN ('owner', 'property_manager'));
CREATE POLICY maintenance_mgr_delete ON maintenance_requests
  FOR DELETE USING (current_staff_role() IN ('owner', 'property_manager'));
CREATE POLICY maintenance_update ON maintenance_requests
  FOR UPDATE
  USING (
    current_staff_role() IN ('owner', 'property_manager')
    OR (current_staff_role() = 'maintenance_staff' AND assigned_to = auth.uid())
  )
  WITH CHECK (
    current_staff_role() IN ('owner', 'property_manager')
    OR (current_staff_role() = 'maintenance_staff' AND assigned_to = auth.uid())
  );

-- H-7: Nullable-safe unit/property consistency check on maintenance_requests
CREATE OR REPLACE FUNCTION enforce_maintenance_unit_property_match()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  unit_prop_id UUID;
BEGIN
  IF NEW.rentable_unit_id IS NOT NULL THEN
    SELECT property_id INTO unit_prop_id
    FROM public.rentable_units
    WHERE id = NEW.rentable_unit_id;

    IF unit_prop_id IS NULL THEN
      RAISE EXCEPTION 'Rentable unit % does not exist', NEW.rentable_unit_id;
    END IF;
    NEW.property_id := unit_prop_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_maintenance_unit_property_match ON maintenance_requests;
CREATE TRIGGER trg_maintenance_unit_property_match
  BEFORE INSERT OR UPDATE OF rentable_unit_id, property_id ON maintenance_requests
  FOR EACH ROW EXECUTE FUNCTION enforce_maintenance_unit_property_match();
