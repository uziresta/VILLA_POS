-- ============================================================================
-- VILLA_POS Phase 6 — Two-Villa Simplification (Name-Only Guests & Shared Expenses)
-- Target: Supabase (PostgreSQL 15+)
-- Safe & additive: preserves all existing tables, rows, and historical records.
-- ============================================================================

-- 1. Allow minimal bookings with guest name only (email and phone optional)
DO $$
DECLARE
  c_name TEXT;
BEGIN
  SELECT conname INTO c_name
  FROM pg_constraint
  WHERE conrelid = 'public.guests'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%email IS NOT NULL OR phone IS NOT NULL%'
  LIMIT 1;

  IF c_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.guests DROP CONSTRAINT %I', c_name);
  END IF;
END $$;

-- 2. Allow Shared Business expenses (property_id IS NULL)
ALTER TABLE public.expenses
  ALTER COLUMN property_id DROP NOT NULL;

-- 3. Add simplified expense categories (preserving all legacy categories)
ALTER TYPE public.expense_category ADD VALUE IF NOT EXISTS 'electricity';
ALTER TYPE public.expense_category ADD VALUE IF NOT EXISTS 'water';
ALTER TYPE public.expense_category ADD VALUE IF NOT EXISTS 'caretaker';
