import {
  DEMO_GROUP_ID,
  INITIAL_DEMO_LOANS,
  INITIAL_DEMO_MEMBERS,
  INITIAL_DEMO_REPAYMENTS,
} from '../../lib/demoData';
import {
  computeLoanBalance,
  roundMoney,
  type LoanBalanceSummary,
  type RepaymentSplit,
} from '../../lib/interest';
import { fetchAllRows, supabase } from '../../lib/supabase';
import type { Loan, LoanDisbursement, LoanRepayment, Member } from '../../types/database';
import type { LoanFormValues } from './schema';

const DEMO_LOANS_KEY = 'shg_demo_loans_v1';
const DEMO_REPAYMENTS_KEY = 'shg_demo_repayments_v1';
const DEMO_MEMBERS_KEY = 'shg_demo_members_v1';

export interface EnrichedLoan extends Loan, LoanBalanceSummary {
  member: Member | null;
  disbursements: LoanDisbursement[];
  repayments: LoanRepayment[];
}

export interface RepaymentInput {
  principalPart: number;
  interestPart: number;
  paidOn: string;
  note?: string;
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
  let disbursements: LoanDisbursement[] = [];
  let members: Member[] = [];

  if (isDemoMode) {
    loans = loadDemoList(DEMO_LOANS_KEY, INITIAL_DEMO_LOANS);
    repayments = loadDemoList(DEMO_REPAYMENTS_KEY, INITIAL_DEMO_REPAYMENTS);
    members = loadDemoList(DEMO_MEMBERS_KEY, INITIAL_DEMO_MEMBERS);
  } else {
    if (!supabase || !groupId) return [];
    const client = supabase;
    const [loansData, membersData] = await Promise.all([
      fetchAllRows<Loan>((from, to) =>
        client
          .from('loans')
          .select('id, group_id, member_id, principal, interest_pct, term_months, issued_on, status, purpose, created_at, updated_at')
          .eq('group_id', groupId)
          .order('issued_on', { ascending: false })
          .order('id', { ascending: true })
          .range(from, to),
      ),
      fetchAllRows<Member>((from, to) =>
        client
          .from('members')
          .select('*')
          .eq('group_id', groupId)
          .order('id', { ascending: true })
          .range(from, to),
      ),
    ]);

    loans = loansData;
    members = membersData;

    const loanIds = loans.map((l) => l.id);
    if (loanIds.length > 0) {
      const [repData, disbData] = await Promise.all([
        fetchAllRows<LoanRepayment>((from, to) =>
          client
            .from('loan_repayments')
            .select('*')
            .in('loan_id', loanIds)
            .order('paid_on', { ascending: false })
            .order('id', { ascending: true })
            .range(from, to),
        ),
        client
          .from('loan_disbursements')
          .select('*')
          .in('loan_id', loanIds)
          .order('disbursed_on', { ascending: true })
          .then((res) => (res.error ? [] : ((res.data ?? []) as LoanDisbursement[]))),
      ]);
      repayments = repData;
      disbursements = disbData;
    }
  }

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const repsByLoan = new Map<string, LoanRepayment[]>();
  for (const r of repayments) {
    const arr = repsByLoan.get(r.loan_id) ?? [];
    arr.push(r);
    repsByLoan.set(r.loan_id, arr);
  }
  const disbByLoan = new Map<string, LoanDisbursement[]>();
  for (const d of disbursements) {
    const arr = disbByLoan.get(d.loan_id) ?? [];
    arr.push(d);
    disbByLoan.set(d.loan_id, arr);
  }

