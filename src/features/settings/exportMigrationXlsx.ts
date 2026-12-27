import * as XLSX from 'xlsx';
import {
  INITIAL_DEMO_ATTENDANCE,
  INITIAL_DEMO_LOANS,
  INITIAL_DEMO_MEETINGS,
  INITIAL_DEMO_MEMBERS,
  INITIAL_DEMO_REPAYMENTS,
  INITIAL_DEMO_SAVINGS,
} from '../../lib/demoData';
import { saveExportFile } from '../../lib/fileDownload';
import { formatShortDate } from '../../lib/format';
import { fetchAllRows, supabase } from '../../lib/supabase';
import type {
  Attendance,
  BankAccount,
  BillingSettlement,
  Group,
  Loan,
  LoanDisbursement,
  LoanRepayment,
  Meeting,
  Member,
  SavingsEntry,
} from '../../types/database';
import { fetchBankAccounts, fetchSettlements } from '../billing/api';

export interface MigrationCounts {
  members: number;
  savings: number;
  loans: number;
  disbursements: number;
  repayments: number;
  meetings: number;
  attendance: number;
  bankAccounts: number;
  settlements: number;
}

interface MigrationData {
  members: Member[];
  savings: SavingsEntry[];
  loans: Loan[];
  disbursements: LoanDisbursement[];
  repayments: LoanRepayment[];
  meetings: Meeting[];
  attendance: Attendance[];
  bankAccounts: BankAccount[];
  settlements: BillingSettlement[];
}

