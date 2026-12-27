-- =============================================================================
-- SHG Digital Register - 001: Complete Schema, Triggers, RLS & RPCs
-- =============================================================================
-- Consolidated, idempotent database setup (safe on fresh or existing DB).
-- Tables (11):
--   groups, profiles, members, meetings, savings, loans, loan_disbursements,
--   loan_repayments, attendance, bank_accounts, billing_settlements
-- Privacy rule:
--   Never store full Aadhaar numbers. Only optional last 4 digits (id_last4).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Shared updated_at trigger helper
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Tables & Indexes
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  village text NOT NULL DEFAULT '',
  district text NOT NULL DEFAULT '',
  default_saving numeric(10, 2) NOT NULL DEFAULT 500 CHECK (default_saving >= 0),
  default_interest_pct numeric(5, 2) NOT NULL DEFAULT 24 CHECK (default_interest_pct >= 0 AND default_interest_pct <= 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_groups_updated_at ON public.groups;
CREATE TRIGGER trg_groups_updated_at
  BEFORE UPDATE ON public.groups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'member')),
  full_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_group_id ON public.profiles(group_id);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  member_no integer CHECK (member_no IS NULL OR member_no > 0),
  index_page integer CHECK (index_page IS NULL OR index_page > 0),
  ledger_page integer CHECK (ledger_page IS NULL OR ledger_page > 0),
  name_ta text NOT NULL CHECK (char_length(trim(name_ta)) > 0),
  name_en text NOT NULL CHECK (char_length(trim(name_en)) > 0),
  phone text NOT NULL DEFAULT '' CHECK (phone = '' OR phone ~ '^[0-9+\-\s]{7,15}$'),
  joined_on date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  photo_url text,
  id_last4 text CHECK (id_last4 IS NULL OR id_last4 ~ '^[0-9]{4}$'),
  family_code text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS family_code text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS member_no integer CHECK (member_no IS NULL OR member_no > 0),
  ADD COLUMN IF NOT EXISTS index_page integer CHECK (index_page IS NULL OR index_page > 0),
  ADD COLUMN IF NOT EXISTS ledger_page integer CHECK (ledger_page IS NULL OR ledger_page > 0),
  ADD COLUMN IF NOT EXISTS suspense_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (suspense_amount >= 0),
  ADD COLUMN IF NOT EXISTS bank_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS bank_account_no text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS bank_ifsc text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS upi_id text NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_members_group_status ON public.members(group_id, status);
CREATE INDEX IF NOT EXISTS idx_members_group_name_en ON public.members(group_id, name_en);
CREATE INDEX IF NOT EXISTS idx_members_group_family_code ON public.members(group_id, family_code) WHERE family_code <> '';
CREATE UNIQUE INDEX IF NOT EXISTS uq_members_group_member_no ON public.members(group_id, member_no) WHERE member_no IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_members_group_member_no_sort ON public.members(group_id, member_no NULLS LAST, name_en);

DROP TRIGGER IF EXISTS trg_members_updated_at ON public.members;
CREATE TRIGGER trg_members_updated_at
  BEFORE UPDATE ON public.members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  meeting_date date NOT NULL,
  venue text NOT NULL DEFAULT '',
  minutes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_meetings_group_date ON public.meetings(group_id, meeting_date DESC);

DROP TRIGGER IF EXISTS trg_meetings_updated_at ON public.meetings;
CREATE TRIGGER trg_meetings_updated_at
  BEFORE UPDATE ON public.meetings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.savings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  meeting_id uuid NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  amount numeric(10, 2) NOT NULL CHECK (amount >= 0),
  paid_on date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_savings_meeting_member UNIQUE (meeting_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_savings_group_paid_on ON public.savings(group_id, paid_on DESC);
CREATE INDEX IF NOT EXISTS idx_savings_member_id ON public.savings(member_id);
CREATE INDEX IF NOT EXISTS idx_savings_meeting_id ON public.savings(meeting_id);

DROP TRIGGER IF EXISTS trg_savings_updated_at ON public.savings;
CREATE TRIGGER trg_savings_updated_at
  BEFORE UPDATE ON public.savings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  principal numeric(12, 2) NOT NULL CHECK (principal > 0),
  interest_pct numeric(5, 2) NOT NULL CHECK (interest_pct >= 0 AND interest_pct <= 60),
  term_months integer NOT NULL CHECK (term_months > 0 AND term_months <= 120),
  issued_on date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'active', 'closed')),
  purpose text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loans_group_status ON public.loans(group_id, status);
