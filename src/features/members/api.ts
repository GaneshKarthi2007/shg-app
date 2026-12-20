import {
  DEMO_GROUP_ID,
  INITIAL_DEMO_ATTENDANCE,
  INITIAL_DEMO_LOANS,
  INITIAL_DEMO_MEETINGS,
  INITIAL_DEMO_MEMBERS,
  INITIAL_DEMO_REPAYMENTS,
  INITIAL_DEMO_SAVINGS,
} from '../../lib/demoData';
import { supabase } from '../../lib/supabase';
import type {
  Attendance,
  Loan,
  LoanRepayment,
  Meeting,
  Member,
  SavingsEntry,
} from '../../types/database';
import type { MemberFormValues } from './schema';

const DEMO_MEMBERS_KEY = 'shg_demo_members_v1';

export interface MemberSummary extends Member {
  totalSavings: number;
  activeLoanBalance: number;
  hasLoanDue: boolean;
}

export interface MemberLoanDetail extends Loan {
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

export function computeLoanRemaining(
  loan: Loan,
  repayments: LoanRepayment[],
): { repaidPrincipal: number; repaidInterest: number; remainingBalance: number } {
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
    Math.round((Number(loan.principal) - repaidPrincipal) * 100) / 100,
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

  if (isDemoMode) {
    members = loadDemoMembers();
    savings = loadDemoList('shg_demo_savings_v1', INITIAL_DEMO_SAVINGS);
    loans = loadDemoList('shg_demo_loans_v1', INITIAL_DEMO_LOANS);
    repayments = loadDemoList('shg_demo_repayments_v1', INITIAL_DEMO_REPAYMENTS);
  } else {
    if (!supabase || !groupId) return [];
    const [membersRes, savingsRes, loansRes] = await Promise.all([
      supabase
        .from('members')
        .select('*')
        .eq('group_id', groupId)
        .order('name_en', { ascending: true }),
      supabase
        .from('savings')
        .select('id, group_id, member_id, meeting_id, amount, paid_on')
        .eq('group_id', groupId),
      supabase
        .from('loans')
        .select('id, group_id, member_id, principal, interest_pct, term_months, issued_on, status, purpose')
        .eq('group_id', groupId),
    ]);

    if (membersRes.error) throw new Error(membersRes.error.message);
    if (savingsRes.error) throw new Error(savingsRes.error.message);
    if (loansRes.error) throw new Error(loansRes.error.message);

    members = (membersRes.data ?? []) as Member[];
    savings = (savingsRes.data ?? []) as SavingsEntry[];
    loans = (loansRes.data ?? []) as Loan[];

    const activeLoanIds = loans
      .filter((loan) => loan.status === 'active')
      .map((loan) => loan.id);

    if (activeLoanIds.length > 0) {
      const repRes = await supabase
        .from('loan_repayments')
        .select('id, loan_id, amount, principal_part, interest_part, paid_on')
        .in('loan_id', activeLoanIds);
      if (repRes.error) throw new Error(repRes.error.message);
      repayments = (repRes.data ?? []) as LoanRepayment[];
    }
  }

  const savingsByMember = new Map<string, number>();
  for (const s of savings) {
    savingsByMember.set(
      s.member_id,
      (savingsByMember.get(s.member_id) ?? 0) + Number(s.amount),
    );
  }

  const loanDueByMember = new Map<string, number>();
  for (const loan of loans) {
    if (loan.status !== 'active') continue;
    const { remainingBalance } = computeLoanRemaining(loan, repayments);
    if (remainingBalance > 0.01) {
      loanDueByMember.set(
        loan.member_id,
        (loanDueByMember.get(loan.member_id) ?? 0) + remainingBalance,
      );
    }
  }

  return members.map((member) => {
    const activeLoanBalance = loanDueByMember.get(member.id) ?? 0;
    return {
      ...member,
      totalSavings: savingsByMember.get(member.id) ?? 0,
      activeLoanBalance,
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
    const [memberRes, savingsRes, loansRes, meetingsRes, attendanceRes] =
      await Promise.all([
        supabase
          .from('members')
          .select('*')
          .eq('id', memberId)
          .eq('group_id', groupId)
          .maybeSingle(),
        supabase
          .from('savings')
          .select('id, group_id, member_id, meeting_id, amount, paid_on')
          .eq('member_id', memberId)
          .eq('group_id', groupId)
          .order('paid_on', { ascending: false }),
        supabase
          .from('loans')
          .select('id, group_id, member_id, principal, interest_pct, term_months, issued_on, status, purpose')
          .eq('member_id', memberId)
          .eq('group_id', groupId)
          .order('issued_on', { ascending: false }),
        supabase
          .from('meetings')
          .select('id, group_id, meeting_date, venue, minutes')
          .eq('group_id', groupId),
        supabase
          .from('attendance')
          .select('id, meeting_id, member_id, present')
          .eq('member_id', memberId),
      ]);

    if (memberRes.error) throw new Error(memberRes.error.message);
    if (!memberRes.data) return null;
    if (savingsRes.error) throw new Error(savingsRes.error.message);
    if (loansRes.error) throw new Error(loansRes.error.message);
    if (meetingsRes.error) throw new Error(meetingsRes.error.message);
    if (attendanceRes.error) throw new Error(attendanceRes.error.message);

    member = memberRes.data as Member;
    savings = (savingsRes.data ?? []) as SavingsEntry[];
    loans = (loansRes.data ?? []) as Loan[];
    meetings = (meetingsRes.data ?? []) as Meeting[];
    attendance = (attendanceRes.data ?? []) as Attendance[];

    const loanIds = loans.map((l) => l.id);
    if (loanIds.length > 0) {
      const repRes = await supabase
        .from('loan_repayments')
        .select('id, loan_id, amount, principal_part, interest_part, paid_on')
        .in('loan_id', loanIds)
        .order('paid_on', { ascending: false });
      if (repRes.error) throw new Error(repRes.error.message);
      repayments = (repRes.data ?? []) as LoanRepayment[];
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
    const { repaidPrincipal, repaidInterest, remainingBalance } =
      computeLoanRemaining(loan, loanRepayments);
    return {
      ...loan,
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
    member,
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
  const payload = {
    name_ta: values.name_ta.trim(),
    name_en: values.name_en.trim(),
    phone: values.phone.trim(),
    joined_on: values.joined_on,
    status: values.status,
    id_last4: values.id_last4.trim() === '' ? null : values.id_last4.trim(),
    family_code: values.family_code.trim().toUpperCase(),
  };

  if (isDemoMode) {
    const nextMember: Member = {
      id: `demo-member-${Date.now()}`,
      group_id: groupId ?? DEMO_GROUP_ID,
      photo_url: null,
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
    .select('id, group_id, name_ta, name_en, phone, joined_on, status, photo_url, id_last4, family_code, created_at, updated_at')
    .single();

  if (error) {
    // Graceful fallback if migration 007 hasn't added family_code column yet
    if (error.message.includes('family_code')) {
      const { family_code: _unused, ...fallbackPayload } = payload;
      void _unused;
      const retry = await supabase
        .from('members')
        .insert({ group_id: groupId, ...fallbackPayload })
        .select('id, group_id, name_ta, name_en, phone, joined_on, status, photo_url, id_last4, created_at, updated_at')
        .single();
      if (retry.error) throw new Error(retry.error.message);
      return { ...(retry.data as Member), family_code: payload.family_code };
    }
    throw new Error(error.message);
  }
  return data as Member;
}

export async function updateMember(
  memberId: string,
  values: MemberFormValues,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<Member> {
  const payload = {
    name_ta: values.name_ta.trim(),
    name_en: values.name_en.trim(),
    phone: values.phone.trim(),
    joined_on: values.joined_on,
    status: values.status,
    id_last4: values.id_last4.trim() === '' ? null : values.id_last4.trim(),
    family_code: values.family_code.trim().toUpperCase(),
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
    .select('id, group_id, name_ta, name_en, phone, joined_on, status, photo_url, id_last4, family_code, created_at, updated_at')
    .single();

  if (error) {
    if (error.message.includes('family_code')) {
      const { family_code: _unused, ...fallbackPayload } = payload;
      void _unused;
      const retry = await supabase
        .from('members')
        .update(fallbackPayload)
        .eq('id', memberId)
        .eq('group_id', groupId)
        .select('id, group_id, name_ta, name_en, phone, joined_on, status, photo_url, id_last4, created_at, updated_at')
        .single();
      if (retry.error) throw new Error(retry.error.message);
      return { ...(retry.data as Member), family_code: payload.family_code };
    }
    throw new Error(error.message);
  }
  return data as Member;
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

