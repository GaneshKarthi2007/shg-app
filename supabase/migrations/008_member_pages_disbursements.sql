-- =============================================================================
-- SHG Digital Register - Phase 11: Member Index/Ledger Pages, Top-up Disbursements
-- and Repayment Notes / Historical-Date Interest Support
-- =============================================================================
-- Run AFTER 001..007 migrations.
-- Adds:
--   1. members.member_no, members.index_page, members.ledger_page
--   2. loan_repayments.note (optional note / Excel review flag)
--   3. loan_disbursements table (supports top-up loans in a single running ledger)
--   4. Updated sync_loan_status_on_repayment(), record_loan_repayment(),
--      and get_group_dashboard_summary() using loan_disbursements & entry-date balance
-- =============================================================================

-- 1. Member notebook ID & page numbers
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS member_no integer CHECK (member_no IS NULL OR member_no > 0),
  ADD COLUMN IF NOT EXISTS index_page integer CHECK (index_page IS NULL OR index_page > 0),
  ADD COLUMN IF NOT EXISTS ledger_page integer CHECK (ledger_page IS NULL OR ledger_page > 0);

CREATE UNIQUE INDEX IF NOT EXISTS uq_members_group_member_no
  ON public.members (group_id, member_no)
  WHERE member_no IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_members_group_member_no_sort
  ON public.members (group_id, member_no NULLS LAST, name_en);

-- 2. Optional note / audit review flag on repayments
ALTER TABLE public.loan_repayments
  ADD COLUMN IF NOT EXISTS note text NOT NULL DEFAULT '';

-- 3. Loan disbursements table (for initial loan + any top-ups before closure)
CREATE TABLE IF NOT EXISTS public.loan_disbursements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id uuid NOT NULL REFERENCES public.loans(id) ON DELETE CASCADE,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  disbursed_on date NOT NULL DEFAULT CURRENT_DATE,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_disbursements_loan_date
  ON public.loan_disbursements(loan_id, disbursed_on ASC);

-- Enable RLS matching loan_repayments policies
ALTER TABLE public.loan_disbursements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS disbursements_select_group ON public.loan_disbursements;
CREATE POLICY disbursements_select_group
  ON public.loan_disbursements
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.loans l
      WHERE l.id = loan_disbursements.loan_id
        AND public.can_access_group(l.group_id)
    )
  );

DROP POLICY IF EXISTS disbursements_insert_admin ON public.loan_disbursements;
CREATE POLICY disbursements_insert_admin
  ON public.loan_disbursements
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.loans l
      WHERE l.id = loan_disbursements.loan_id
        AND public.can_admin_group(l.group_id)
    )
  );

DROP POLICY IF EXISTS disbursements_update_admin ON public.loan_disbursements;
CREATE POLICY disbursements_update_admin
  ON public.loan_disbursements
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.loans l
      WHERE l.id = loan_disbursements.loan_id
        AND public.can_admin_group(l.group_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.loans l
      WHERE l.id = loan_disbursements.loan_id
        AND public.can_admin_group(l.group_id)
    )
  );

DROP POLICY IF EXISTS disbursements_delete_admin ON public.loan_disbursements;
CREATE POLICY disbursements_delete_admin
  ON public.loan_disbursements
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.loans l
      WHERE l.id = loan_disbursements.loan_id
        AND public.can_admin_group(l.group_id)
    )
  );

-- 4. Keep loan status synced with total disbursed (falls back to loans.principal)
CREATE OR REPLACE FUNCTION public.sync_loan_status_on_repayment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan_id uuid;
  v_principal numeric(12, 2);
  v_disbursed numeric(12, 2);
  v_total_principal numeric(12, 2);
  v_status text;
  v_repaid_principal numeric(12, 2);
BEGIN
  v_loan_id := COALESCE(NEW.loan_id, OLD.loan_id);

  SELECT principal, status
    INTO v_principal, v_status
  FROM public.loans
  WHERE id = v_loan_id;

  IF NOT FOUND OR v_status = 'requested' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT COALESCE(SUM(amount), 0)
    INTO v_disbursed
  FROM public.loan_disbursements
  WHERE loan_id = v_loan_id;

  v_total_principal := CASE WHEN v_disbursed > 0 THEN v_disbursed ELSE v_principal END;

  SELECT COALESCE(SUM(principal_part), 0)
    INTO v_repaid_principal
  FROM public.loan_repayments
  WHERE loan_id = v_loan_id;

  IF v_repaid_principal >= v_total_principal - 0.01 THEN
    UPDATE public.loans
    SET status = 'closed'
    WHERE id = v_loan_id AND status <> 'closed';
  ELSIF v_status = 'closed' THEN
    UPDATE public.loans
    SET status = 'active'
    WHERE id = v_loan_id AND status = 'closed';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_loan_status_on_disbursement ON public.loan_disbursements;