CREATE INDEX IF NOT EXISTS idx_loans_member_id ON public.loans(member_id);
CREATE INDEX IF NOT EXISTS idx_loans_issued_on ON public.loans(group_id, issued_on DESC);

DROP TRIGGER IF EXISTS trg_loans_updated_at ON public.loans;
CREATE TRIGGER trg_loans_updated_at
  BEFORE UPDATE ON public.loans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.loan_disbursements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id uuid NOT NULL REFERENCES public.loans(id) ON DELETE CASCADE,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  disbursed_on date NOT NULL DEFAULT CURRENT_DATE,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_disbursements_loan_date ON public.loan_disbursements(loan_id, disbursed_on ASC);

CREATE TABLE IF NOT EXISTS public.loan_repayments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id uuid NOT NULL REFERENCES public.loans(id) ON DELETE CASCADE,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  principal_part numeric(12, 2) NOT NULL CHECK (principal_part >= 0),
  interest_part numeric(12, 2) NOT NULL CHECK (interest_part >= 0),
  paid_on date NOT NULL DEFAULT CURRENT_DATE,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_repayment_split CHECK (abs(amount - (principal_part + interest_part)) <= 0.01)
);

ALTER TABLE public.loan_repayments
  ADD COLUMN IF NOT EXISTS note text NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_repayments_loan_paid_on ON public.loan_repayments(loan_id, paid_on DESC);

