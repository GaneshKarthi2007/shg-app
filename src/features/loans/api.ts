import {
  DEMO_GROUP_ID,
  INITIAL_DEMO_LOANS,
  INITIAL_DEMO_MEMBERS,
  INITIAL_DEMO_REPAYMENTS,
} from '../../lib/demoData';
import {
  computeLoanBalance,
  splitReducingBalanceRepayment,
  type LoanBalanceSummary,
  type RepaymentSplit,
} from '../../lib/interest';
import { supabase } from '../../lib/supabase';
import type { Loan, LoanRepayment, Member } from '../../types/database';
import type { LoanFormValues } from './schema';

const DEMO_LOANS_KEY = 'shg_demo_loans_v1';
const DEMO_REPAYMENTS_KEY = 'shg_demo_repayments_v1';
const DEMO_MEMBERS_KEY = 'shg_demo_members_v1';

export interface EnrichedLoan extends Loan, LoanBalanceSummary {
  member: Member | null;
  repayments: LoanRepayment[];
}

function loadDemoList<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as T[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return fallback;
}

function saveDemoList<T>(key: string, value: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage write errors
  }
}

export async function fetchLoansWithDetails(
  groupId: string | null,
  isDemoMode: boolean,
): Promise<EnrichedLoan[]> {
  let loans: Loan[] = [];
  let repayments: LoanRepayment[] = [];
  let members: Member[] = [];

  if (isDemoMode) {
    loans = loadDemoList(DEMO_LOANS_KEY, INITIAL_DEMO_LOANS);
    repayments = loadDemoList(DEMO_REPAYMENTS_KEY, INITIAL_DEMO_REPAYMENTS);
    members = loadDemoList(DEMO_MEMBERS_KEY, INITIAL_DEMO_MEMBERS);
  } else {
    if (!supabase || !groupId) return [];
    const [loansRes, membersRes] = await Promise.all([
      supabase
        .from('loans')
        .select('id, group_id, member_id, principal, interest_pct, term_months, issued_on, status, purpose, created_at, updated_at')
        .eq('group_id', groupId)
        .order('issued_on', { ascending: false }),
      supabase
        .from('members')
        .select('id, group_id, name_ta, name_en, phone, joined_on, status, photo_url, id_last4')
        .eq('group_id', groupId),
    ]);

    if (loansRes.error) throw new Error(loansRes.error.message);
    if (membersRes.error) throw new Error(membersRes.error.message);

    loans = (loansRes.data ?? []) as Loan[];
    members = (membersRes.data ?? []) as Member[];

    const loanIds = loans.map((l) => l.id);
    if (loanIds.length > 0) {
      const repRes = await supabase
        .from('loan_repayments')
        .select('id, loan_id, amount, principal_part, interest_part, paid_on, created_at')
        .in('loan_id', loanIds)
        .order('paid_on', { ascending: false });
      if (repRes.error) throw new Error(repRes.error.message);
      repayments = (repRes.data ?? []) as LoanRepayment[];
    }
  }

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const repsByLoan = new Map<string, LoanRepayment[]>();
  for (const r of repayments) {
    const arr = repsByLoan.get(r.loan_id) ?? [];
    arr.push(r);
    repsByLoan.set(r.loan_id, arr);
  }

  return [...loans]
    .sort((a, b) => b.issued_on.localeCompare(a.issued_on))
    .map((loan) => {
      const loanRepayments = (repsByLoan.get(loan.id) ?? []).sort((a, b) =>
        b.paid_on.localeCompare(a.paid_on),
      );
      const balance = computeLoanBalance(loan.principal, loanRepayments);
      return {
        ...loan,
        ...balance,
        member: memberMap.get(loan.member_id) ?? null,
        repayments: loanRepayments,
      };
    });
}

