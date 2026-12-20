-- =============================================================================
-- SHG Digital Register - Phase 4: Transactional Backend Logic (RPCs)
-- =============================================================================
-- Run AFTER 001_initial_schema.sql and 002_rls_policies.sql.
-- Provides atomic, RLS-checked server-side functions for:
--   1. upsert_meeting_savings(...)      -> idempotent savings save per meeting
--   2. record_loan_repayment(...)       -> reducing-balance split & auto-close
--   3. get_group_dashboard_summary(...) -> fast server-side dashboard metrics
-- =============================================================================

-- 1. Atomic idempotent savings upsert for a meeting date
--    If a meeting already exists for (group_id, meeting_date), reuses it.
--    Otherwise creates the meeting. Existing (meeting_id, member_id) rows
--    are UPDATED in place, never duplicated. Unchecked rows are removed.
CREATE OR REPLACE FUNCTION public.upsert_meeting_savings(
  p_meeting_date date,
  p_venue text DEFAULT '',
  p_entries jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id uuid;
  v_role text;
  v_meeting_id uuid;
  v_entry jsonb;
  v_member_id uuid;
  v_paid boolean;
  v_amount numeric(10, 2);
  v_saved_count integer := 0;
  v_removed_count integer := 0;
  v_total numeric(12, 2) := 0;
BEGIN
  SELECT p.group_id, p.role
    INTO v_group_id, v_role
  FROM public.profiles p
  WHERE p.user_id = auth.uid()
  LIMIT 1;

  IF v_group_id IS NULL THEN
    RAISE EXCEPTION 'User profile not found';
  END IF;

  IF v_role <> 'admin' THEN
    RAISE EXCEPTION 'Only group admin can save savings entries';
  END IF;

  IF p_meeting_date IS NULL THEN
    RAISE EXCEPTION 'Meeting date is required';
  END IF;

  -- Reuse existing meeting on that date for this group, or create one
  SELECT m.id
    INTO v_meeting_id
  FROM public.meetings m
  WHERE m.group_id = v_group_id
    AND m.meeting_date = p_meeting_date
  ORDER BY m.created_at ASC
  LIMIT 1;

  IF v_meeting_id IS NULL THEN
    INSERT INTO public.meetings (group_id, meeting_date, venue, minutes)
    VALUES (v_group_id, p_meeting_date, COALESCE(trim(p_venue), ''), '')
    RETURNING id INTO v_meeting_id;
  END IF;

  FOR v_entry IN SELECT * FROM jsonb_array_elements(COALESCE(p_entries, '[]'::jsonb))
  LOOP
    v_member_id := (v_entry->>'member_id')::uuid;
    v_paid := COALESCE((v_entry->>'paid')::boolean, false);
    v_amount := COALESCE((v_entry->>'amount')::numeric, 0);

    -- Enforce cross-group isolation on every member_id
    IF NOT EXISTS (
      SELECT 1 FROM public.members mem
      WHERE mem.id = v_member_id
        AND mem.group_id = v_group_id
    ) THEN
      RAISE EXCEPTION 'Member % does not belong to this group', v_member_id;
    END IF;

    IF v_paid AND v_amount > 0 THEN
      INSERT INTO public.savings (group_id, member_id, meeting_id, amount, paid_on)
      VALUES (v_group_id, v_member_id, v_meeting_id, v_amount, p_meeting_date)
      ON CONFLICT (meeting_id, member_id)
      DO UPDATE SET
        amount = EXCLUDED.amount,
        paid_on = EXCLUDED.paid_on,
        updated_at = now();

      v_saved_count := v_saved_count + 1;
    ELSE
      DELETE FROM public.savings s
      WHERE s.group_id = v_group_id
        AND s.meeting_id = v_meeting_id
        AND s.member_id = v_member_id;

      IF FOUND THEN
        v_removed_count := v_removed_count + 1;
      END IF;
    END IF;
  END LOOP;

  SELECT COALESCE(SUM(s.amount), 0)
    INTO v_total
  FROM public.savings s
  WHERE s.group_id = v_group_id
    AND s.meeting_id = v_meeting_id;

  RETURN jsonb_build_object(
    'meeting_id', v_meeting_id,
    'meeting_date', p_meeting_date,
    'saved_count', v_saved_count,
    'removed_count', v_removed_count,
    'meeting_total', v_total
  );
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_meeting_savings(date, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_meeting_savings(date, text, jsonb) TO authenticated;

-- 2. Atomic loan repayment with server-side reducing-balance interest split
--    Calculates monthly interest on current outstanding principal, allocates
--    payment to interest first then principal, inserts repayment, and relies
--    on trg_sync_loan_status_on_repayment to auto-close at balance = 0.
CREATE OR REPLACE FUNCTION public.record_loan_repayment(
  p_loan_id uuid,
  p_amount numeric,
  p_paid_on date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id uuid;
  v_role text;
  v_loan public.loans%ROWTYPE;
  v_repaid_principal numeric(12, 2);
  v_outstanding numeric(12, 2);
  v_interest_due numeric(12, 2);
  v_interest_part numeric(12, 2);
  v_principal_part numeric(12, 2);
  v_new_balance numeric(12, 2);
  v_repayment_id uuid;
  v_next_status text;
BEGIN
  SELECT p.group_id, p.role
    INTO v_group_id, v_role
  FROM public.profiles p
  WHERE p.user_id = auth.uid()
  LIMIT 1;

  IF v_group_id IS NULL OR v_role <> 'admin' THEN
    RAISE EXCEPTION 'Only group admin can record loan repayments';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Repayment amount must be greater than zero';
  END IF;

  SELECT *
    INTO v_loan
  FROM public.loans l
  WHERE l.id = p_loan_id
    AND l.group_id = v_group_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan not found in your group';
  END IF;

  IF v_loan.status <> 'active' THEN
    RAISE EXCEPTION 'Only active loans can accept repayments';
  END IF;

  SELECT COALESCE(SUM(r.principal_part), 0)
    INTO v_repaid_principal
  FROM public.loan_repayments r
  WHERE r.loan_id = v_loan.id;

  v_outstanding := GREATEST(0, ROUND(v_loan.principal - v_repaid_principal, 2));

  IF v_outstanding <= 0 THEN
    RAISE EXCEPTION 'Loan is already fully repaid';
  END IF;

  v_interest_due := ROUND(v_outstanding * (v_loan.interest_pct / 12.0 / 100.0), 2);
  v_interest_part := LEAST(ROUND(p_amount, 2), v_interest_due);
  v_principal_part := LEAST(v_outstanding, ROUND(p_amount - v_interest_part, 2));

  -- Cap payment total so principal isn't overpaid
  IF v_principal_part + v_interest_part <= 0 THEN
    RAISE EXCEPTION 'Invalid repayment split';
  END IF;

  INSERT INTO public.loan_repayments (loan_id, amount, principal_part, interest_part, paid_on)
  VALUES (
    v_loan.id,
    ROUND(v_principal_part + v_interest_part, 2),
    v_principal_part,
    v_interest_part,
    COALESCE(p_paid_on, CURRENT_DATE)
  )
  RETURNING id INTO v_repayment_id;

  v_new_balance := GREATEST(0, ROUND(v_outstanding - v_principal_part, 2));
  v_next_status := CASE WHEN v_new_balance <= 0.01 THEN 'closed' ELSE 'active' END;

  RETURN jsonb_build_object(
    'repayment_id', v_repayment_id,
    'loan_id', v_loan.id,
    'interest_part', v_interest_part,
    'principal_part', v_principal_part,
    'new_balance', v_new_balance,
    'status', v_next_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_loan_repayment(uuid, numeric, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_loan_repayment(uuid, numeric, date) TO authenticated;

-- 3. Group dashboard summary RPC (respects group isolation)
CREATE OR REPLACE FUNCTION public.get_group_dashboard_summary()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id uuid;
  v_total_savings numeric(14, 2) := 0;
  v_total_loan_balance numeric(14, 2) := 0;
  v_member_count integer := 0;
  v_active_member_count integer := 0;
  v_active_loan_count integer := 0;
  v_requested_loan_count integer := 0;
  v_latest_meeting_date date;
  v_latest_meeting_venue text;
BEGIN
  SELECT p.group_id
    INTO v_group_id
  FROM public.profiles p
  WHERE p.user_id = auth.uid()
  LIMIT 1;

  IF v_group_id IS NULL THEN
    RAISE EXCEPTION 'User profile not found';
  END IF;

  SELECT COALESCE(SUM(amount), 0)
    INTO v_total_savings
  FROM public.savings
  WHERE group_id = v_group_id;

  SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'active')
    INTO v_member_count, v_active_member_count
  FROM public.members
  WHERE group_id = v_group_id;

  SELECT
    COUNT(*) FILTER (WHERE status = 'active'),
    COUNT(*) FILTER (WHERE status = 'requested')
    INTO v_active_loan_count, v_requested_loan_count
  FROM public.loans
  WHERE group_id = v_group_id;

  SELECT COALESCE(SUM(GREATEST(0, l.principal - COALESCE(rep.paid, 0))), 0)
    INTO v_total_loan_balance
  FROM public.loans l
  LEFT JOIN (
    SELECT loan_id, SUM(principal_part) AS paid
    FROM public.loan_repayments
    GROUP BY loan_id
  ) rep ON rep.loan_id = l.id
  WHERE l.group_id = v_group_id
    AND l.status = 'active';

  SELECT m.meeting_date, m.venue
    INTO v_latest_meeting_date, v_latest_meeting_venue
  FROM public.meetings m
  WHERE m.group_id = v_group_id
  ORDER BY m.meeting_date DESC
  LIMIT 1;

  RETURN jsonb_build_object(
    'group_id', v_group_id,
    'total_savings', v_total_savings,
    'total_loan_balance', v_total_loan_balance,
    'member_count', v_member_count,
    'active_member_count', v_active_member_count,
    'active_loan_count', v_active_loan_count,
    'requested_loan_count', v_requested_loan_count,
    'latest_meeting_date', v_latest_meeting_date,
    'latest_meeting_venue', v_latest_meeting_venue
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_group_dashboard_summary() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_group_dashboard_summary() TO authenticated;

