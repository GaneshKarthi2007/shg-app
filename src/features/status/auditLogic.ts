import type { EnrichedLoan } from '../loans/api';
import { calculateBalanceBeforeDate, calculateMonthlyInterest, roundMoney } from '../../lib/interest';
import type { BillingSettlement } from '../../types/database';

export type AuditIssueKind =
  | 'interest_mismatch'
  | 'split_mismatch'
  | 'status_mismatch'
  | 'review_note'
  | 'pending_settlement';

export interface AuditIssue {
  id: string;
  kind: AuditIssueKind;
  memberId?: string;
  memberNo?: number | null;
  memberNameEn: string;
  memberNameTa: string;
  ledgerPage?: number | null;
  date?: string;
  loanId?: string;
  repaymentId?: string;
  expected?: number;
  recorded?: number;
  note?: string;
  fixTo: string;
}

/**
 * Audits all loans, repayments, and pending settlements live.
 * Any issue automatically disappears as soon as the admin fixes the underlying record!
 */
export function runLedgerAudit(
  loans: EnrichedLoan[],
  settlements: BillingSettlement[] = [],
): AuditIssue[] {
  const issues: AuditIssue[] = [];

  for (const loan of loans) {
    const member = loan.member;
    const baseInfo = {
      memberId: loan.member_id,
      memberNo: member?.member_no ?? null,
      memberNameEn: member?.name_en ?? 'Unknown Member',
      memberNameTa: member?.name_ta ?? 'உறுப்பினர்',
      ledgerPage: member?.ledger_page ?? null,
      loanId: loan.id,
      fixTo: member ? `/members/${member.id}?tab=loans&loanId=${loan.id}` : '/loans',
    };

    // 1. Check loan status vs actual balance
    if (loan.status === 'active' && loan.remainingBalance <= 0.01) {
      issues.push({
        id: `status-close-${loan.id}`,
        kind: 'status_mismatch',
        date: loan.issued_on,
        expected: 0,
        recorded: loan.remainingBalance,
        note: 'Loan balance is ₹0 but status is still Active',
        ...baseInfo,
      });
    } else if (loan.status === 'closed' && loan.remainingBalance > 0.01) {
      issues.push({
        id: `status-open-${loan.id}`,
        kind: 'status_mismatch',
        date: loan.issued_on,
        expected: 0,
        recorded: loan.remainingBalance,
        note: `Loan is marked Closed but still has ₹${loan.remainingBalance} balance`,
        ...baseInfo,
      });
    }

    const disbursements =
      loan.disbursements.length > 0
        ? loan.disbursements
        : [{ amount: loan.principal, disbursed_on: loan.issued_on }];

    const chronological = [...loan.repayments].sort((a, b) =>
      a.paid_on.localeCompare(b.paid_on),
    );

    for (const r of chronological) {
      let flaggedThisRow = false;

      // 2. Check principal + interest == total amount
      const splitSum = roundMoney(Number(r.principal_part) + Number(r.interest_part));
      if (Math.abs(Number(r.amount) - splitSum) > 0.01) {
        flaggedThisRow = true;
        issues.push({
          id: `split-${r.id}`,
          kind: 'split_mismatch',
          repaymentId: r.id,
          date: r.paid_on,
          expected: splitSum,
          recorded: Number(r.amount),
          note: `Total ₹${r.amount} ≠ Principal ₹${r.principal_part} + Interest ₹${r.interest_part}`,
          ...baseInfo,
          fixTo: member
            ? `/members/${member.id}?tab=loans&loanId=${loan.id}&repaymentId=${r.id}`
            : '/loans',
        });
      }

      // 3. Check monthly interest vs previous-month balance as of entry date
      const histBal = calculateBalanceBeforeDate(
        loan.principal,
        disbursements,
        loan.repayments,
        r.paid_on,
        r.id,
      );
      const expectedInterest = calculateMonthlyInterest(histBal, loan.interest_pct);
      const recordedInterest = roundMoney(Number(r.interest_part));

      if (Math.abs(recordedInterest - expectedInterest) > 1) {
        flaggedThisRow = true;
        issues.push({
          id: `int-${r.id}`,
          kind: 'interest_mismatch',
          repaymentId: r.id,
          date: r.paid_on,
          expected: expectedInterest,
          recorded: recordedInterest,
          note: `Interest ₹${recordedInterest}; expected ₹${expectedInterest} on previous balance ₹${histBal}`,
          ...baseInfo,
          fixTo: member
            ? `/members/${member.id}?tab=loans&loanId=${loan.id}&repaymentId=${r.id}`
            : '/loans',
        });
      }

      // 4. Preserve explicit balance review notes (e.g. #28 Lingammal book 40,000 vs calc 41,000)
      if (!flaggedThisRow && r.note && /balance:|check/i.test(r.note)) {
        issues.push({
          id: `note-${r.id}`,
          kind: 'review_note',
          repaymentId: r.id,
          date: r.paid_on,
          note: r.note,
          ...baseInfo,
          fixTo: member
            ? `/members/${member.id}?tab=loans&loanId=${loan.id}&repaymentId=${r.id}`
            : '/loans',
        });
      }
    }
  }

  // 5. Pending settlements notification
  const pendingCount = settlements.filter((s) => s.status === 'pending').length;
  if (pendingCount > 0) {
    const pendingTotal = roundMoney(
      settlements
        .filter((s) => s.status === 'pending')
        .reduce((sum, s) => sum + Number(s.full_amount || 0), 0),
    );
    issues.unshift({
      id: 'pending-settlements',
      kind: 'pending_settlement',
      memberNameEn: `${pendingCount} pending settlement(s)`,
      memberNameTa: `${pendingCount} நிலுவை செட்டில்மெண்ட்`,
      recorded: pendingTotal,
      fixTo: '/settlements',
    });
  }

  return issues;
}

