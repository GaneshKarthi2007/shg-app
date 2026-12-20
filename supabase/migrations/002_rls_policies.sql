-- =============================================================================
-- SHG Digital Register - Phase 2: Row Level Security (RLS) Policies
-- =============================================================================
-- Rules:
--   1. RLS enabled on EVERY table.
--   2. Users can access ONLY rows belonging to their profile's group_id.
--   3. Only role 'admin' (leader/treasurer) can INSERT, UPDATE, or DELETE.
--   4. role 'member' can only READ (SELECT).
-- =============================================================================

-- Security-definer helper functions prevent recursive RLS checks on profiles
CREATE OR REPLACE FUNCTION public.current_user_group_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT group_id
  FROM public.profiles
  WHERE user_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.profiles
  WHERE user_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.can_access_group(target_group_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.user_id = auth.uid()
      AND p.group_id = target_group_id
  );
$$;

CREATE OR REPLACE FUNCTION public.can_admin_group(target_group_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.user_id = auth.uid()
      AND p.group_id = target_group_id
      AND p.role = 'admin'
  );
$$;

-- Controlled onboarding RPC so a newly signed-up user can create a group
-- and become its first admin without exposing unrestricted INSERT on profiles.
CREATE OR REPLACE FUNCTION public.create_group_with_admin(
  p_name text,
  p_village text DEFAULT '',
  p_district text DEFAULT '',
  p_default_saving numeric DEFAULT 500,
  p_default_interest_pct numeric DEFAULT 12,
  p_full_name text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_group_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id = v_user_id) THEN
    RAISE EXCEPTION 'User already belongs to a group';
  END IF;

  INSERT INTO public.groups (name, village, district, default_saving, default_interest_pct)
  VALUES (trim(p_name), trim(p_village), trim(p_district), p_default_saving, p_default_interest_pct)
  RETURNING id INTO v_group_id;

  INSERT INTO public.profiles (user_id, group_id, role, full_name)
  VALUES (v_user_id, v_group_id, 'admin', trim(p_full_name));

  RETURN v_group_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_group_with_admin(text, text, text, numeric, numeric, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_group_with_admin(text, text, text, numeric, numeric, text) TO authenticated;

-- Enable RLS on every table
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_repayments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 1. groups
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS groups_select_own ON public.groups;
CREATE POLICY groups_select_own
  ON public.groups
  FOR SELECT
  TO authenticated
  USING (public.can_access_group(id));

DROP POLICY IF EXISTS groups_update_admin ON public.groups;
CREATE POLICY groups_update_admin
  ON public.groups
  FOR UPDATE
  TO authenticated
  USING (public.can_admin_group(id))
  WITH CHECK (public.can_admin_group(id));

-- -----------------------------------------------------------------------------
-- 2. profiles (users can read their group's profiles; only admin writes)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select_same_group ON public.profiles;
CREATE POLICY profiles_select_same_group
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.can_access_group(group_id));

DROP POLICY IF EXISTS profiles_insert_admin ON public.profiles;
CREATE POLICY profiles_insert_admin
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_admin_group(group_id));

DROP POLICY IF EXISTS profiles_update_admin ON public.profiles;
CREATE POLICY profiles_update_admin
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (public.can_admin_group(group_id))
  WITH CHECK (public.can_admin_group(group_id));

DROP POLICY IF EXISTS profiles_delete_admin ON public.profiles;
CREATE POLICY profiles_delete_admin
  ON public.profiles
  FOR DELETE
  TO authenticated
  USING (public.can_admin_group(group_id));

-- -----------------------------------------------------------------------------
-- 3. members
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS members_select_group ON public.members;
CREATE POLICY members_select_group
  ON public.members
  FOR SELECT
  TO authenticated
  USING (public.can_access_group(group_id));

DROP POLICY IF EXISTS members_insert_admin ON public.members;
CREATE POLICY members_insert_admin
  ON public.members
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_admin_group(group_id));

DROP POLICY IF EXISTS members_update_admin ON public.members;
CREATE POLICY members_update_admin
  ON public.members
  FOR UPDATE
  TO authenticated
  USING (public.can_admin_group(group_id))
  WITH CHECK (public.can_admin_group(group_id));

DROP POLICY IF EXISTS members_delete_admin ON public.members;
CREATE POLICY members_delete_admin
  ON public.members
  FOR DELETE
  TO authenticated
  USING (public.can_admin_group(group_id));

-- -----------------------------------------------------------------------------
-- 4. meetings
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS meetings_select_group ON public.meetings;
CREATE POLICY meetings_select_group
  ON public.meetings
  FOR SELECT
  TO authenticated
  USING (public.can_access_group(group_id));

DROP POLICY IF EXISTS meetings_insert_admin ON public.meetings;
CREATE POLICY meetings_insert_admin
  ON public.meetings
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_admin_group(group_id));

DROP POLICY IF EXISTS meetings_update_admin ON public.meetings;
CREATE POLICY meetings_update_admin
  ON public.meetings
  FOR UPDATE
  TO authenticated
  USING (public.can_admin_group(group_id))
  WITH CHECK (public.can_admin_group(group_id));

DROP POLICY IF EXISTS meetings_delete_admin ON public.meetings;
CREATE POLICY meetings_delete_admin
  ON public.meetings
  FOR DELETE
  TO authenticated
  USING (public.can_admin_group(group_id));

-- -----------------------------------------------------------------------------
-- 5. savings (also ensure member_id and meeting_id belong to the same group)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS savings_select_group ON public.savings;
CREATE POLICY savings_select_group
  ON public.savings
  FOR SELECT
  TO authenticated
  USING (public.can_access_group(group_id));