CREATE TABLE IF NOT EXISTS public.attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  present boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_attendance_meeting_member UNIQUE (meeting_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_attendance_meeting_id ON public.attendance(meeting_id);
CREATE INDEX IF NOT EXISTS idx_attendance_member_id ON public.attendance(member_id);

DROP TRIGGER IF EXISTS trg_attendance_updated_at ON public.attendance;
CREATE TRIGGER trg_attendance_updated_at
  BEFORE UPDATE ON public.attendance
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  account_name text NOT NULL CHECK (char_length(trim(account_name)) > 0),
  bank_name text NOT NULL CHECK (char_length(trim(bank_name)) > 0),
  account_number_last4 text NOT NULL DEFAULT '' CHECK (account_number_last4 = '' OR account_number_last4 ~ '^[0-9]{4,18}$'),
  ifsc text NOT NULL DEFAULT '',
  upi_id text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bank_accounts_group_id ON public.bank_accounts(group_id);

DROP TRIGGER IF EXISTS trg_bank_accounts_updated_at ON public.bank_accounts;
CREATE TRIGGER trg_bank_accounts_updated_at
  BEFORE UPDATE ON public.bank_accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.billing_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  loan_id uuid REFERENCES public.loans(id) ON DELETE SET NULL,
  billed_on date NOT NULL DEFAULT CURRENT_DATE,
  full_amount numeric(12, 2) NOT NULL CHECK (full_amount > 0),
  saving_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (saving_amount >= 0),
  loan_interest_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (loan_interest_amount >= 0),
  loan_principal_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (loan_principal_amount >= 0),
  surplus_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (surplus_amount >= 0),
  payment_mode text NOT NULL CHECK (payment_mode IN ('cash', 'non_cash')),
  bank_account_id uuid REFERENCES public.bank_accounts(id) ON DELETE SET NULL,
  bank_account_label text NOT NULL DEFAULT '',
  reference_no text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'settled' CHECK (status IN ('settled', 'pending')),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_settlements_group_date ON public.billing_settlements(group_id, billed_on DESC);
CREATE INDEX IF NOT EXISTS idx_settlements_member_id ON public.billing_settlements(member_id);

DROP TRIGGER IF EXISTS trg_settlements_updated_at ON public.billing_settlements;
CREATE TRIGGER trg_settlements_updated_at
  BEFORE UPDATE ON public.billing_settlements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Loan status auto-sync trigger (supports top-up disbursements)
-- -----------------------------------------------------------------------------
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

  SELECT principal, status INTO v_principal, v_status
  FROM public.loans WHERE id = v_loan_id;

  IF NOT FOUND OR v_status = 'requested' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT COALESCE(SUM(amount), 0) INTO v_disbursed
  FROM public.loan_disbursements WHERE loan_id = v_loan_id;

  v_total_principal := CASE WHEN v_disbursed > 0 THEN v_disbursed ELSE v_principal END;

  SELECT COALESCE(SUM(principal_part), 0) INTO v_repaid_principal
  FROM public.loan_repayments WHERE loan_id = v_loan_id;

  IF v_repaid_principal >= v_total_principal - 0.01 THEN
    UPDATE public.loans SET status = 'closed' WHERE id = v_loan_id AND status <> 'closed';
  ELSIF v_status = 'closed' THEN
    UPDATE public.loans SET status = 'active' WHERE id = v_loan_id AND status = 'closed';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_loan_status_on_repayment ON public.loan_repayments;
CREATE TRIGGER trg_sync_loan_status_on_repayment
  AFTER INSERT OR UPDATE OR DELETE ON public.loan_repayments
  FOR EACH ROW EXECUTE FUNCTION public.sync_loan_status_on_repayment();

DROP TRIGGER IF EXISTS trg_sync_loan_status_on_disbursement ON public.loan_disbursements;
CREATE TRIGGER trg_sync_loan_status_on_disbursement
  AFTER INSERT OR UPDATE OR DELETE ON public.loan_disbursements
  FOR EACH ROW EXECUTE FUNCTION public.sync_loan_status_on_repayment();

-- -----------------------------------------------------------------------------
-- 4. RLS Helper Functions & Policies (group_id isolation, admin-only writes)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_group_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT group_id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1; $$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT role FROM public.profiles WHERE user_id = auth.uid() LIMIT 1; $$;

CREATE OR REPLACE FUNCTION public.can_access_group(target_group_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid() AND p.group_id = target_group_id
  );
$$;

CREATE OR REPLACE FUNCTION public.can_admin_group(target_group_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid() AND p.group_id = target_group_id AND p.role = 'admin'
  );
$$;

-- Single primary admin guard: ONLY slganesh413@gmail.com can modify member accounts
-- or group bank accounts (hard RLS enforcement on top of UI checks).
CREATE OR REPLACE FUNCTION public.is_primary_admin(target_group_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT lower(coalesce(auth.jwt() ->> 'email', '')) = 'slganesh413@gmail.com'
    AND public.can_admin_group(target_group_id);
$$;

ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_disbursements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_repayments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_settlements ENABLE ROW LEVEL SECURITY;

-- groups
DROP POLICY IF EXISTS groups_select_own ON public.groups;
CREATE POLICY groups_select_own ON public.groups FOR SELECT TO authenticated USING (public.can_access_group(id));
DROP POLICY IF EXISTS groups_update_admin ON public.groups;
CREATE POLICY groups_update_admin ON public.groups FOR UPDATE TO authenticated USING (public.can_admin_group(id)) WITH CHECK (public.can_admin_group(id));

-- profiles
DROP POLICY IF EXISTS profiles_select_same_group ON public.profiles;
CREATE POLICY profiles_select_same_group ON public.profiles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.can_access_group(group_id));
DROP POLICY IF EXISTS profiles_insert_admin ON public.profiles;
CREATE POLICY profiles_insert_admin ON public.profiles FOR INSERT TO authenticated WITH CHECK (public.can_admin_group(group_id));
DROP POLICY IF EXISTS profiles_update_admin ON public.profiles;
CREATE POLICY profiles_update_admin ON public.profiles FOR UPDATE TO authenticated USING (public.can_admin_group(group_id)) WITH CHECK (public.can_admin_group(group_id));
DROP POLICY IF EXISTS profiles_delete_admin ON public.profiles;
CREATE POLICY profiles_delete_admin ON public.profiles FOR DELETE TO authenticated USING (public.can_admin_group(group_id));

-- members (ONLY single primary admin can add/edit/delete member accounts)
DROP POLICY IF EXISTS members_select_group ON public.members;
CREATE POLICY members_select_group ON public.members FOR SELECT TO authenticated USING (public.can_access_group(group_id));
DROP POLICY IF EXISTS members_insert_admin ON public.members;
CREATE POLICY members_insert_admin ON public.members FOR INSERT TO authenticated WITH CHECK (public.is_primary_admin(group_id));
DROP POLICY IF EXISTS members_update_admin ON public.members;
CREATE POLICY members_update_admin ON public.members FOR UPDATE TO authenticated USING (public.is_primary_admin(group_id)) WITH CHECK (public.is_primary_admin(group_id));
DROP POLICY IF EXISTS members_delete_admin ON public.members;
CREATE POLICY members_delete_admin ON public.members FOR DELETE TO authenticated USING (public.is_primary_admin(group_id));

-- meetings
DROP POLICY IF EXISTS meetings_select_group ON public.meetings;
CREATE POLICY meetings_select_group ON public.meetings FOR SELECT TO authenticated USING (public.can_access_group(group_id));
DROP POLICY IF EXISTS meetings_insert_admin ON public.meetings;
CREATE POLICY meetings_insert_admin ON public.meetings FOR INSERT TO authenticated WITH CHECK (public.can_admin_group(group_id));
DROP POLICY IF EXISTS meetings_update_admin ON public.meetings;
CREATE POLICY meetings_update_admin ON public.meetings FOR UPDATE TO authenticated USING (public.can_admin_group(group_id)) WITH CHECK (public.can_admin_group(group_id));
DROP POLICY IF EXISTS meetings_delete_admin ON public.meetings;
CREATE POLICY meetings_delete_admin ON public.meetings FOR DELETE TO authenticated USING (public.can_admin_group(group_id));

-- savings
DROP POLICY IF EXISTS savings_select_group ON public.savings;
CREATE POLICY savings_select_group ON public.savings FOR SELECT TO authenticated USING (public.can_access_group(group_id));
DROP POLICY IF EXISTS savings_insert_admin ON public.savings;
CREATE POLICY savings_insert_admin ON public.savings FOR INSERT TO authenticated WITH CHECK (
  public.can_admin_group(group_id)
  AND EXISTS (SELECT 1 FROM public.members m WHERE m.id = member_id AND m.group_id = savings.group_id)
  AND EXISTS (SELECT 1 FROM public.meetings mt WHERE mt.id = meeting_id AND mt.group_id = savings.group_id)
);
DROP POLICY IF EXISTS savings_update_admin ON public.savings;
CREATE POLICY savings_update_admin ON public.savings FOR UPDATE TO authenticated USING (public.can_admin_group(group_id)) WITH CHECK (
  public.can_admin_group(group_id)
  AND EXISTS (SELECT 1 FROM public.members m WHERE m.id = member_id AND m.group_id = savings.group_id)
  AND EXISTS (SELECT 1 FROM public.meetings mt WHERE mt.id = meeting_id AND mt.group_id = savings.group_id)
);
DROP POLICY IF EXISTS savings_delete_admin ON public.savings;
CREATE POLICY savings_delete_admin ON public.savings FOR DELETE TO authenticated USING (public.can_admin_group(group_id));

-- loans
DROP POLICY IF EXISTS loans_select_group ON public.loans;
CREATE POLICY loans_select_group ON public.loans FOR SELECT TO authenticated USING (public.can_access_group(group_id));
DROP POLICY IF EXISTS loans_insert_admin ON public.loans;
CREATE POLICY loans_insert_admin ON public.loans FOR INSERT TO authenticated WITH CHECK (
  public.can_admin_group(group_id)
  AND EXISTS (SELECT 1 FROM public.members m WHERE m.id = member_id AND m.group_id = loans.group_id)
);
DROP POLICY IF EXISTS loans_update_admin ON public.loans;
CREATE POLICY loans_update_admin ON public.loans FOR UPDATE TO authenticated USING (public.can_admin_group(group_id)) WITH CHECK (
  public.can_admin_group(group_id)
  AND EXISTS (SELECT 1 FROM public.members m WHERE m.id = member_id AND m.group_id = loans.group_id)
);
DROP POLICY IF EXISTS loans_delete_admin ON public.loans;
CREATE POLICY loans_delete_admin ON public.loans FOR DELETE TO authenticated USING (public.can_admin_group(group_id));

-- loan_disbursements
DROP POLICY IF EXISTS disbursements_select_group ON public.loan_disbursements;
CREATE POLICY disbursements_select_group ON public.loan_disbursements FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.loans l WHERE l.id = loan_disbursements.loan_id AND public.can_access_group(l.group_id))
);
DROP POLICY IF EXISTS disbursements_insert_admin ON public.loan_disbursements;
CREATE POLICY disbursements_insert_admin ON public.loan_disbursements FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.loans l WHERE l.id = loan_disbursements.loan_id AND public.can_admin_group(l.group_id))
);
DROP POLICY IF EXISTS disbursements_update_admin ON public.loan_disbursements;
CREATE POLICY disbursements_update_admin ON public.loan_disbursements FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.loans l WHERE l.id = loan_disbursements.loan_id AND public.can_admin_group(l.group_id))
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.loans l WHERE l.id = loan_disbursements.loan_id AND public.can_admin_group(l.group_id))
);
DROP POLICY IF EXISTS disbursements_delete_admin ON public.loan_disbursements;
CREATE POLICY disbursements_delete_admin ON public.loan_disbursements FOR DELETE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.loans l WHERE l.id = loan_disbursements.loan_id AND public.can_admin_group(l.group_id))
);

