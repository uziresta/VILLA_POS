-- ============================================================================
-- VILLA_POS Phase 3.1 — Pax-Tiered Pricing on Rentable Units
-- Target: Supabase (PostgreSQL 15+)
-- ============================================================================

ALTER TABLE rentable_units
  ADD COLUMN IF NOT EXISTS pricing_tiers JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN rentable_units.pricing_tiers IS
  'Array of { label, min_guests, max_guests, weekday_rate_centavos, weekend_rate_centavos }';