function loadDemo<T>(key: string, fallback: T[]): T[] {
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

export async function fetchMigrationData(
  groupId: string | null,
  isDemoMode: boolean,
): Promise<MigrationData> {
  if (isDemoMode || !supabase || !groupId) {
    return {
      members: loadDemo('shg_demo_members_v1', INITIAL_DEMO_MEMBERS),
      savings: loadDemo('shg_demo_savings_v1', INITIAL_DEMO_SAVINGS),
      loans: loadDemo('shg_demo_loans_v1', INITIAL_DEMO_LOANS),
      disbursements: [],
      repayments: loadDemo('shg_demo_repayments_v1', INITIAL_DEMO_REPAYMENTS),
      meetings: loadDemo('shg_demo_meetings_v1', INITIAL_DEMO_MEETINGS),
      attendance: INITIAL_DEMO_ATTENDANCE,
      bankAccounts: await fetchBankAccounts(groupId, isDemoMode),
      settlements: await fetchSettlements(groupId, isDemoMode),
    };
  }

  const client = supabase;
  const [members, savings, loans, meetings, bankAccounts, settlements] =
    await Promise.all([
      fetchAllRows<Member>((from, to) =>
        client
          .from('members')
          .select('*')
          .eq('group_id', groupId)
          .order('member_no', { ascending: true, nullsFirst: false })
          .order('name_en', { ascending: true })
          .range(from, to),
      ),
      fetchAllRows<SavingsEntry>((from, to) =>
        client
          .from('savings')
          .select('*')
          .eq('group_id', groupId)
          .order('paid_on', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to),
      ),
      fetchAllRows<Loan>((from, to) =>
        client
          .from('loans')
          .select('*')
          .eq('group_id', groupId)
          .order('issued_on', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to),
      ),
      fetchAllRows<Meeting>((from, to) =>
        client
          .from('meetings')
          .select('*')
          .eq('group_id', groupId)
          .order('meeting_date', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to),
      ),
      fetchBankAccounts(groupId, false),
      fetchSettlements(groupId, false),
    ]);

  const loanIds = loans.map((l) => l.id);
  const meetingIds = meetings.map((m) => m.id);

  const [disbursements, repayments, attendance] = await Promise.all([
    loanIds.length > 0
      ? client
          .from('loan_disbursements')
          .select('*')
          .in('loan_id', loanIds)
          .order('disbursed_on', { ascending: true })
          .then((res) => (res.error ? [] : ((res.data ?? []) as LoanDisbursement[])))
      : Promise.resolve([]),
    loanIds.length > 0
      ? fetchAllRows<LoanRepayment>((from, to) =>
          client
            .from('loan_repayments')
            .select('*')
            .in('loan_id', loanIds)
            .order('paid_on', { ascending: true })
            .order('id', { ascending: true })
            .range(from, to),
        )
      : Promise.resolve([]),
    meetingIds.length > 0
      ? fetchAllRows<Attendance>((from, to) =>
          client
            .from('attendance')
            .select('*')
            .in('meeting_id', meetingIds)
            .order('id', { ascending: true })
            .range(from, to),
        )
      : Promise.resolve([]),
  ]);

  return {
    members,
    savings,
    loans,
    disbursements,
    repayments,
    meetings,
    attendance,
    bankAccounts,
    settlements,
  };
}

export function getMigrationCounts(data: MigrationData): MigrationCounts {
  return {
    members: data.members.length,
    savings: data.savings.length,
    loans: data.loans.length,
    disbursements: data.disbursements.length,
    repayments: data.repayments.length,
    meetings: data.meetings.length,
    attendance: data.attendance.length,
    bankAccounts: data.bankAccounts.length,
    settlements: data.settlements.length,
  };
}

function appendSheet(
  wb: XLSX.WorkBook,
  name: string,
  rows: Record<string, unknown>[],
  emptyHeaders: string[],
) {
  const ws =
    rows.length > 0
      ? XLSX.utils.json_to_sheet(rows)
      : XLSX.utils.aoa_to_sheet([emptyHeaders]);
  XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
}

export async function exportMigrationWorkbook(
  group: Group | null,
  data: MigrationData,
): Promise<{ filename: string; savedPath?: string; native: boolean }> {
  const memberMap = new Map(data.members.map((m) => [m.id, m]));
  const loanMap = new Map(data.loans.map((l) => [l.id, l]));
  const meetingMap = new Map(data.meetings.map((m) => [m.id, m]));

  const sortedMembers = [...data.members].sort((a, b) => {
    const aNo = a.member_no ?? Number.MAX_SAFE_INTEGER;
    const bNo = b.member_no ?? Number.MAX_SAFE_INTEGER;
    if (aNo !== bNo) return aNo - bNo;
    return a.name_en.localeCompare(b.name_en);
  });

  const totalSavings = data.savings.reduce((s, r) => s + Number(r.amount), 0);
  const totalDisbursed =
    data.disbursements.length > 0
      ? data.disbursements.reduce((s, d) => s + Number(d.amount), 0)
      : data.loans.reduce((s, l) => s + Number(l.principal), 0);
  const totalPrincipal = data.repayments.reduce(
    (s, r) => s + Number(r.principal_part),
    0,
  );
  const totalInterest = data.repayments.reduce(
    (s, r) => s + Number(r.interest_part),
    0,
  );

  const wb = XLSX.utils.book_new();

  appendSheet(
    wb,
    'Summary',
    [
      { Field: 'Group Name', Value: group?.name ?? '' },
      { Field: 'Village', Value: group?.village ?? '' },
      { Field: 'District', Value: group?.district ?? '' },
      { Field: 'Default Monthly Saving', Value: group?.default_saving ?? 0 },
      { Field: 'Default Annual Interest (%)', Value: group?.default_interest_pct ?? 0 },
      { Field: 'Exported On', Value: formatShortDate(new Date().toISOString().slice(0, 10), 'en') },
      { Field: 'Total Members', Value: data.members.length },
      { Field: 'Total Savings Entries', Value: data.savings.length },
      { Field: 'Total Savings Amount', Value: totalSavings },
      { Field: 'Total Loans', Value: data.loans.length },
      { Field: 'Total Loan Disbursed', Value: totalDisbursed },
      { Field: 'Total Loan Disbursements Rows', Value: data.disbursements.length },
      { Field: 'Total Repayments Rows', Value: data.repayments.length },
      { Field: 'Total Principal Repaid', Value: totalPrincipal },
      { Field: 'Total Interest Paid', Value: totalInterest },
      { Field: 'Total Meetings', Value: data.meetings.length },
      { Field: 'Total Attendance Rows', Value: data.attendance.length },
      { Field: 'Total Bank Accounts', Value: data.bankAccounts.length },
      { Field: 'Total Billing Settlements', Value: data.settlements.length },
    ],
    ['Field', 'Value'],
  );

  appendSheet(
    wb,
    'Members',
    sortedMembers.map((m) => ({
      'S.No': m.member_no ?? '',
      'Member Name': m.name_en,
      'Name (Tamil)': m.name_ta,
      'Index Page': m.index_page ?? '',
      'Ledger Page': m.ledger_page ?? '',
      'Family Code': m.family_code ?? '',
      Phone: m.phone,
      'Joined On': formatShortDate(m.joined_on, 'en'),
      Status: m.status,
      'ID Last 4': m.id_last4 ?? '',
      'Member ID': m.id,
    })),
    ['S.No', 'Member Name', 'Name (Tamil)', 'Index Page', 'Ledger Page', 'Family Code', 'Phone', 'Joined On', 'Status', 'ID Last 4', 'Member ID'],
  );

  appendSheet(
    wb,
    'Savings',
    data.savings.map((s) => {
      const m = memberMap.get(s.member_id);
      return {
        'Member No': m?.member_no ?? '',
        'Member Name': m?.name_en ?? '',
        'Name (Tamil)': m?.name_ta ?? '',
        'Paid On': formatShortDate(s.paid_on, 'en'),
        Amount: Number(s.amount),
        'Meeting ID': s.meeting_id,
        'Member ID': s.member_id,
        'Saving ID': s.id,
      };
    }),
    ['Member No', 'Member Name', 'Name (Tamil)', 'Paid On', 'Amount', 'Meeting ID', 'Member ID', 'Saving ID'],
  );

  appendSheet(
    wb,
    'Loans',
    data.loans.map((l) => {
      const m = memberMap.get(l.member_id);
      return {
        'Member No': m?.member_no ?? '',
        'Member Name': m?.name_en ?? '',
        'Issued On': formatShortDate(l.issued_on, 'en'),
        Principal: Number(l.principal),
        'Interest % (p.a.)': Number(l.interest_pct),
        'Term Months': l.term_months,
        Status: l.status,
        Purpose: l.purpose,
        'Loan ID': l.id,
      };
    }),
    ['Member No', 'Member Name', 'Issued On', 'Principal', 'Interest % (p.a.)', 'Term Months', 'Status', 'Purpose', 'Loan ID'],
  );

  appendSheet(
    wb,
    'Loan_Disbursements',
    data.disbursements.map((d) => {
      const l = loanMap.get(d.loan_id);
      const m = l ? memberMap.get(l.member_id) : undefined;
      return {
        'Member No': m?.member_no ?? '',
        'Member Name': m?.name_en ?? '',
        'Disbursed On': formatShortDate(d.disbursed_on, 'en'),
        Amount: Number(d.amount),
        Note: d.note ?? '',
        'Loan ID': d.loan_id,
        'Disbursement ID': d.id,
      };
    }),
    ['Member No', 'Member Name', 'Disbursed On', 'Amount', 'Note', 'Loan ID', 'Disbursement ID'],
  );

  appendSheet(
    wb,
    'Loan_Repayments',
    data.repayments.map((r) => {
      const l = loanMap.get(r.loan_id);
      const m = l ? memberMap.get(l.member_id) : undefined;
      return {
        'Member No': m?.member_no ?? '',
        'Member Name': m?.name_en ?? '',
        'Paid On': formatShortDate(r.paid_on, 'en'),
        'Total Amount': Number(r.amount),
        'Principal Paid': Number(r.principal_part),
        Interest: Number(r.interest_part),
        Note: r.note ?? '',
        'Loan ID': r.loan_id,
        'Repayment ID': r.id,
      };
    }),
    ['Member No', 'Member Name', 'Paid On', 'Total Amount', 'Principal Paid', 'Interest', 'Note', 'Loan ID', 'Repayment ID'],
  );

  appendSheet(
    wb,
    'Meetings',
    data.meetings.map((mt) => ({
      'Meeting Date': formatShortDate(mt.meeting_date, 'en'),
      Venue: mt.venue,
      Minutes: mt.minutes,
      'Meeting ID': mt.id,
    })),
    ['Meeting Date', 'Venue', 'Minutes', 'Meeting ID'],
  );

  appendSheet(
    wb,
    'Attendance',
    data.attendance.map((a) => {
      const mt = meetingMap.get(a.meeting_id);
      const m = memberMap.get(a.member_id);
      return {
        'Meeting Date': mt ? formatShortDate(mt.meeting_date, 'en') : '',
        'Member No': m?.member_no ?? '',
        'Member Name': m?.name_en ?? '',
        Present: a.present ? 'Yes' : 'No',
        'Meeting ID': a.meeting_id,
      };
    }),
    ['Meeting Date', 'Member No', 'Member Name', 'Present', 'Meeting ID'],
  );

  appendSheet(
    wb,
    'Bank_Accounts',
    data.bankAccounts.map((b) => ({
      'Account Name': b.account_name,
      'Bank Name': b.bank_name,
      'Account No / Last 4': b.account_number_last4,
      IFSC: b.ifsc,
      'UPI ID': b.upi_id,
    })),
    ['Account Name', 'Bank Name', 'Account No / Last 4', 'IFSC', 'UPI ID'],
  );

  appendSheet(
    wb,
    'Billing_Settlements',
    data.settlements.map((s) => {
      const m = memberMap.get(s.member_id);
      return {
        'Billed On': formatShortDate(s.billed_on, 'en'),
        'Member No': m?.member_no ?? '',
        'Member Name': m?.name_en ?? '',
        'Full Amount': Number(s.full_amount),
        Saving: Number(s.saving_amount),
        Interest: Number(s.loan_interest_amount),
        Principal: Number(s.loan_principal_amount),
        Surplus: Number(s.surplus_amount),
        'Payment Mode': s.payment_mode,
        'Bank Account': s.bank_account_label,
        'Reference No': s.reference_no,
        Status: s.status,
        Notes: s.notes,
      };
    }),
    ['Billed On', 'Member No', 'Member Name', 'Full Amount', 'Saving', 'Interest', 'Principal', 'Surplus', 'Payment Mode', 'Bank Account', 'Reference No', 'Status', 'Notes'],
  );

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `SHG-Migration-${dateStamp}.xlsx`;
  const result = await saveExportFile(
    new Uint8Array(out),
    filename,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  return { filename, ...result };
}