DROP POLICY IF EXISTS savings_insert_admin ON public.savings;
CREATE POLICY savings_insert_admin
  ON public.savings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.can_admin_group(group_id)
    AND EXISTS (
      SELECT 1 FROM public.members m
      WHERE m.id = member_id AND m.group_id = savings.group_id
    )
    AND EXISTS (
      SELECT 1 FROM public.meetings mt
      WHERE mt.id = meeting_id AND mt.group_id = savings.group_id
    )
  );

DROP POLICY IF EXISTS savings_update_admin ON public.savings;
CREATE POLICY savings_update_admin
  ON public.savings
  FOR UPDATE
  TO authenticated
  USING (public.can_admin_group(group_id))
  WITH CHECK (
    public.can_admin_group(group_id)
    AND EXISTS (
      SELECT 1 FROM public.members m
      WHERE m.id = member_id AND m.group_id = savings.group_id
    )
    AND EXISTS (
      SELECT 1 FROM public.meetings mt
      WHERE mt.id = meeting_id AND mt.group_id = savings.group_id
    )
  );

DROP POLICY IF EXISTS savings_delete_admin ON public.savings;
CREATE POLICY savings_delete_admin
  ON public.savings
  FOR DELETE
  TO authenticated
  USING (public.can_admin_group(group_id));

-- -----------------------------------------------------------------------------
-- 6. loans (ensure member_id belongs to the same group)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS loans_select_group ON public.loans;
CREATE POLICY loans_select_group
  ON public.loans
  FOR SELECT
  TO authenticated
  USING (public.can_access_group(group_id));

DROP POLICY IF EXISTS loans_insert_admin ON public.loans;
CREATE POLICY loans_insert_admin
  ON public.loans
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.can_admin_group(group_id)
    AND EXISTS (
      SELECT 1 FROM public.members m
      WHERE m.id = member_id AND m.group_id = loans.group_id
    )
  );

DROP POLICY IF EXISTS loans_update_admin ON public.loans;
CREATE POLICY loans_update_admin
  ON public.loans
  FOR UPDATE
  TO authenticated
  USING (public.can_admin_group(group_id))
  WITH CHECK (
    public.can_admin_group(group_id)
    AND EXISTS (
      SELECT 1 FROM public.members m
      WHERE m.id = member_id AND m.group_id = loans.group_id
    )
  );

DROP POLICY IF EXISTS loans_delete_admin ON public.loans;
CREATE POLICY loans_delete_admin
  ON public.loans
  FOR DELETE
  TO authenticated
  USING (public.can_admin_group(group_id));

-- -----------------------------------------------------------------------------
-- 7. loan_repayments (scoped through parent loan's group_id)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS repayments_select_group ON public.loan_repayments;
CREATE POLICY repayments_select_group
  ON public.loan_repayments
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.loans l
      WHERE l.id = loan_repayments.loan_id
        AND public.can_access_group(l.group_id)
    )
  );

DROP POLICY IF EXISTS repayments_insert_admin ON public.loan_repayments;
CREATE POLICY repayments_insert_admin
  ON public.loan_repayments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.loans l
      WHERE l.id = loan_repayments.loan_id
        AND public.can_admin_group(l.group_id)
    )
  );

DROP POLICY IF EXISTS repayments_update_admin ON public.loan_repayments;
CREATE POLICY repayments_update_admin
  ON public.loan_repayments
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.loans l
      WHERE l.id = loan_repayments.loan_id
        AND public.can_admin_group(l.group_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.loans l
      WHERE l.id = loan_repayments.loan_id
        AND public.can_admin_group(l.group_id)
    )
  );

DROP POLICY IF EXISTS repayments_delete_admin ON public.loan_repayments;
CREATE POLICY repayments_delete_admin
  ON public.loan_repayments
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.loans l
      WHERE l.id = loan_repayments.loan_id
        AND public.can_admin_group(l.group_id)
    )
  );

-- -----------------------------------------------------------------------------
-- 8. attendance (scoped through meeting's group_id; member must match group)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS attendance_select_group ON public.attendance;
CREATE POLICY attendance_select_group
  ON public.attendance
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.meetings mt
      WHERE mt.id = attendance.meeting_id
        AND public.can_access_group(mt.group_id)
    )
  );

DROP POLICY IF EXISTS attendance_insert_admin ON public.attendance;
CREATE POLICY attendance_insert_admin
  ON public.attendance
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.meetings mt
      JOIN public.members m ON m.id = attendance.member_id AND m.group_id = mt.group_id
      WHERE mt.id = attendance.meeting_id
        AND public.can_admin_group(mt.group_id)
    )
  );

DROP POLICY IF EXISTS attendance_update_admin ON public.attendance;
CREATE POLICY attendance_update_admin
  ON public.attendance
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.meetings mt
      WHERE mt.id = attendance.meeting_id
        AND public.can_admin_group(mt.group_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.meetings mt
      JOIN public.members m ON m.id = attendance.member_id AND m.group_id = mt.group_id
      WHERE mt.id = attendance.meeting_id
        AND public.can_admin_group(mt.group_id)
    )
  );

DROP POLICY IF EXISTS attendance_delete_admin ON public.attendance;
CREATE POLICY attendance_delete_admin
  ON public.attendance
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.meetings mt
      WHERE mt.id = attendance.meeting_id
        AND public.can_admin_group(mt.group_id)
    )
  );