export async function createLoan(
  values: LoanFormValues,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<Loan> {
  const payload = {
    member_id: values.member_id,
    principal: Math.round(values.principal * 100) / 100,
    interest_pct: Math.round(values.interest_pct * 100) / 100,
    term_months: Math.floor(values.term_months),
    issued_on: values.issued_on,
    status: values.status,
    purpose: values.purpose.trim(),
  };

  if (isDemoMode) {
    const created: Loan = {
      id: `demo-loan-${Date.now()}`,
      group_id: groupId ?? DEMO_GROUP_ID,
      ...payload,
    };
    const current = loadDemoList(DEMO_LOANS_KEY, INITIAL_DEMO_LOANS);
    saveDemoList(DEMO_LOANS_KEY, [created, ...current]);
    return created;
  }

  if (!supabase || !groupId) throw new Error('Not connected to a group');

  const { data, error } = await supabase
    .from('loans')
    .insert({ group_id: groupId, ...payload })
    .select('id, group_id, member_id, principal, interest_pct, term_months, issued_on, status, purpose, created_at, updated_at')
    .single();

  if (error) throw new Error(error.message);
  return data as Loan;
}

export async function approveLoanRequest(
  loanId: string,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);

  if (isDemoMode) {
    const loans = loadDemoList(DEMO_LOANS_KEY, INITIAL_DEMO_LOANS);
    const updated = loans.map((l) =>
      l.id === loanId ? { ...l, status: 'active' as const, issued_on: today } : l,
    );
    saveDemoList(DEMO_LOANS_KEY, updated);
    return;
  }

  if (!supabase || !groupId) throw new Error('Not connected to a group');
  const { error } = await supabase
    .from('loans')
    .update({ status: 'active', issued_on: today })
    .eq('id', loanId)
    .eq('group_id', groupId);

  if (error) throw new Error(error.message);
}

export async function deleteLoan(
  loanId: string,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<void> {
  if (isDemoMode) {
    const loans = loadDemoList(DEMO_LOANS_KEY, INITIAL_DEMO_LOANS);
    const reps = loadDemoList(DEMO_REPAYMENTS_KEY, INITIAL_DEMO_REPAYMENTS);
    saveDemoList(DEMO_LOANS_KEY, loans.filter((l) => l.id !== loanId));
    saveDemoList(DEMO_REPAYMENTS_KEY, reps.filter((r) => r.loan_id !== loanId));
    return;
  }

  if (!supabase || !groupId) throw new Error('Not connected to a group');
  const { error } = await supabase
    .from('loans')
    .delete()
    .eq('id', loanId)
    .eq('group_id', groupId);

  if (error) throw new Error(error.message);
}

export async function recordRepayment(
  loan: EnrichedLoan,
  amount: number,
  paidOn: string,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<RepaymentSplit> {
  const split = splitReducingBalanceRepayment(
    loan.remainingBalance,
    loan.interest_pct,
    amount,
  );

  if (split.appliedAmount <= 0) {
    throw new Error('Repayment amount must be greater than zero');
  }

  if (isDemoMode) {
    const reps = loadDemoList(DEMO_REPAYMENTS_KEY, INITIAL_DEMO_REPAYMENTS);
    const newRep: LoanRepayment = {
      id: `demo-rep-${Date.now()}`,
      loan_id: loan.id,
      amount: split.appliedAmount,
      principal_part: split.principalPart,
      interest_part: split.interestPart,
      paid_on: paidOn,
    };
    saveDemoList(DEMO_REPAYMENTS_KEY, [newRep, ...reps]);

    if (split.shouldClose) {
      const loans = loadDemoList(DEMO_LOANS_KEY, INITIAL_DEMO_LOANS);
      saveDemoList(
        DEMO_LOANS_KEY,
        loans.map((l) => (l.id === loan.id ? { ...l, status: 'closed' as const } : l)),
      );
    }

    return split;
  }

  if (!supabase || !groupId) throw new Error('Not connected to a group');

  // Prefer atomic transactional RPC from 004_backend_logic.sql
  const rpcRes = await supabase.rpc('record_loan_repayment', {
    p_loan_id: loan.id,
    p_amount: amount,
    p_paid_on: paidOn,
  });

  if (!rpcRes.error && rpcRes.data) {
    const d = rpcRes.data as {
      interest_part: number;
      principal_part: number;
      new_balance: number;
      status: string;
    };
    return {
      interestDue: split.interestDue,
      interestPart: Number(d.interest_part),
      principalPart: Number(d.principal_part),
      appliedAmount: Number(d.interest_part) + Number(d.principal_part),
      newBalance: Number(d.new_balance),
      shouldClose: d.status === 'closed',
    };
  }

  // Fallback direct insert (DB trigger trg_sync_loan_status_on_repayment closes loan at 0)
  const { error: insertErr } = await supabase.from('loan_repayments').insert({
    loan_id: loan.id,
    amount: split.appliedAmount,
    principal_part: split.principalPart,
    interest_part: split.interestPart,
    paid_on: paidOn,
  });

  if (insertErr) throw new Error(insertErr.message);

  if (split.shouldClose) {
    await supabase
      .from('loans')
      .update({ status: 'closed' })
      .eq('id', loan.id)
      .eq('group_id', groupId);
  }

  return split;
}

