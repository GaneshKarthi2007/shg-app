-- =============================================================================
-- SHG Digital Register - Assign slganesh413@gmail.com as Admin
-- =============================================================================
-- Run this in the Supabase SQL Editor AFTER:
--   1. Running 001_initial_schema.sql, 002_rls_policies.sql, 003_seed.sql
--   2. Creating/signing up slganesh413@gmail.com in Authentication -> Users
--
-- Safe & idempotent: can be re-run anytime without duplicating rows.
-- =============================================================================

DO $$
DECLARE
  v_user_id uuid;
  v_group_id uuid := '11111111-1111-4111-8111-111111111111';
BEGIN
  SELECT id
    INTO v_user_id
  FROM auth.users
  WHERE lower(email) = lower('slganesh413@gmail.com')
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'User slganesh413@gmail.com not found in auth.users. Create the user in Authentication -> Users first.';
  END IF;

  -- Ensure the default group exists before linking
  IF NOT EXISTS (SELECT 1 FROM public.groups WHERE id = v_group_id) THEN
    INSERT INTO public.groups (id, name, village, district, default_saving, default_interest_pct)
    VALUES (
      v_group_id,
      'மல்லிகை மகளிர் சுயஉதவி குழு (Malligai Women SHG)',
      'அலங்காநல்லூர் (Alanganallur)',
      'மதுரை (Madurai)',
      500.00,
      12.00
    );
  END IF;

  INSERT INTO public.profiles (user_id, group_id, role, full_name)
  VALUES (v_user_id, v_group_id, 'admin', 'Ganesh (Admin)')
  ON CONFLICT (user_id)
  DO UPDATE SET
    group_id = EXCLUDED.group_id,
    role = 'admin',
    full_name = CASE
      WHEN public.profiles.full_name = '' THEN EXCLUDED.full_name
      ELSE public.profiles.full_name
    END,
    updated_at = now();

  RAISE NOTICE 'Assigned slganesh413@gmail.com (%) as admin of group %', v_user_id, v_group_id;
END;
$$;

