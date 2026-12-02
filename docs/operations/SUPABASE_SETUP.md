# Supabase Setup & Local Run Guide

## 1. Create a Supabase Project
1. Create a new project in Supabase (Region: Singapore / Southeast Asia recommended for `Asia/Manila`).
2. Copy your Project URL, `anon` public key, and `service_role` secret key.
3. Copy `.env.example` to `.env.local` in `D:\VILLA_POS`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(server-only, never commit)*

## 2. Apply Phase 1 Schema Migration
Run the SQL in `supabase/migrations/202612020001_phase1_mvp_schema.sql` using the Supabase SQL Editor or `supabase db push`.

*(Optional for dev/staging)* Run `supabase/seed.sql` to load synthetic sample properties, units, and test guests.

## 3. Create the Initial Owner Account
1. In Supabase Dashboard → **Authentication → Users**, create your owner account (email + password).
2. Copy the new user's UUID and insert their `staff_profiles` row via SQL Editor:

```sql
INSERT INTO staff_profiles (id, full_name, email, role, is_active)
VALUES (
  '<USER_UUID_FROM_SUPABASE_AUTH>',
  'Owner Name',
  'owner@yourdomain.com',
  'owner',
  true
);
```

## 4. Run the Admin App Locally
```powershell
npm install
npm run dev
```
Open `http://localhost:3000/login` and sign in with your owner credentials.
