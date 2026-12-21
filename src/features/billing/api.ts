import { DEMO_GROUP_ID } from '../../lib/demoData';
import { roundMoney } from '../../lib/interest';
import { supabase } from '../../lib/supabase';
import type {
  BankAccount,
  BillingSettlement,
  LoanRepayment,
  PaymentMode,
  SettlementStatus,
} from '../../types/database';
import { recordRepayment, type EnrichedLoan } from '../loans/api';
import { saveMeetingSavings } from '../savings/api';

const BANK_ACCOUNTS_KEY = 'shg_bank_accounts_v1';
const SETTLEMENTS_KEY = 'shg_settlements_v1';

function loadLocal<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as T[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function saveLocal<T>(key: string, items: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore storage write errors
  }
}

export function formatBankAccountLabel(account: BankAccount): string {
  const suffix = account.account_number_last4
    ? ` ••${account.account_number_last4.slice(-4)}`
    : '';
  return `${account.bank_name}${suffix} (${account.account_name})`;
}

// -----------------------------------------------------------------------------
// Bank Accounts (configured by the user after installing the app)
// -----------------------------------------------------------------------------
export async function fetchBankAccounts(
  groupId: string | null,
  isDemoMode: boolean,
): Promise<BankAccount[]> {
  if (!isDemoMode && supabase && groupId) {
    const { data, error } = await supabase
      .from('bank_accounts')
      .select('id, group_id, account_name, bank_name, account_number_last4, ifsc, upi_id, created_at, updated_at')
      .eq('group_id', groupId)
      .order('created_at', { ascending: false });

    if (!error && data) {
      return data as BankAccount[];
    }
  }

  // Fallback to localStorage (works offline and before migration 006 is applied)
  return loadLocal<BankAccount>(BANK_ACCOUNTS_KEY);
}

export async function createBankAccount(
  input: {
    account_name: string;
    bank_name: string;
    account_number_last4: string;
    ifsc: string;
    upi_id: string;
  },
  groupId: string | null,
  isDemoMode: boolean,
): Promise<BankAccount> {
  const clean = {
    account_name: input.account_name.trim(),
    bank_name: input.bank_name.trim(),
    account_number_last4: input.account_number_last4.trim().replace(/[^0-9]/g, '').slice(-18),
    ifsc: input.ifsc.trim().toUpperCase(),
    upi_id: input.upi_id.trim(),
  };

  if (!isDemoMode && supabase && groupId) {
    const { data, error } = await supabase
      .from('bank_accounts')
      .insert({ group_id: groupId, ...clean })
      .select('id, group_id, account_name, bank_name, account_number_last4, ifsc, upi_id, created_at, updated_at')
      .single();

    if (!error && data) {
      return data as BankAccount;
    }
  }

  const created: BankAccount = {
    id: `bank-${Date.now()}`,
    group_id: groupId ?? DEMO_GROUP_ID,
    ...clean,
    created_at: new Date().toISOString(),
  };
  const current = loadLocal<BankAccount>(BANK_ACCOUNTS_KEY);
  saveLocal(BANK_ACCOUNTS_KEY, [created, ...current]);
  return created;
}

