-- ============================================================================
-- VILLA_POS Synthetic Development Seed (NO real guest personal data)
-- Run ONLY in local/dev/staging environments.
-- ============================================================================

INSERT INTO properties (id, code, name, property_type, address, description, amenities, house_rules, default_check_in_time, default_check_out_time)
VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    'VLA-TAG',
    'Villa Solis Tagaytay',
    'villa',
    'Tagaytay-Nasugbu Hwy, Tagaytay, Cavite',
    'Private highland villa compound with main villa and garden casitas.',
    '["Private Pool", "Wi-Fi", "Parking", "BBQ Grill", "Kitchen"]'::jsonb,
    'No smoking indoors. Quiet hours after 10:00 PM.',
    '14:00',
    '12:00'
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'VLA-LU',
    'Casa Amihan La Union',
    'resort',
    'Urbiztondo, San Juan, La Union',
    'Beachfront boutique property with loft rooms and surf-view suites.',
    '["Beach Access", "Wi-Fi", "Air Conditioning", "Outdoor Shower"]'::jsonb,
    'Rinse sand before entering rooms. Pets allowed with prior notice.',
    '15:00',
    '11:00'
  )
ON CONFLICT (code) DO NOTHING;

INSERT INTO rentable_units (
  id, property_id, code, name, unit_type, max_guests, bedrooms, bathrooms, bed_config,
  base_nightly_rate_centavos, weekend_nightly_rate_centavos, cleaning_fee_centavos, security_deposit_centavos
)
VALUES
  (
    '22222222-2222-4222-8222-222222222201',
    '11111111-1111-4111-8111-111111111101',
    'MAIN',
    'Main Villa (Whole House)',
    'whole_property',
    12, 4, 3.5, '3 Queen, 2 Bunk Beds',
    1500000, 1850000, 200000, 500000
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    '11111111-1111-4111-8111-111111111101',
    'CAS-1',
    'Garden Casita 1',
    'room',
    4, 1, 1.0, '1 Queen, 1 Sofa Bed',
    550000, 680000, 80000, 200000
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    '11111111-1111-4111-8111-111111111102',
    'LOFT-A',
    'Surf Loft A',
    'suite',
    4, 1, 1.0, '2 Double Beds',
    650000, 780000, 75000, 200000
  ),
  (
    '22222222-2222-4222-8222-222222222204',
    '11111111-1111-4111-8111-111111111102',
    'LOFT-B',
    'Surf Loft B',
    'suite',
    2, 1, 1.0, '1 Queen Bed',
    480000, 580000, 60000, 150000
  )
ON CONFLICT (property_id, code) DO NOTHING;

INSERT INTO guests (id, full_name, email, phone, preferences, internal_notes)
VALUES
  (
    '33333333-3333-4333-8333-333333333301',
    'Alex Sample Guest',
    'alex.sample@example.test',
    '+639170000001',
    'Prefers early check-in when available',
    'Synthetic fixture guest'
  ),
  (
    '33333333-3333-4333-8333-333333333302',
    'Jamie Demo Traveler',
    'jamie.demo@example.test',
    '+639170000002',
    'Requests extra towels',
    'Synthetic fixture guest'
  )
ON CONFLICT (id) DO NOTHING;