-- loan_repayments
DROP POLICY IF EXISTS repayments_select_group ON public.loan_repayments;
CREATE POLICY repayments_select_group ON public.loan_repayments FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.loans l WHERE l.id = loan_repayments.loan_id AND public.can_access_group(l.group_id))
);
DROP POLICY IF EXISTS repayments_insert_admin ON public.loan_repayments;
CREATE POLICY repayments_insert_admin ON public.loan_repayments FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.loans l WHERE l.id = loan_repayments.loan_id AND public.can_admin_group(l.group_id))
);
DROP POLICY IF EXISTS repayments_update_admin ON public.loan_repayments;
CREATE POLICY repayments_update_admin ON public.loan_repayments FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.loans l WHERE l.id = loan_repayments.loan_id AND public.can_admin_group(l.group_id))
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.loans l WHERE l.id = loan_repayments.loan_id AND public.can_admin_group(l.group_id))
);
DROP POLICY IF EXISTS repayments_delete_admin ON public.loan_repayments;
CREATE POLICY repayments_delete_admin ON public.loan_repayments FOR DELETE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.loans l WHERE l.id = loan_repayments.loan_id AND public.can_admin_group(l.group_id))
);

-- attendance
DROP POLICY IF EXISTS attendance_select_group ON public.attendance;
CREATE POLICY attendance_select_group ON public.attendance FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.meetings mt WHERE mt.id = attendance.meeting_id AND public.can_access_group(mt.group_id))
);
DROP POLICY IF EXISTS attendance_insert_admin ON public.attendance;
CREATE POLICY attendance_insert_admin ON public.attendance FOR INSERT TO authenticated WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.meetings mt
    JOIN public.members m ON m.id = attendance.member_id AND m.group_id = mt.group_id
    WHERE mt.id = attendance.meeting_id AND public.can_admin_group(mt.group_id)
  )
);
DROP POLICY IF EXISTS attendance_update_admin ON public.attendance;
CREATE POLICY attendance_update_admin ON public.attendance FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.meetings mt WHERE mt.id = attendance.meeting_id AND public.can_admin_group(mt.group_id))
) WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.meetings mt
    JOIN public.members m ON m.id = attendance.member_id AND m.group_id = mt.group_id
    WHERE mt.id = attendance.meeting_id AND public.can_admin_group(mt.group_id)
  )
);
DROP POLICY IF EXISTS attendance_delete_admin ON public.attendance;
CREATE POLICY attendance_delete_admin ON public.attendance FOR DELETE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.meetings mt WHERE mt.id = attendance.meeting_id AND public.can_admin_group(mt.group_id))
);