CREATE TRIGGER trg_sync_loan_status_on_disbursement
  AFTER INSERT OR UPDATE OR DELETE ON public.loan_disbursements
  FOR EACH ROW EXECUTE FUNCTION public.sync_loan_status_on_repayment();

-- 5. Historical entry-date balance RPC for loan repayments
--    Calculates interest strictly from balance BEFORE p_paid_on
--    (or including initial disbursement on p_paid_on if no prior disbursement exists).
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
  v_entry_date date := COALESCE(p_paid_on, CURRENT_DATE);
  v_has_disb boolean := false;
  v_prior_disb numeric(12, 2) := 0;
  v_total_disb numeric(12, 2) := 0;
  v_prior_repaid numeric(12, 2) := 0;
  v_total_repaid numeric(12, 2) := 0;
  v_balance_for_interest numeric(12, 2) := 0;
  v_current_outstanding numeric(12, 2) := 0;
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

  SELECT EXISTS (SELECT 1 FROM public.loan_disbursements WHERE loan_id = v_loan.id)
    INTO v_has_disb;

  IF v_has_disb THEN
    SELECT COALESCE(SUM(amount), 0) INTO v_total_disb
    FROM public.loan_disbursements WHERE loan_id = v_loan.id;

    SELECT COALESCE(SUM(amount), 0) INTO v_prior_disb
    FROM public.loan_disbursements
    WHERE loan_id = v_loan.id AND disbursed_on < v_entry_date;

    IF v_prior_disb <= 0 THEN
      SELECT COALESCE(SUM(amount), 0) INTO v_prior_disb
      FROM public.loan_disbursements
      WHERE loan_id = v_loan.id AND disbursed_on <= v_entry_date;
    END IF;
  ELSE
    v_total_disb := v_loan.principal;
    v_prior_disb := v_loan.principal;
  END IF;

  SELECT COALESCE(SUM(principal_part), 0) INTO v_total_repaid
  FROM public.loan_repayments WHERE loan_id = v_loan.id;

  SELECT COALESCE(SUM(principal_part), 0) INTO v_prior_repaid
  FROM public.loan_repayments
  WHERE loan_id = v_loan.id AND paid_on < v_entry_date;

  v_current_outstanding := GREATEST(0, ROUND(v_total_disb - v_total_repaid, 2));
  v_balance_for_interest := GREATEST(0, ROUND(v_prior_disb - v_prior_repaid, 2));

  IF v_current_outstanding <= 0 THEN
    RAISE EXCEPTION 'Loan is already fully repaid';
  END IF;

  v_interest_due := ROUND(v_balance_for_interest * (v_loan.interest_pct / 12.0 / 100.0), 2);
  v_interest_part := LEAST(ROUND(p_amount, 2), v_interest_due);
  v_principal_part := LEAST(v_current_outstanding, ROUND(p_amount - v_interest_part, 2));

  IF v_principal_part + v_interest_part <= 0 THEN
    RAISE EXCEPTION 'Invalid repayment split';
  END IF;

  INSERT INTO public.loan_repayments (loan_id, amount, principal_part, interest_part, paid_on)
  VALUES (
    v_loan.id,
    ROUND(v_principal_part + v_interest_part, 2),
    v_principal_part,
    v_interest_part,
    v_entry_date
  )
  RETURNING id INTO v_repayment_id;

  v_new_balance := GREATEST(0, ROUND(v_current_outstanding - v_principal_part, 2));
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

-- 6. Update dashboard summary RPC to reflect loan_disbursements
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

  SELECT COALESCE(SUM(GREATEST(0, COALESCE(disb.total_disb, l.principal) - COALESCE(rep.paid, 0))), 0)
    INTO v_total_loan_balance
  FROM public.loans l
  LEFT JOIN (
    SELECT loan_id, SUM(amount) AS total_disb
    FROM public.loan_disbursements
    GROUP BY loan_id
  ) disb ON disb.loan_id = l.id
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

