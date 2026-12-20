-- =============================================================================
-- SHG Digital Register - Phase 2: Initial Database Schema
-- =============================================================================
-- Tables:
--   groups, profiles, members, savings, loans, loan_repayments, meetings, attendance
-- Privacy rule:
--   Never store full Aadhaar numbers. Only the optional last 4 digits (id_last4).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Helper trigger function to maintain updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. groups
CREATE TABLE IF NOT EXISTS public.groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  village text NOT NULL DEFAULT '',
  district text NOT NULL DEFAULT '',
  default_saving numeric(10, 2) NOT NULL DEFAULT 500 CHECK (default_saving >= 0),
  default_interest_pct numeric(5, 2) NOT NULL DEFAULT 12 CHECK (default_interest_pct >= 0 AND default_interest_pct <= 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_groups_updated_at ON public.groups;
CREATE TRIGGER trg_groups_updated_at
  BEFORE UPDATE ON public.groups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. profiles (links Supabase auth.users to a group with RBAC role)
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

-- 3. members (never store full Aadhaar; id_last4 accepts only 4 digits if provided)
CREATE TABLE IF NOT EXISTS public.members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  name_ta text NOT NULL CHECK (char_length(trim(name_ta)) > 0),
  name_en text NOT NULL CHECK (char_length(trim(name_en)) > 0),
  phone text NOT NULL DEFAULT '' CHECK (phone = '' OR phone ~ '^[0-9+\-\s]{7,15}$'),
  joined_on date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  photo_url text,
  id_last4 text CHECK (id_last4 IS NULL OR id_last4 ~ '^[0-9]{4}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_members_group_status ON public.members(group_id, status);
CREATE INDEX IF NOT EXISTS idx_members_group_name_en ON public.members(group_id, name_en);

DROP TRIGGER IF EXISTS trg_members_updated_at ON public.members;
CREATE TRIGGER trg_members_updated_at
  BEFORE UPDATE ON public.members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. meetings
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

-- 5. savings (unique per meeting_id + member_id so re-saving updates instead of duplicating)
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

-- 6. loans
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

-- 7. loan_repayments
CREATE TABLE IF NOT EXISTS public.loan_repayments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id uuid NOT NULL REFERENCES public.loans(id) ON DELETE CASCADE,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  principal_part numeric(12, 2) NOT NULL CHECK (principal_part >= 0),
  interest_part numeric(12, 2) NOT NULL CHECK (interest_part >= 0),
  paid_on date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_repayment_split CHECK (abs(amount - (principal_part + interest_part)) <= 0.01)
);

CREATE INDEX IF NOT EXISTS idx_repayments_loan_paid_on ON public.loan_repayments(loan_id, paid_on DESC);

-- 8. attendance (unique per meeting_id + member_id so re-saving updates cleanly)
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

-- Automatically close a loan when cumulative principal repaid reaches principal
CREATE OR REPLACE FUNCTION public.sync_loan_status_on_repayment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan_id uuid;
  v_principal numeric(12, 2);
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

  SELECT COALESCE(SUM(principal_part), 0)
    INTO v_repaid_principal
  FROM public.loan_repayments
  WHERE loan_id = v_loan_id;

  IF v_repaid_principal >= v_principal - 0.01 THEN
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

DROP TRIGGER IF EXISTS trg_sync_loan_status_on_repayment ON public.loan_repayments;
CREATE TRIGGER trg_sync_loan_status_on_repayment
  AFTER INSERT OR UPDATE OR DELETE ON public.loan_repayments
  FOR EACH ROW EXECUTE FUNCTION public.sync_loan_status_on_repayment();