-- bank_accounts (ONLY single primary admin can add/edit/delete bank accounts)
DROP POLICY IF EXISTS bank_accounts_select_group ON public.bank_accounts;
CREATE POLICY bank_accounts_select_group ON public.bank_accounts FOR SELECT TO authenticated USING (public.can_access_group(group_id));
DROP POLICY IF EXISTS bank_accounts_insert_admin ON public.bank_accounts;
CREATE POLICY bank_accounts_insert_admin ON public.bank_accounts FOR INSERT TO authenticated WITH CHECK (public.is_primary_admin(group_id));
DROP POLICY IF EXISTS bank_accounts_update_admin ON public.bank_accounts;
CREATE POLICY bank_accounts_update_admin ON public.bank_accounts FOR UPDATE TO authenticated USING (public.is_primary_admin(group_id)) WITH CHECK (public.is_primary_admin(group_id));
DROP POLICY IF EXISTS bank_accounts_delete_admin ON public.bank_accounts;
CREATE POLICY bank_accounts_delete_admin ON public.bank_accounts FOR DELETE TO authenticated USING (public.is_primary_admin(group_id));

-- billing_settlements
DROP POLICY IF EXISTS settlements_select_group ON public.billing_settlements;
CREATE POLICY settlements_select_group ON public.billing_settlements FOR SELECT TO authenticated USING (public.can_access_group(group_id));
DROP POLICY IF EXISTS settlements_insert_admin ON public.billing_settlements;
CREATE POLICY settlements_insert_admin ON public.billing_settlements FOR INSERT TO authenticated WITH CHECK (
  public.can_admin_group(group_id)
  AND EXISTS (SELECT 1 FROM public.members m WHERE m.id = member_id AND m.group_id = billing_settlements.group_id)
);
DROP POLICY IF EXISTS settlements_update_admin ON public.billing_settlements;
CREATE POLICY settlements_update_admin ON public.billing_settlements FOR UPDATE TO authenticated USING (public.can_admin_group(group_id)) WITH CHECK (public.can_admin_group(group_id));
DROP POLICY IF EXISTS settlements_delete_admin ON public.billing_settlements;
CREATE POLICY settlements_delete_admin ON public.billing_settlements FOR DELETE TO authenticated USING (public.can_admin_group(group_id));

