-- ============================================================================
-- VILLA_POS Phase 5 — Peak / Holiday Date Ranges on System Settings
-- Target: Supabase (PostgreSQL 15+)
-- ============================================================================

ALTER TABLE system_settings
  ADD COLUMN IF NOT EXISTS peak_dates JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN system_settings.peak_dates IS
  'Array of { label, start_date, end_date } inclusive YYYY-MM-DD ranges where holiday_nightly_rate_centavos applies';