export async function deleteBankAccount(
  accountId: string,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<void> {
  if (!isDemoMode && supabase && groupId && !accountId.startsWith('bank-')) {
    const { error } = await supabase
      .from('bank_accounts')
      .delete()
      .eq('id', accountId)
      .eq('group_id', groupId);
    if (!error) return;
  }

  const current = loadLocal<BankAccount>(BANK_ACCOUNTS_KEY);
  saveLocal(
    BANK_ACCOUNTS_KEY,
    current.filter((a) => a.id !== accountId),
  );
}

// -----------------------------------------------------------------------------
// Billing Settlements
// -----------------------------------------------------------------------------
export async function fetchSettlements(
  groupId: string | null,
  isDemoMode: boolean,
): Promise<BillingSettlement[]> {
  if (!isDemoMode && supabase && groupId) {
    const { data, error } = await supabase
      .from('billing_settlements')
      .select('*')
      .eq('group_id', groupId)
      .order('billed_on', { ascending: false })
      .order('created_at', { ascending: false });

    if (!error && data) {
      return data as BillingSettlement[];
    }
  }

  return loadLocal<BillingSettlement>(SETTLEMENTS_KEY).sort((a, b) =>
    (b.created_at ?? b.billed_on).localeCompare(a.created_at ?? a.billed_on),
  );
}

export interface SubmitMemberBillInput {
  memberId: string;
  activeLoan: EnrichedLoan | null;
  billedOn: string;
  fullAmount: number;
  savingAmount: number;
  loanInterestAmount: number;
  loanPrincipalAmount: number;
  surplusAmount: number;
  paymentMode: PaymentMode;
  bankAccount: BankAccount | null;
  referenceNo: string;
  status?: SettlementStatus;
  notes: string;
}

export async function submitMemberBill(
  input: SubmitMemberBillInput,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<BillingSettlement> {
  const effectiveGroupId = groupId ?? DEMO_GROUP_ID;
  const savingAmount = roundMoney(Math.max(0, input.savingAmount));
  const loanInterestAmount = roundMoney(Math.max(0, input.loanInterestAmount));
  const loanPrincipalAmount = roundMoney(Math.max(0, input.loanPrincipalAmount));
  const totalLoanRepayment = roundMoney(loanInterestAmount + loanPrincipalAmount);
  const surplusAmount = roundMoney(Math.max(0, input.surplusAmount));
  const fullAmount = roundMoney(Math.max(0, input.fullAmount));

  // 1. Save member saving entry (upserted by meeting date + member)
  if (savingAmount > 0) {
    await saveMeetingSavings(
      input.billedOn,
      '',
      [{ memberId: input.memberId, paid: true, amount: savingAmount }],
      effectiveGroupId,
      isDemoMode,
    );
  }

  // 2. Record loan repayment (reducing balance; auto-closes loan if balance hits 0)
  if (input.activeLoan && totalLoanRepayment > 0) {
    if (isDemoMode) {
      await recordRepayment(
        input.activeLoan,
        {
          principalPart: loanPrincipalAmount,
          interestPart: loanInterestAmount,
          paidOn: input.billedOn,
        },
        effectiveGroupId,
        true,
      );
    } else if (supabase && groupId) {
      // Insert exact treasurer-reviewed split so it matches the settlement receipt 1:1
      const { error: repErr } = await supabase.from('loan_repayments').insert({
        loan_id: input.activeLoan.id,
        amount: totalLoanRepayment,
        principal_part: loanPrincipalAmount,
        interest_part: loanInterestAmount,
        paid_on: input.billedOn,
      } satisfies Omit<LoanRepayment, 'id' | 'created_at'>);
      if (repErr) throw new Error(repErr.message);

      if (input.activeLoan.remainingBalance - loanPrincipalAmount <= 0.01) {
        await supabase
          .from('loans')
          .update({ status: 'closed' })
          .eq('id', input.activeLoan.id)
          .eq('group_id', groupId);
      }
    }
  }

  // 3. Create settlement receipt
  const payload = {
    group_id: effectiveGroupId,
    member_id: input.memberId,
    loan_id: input.activeLoan && totalLoanRepayment > 0 ? input.activeLoan.id : null,
    billed_on: input.billedOn,
    full_amount: fullAmount,
    saving_amount: savingAmount,
    loan_interest_amount: loanInterestAmount,
    loan_principal_amount: loanPrincipalAmount,
    surplus_amount: surplusAmount,
    payment_mode: input.paymentMode,
    bank_account_id:
      input.paymentMode === 'non_cash' && input.bankAccount && !input.bankAccount.id.startsWith('bank-')
        ? input.bankAccount.id
        : null,
    bank_account_label:
      input.paymentMode === 'non_cash' && input.bankAccount
        ? formatBankAccountLabel(input.bankAccount)
        : '',
    reference_no: input.paymentMode === 'non_cash' ? input.referenceNo.trim() : '',
    status: (input.status ?? 'pending') as SettlementStatus,
    notes: input.notes.trim(),
  };

  if (!isDemoMode && supabase && groupId) {
    const { data, error } = await supabase
      .from('billing_settlements')
      .insert(payload)
      .select('*')
      .single();

    if (!error && data) {
      return data as BillingSettlement;
    }
  }

  const localRecord: BillingSettlement = {
    id: `settle-${Date.now()}`,
    ...payload,
    created_at: new Date().toISOString(),
  };
  const current = loadLocal<BillingSettlement>(SETTLEMENTS_KEY);
  saveLocal(SETTLEMENTS_KEY, [localRecord, ...current]);
  return localRecord;
}

export async function settleBills(
  ids: string[],
  paymentMode: PaymentMode,
  bankAccount: BankAccount | null,
  referenceNo: string,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<void> {
  if (ids.length === 0) return;
  const updateFields = {
    status: 'settled' as SettlementStatus,
    payment_mode: paymentMode,
    bank_account_id:
      paymentMode === 'non_cash' && bankAccount && !bankAccount.id.startsWith('bank-')
        ? bankAccount.id
        : null,
    bank_account_label:
      paymentMode === 'non_cash' && bankAccount ? formatBankAccountLabel(bankAccount) : '',
    reference_no: paymentMode === 'non_cash' ? referenceNo.trim() : '',
  };

  if (!isDemoMode && supabase && groupId) {
    const remoteIds = ids.filter((id) => !id.startsWith('settle-'));
    if (remoteIds.length > 0) {
      const { error } = await supabase
        .from('billing_settlements')
        .update(updateFields)
        .in('id', remoteIds)
        .eq('group_id', groupId);
      if (error) {
        // Fallback to localStorage if migration 006 isn't applied yet
        console.warn('Settlement update fallback:', error.message);
      }
    }
  }

  const idSet = new Set(ids);
  const current = loadLocal<BillingSettlement>(SETTLEMENTS_KEY);
  saveLocal(
    SETTLEMENTS_KEY,
    current.map((s) => (idSet.has(s.id) ? { ...s, ...updateFields } : s)),
  );
}

export async function updateSettlementStatus(
  id: string,
  status: SettlementStatus,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<void> {
  if (!isDemoMode && supabase && groupId && !id.startsWith('settle-')) {
    const { error } = await supabase
      .from('billing_settlements')
      .update({ status })
      .eq('id', id)
      .eq('group_id', groupId);
    if (!error) return;
  }

  const current = loadLocal<BillingSettlement>(SETTLEMENTS_KEY);
  saveLocal(
    SETTLEMENTS_KEY,
    current.map((s) => (s.id === id ? { ...s, status } : s)),
  );
}

export async function deleteSettlement(
  id: string,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<void> {
  if (!isDemoMode && supabase && groupId && !id.startsWith('settle-')) {
    const { error } = await supabase
      .from('billing_settlements')
      .delete()
      .eq('id', id)
      .eq('group_id', groupId);
    if (!error) return;
  }

  const current = loadLocal<BillingSettlement>(SETTLEMENTS_KEY);
  saveLocal(
    SETTLEMENTS_KEY,
    current.filter((s) => s.id !== id),
  );
}

