import {
  INITIAL_DEMO_LOANS,
  INITIAL_DEMO_MEETINGS,
  INITIAL_DEMO_MEMBERS,
  INITIAL_DEMO_REPAYMENTS,
  INITIAL_DEMO_SAVINGS,
} from '../../lib/demoData';
import { getNextAuctionDate } from '../../lib/format';
import { computeLoanBalance } from '../../lib/interest';
import { fetchAllRows, supabase } from '../../lib/supabase';
import type {
  Loan,
  LoanDisbursement,
  LoanRepayment,
  Meeting,
  Member,
  SavingsEntry,
} from '../../types/database';

export interface ActivityItem {
  id: string;
  kind: 'saving' | 'loan_issued' | 'loan_requested' | 'repayment';
  date: string;
  amount: number;
  memberNameTa: string;
  memberNameEn: string;
  extra?: string;
}

export interface GroupReportDataset {
  members: Member[];
  meetings: Meeting[];
  savings: SavingsEntry[];
  loans: Loan[];
  repayments: LoanRepayment[];
  totalSavings: number;
  totalLoanBalance: number;
  activeMemberCount: number;
  activeLoanCount: number;
  requestedLoanCount: number;
  latestMeetingDate: string | null;
  nextMeetingDate: string | null;
  recentActivity: ActivityItem[];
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

export async function fetchGroupDataset(
  groupId: string | null,
  isDemoMode: boolean,
): Promise<GroupReportDataset> {
  let members: Member[] = [];
  let meetings: Meeting[] = [];
  let savings: SavingsEntry[] = [];
  let loans: Loan[] = [];
  let repayments: LoanRepayment[] = [];
  let disbursements: LoanDisbursement[] = [];

  if (isDemoMode) {
    members = loadDemoList('shg_demo_members_v1', INITIAL_DEMO_MEMBERS);
    meetings = loadDemoList('shg_demo_meetings_v1', INITIAL_DEMO_MEETINGS);
    savings = loadDemoList('shg_demo_savings_v1', INITIAL_DEMO_SAVINGS);
    loans = loadDemoList('shg_demo_loans_v1', INITIAL_DEMO_LOANS);
    repayments = loadDemoList('shg_demo_repayments_v1', INITIAL_DEMO_REPAYMENTS);
  } else {
    if (!supabase || !groupId) {
      return {
        members: [],
        meetings: [],
        savings: [],
        loans: [],
        repayments: [],
        totalSavings: 0,
        totalLoanBalance: 0,
        activeMemberCount: 0,
        activeLoanCount: 0,
        requestedLoanCount: 0,
        latestMeetingDate: null,
        nextMeetingDate: null,
        recentActivity: [],
      };
    }

    const client = supabase;

    // Paginate every table past PostgREST's 1,000-row default cap so dashboard totals stay exact
    const [membersData, meetingsData, savingsData, loansData] = await Promise.all([
      fetchAllRows<Member>((from, to) =>
        client
          .from('members')
          .select('*')
          .eq('group_id', groupId)
          .order('name_en', { ascending: true })
          .range(from, to),
      ),
      fetchAllRows<Meeting>((from, to) =>
        client
          .from('meetings')
          .select('id, group_id, meeting_date, venue, minutes')
          .eq('group_id', groupId)
          .order('meeting_date', { ascending: false })
          .range(from, to),
      ),
      fetchAllRows<SavingsEntry>((from, to) =>
        client
          .from('savings')
          .select('id, group_id, member_id, meeting_id, amount, paid_on')
          .eq('group_id', groupId)
          .order('paid_on', { ascending: false })
          .order('id', { ascending: true })
          .range(from, to),
      ),
      fetchAllRows<Loan>((from, to) =>
        client
          .from('loans')
          .select('id, group_id, member_id, principal, interest_pct, term_months, issued_on, status, purpose')
          .eq('group_id', groupId)
          .order('issued_on', { ascending: false })
          .order('id', { ascending: true })
          .range(from, to),
      ),
    ]);

    members = [...membersData].sort((a, b) => {
      const aNo = a.member_no ?? Number.MAX_SAFE_INTEGER;
      const bNo = b.member_no ?? Number.MAX_SAFE_INTEGER;
      if (aNo !== bNo) return aNo - bNo;
      return a.name_en.localeCompare(b.name_en);
    });
    meetings = meetingsData;
    savings = savingsData;
    loans = loansData;

    const loanIds = loans.map((l) => l.id);
    if (loanIds.length > 0) {
      const [repData, disbData] = await Promise.all([
        fetchAllRows<LoanRepayment>((from, to) =>
          client
            .from('loan_repayments')
            .select('id, loan_id, amount, principal_part, interest_part, paid_on')
            .in('loan_id', loanIds)
            .order('paid_on', { ascending: false })
            .order('id', { ascending: true })
            .range(from, to),
        ),
        client
          .from('loan_disbursements')
          .select('id, loan_id, amount, disbursed_on, note')
          .in('loan_id', loanIds)
          .then((res) => (res.error ? [] : ((res.data ?? []) as LoanDisbursement[]))),
      ]);
      repayments = repData;
      disbursements = disbData;
    }
  }

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const loanMap = new Map(loans.map((l) => [l.id, l]));

  const totalSavings = savings.reduce((sum, s) => sum + Number(s.amount), 0);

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

  let totalLoanBalance = 0;
  let activeLoanCount = 0;
  let requestedLoanCount = 0;

  for (const loan of loans) {
    if (loan.status === 'active') {
      activeLoanCount += 1;
      const summary = computeLoanBalance(
        loan.principal,
        repsByLoan.get(loan.id) ?? [],
        disbByLoan.get(loan.id),
      );
      totalLoanBalance += summary.remainingBalance;
    } else if (loan.status === 'requested') {
      requestedLoanCount += 1;
    }
  }

  const sortedMeetings = [...meetings].sort((a, b) =>
    b.meeting_date.localeCompare(a.meeting_date),
  );
  const latestMeetingDate = sortedMeetings[0]?.meeting_date ?? null;
  // Every month auction date is the 10th
  const nextMeetingDate = getNextAuctionDate();

  const activity: ActivityItem[] = [];

  for (const s of savings) {
    const m = memberMap.get(s.member_id);
    activity.push({
      id: `act-sav-${s.id}`,
      kind: 'saving',
      date: s.paid_on,
      amount: Number(s.amount),
      memberNameTa: m?.name_ta ?? '—',
      memberNameEn: m?.name_en ?? '—',
    });
  }

  for (const r of repayments) {
    const loan = loanMap.get(r.loan_id);
    const m = loan ? memberMap.get(loan.member_id) : undefined;
    activity.push({
      id: `act-rep-${r.id}`,
      kind: 'repayment',
      date: r.paid_on,
      amount: Number(r.amount),
      memberNameTa: m?.name_ta ?? '—',
      memberNameEn: m?.name_en ?? '—',
    });
  }

  for (const l of loans) {
    const m = memberMap.get(l.member_id);
    activity.push({
      id: `act-loan-${l.id}`,
      kind: l.status === 'requested' ? 'loan_requested' : 'loan_issued',
      date: l.issued_on,
      amount: Number(l.principal),
      memberNameTa: m?.name_ta ?? '—',
      memberNameEn: m?.name_en ?? '—',
      extra: l.purpose,
    });
  }

  activity.sort((a, b) => b.date.localeCompare(a.date));

  return {
    members,
    meetings: sortedMeetings,
    savings,
    loans,
    repayments,
    totalSavings: Math.round(totalSavings * 100) / 100,
    totalLoanBalance: Math.round(totalLoanBalance * 100) / 100,
    activeMemberCount: members.filter((m) => m.status === 'active').length,
    activeLoanCount,
    requestedLoanCount,
    latestMeetingDate,
    nextMeetingDate,
    recentActivity: activity.slice(0, 8),
  };
}