-- -----------------------------------------------------------------------------
-- 5. Transactional RPCs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_group_with_admin(
  p_name text,
  p_village text DEFAULT '',
  p_district text DEFAULT '',
  p_default_saving numeric DEFAULT 500,
  p_default_interest_pct numeric DEFAULT 24,
  p_full_name text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_group_id uuid;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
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

CREATE OR REPLACE FUNCTION public.upsert_meeting_savings(
  p_meeting_date date,
  p_venue text DEFAULT '',
  p_entries jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_group_id uuid; v_role text; v_meeting_id uuid; v_entry jsonb;
  v_member_id uuid; v_paid boolean; v_amount numeric(10, 2);
  v_saved_count integer := 0; v_removed_count integer := 0; v_total numeric(12, 2) := 0;
BEGIN
  SELECT p.group_id, p.role INTO v_group_id, v_role FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1;
  IF v_group_id IS NULL THEN RAISE EXCEPTION 'User profile not found'; END IF;
  IF v_role <> 'admin' THEN RAISE EXCEPTION 'Only group admin can save savings entries'; END IF;
  IF p_meeting_date IS NULL THEN RAISE EXCEPTION 'Meeting date is required'; END IF;

  SELECT m.id INTO v_meeting_id FROM public.meetings m
  WHERE m.group_id = v_group_id AND m.meeting_date = p_meeting_date ORDER BY m.created_at ASC LIMIT 1;
  IF v_meeting_id IS NULL THEN
    INSERT INTO public.meetings (group_id, meeting_date, venue, minutes)
    VALUES (v_group_id, p_meeting_date, COALESCE(trim(p_venue), ''), '') RETURNING id INTO v_meeting_id;
  END IF;

  FOR v_entry IN SELECT * FROM jsonb_array_elements(COALESCE(p_entries, '[]'::jsonb)) LOOP
    v_member_id := (v_entry->>'member_id')::uuid;
    v_paid := COALESCE((v_entry->>'paid')::boolean, false);
    v_amount := COALESCE((v_entry->>'amount')::numeric, 0);
    IF NOT EXISTS (SELECT 1 FROM public.members mem WHERE mem.id = v_member_id AND mem.group_id = v_group_id) THEN
      RAISE EXCEPTION 'Member % does not belong to this group', v_member_id;
    END IF;
    IF v_paid AND v_amount > 0 THEN
      INSERT INTO public.savings (group_id, member_id, meeting_id, amount, paid_on)
      VALUES (v_group_id, v_member_id, v_meeting_id, v_amount, p_meeting_date)
      ON CONFLICT (meeting_id, member_id) DO UPDATE SET amount = EXCLUDED.amount, paid_on = EXCLUDED.paid_on, updated_at = now();
      v_saved_count := v_saved_count + 1;
    ELSE
      DELETE FROM public.savings s WHERE s.group_id = v_group_id AND s.meeting_id = v_meeting_id AND s.member_id = v_member_id;
      IF FOUND THEN v_removed_count := v_removed_count + 1; END IF;
    END IF;
  END LOOP;

  SELECT COALESCE(SUM(s.amount), 0) INTO v_total FROM public.savings s WHERE s.group_id = v_group_id AND s.meeting_id = v_meeting_id;
  RETURN jsonb_build_object('meeting_id', v_meeting_id, 'meeting_date', p_meeting_date, 'saved_count', v_saved_count, 'removed_count', v_removed_count, 'meeting_total', v_total);
END;
$$;
REVOKE ALL ON FUNCTION public.upsert_meeting_savings(date, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_meeting_savings(date, text, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.record_loan_repayment(
  p_loan_id uuid,
  p_amount numeric,
  p_paid_on date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_group_id uuid; v_role text; v_loan public.loans%ROWTYPE;
  v_entry_date date := COALESCE(p_paid_on, CURRENT_DATE);
  v_has_disb boolean := false; v_prior_disb numeric(12, 2) := 0; v_total_disb numeric(12, 2) := 0;
  v_prior_repaid numeric(12, 2) := 0; v_total_repaid numeric(12, 2) := 0;
  v_balance_for_interest numeric(12, 2) := 0; v_current_outstanding numeric(12, 2) := 0;
  v_interest_due numeric(12, 2); v_interest_part numeric(12, 2); v_principal_part numeric(12, 2);
  v_new_balance numeric(12, 2); v_repayment_id uuid; v_next_status text;
BEGIN
  SELECT p.group_id, p.role INTO v_group_id, v_role FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1;
  IF v_group_id IS NULL OR v_role <> 'admin' THEN RAISE EXCEPTION 'Only group admin can record loan repayments'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Repayment amount must be greater than zero'; END IF;

  SELECT * INTO v_loan FROM public.loans l WHERE l.id = p_loan_id AND l.group_id = v_group_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Loan not found in your group'; END IF;
  IF v_loan.status <> 'active' THEN RAISE EXCEPTION 'Only active loans can accept repayments'; END IF;

  SELECT EXISTS (SELECT 1 FROM public.loan_disbursements WHERE loan_id = v_loan.id) INTO v_has_disb;
  IF v_has_disb THEN
    SELECT COALESCE(SUM(amount), 0) INTO v_total_disb FROM public.loan_disbursements WHERE loan_id = v_loan.id;
    SELECT COALESCE(SUM(amount), 0) INTO v_prior_disb FROM public.loan_disbursements WHERE loan_id = v_loan.id AND disbursed_on < v_entry_date;
    IF v_prior_disb <= 0 THEN
      SELECT COALESCE(SUM(amount), 0) INTO v_prior_disb FROM public.loan_disbursements WHERE loan_id = v_loan.id AND disbursed_on <= v_entry_date;
    END IF;
  ELSE
    v_total_disb := v_loan.principal; v_prior_disb := v_loan.principal;
  END IF;

  SELECT COALESCE(SUM(principal_part), 0) INTO v_total_repaid FROM public.loan_repayments WHERE loan_id = v_loan.id;
  SELECT COALESCE(SUM(principal_part), 0) INTO v_prior_repaid FROM public.loan_repayments WHERE loan_id = v_loan.id AND paid_on < v_entry_date;
  v_current_outstanding := GREATEST(0, ROUND(v_total_disb - v_total_repaid, 2));
  v_balance_for_interest := GREATEST(0, ROUND(v_prior_disb - v_prior_repaid, 2));
  IF v_current_outstanding <= 0 THEN RAISE EXCEPTION 'Loan is already fully repaid'; END IF;

  v_interest_due := ROUND(v_balance_for_interest * (v_loan.interest_pct / 12.0 / 100.0), 2);
  v_interest_part := LEAST(ROUND(p_amount, 2), v_interest_due);
  v_principal_part := LEAST(v_current_outstanding, ROUND(p_amount - v_interest_part, 2));
  IF v_principal_part + v_interest_part <= 0 THEN RAISE EXCEPTION 'Invalid repayment split'; END IF;

  INSERT INTO public.loan_repayments (loan_id, amount, principal_part, interest_part, paid_on)
  VALUES (v_loan.id, ROUND(v_principal_part + v_interest_part, 2), v_principal_part, v_interest_part, v_entry_date)
  RETURNING id INTO v_repayment_id;

  v_new_balance := GREATEST(0, ROUND(v_current_outstanding - v_principal_part, 2));
  v_next_status := CASE WHEN v_new_balance <= 0.01 THEN 'closed' ELSE 'active' END;
  RETURN jsonb_build_object('repayment_id', v_repayment_id, 'loan_id', v_loan.id, 'interest_part', v_interest_part, 'principal_part', v_principal_part, 'new_balance', v_new_balance, 'status', v_next_status);
END;
$$;
REVOKE ALL ON FUNCTION public.record_loan_repayment(uuid, numeric, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_loan_repayment(uuid, numeric, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_group_dashboard_summary()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_group_id uuid; v_total_savings numeric(14, 2) := 0; v_total_loan_balance numeric(14, 2) := 0;
  v_member_count integer := 0; v_active_member_count integer := 0;
  v_active_loan_count integer := 0; v_requested_loan_count integer := 0;
  v_latest_meeting_date date; v_latest_meeting_venue text;
BEGIN
  SELECT p.group_id INTO v_group_id FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1;
  IF v_group_id IS NULL THEN RAISE EXCEPTION 'User profile not found'; END IF;
  SELECT COALESCE(SUM(amount), 0) INTO v_total_savings FROM public.savings WHERE group_id = v_group_id;
  SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'active') INTO v_member_count, v_active_member_count FROM public.members WHERE group_id = v_group_id;
  SELECT COUNT(*) FILTER (WHERE status = 'active'), COUNT(*) FILTER (WHERE status = 'requested') INTO v_active_loan_count, v_requested_loan_count FROM public.loans WHERE group_id = v_group_id;
  SELECT COALESCE(SUM(GREATEST(0, COALESCE(disb.total_disb, l.principal) - COALESCE(rep.paid, 0))), 0) INTO v_total_loan_balance
  FROM public.loans l
  LEFT JOIN (SELECT loan_id, SUM(amount) AS total_disb FROM public.loan_disbursements GROUP BY loan_id) disb ON disb.loan_id = l.id
  LEFT JOIN (SELECT loan_id, SUM(principal_part) AS paid FROM public.loan_repayments GROUP BY loan_id) rep ON rep.loan_id = l.id
  WHERE l.group_id = v_group_id AND l.status = 'active';
  SELECT m.meeting_date, m.venue INTO v_latest_meeting_date, v_latest_meeting_venue FROM public.meetings m WHERE m.group_id = v_group_id ORDER BY m.meeting_date DESC LIMIT 1;
  RETURN jsonb_build_object(
    'group_id', v_group_id, 'total_savings', v_total_savings, 'total_loan_balance', v_total_loan_balance,
    'member_count', v_member_count, 'active_member_count', v_active_member_count,
    'active_loan_count', v_active_loan_count, 'requested_loan_count', v_requested_loan_count,
    'latest_meeting_date', v_latest_meeting_date, 'latest_meeting_venue', v_latest_meeting_venue
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_group_dashboard_summary() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_group_dashboard_summary() TO authenticated;

