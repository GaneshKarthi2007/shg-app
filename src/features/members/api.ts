import {
  DEMO_GROUP_ID,
  INITIAL_DEMO_ATTENDANCE,
  INITIAL_DEMO_LOANS,
  INITIAL_DEMO_MEETINGS,
  INITIAL_DEMO_MEMBERS,
  INITIAL_DEMO_REPAYMENTS,
  INITIAL_DEMO_SAVINGS,
} from '../../lib/demoData';
import { fetchAllRows, supabase } from '../../lib/supabase';
import type {
  Attendance,
  Loan,
  LoanDisbursement,
  LoanRepayment,
  Meeting,
  Member,
  SavingsEntry,
} from '../../types/database';
import type { MemberFormValues } from './schema';

const DEMO_MEMBERS_KEY = 'shg_demo_members_v1';
const LOCAL_SUSPENSE_KEY = 'shg_member_suspense_fallback_v1';
const LOCAL_BANK_KEY = 'shg_member_bank_fallback_v1';

interface MemberBankCache {
  bank_name: string;
  bank_account_no: string;
  bank_ifsc: string;
  upi_id: string;
}

function readMap<T>(key: string): Record<string, T> {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, T>;
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

function writeMap<T>(key: string, map: Record<string, T>): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function enrichMemberExtras(member: Member): Member {
  const suspenseMap = readMap<number>(LOCAL_SUSPENSE_KEY);
  const bankMap = readMap<MemberBankCache>(LOCAL_BANK_KEY);
  const cachedBank = bankMap[member.id];
  return {
    ...member,
    suspense_amount:
      typeof member.suspense_amount === 'number'
        ? Number(member.suspense_amount)
        : suspenseMap[member.id] ?? 0,
    bank_name: member.bank_name || cachedBank?.bank_name || '',
    bank_account_no: member.bank_account_no || cachedBank?.bank_account_no || '',
    bank_ifsc: member.bank_ifsc || cachedBank?.bank_ifsc || '',
    upi_id: member.upi_id || cachedBank?.upi_id || '',
  };
}

/**
 * Adds or subtracts a member's suspense balance (clamped >= 0).
 * Works both with Supabase (`members.suspense_amount`) and gracefully via
 * localStorage cache if the DB column migration hasn't been executed yet.
 */
export async function adjustMemberSuspense(
  memberId: string,
  deltaAmount: number,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<number> {
  const delta = Math.round(deltaAmount * 100) / 100;
  if (Math.abs(delta) < 0.01) return 0;

  if (isDemoMode || !supabase || !groupId) {
    const current = loadDemoMembers();
    const idx = current.findIndex((m) => m.id === memberId);
    if (idx === -1) return 0;
    const prev = Number(current[idx].suspense_amount ?? 0);
    const next = Math.max(0, Math.round((prev + delta) * 100) / 100);
    const updated = [...current];
    updated[idx] = { ...updated[idx], suspense_amount: next };
    saveDemoMembers(updated);
    return next;
  }

  const { data: row, error: fetchErr } = await supabase
    .from('members')
    .select('suspense_amount')
    .eq('id', memberId)
    .eq('group_id', groupId)
    .maybeSingle();

  if (fetchErr) {
    // Column not migrated yet — store in local cache so billing never crashes
    const map = readMap<number>(LOCAL_SUSPENSE_KEY);
    const next = Math.max(0, Math.round(((map[memberId] ?? 0) + delta) * 100) / 100);
    map[memberId] = next;
    writeMap(LOCAL_SUSPENSE_KEY, map);
    return next;
  }

  const currentVal = Number((row as { suspense_amount?: number } | null)?.suspense_amount ?? 0);
  const nextVal = Math.max(0, Math.round((currentVal + delta) * 100) / 100);

  const { error: updateErr } = await supabase
    .from('members')
    .update({ suspense_amount: nextVal })
    .eq('id', memberId)
    .eq('group_id', groupId);

  if (updateErr) {
    const map = readMap<number>(LOCAL_SUSPENSE_KEY);
    map[memberId] = nextVal;
    writeMap(LOCAL_SUSPENSE_KEY, map);
  }
  return nextVal;
}

export interface MemberSummary extends Member {
  totalSavings: number;
  activeLoanBalance: number;
  hasLoanDue: boolean;
}

export interface MemberLoanDetail extends Loan {
  disbursements: LoanDisbursement[];
  repayments: LoanRepayment[];
  repaidPrincipal: number;
  repaidInterest: number;
  remainingBalance: number;
}

export interface MemberPassbook {
  member: Member;
  totalSavings: number;
  activeLoanBalance: number;
  attendedCount: number;
  totalMeetings: number;
  savings: Array<SavingsEntry & { meeting_date?: string; venue?: string }>;
  loans: MemberLoanDetail[];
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

function loadDemoMembers(): Member[] {
  return loadDemoList(DEMO_MEMBERS_KEY, INITIAL_DEMO_MEMBERS);
}

function saveDemoMembers(members: Member[]): void {
  try {
    window.localStorage.setItem(DEMO_MEMBERS_KEY, JSON.stringify(members));
  } catch {
    // Ignore storage write errors
  }
}

function sortMembers(list: Member[]): Member[] {
  return [...list].sort((a, b) => {
    const aNo = a.member_no ?? Number.MAX_SAFE_INTEGER;
    const bNo = b.member_no ?? Number.MAX_SAFE_INTEGER;
    if (aNo !== bNo) return aNo - bNo;
    return a.name_en.localeCompare(b.name_en);
  });
}

export function computeLoanRemaining(
  loan: Loan,
  repayments: LoanRepayment[],
  disbursements?: LoanDisbursement[],
): { repaidPrincipal: number; repaidInterest: number; remainingBalance: number } {
  const totalPrincipal =
    disbursements && disbursements.length > 0
      ? disbursements.reduce((sum, d) => sum + Number(d.amount), 0)
      : Number(loan.principal);
  let repaidPrincipal = 0;
  let repaidInterest = 0;
  for (const r of repayments) {
    if (r.loan_id === loan.id) {
      repaidPrincipal += Number(r.principal_part);
      repaidInterest += Number(r.interest_part);
    }
  }
  const remainingBalance = Math.max(
    0,
    Math.round((totalPrincipal - repaidPrincipal) * 100) / 100,
  );
  return { repaidPrincipal, repaidInterest, remainingBalance };
}

export async function fetchMembersWithSummary(
  groupId: string | null,
  isDemoMode: boolean,
): Promise<MemberSummary[]> {
  let members: Member[] = [];
  let savings: SavingsEntry[] = [];
  let loans: Loan[] = [];
  let repayments: LoanRepayment[] = [];
  let disbursements: LoanDisbursement[] = [];

  if (isDemoMode) {
    members = loadDemoMembers();
    savings = loadDemoList('shg_demo_savings_v1', INITIAL_DEMO_SAVINGS);
    loans = loadDemoList('shg_demo_loans_v1', INITIAL_DEMO_LOANS);
    repayments = loadDemoList('shg_demo_repayments_v1', INITIAL_DEMO_REPAYMENTS);
  } else {
    if (!supabase || !groupId) return [];
    const client = supabase;

    // Use paginated fetchAllRows() so Supabase's 1,000-row PostgREST cap never truncates totals!
    const [membersData, savingsData, loansData] = await Promise.all([
      fetchAllRows<Member>((from, to) =>
        client
          .from('members')
          .select('*')
          .eq('group_id', groupId)
          .order('name_en', { ascending: true })
          .range(from, to),
      ),
      fetchAllRows<SavingsEntry>((from, to) =>
        client
          .from('savings')
          .select('id, group_id, member_id, meeting_id, amount, paid_on')
          .eq('group_id', groupId)
          .order('id', { ascending: true })
          .range(from, to),
      ),
      fetchAllRows<Loan>((from, to) =>
        client
          .from('loans')
          .select('id, group_id, member_id, principal, interest_pct, term_months, issued_on, status, purpose')
          .eq('group_id', groupId)
          .order('id', { ascending: true })
          .range(from, to),
      ),
    ]);

    members = membersData;
    savings = savingsData;
    loans = loansData;

    const activeLoanIds = loans
      .filter((loan) => loan.status === 'active')
      .map((loan) => loan.id);

    if (activeLoanIds.length > 0) {
      const [repData, disbData] = await Promise.all([
        fetchAllRows<LoanRepayment>((from, to) =>
          client
            .from('loan_repayments')
            .select('id, loan_id, amount, principal_part, interest_part, paid_on')
            .in('loan_id', activeLoanIds)
            .order('id', { ascending: true })
            .range(from, to),
        ),
        client
          .from('loan_disbursements')
          .select('id, loan_id, amount, disbursed_on, note')
          .in('loan_id', activeLoanIds)
          .then((res) => (res.error ? [] : ((res.data ?? []) as LoanDisbursement[]))),
      ]);
      repayments = repData;
      disbursements = disbData;
    }
  }

  const savingsByMember = new Map<string, number>();
  for (const s of savings) {
    savingsByMember.set(
      s.member_id,
      (savingsByMember.get(s.member_id) ?? 0) + Number(s.amount),
    );
  }

  const disbByLoan = new Map<string, LoanDisbursement[]>();
  for (const d of disbursements) {
    const arr = disbByLoan.get(d.loan_id) ?? [];
    arr.push(d);
    disbByLoan.set(d.loan_id, arr);
  }

  const loanDueByMember = new Map<string, number>();
  for (const loan of loans) {
    if (loan.status !== 'active') continue;
    const { remainingBalance } = computeLoanRemaining(
      loan,
      repayments,
      disbByLoan.get(loan.id),
    );
    if (remainingBalance > 0.01) {
      loanDueByMember.set(
        loan.member_id,
        (loanDueByMember.get(loan.member_id) ?? 0) + remainingBalance,
      );
    }
  }

  return sortMembers(members).map((member) => {
    const enriched = enrichMemberExtras(member);
    const activeLoanBalance = loanDueByMember.get(member.id) ?? 0;
    return {
      ...enriched,
      totalSavings: Math.round((savingsByMember.get(member.id) ?? 0) * 100) / 100,
      activeLoanBalance: Math.round(activeLoanBalance * 100) / 100,
      hasLoanDue: activeLoanBalance > 0.01,
    };
  });
}

export async function fetchMemberPassbook(
  memberId: string,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<MemberPassbook | null> {
  let member: Member | undefined;
  let savings: SavingsEntry[] = [];
  let loans: Loan[] = [];
  let repayments: LoanRepayment[] = [];
  let disbursements: LoanDisbursement[] = [];
  let meetings: Meeting[] = [];
  let attendance: Attendance[] = [];

  if (isDemoMode) {
    member = loadDemoMembers().find((m) => m.id === memberId);
    if (!member) return null;
    savings = loadDemoList('shg_demo_savings_v1', INITIAL_DEMO_SAVINGS).filter(
      (s) => s.member_id === memberId,
    );
    loans = loadDemoList('shg_demo_loans_v1', INITIAL_DEMO_LOANS).filter(
      (l) => l.member_id === memberId,
    );
    const loanIds = new Set(loans.map((l) => l.id));
    repayments = loadDemoList('shg_demo_repayments_v1', INITIAL_DEMO_REPAYMENTS).filter((r) =>
      loanIds.has(r.loan_id),
    );
    meetings = loadDemoList('shg_demo_meetings_v1', INITIAL_DEMO_MEETINGS);
    attendance = INITIAL_DEMO_ATTENDANCE.filter((a) => a.member_id === memberId);
  } else {
    if (!supabase || !groupId) return null;
    const client = supabase;
    const [memberRes, savingsData, loansData, meetingsData, attendanceData] =
      await Promise.all([
        client
          .from('members')
          .select('*')
          .eq('id', memberId)
          .eq('group_id', groupId)
          .maybeSingle(),
        fetchAllRows<SavingsEntry>((from, to) =>
          client
            .from('savings')
            .select('id, group_id, member_id, meeting_id, amount, paid_on')
            .eq('member_id', memberId)
            .eq('group_id', groupId)
            .order('paid_on', { ascending: false })
            .order('id', { ascending: true })
            .range(from, to),
        ),
        fetchAllRows<Loan>((from, to) =>
          client
            .from('loans')
            .select('id, group_id, member_id, principal, interest_pct, term_months, issued_on, status, purpose')
            .eq('member_id', memberId)
            .eq('group_id', groupId)
            .order('issued_on', { ascending: false })
            .order('id', { ascending: true })
            .range(from, to),
        ),
        fetchAllRows<Meeting>((from, to) =>
          client
            .from('meetings')
            .select('id, group_id, meeting_date, venue, minutes')
            .eq('group_id', groupId)
            .order('id', { ascending: true })
            .range(from, to),
        ),
        fetchAllRows<Attendance>((from, to) =>
          client
            .from('attendance')
            .select('id, meeting_id, member_id, present')
            .eq('member_id', memberId)
            .order('id', { ascending: true })
            .range(from, to),
        ),
      ]);

    if (memberRes.error) throw new Error(memberRes.error.message);
    if (!memberRes.data) return null;

    member = memberRes.data as Member;
    savings = savingsData;
    loans = loansData;
    meetings = meetingsData;
    attendance = attendanceData;

    const loanIds = loans.map((l) => l.id);
    if (loanIds.length > 0) {
      const [repRes, disbData] = await Promise.all([
        client
          .from('loan_repayments')
          .select('*')
          .in('loan_id', loanIds)
          .order('paid_on', { ascending: false }),
        client
          .from('loan_disbursements')
          .select('*')
          .in('loan_id', loanIds)
          .order('disbursed_on', { ascending: true })
          .then((res) => (res.error ? [] : ((res.data ?? []) as LoanDisbursement[]))),
      ]);
      if (repRes.error) throw new Error(repRes.error.message);
      repayments = (repRes.data ?? []) as LoanRepayment[];
      disbursements = disbData;
    }
  }

  const meetingMap = new Map(meetings.map((m) => [m.id, m]));
  const enrichedSavings = [...savings]
    .sort((a, b) => b.paid_on.localeCompare(a.paid_on))
    .map((s) => ({
      ...s,
      meeting_date: meetingMap.get(s.meeting_id)?.meeting_date,
      venue: meetingMap.get(s.meeting_id)?.venue,
    }));

  const totalSavings = savings.reduce((sum, s) => sum + Number(s.amount), 0);

  const loanDetails: MemberLoanDetail[] = loans.map((loan) => {
    const loanRepayments = repayments
      .filter((r) => r.loan_id === loan.id)
      .sort((a, b) => b.paid_on.localeCompare(a.paid_on));
    const loanDisb = disbursements
      .filter((d) => d.loan_id === loan.id)
      .sort((a, b) => a.disbursed_on.localeCompare(b.disbursed_on));
    const { repaidPrincipal, repaidInterest, remainingBalance } =
      computeLoanRemaining(loan, loanRepayments, loanDisb);
    return {
      ...loan,
      disbursements: loanDisb,
      repayments: loanRepayments,
      repaidPrincipal,
      repaidInterest,
      remainingBalance,
    };
  });

  const activeLoanBalance = loanDetails
    .filter((l) => l.status === 'active')
    .reduce((sum, l) => sum + l.remainingBalance, 0);

  const attendedCount = attendance.filter((a) => a.present).length;

  return {
    member: enrichMemberExtras(member),
    totalSavings,
    activeLoanBalance,
    attendedCount,
    totalMeetings: meetings.length,
    savings: enrichedSavings,
    loans: loanDetails,
  };
}

export async function createMember(
  values: MemberFormValues,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<Member> {
  const bankCache: MemberBankCache = {
    bank_name: (values.bank_name ?? '').trim(),
    bank_account_no: (values.bank_account_no ?? '').trim(),
    bank_ifsc: (values.bank_ifsc ?? '').trim().toUpperCase(),
    upi_id: (values.upi_id ?? '').trim(),
  };
  const payload = {
    member_no: values.member_no && values.member_no > 0 ? Math.floor(values.member_no) : null,
    index_page: values.index_page && values.index_page > 0 ? Math.floor(values.index_page) : null,
    ledger_page:
      values.ledger_page && values.ledger_page > 0 ? Math.floor(values.ledger_page) : null,
    name_ta: values.name_ta.trim(),
    name_en: values.name_en.trim(),
    phone: values.phone.trim(),
    joined_on: values.joined_on,
    status: values.status,
    id_last4: values.id_last4.trim() === '' ? null : values.id_last4.trim(),
    family_code: values.family_code.trim().toUpperCase(),
    ...bankCache,
  };

  if (isDemoMode) {
    const nextMember: Member = {
      id: `demo-member-${Date.now()}`,
      group_id: groupId ?? DEMO_GROUP_ID,
      photo_url: null,
      suspense_amount: 0,
      ...payload,
    };
    const current = loadDemoMembers();
    saveDemoMembers([...current, nextMember]);
    return nextMember;
  }

  if (!supabase || !groupId) {
    throw new Error('Not connected to a group');
  }

  const { data, error } = await supabase
    .from('members')
    .insert({
      group_id: groupId,
      ...payload,
    })
    .select('*')
    .single();

  if (error) {
    // Graceful fallback if optional columns haven't been migrated yet
    if (
      error.message.includes('family_code') ||
      error.message.includes('member_no') ||
      error.message.includes('index_page') ||
      error.message.includes('ledger_page') ||
      error.message.includes('bank_name') ||
      error.message.includes('bank_account_no') ||
      error.message.includes('bank_ifsc') ||
      error.message.includes('upi_id')
    ) {
      const basePayload = {
        name_ta: payload.name_ta,
        name_en: payload.name_en,
        phone: payload.phone,
        joined_on: payload.joined_on,
        status: payload.status,
        id_last4: payload.id_last4,
      };
      const retry = await supabase
        .from('members')
        .insert({ group_id: groupId, ...basePayload })
        .select('*')
        .single();
      if (retry.error) throw new Error(retry.error.message);
      const created = retry.data as Member;
      const bankMap = readMap<MemberBankCache>(LOCAL_BANK_KEY);
      bankMap[created.id] = bankCache;
      writeMap(LOCAL_BANK_KEY, bankMap);
      return enrichMemberExtras({
        ...created,
        member_no: payload.member_no,
        index_page: payload.index_page,
        ledger_page: payload.ledger_page,
        family_code: payload.family_code,
        ...bankCache,
      });
    }
    throw new Error(error.message);
  }
  return enrichMemberExtras(data as Member);
}

export async function updateMember(
  memberId: string,
  values: MemberFormValues,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<Member> {
  const bankCache: MemberBankCache = {
    bank_name: (values.bank_name ?? '').trim(),
    bank_account_no: (values.bank_account_no ?? '').trim(),
    bank_ifsc: (values.bank_ifsc ?? '').trim().toUpperCase(),
    upi_id: (values.upi_id ?? '').trim(),
  };
  const payload = {
    member_no: values.member_no && values.member_no > 0 ? Math.floor(values.member_no) : null,
    index_page: values.index_page && values.index_page > 0 ? Math.floor(values.index_page) : null,
    ledger_page:
      values.ledger_page && values.ledger_page > 0 ? Math.floor(values.ledger_page) : null,
    name_ta: values.name_ta.trim(),
    name_en: values.name_en.trim(),
    phone: values.phone.trim(),
    joined_on: values.joined_on,
    status: values.status,
    id_last4: values.id_last4.trim() === '' ? null : values.id_last4.trim(),
    family_code: values.family_code.trim().toUpperCase(),
    ...bankCache,
  };

  if (isDemoMode) {
    const current = loadDemoMembers();
    const index = current.findIndex((m) => m.id === memberId);
    if (index === -1) throw new Error('Member not found');
    const updated: Member = { ...current[index], ...payload };
    const next = [...current];
    next[index] = updated;
    saveDemoMembers(next);
    return updated;
  }

  if (!supabase || !groupId) {
    throw new Error('Not connected to a group');
  }

  const { data, error } = await supabase
    .from('members')
    .update(payload)
    .eq('id', memberId)
    .eq('group_id', groupId)
    .select('*')
    .single();

  if (error) {
    if (
      error.message.includes('family_code') ||
      error.message.includes('member_no') ||
      error.message.includes('index_page') ||
      error.message.includes('ledger_page') ||
      error.message.includes('bank_name') ||
      error.message.includes('bank_account_no') ||
      error.message.includes('bank_ifsc') ||
      error.message.includes('upi_id')
    ) {
      const bankMap = readMap<MemberBankCache>(LOCAL_BANK_KEY);
      bankMap[memberId] = bankCache;
      writeMap(LOCAL_BANK_KEY, bankMap);
      const { bank_name: _bn, bank_account_no: _ba, bank_ifsc: _bi, upi_id: _u, ...withoutBank } =
        payload;
      void _bn;
      void _ba;
      void _bi;
      void _u;
      const retry = await supabase
        .from('members')
        .update(withoutBank)
        .eq('id', memberId)
        .eq('group_id', groupId)
        .select('*')
        .single();
      if (retry.error) throw new Error(retry.error.message);
      return enrichMemberExtras({ ...(retry.data as Member), ...bankCache });
    }
    throw new Error(error.message);
  }
  return enrichMemberExtras(data as Member);
}

export async function deleteMember(
  memberId: string,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<void> {
  if (isDemoMode) {
    const current = loadDemoMembers();
    saveDemoMembers(current.filter((m) => m.id !== memberId));
    return;
  }

  if (!supabase || !groupId) {
    throw new Error('Not connected to a group');
  }

  const { error } = await supabase
    .from('members')
    .delete()
    .eq('id', memberId)
    .eq('group_id', groupId);

  if (error) throw new Error(error.message);
}

