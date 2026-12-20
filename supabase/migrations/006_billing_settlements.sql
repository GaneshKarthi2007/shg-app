-- =============================================================================
-- SHG Digital Register - Migration 006: Bank Accounts & Billing Settlements
-- =============================================================================
-- Stores group/treasurer bank accounts (added by the user after installation)
-- and combined billing receipts / settlements (Saving + Loan Principal + Interest).
-- RLS strictly enforces group_id isolation and admin-only writes.
-- =============================================================================

-- 1. bank_accounts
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

-- 2. billing_settlements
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

-- Enable RLS
ALTER TABLE public.bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_settlements ENABLE ROW LEVEL SECURITY;

-- bank_accounts policies
DROP POLICY IF EXISTS bank_accounts_select_group ON public.bank_accounts;
CREATE POLICY bank_accounts_select_group
  ON public.bank_accounts
  FOR SELECT
  TO authenticated
  USING (public.can_access_group(group_id));

DROP POLICY IF EXISTS bank_accounts_insert_admin ON public.bank_accounts;
CREATE POLICY bank_accounts_insert_admin
  ON public.bank_accounts
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_admin_group(group_id));

DROP POLICY IF EXISTS bank_accounts_update_admin ON public.bank_accounts;
CREATE POLICY bank_accounts_update_admin
  ON public.bank_accounts
  FOR UPDATE
  TO authenticated
  USING (public.can_admin_group(group_id))
  WITH CHECK (public.can_admin_group(group_id));

DROP POLICY IF EXISTS bank_accounts_delete_admin ON public.bank_accounts;
CREATE POLICY bank_accounts_delete_admin
  ON public.bank_accounts
  FOR DELETE
  TO authenticated
  USING (public.can_admin_group(group_id));

-- billing_settlements policies
DROP POLICY IF EXISTS settlements_select_group ON public.billing_settlements;
CREATE POLICY settlements_select_group
  ON public.billing_settlements
  FOR SELECT
  TO authenticated
  USING (public.can_access_group(group_id));

DROP POLICY IF EXISTS settlements_insert_admin ON public.billing_settlements;
CREATE POLICY settlements_insert_admin
  ON public.billing_settlements
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.can_admin_group(group_id)
    AND EXISTS (
      SELECT 1 FROM public.members m
      WHERE m.id = member_id AND m.group_id = billing_settlements.group_id
    )
  );

DROP POLICY IF EXISTS settlements_update_admin ON public.billing_settlements;
CREATE POLICY settlements_update_admin
  ON public.billing_settlements
  FOR UPDATE
  TO authenticated
  USING (public.can_admin_group(group_id))
  WITH CHECK (public.can_admin_group(group_id));

DROP POLICY IF EXISTS settlements_delete_admin ON public.billing_settlements;
CREATE POLICY settlements_delete_admin
  ON public.billing_settlements
  FOR DELETE
  TO authenticated
  USING (public.can_admin_group(group_id));

