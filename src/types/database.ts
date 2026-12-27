export type UserRole = 'admin' | 'member';
export type MemberStatus = 'active' | 'inactive';
export type LoanStatus = 'requested' | 'active' | 'closed';

export interface Group {
  id: string;
  name: string;
  village: string;
  district: string;
  default_saving: number;
  default_interest_pct: number;
  created_at?: string;
  updated_at?: string;
}

export interface Profile {
  user_id: string;
  group_id: string;
  role: UserRole;
  full_name: string;
  created_at?: string;
  updated_at?: string;
}

export interface Member {
  id: string;
  group_id: string;
  member_no?: number | null;
  index_page?: number | null;
  ledger_page?: number | null;
  name_ta: string;
  name_en: string;
  phone: string;
  joined_on: string;
  status: MemberStatus;
  photo_url: string | null;
  id_last4: string | null;
  family_code?: string;
  suspense_amount?: number;
  bank_name?: string;
  bank_account_no?: string;
  bank_ifsc?: string;
  upi_id?: string;
  created_at?: string;
  updated_at?: string;
}

export interface Meeting {
  id: string;
  group_id: string;
  meeting_date: string;
  venue: string;
  minutes: string;
  created_at?: string;
  updated_at?: string;
}

export interface SavingsEntry {
  id: string;
  group_id: string;
  member_id: string;
  meeting_id: string;
  amount: number;
  paid_on: string;
  created_at?: string;
  updated_at?: string;
}

export interface Loan {
  id: string;
  group_id: string;
  member_id: string;
  principal: number;
  interest_pct: number;
  term_months: number;
  issued_on: string;
  status: LoanStatus;
  purpose: string;
  created_at?: string;
  updated_at?: string;
}

export interface LoanDisbursement {
  id: string;
  loan_id: string;
  amount: number;
  disbursed_on: string;
  note?: string;
  created_at?: string;
}

export interface LoanRepayment {
  id: string;
  loan_id: string;
  amount: number;
  principal_part: number;
  interest_part: number;
  paid_on: string;
  note?: string;
  created_at?: string;
}

export interface Attendance {
  id: string;
  meeting_id: string;
  member_id: string;
  present: boolean;
  created_at?: string;
  updated_at?: string;
}

export type PaymentMode = 'cash' | 'non_cash';
export type SettlementStatus = 'settled' | 'pending';

export interface BankAccount {
  id: string;
  group_id: string;
  account_name: string;
  bank_name: string;
  account_number_last4: string;
  ifsc: string;
  upi_id: string;
  created_at?: string;
  updated_at?: string;
}

export interface BillingSettlement {
  id: string;
  group_id: string;
  member_id: string;
  loan_id: string | null;
  billed_on: string;
  full_amount: number;
  saving_amount: number;
  loan_interest_amount: number;
  loan_principal_amount: number;
  surplus_amount: number;
  payment_mode: PaymentMode;
  bank_account_id: string | null;
  bank_account_label: string;
  reference_no: string;
  status: SettlementStatus;
  notes: string;
  created_at?: string;
  updated_at?: string;
}