  return [...loans]
    .sort((a, b) => {
      const aMemberNo = memberMap.get(a.member_id)?.member_no ?? Number.MAX_SAFE_INTEGER;
      const bMemberNo = memberMap.get(b.member_id)?.member_no ?? Number.MAX_SAFE_INTEGER;
      if (aMemberNo !== bMemberNo) return aMemberNo - bMemberNo;
      return b.issued_on.localeCompare(a.issued_on);
    })
    .map((loan) => {
      const loanRepayments = (repsByLoan.get(loan.id) ?? []).sort((a, b) =>
        b.paid_on.localeCompare(a.paid_on),
      );
      const loanDisb = (disbByLoan.get(loan.id) ?? []).sort((a, b) =>
        a.disbursed_on.localeCompare(b.disbursed_on),
      );
      const balance = computeLoanBalance(loan.principal, loanRepayments, loanDisb);
      const totalPrincipal =
        loanDisb.length > 0
          ? roundMoney(loanDisb.reduce((sum, d) => sum + Number(d.amount), 0))
          : Number(loan.principal);
      return {
        ...loan,
        principal: totalPrincipal,
        ...balance,
        member: memberMap.get(loan.member_id) ?? null,
        disbursements: loanDisb,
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

export async function updateLoan(
  loanId: string,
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
    const current = loadDemoList(DEMO_LOANS_KEY, INITIAL_DEMO_LOANS);
    const idx = current.findIndex((l) => l.id === loanId);
    if (idx === -1) throw new Error('Loan not found');
    const updated: Loan = { ...current[idx], ...payload };
    const next = [...current];
    next[idx] = updated;
    saveDemoList(DEMO_LOANS_KEY, next);
    return updated;
  }

  if (!supabase || !groupId) throw new Error('Not connected to a group');

  const { data, error } = await supabase
    .from('loans')
    .update(payload)
    .eq('id', loanId)
    .eq('group_id', groupId)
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

async function syncLoanStatusAfterChange(
  loanId: string,
  principal: number,
  disbursements: LoanDisbursement[],
  groupId: string | null,
  isDemoMode: boolean,
): Promise<boolean> {
  if (isDemoMode) {
    const reps = loadDemoList(DEMO_REPAYMENTS_KEY, INITIAL_DEMO_REPAYMENTS).filter(
      (r) => r.loan_id === loanId,
    );
    const summary = computeLoanBalance(principal, reps, disbursements);
    const loans = loadDemoList(DEMO_LOANS_KEY, INITIAL_DEMO_LOANS);
    saveDemoList(
      DEMO_LOANS_KEY,
      loans.map((l) =>
        l.id === loanId && l.status !== 'requested'
          ? { ...l, status: summary.isClosed ? ('closed' as const) : ('active' as const) }
          : l,
      ),
    );
    return summary.isClosed;
  }

  if (!supabase || !groupId) return false;
  const { data: repsData } = await supabase
    .from('loan_repayments')
    .select('principal_part, interest_part')
    .eq('loan_id', loanId);
  const summary = computeLoanBalance(
    principal,
    (repsData ?? []) as Array<{ principal_part: number; interest_part: number }>,
    disbursements,
  );
  await supabase
    .from('loans')
    .update({ status: summary.isClosed ? 'closed' : 'active' })
    .eq('id', loanId)
    .eq('group_id', groupId);
  return summary.isClosed;
}

export async function recordRepayment(
  loan: EnrichedLoan,
  input: RepaymentInput,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<RepaymentSplit> {
  const principalPart = Math.max(0, roundMoney(input.principalPart));
  const interestPart = Math.max(0, roundMoney(input.interestPart));
  const appliedAmount = roundMoney(principalPart + interestPart);

  if (appliedAmount <= 0) {
    throw new Error('Repayment amount must be greater than zero');
  }

  const newBalance = Math.max(0, roundMoney(loan.remainingBalance - principalPart));
  const shouldClose = newBalance <= 0.01;
  const note = (input.note ?? '').trim();

  if (isDemoMode) {
    const reps = loadDemoList(DEMO_REPAYMENTS_KEY, INITIAL_DEMO_REPAYMENTS);
    const newRep: LoanRepayment = {
      id: `demo-rep-${Date.now()}`,
      loan_id: loan.id,
      amount: appliedAmount,
      principal_part: principalPart,
      interest_part: interestPart,
      paid_on: input.paidOn,
      note,
    };
    saveDemoList(DEMO_REPAYMENTS_KEY, [newRep, ...reps]);
    await syncLoanStatusAfterChange(loan.id, loan.principal, loan.disbursements, groupId, true);

    return {
      interestDue: interestPart,
      interestPart,
      principalPart,
      appliedAmount,
      newBalance: shouldClose ? 0 : newBalance,
      shouldClose,
    };
  }

  if (!supabase || !groupId) throw new Error('Not connected to a group');

  // Insert exact split (computed from historical entry-date balance or edited by admin)
  const payload = {
    loan_id: loan.id,
    amount: appliedAmount,
    principal_part: principalPart,
    interest_part: interestPart,
    paid_on: input.paidOn,
    note,
  };

  let { error: insertErr } = await supabase.from('loan_repayments').insert(payload);
  if (insertErr && insertErr.message.includes('note')) {
    const { note: _unused, ...fallback } = payload;
    void _unused;
    const retry = await supabase.from('loan_repayments').insert(fallback);
    insertErr = retry.error;
  }

  if (insertErr) throw new Error(insertErr.message);

  const isClosed = await syncLoanStatusAfterChange(
    loan.id,
    loan.principal,
    loan.disbursements,
    groupId,
    false,
  );

  return {
    interestDue: interestPart,
    interestPart,
    principalPart,
    appliedAmount,
    newBalance: isClosed ? 0 : newBalance,
    shouldClose: isClosed,
  };
}

export async function updateRepayment(
  loan: EnrichedLoan,
  repaymentId: string,
  input: RepaymentInput,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<boolean> {
  const principalPart = Math.max(0, roundMoney(input.principalPart));
  const interestPart = Math.max(0, roundMoney(input.interestPart));
  const amount = roundMoney(principalPart + interestPart);

  if (amount <= 0) {
    throw new Error('Repayment amount must be greater than zero');
  }

  const note = (input.note ?? '').trim();

  if (isDemoMode) {
    const reps = loadDemoList(DEMO_REPAYMENTS_KEY, INITIAL_DEMO_REPAYMENTS);
    const updated = reps.map((r) =>
      r.id === repaymentId
        ? {
            ...r,
            amount,
            principal_part: principalPart,
            interest_part: interestPart,
            paid_on: input.paidOn,
            note,
          }
        : r,
    );
    saveDemoList(DEMO_REPAYMENTS_KEY, updated);
    return syncLoanStatusAfterChange(loan.id, loan.principal, loan.disbursements, groupId, true);
  }

  if (!supabase || !groupId) throw new Error('Not connected to a group');

  const payload = {
    amount,
    principal_part: principalPart,
    interest_part: interestPart,
    paid_on: input.paidOn,
    note,
  };

  let { error } = await supabase
    .from('loan_repayments')
    .update(payload)
    .eq('id', repaymentId)
    .eq('loan_id', loan.id);

  if (error && error.message.includes('note')) {
    const { note: _unused, ...fallback } = payload;
    void _unused;
    const retry = await supabase
      .from('loan_repayments')
      .update(fallback)
      .eq('id', repaymentId)
      .eq('loan_id', loan.id);
    error = retry.error;
  }

  if (error) throw new Error(error.message);

  return syncLoanStatusAfterChange(loan.id, loan.principal, loan.disbursements, groupId, false);
}

export async function deleteRepayment(
  loan: EnrichedLoan,
  repaymentId: string,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<boolean> {
  if (isDemoMode) {
    const reps = loadDemoList(DEMO_REPAYMENTS_KEY, INITIAL_DEMO_REPAYMENTS);
    saveDemoList(
      DEMO_REPAYMENTS_KEY,
      reps.filter((r) => r.id !== repaymentId),
    );
    return syncLoanStatusAfterChange(loan.id, loan.principal, loan.disbursements, groupId, true);
  }

  if (!supabase || !groupId) throw new Error('Not connected to a group');

  const { error } = await supabase
    .from('loan_repayments')
    .delete()
    .eq('id', repaymentId)
    .eq('loan_id', loan.id);

  if (error) throw new Error(error.message);

  return syncLoanStatusAfterChange(loan.id, loan.principal, loan.disbursements, groupId, false);
}
