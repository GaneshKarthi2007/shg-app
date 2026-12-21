/**
 * Pure reducing-balance monthly loan interest calculations for SHGs.
 * All monetary outputs are rounded to 2 decimal places (paise).
 */

export interface RepaymentSplit {
  interestDue: number;
  interestPart: number;
  principalPart: number;
  appliedAmount: number;
  newBalance: number;
  shouldClose: boolean;
}

export interface LoanBalanceSummary {
  repaidPrincipal: number;
  repaidInterest: number;
  totalRepaid: number;
  remainingBalance: number;
  progressPct: number;
  isClosed: boolean;
}

export interface ScheduleRow {
  month: number;
  openingBalance: number;
  interestPart: number;
  principalPart: number;
  totalPayment: number;
  closingBalance: number;
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Calculates one month's interest on the current reducing balance.
 * Formula: outstandingPrincipal * (annualInterestPct / 12 / 100)
 */
export function calculateMonthlyInterest(
  outstandingPrincipal: number,
  annualInterestPct: number,
): number {
  if (outstandingPrincipal <= 0 || annualInterestPct <= 0) {
    return 0;
  }
  const monthlyRate = annualInterestPct / 12 / 100;
  return roundMoney(outstandingPrincipal * monthlyRate);
}

/**
 * Splits a repayment amount into monthly reducing-balance interest first,
 * then principal reduction. Caps principal at outstanding balance and flags
 * shouldClose=true when the resulting balance reaches 0 (within ₹0.01).
 */
export function splitReducingBalanceRepayment(
  outstandingPrincipal: number,
  annualInterestPct: number,
  paymentAmount: number,
): RepaymentSplit {
  const balance = Math.max(0, roundMoney(outstandingPrincipal));
  const rawPayment = Math.max(0, roundMoney(paymentAmount));

  if (balance <= 0 || rawPayment <= 0) {
    return {
      interestDue: 0,
      interestPart: 0,
      principalPart: 0,
      appliedAmount: 0,
      newBalance: balance,
      shouldClose: balance <= 0.01,
    };
  }

  const interestDue = calculateMonthlyInterest(balance, annualInterestPct);
  const interestPart = Math.min(rawPayment, interestDue);
  const remainingForPrincipal = Math.max(0, roundMoney(rawPayment - interestPart));
  const principalPart = Math.min(balance, remainingForPrincipal);
  const appliedAmount = roundMoney(interestPart + principalPart);
  const rawNewBalance = Math.max(0, roundMoney(balance - principalPart));
  const shouldClose = rawNewBalance <= 0.01;
  const newBalance = shouldClose ? 0 : rawNewBalance;

  return {
    interestDue,
    interestPart,
    principalPart,
    appliedAmount,
    newBalance,
    shouldClose,
  };
}

/**
 * Computes current loan balance and repayment progress from a list of repayments.
 * If disbursements are provided and non-empty, total principal is summed from them
 * (supporting top-up loans in a single running ledger).
 */
export function computeLoanBalance(
  principal: number,
  repayments: Array<{ principal_part: number; interest_part: number }>,
  disbursements?: Array<{ amount: number }>,
): LoanBalanceSummary {
  const disbursedTotal =
    disbursements && disbursements.length > 0
      ? disbursements.reduce((sum, d) => sum + (Number(d.amount) || 0), 0)
      : Number(principal);
  const cleanPrincipal = Math.max(0, roundMoney(disbursedTotal));
  let repaidPrincipal = 0;
  let repaidInterest = 0;

  for (const r of repayments) {
    repaidPrincipal += Number(r.principal_part) || 0;
    repaidInterest += Number(r.interest_part) || 0;
  }

  repaidPrincipal = roundMoney(repaidPrincipal);
  repaidInterest = roundMoney(repaidInterest);
  const totalRepaid = roundMoney(repaidPrincipal + repaidInterest);
  const rawRemaining = Math.max(0, roundMoney(cleanPrincipal - repaidPrincipal));
  const isClosed = rawRemaining <= 0.01;
  const remainingBalance = isClosed ? 0 : rawRemaining;
  const progressPct =
    cleanPrincipal > 0
      ? Math.min(100, Math.round((repaidPrincipal / cleanPrincipal) * 100))
      : 100;

  return {
    repaidPrincipal,
    repaidInterest,
    totalRepaid,
    remainingBalance,
    progressPct,
    isClosed,
  };
}

/**
 * Calculates the historical principal balance BEFORE `entryDate` (YYYY-MM-DD),
 * so re-entering or editing a past/middle repayment calculates monthly interest
 * from the previous-month balance as of that entry date rather than the latest balance.
 *
 * Top-up rule:
 * - If any disbursement exists strictly before `entryDate`, only disbursements `< entryDate`
 *   count (so a same-day interest payment before a top-up uses the prior balance).
 * - If NO disbursement exists before `entryDate` (e.g., first repayment paid on the same
 *   date the loan was issued), disbursements `<= entryDate` are included.
 * - Repayments strictly before `entryDate` (`paid_on < entryDate`) reduce the balance.
 *   `excludeRepaymentId` ignores the row currently being edited.
 */
export function calculateBalanceBeforeDate(
  principal: number,
  disbursements: Array<{ amount: number; disbursed_on: string }>,
  repayments: Array<{ id?: string; principal_part: number; paid_on: string }>,
  entryDate: string,
  excludeRepaymentId?: string,
): number {
  const cleanDate = entryDate.slice(0, 10);
  let baseDisbursed = 0;

  if (disbursements.length > 0) {
    const strictlyPrior = disbursements
      .filter((d) => d.disbursed_on.slice(0, 10) < cleanDate)
      .reduce((sum, d) => sum + (Number(d.amount) || 0), 0);

    if (strictlyPrior > 0) {
      baseDisbursed = strictlyPrior;
    } else {
      baseDisbursed = disbursements
        .filter((d) => d.disbursed_on.slice(0, 10) <= cleanDate)
        .reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
    }
  } else {
    baseDisbursed = Number(principal) || 0;
  }

  const priorRepaid = repayments
    .filter((r) => {
      if (excludeRepaymentId && r.id === excludeRepaymentId) return false;
      return r.paid_on.slice(0, 10) < cleanDate;
    })
    .reduce((sum, r) => sum + (Number(r.principal_part) || 0), 0);

  return Math.max(0, roundMoney(baseDisbursed - priorRepaid));
}

/**
 * Splits a repayment entered for a specific historical `entryDate`:
 * - Interest due is based on `interestBaseBalance` (previous-month balance on `entryDate`).
 * - Principal cap and auto-close check are based on `currentOutstandingBalance`.
 */
export function splitHistoricalRepayment(
  interestBaseBalance: number,
  currentOutstandingBalance: number,
  annualInterestPct: number,
  paymentAmount: number,
): RepaymentSplit {
  const histBal = Math.max(0, roundMoney(interestBaseBalance));
  const curBal = Math.max(0, roundMoney(currentOutstandingBalance));
  const rawPayment = Math.max(0, roundMoney(paymentAmount));

  if (curBal <= 0 || rawPayment <= 0) {
    return {
      interestDue: 0,
      interestPart: 0,
      principalPart: 0,
      appliedAmount: 0,
      newBalance: curBal,
      shouldClose: curBal <= 0.01,
    };
  }

  const interestDue = calculateMonthlyInterest(histBal, annualInterestPct);
  const interestPart = Math.min(rawPayment, interestDue);
  const remainingForPrincipal = Math.max(0, roundMoney(rawPayment - interestPart));
  const principalPart = Math.min(curBal, remainingForPrincipal);
  const appliedAmount = roundMoney(interestPart + principalPart);
  const rawNewBalance = Math.max(0, roundMoney(curBal - principalPart));
  const shouldClose = rawNewBalance <= 0.01;
  const newBalance = shouldClose ? 0 : rawNewBalance;

  return {
    interestDue,
    interestPart,
    principalPart,
    appliedAmount,
    newBalance,
    shouldClose,
  };
}

/**
 * Generates an equal-principal reducing-balance monthly schedule.
 * Common in Tamil Nadu SHG internal lending.
 */
export function generateReducingBalanceSchedule(
  principal: number,
  annualInterestPct: number,
  termMonths: number,
): ScheduleRow[] {
  const cleanPrincipal = roundMoney(principal);
  const months = Math.max(0, Math.floor(termMonths));
  if (cleanPrincipal <= 0 || months <= 0) return [];

  const basePrincipal = Math.floor((cleanPrincipal / months) * 100) / 100;
  const rows: ScheduleRow[] = [];
  let balance = cleanPrincipal;

  for (let month = 1; month <= months; month += 1) {
    const interestPart = calculateMonthlyInterest(balance, annualInterestPct);
    const principalPart =
      month === months ? roundMoney(balance) : Math.min(balance, basePrincipal);
    const totalPayment = roundMoney(principalPart + interestPart);
    const closingBalance = Math.max(0, roundMoney(balance - principalPart));

    rows.push({
      month,
      openingBalance: roundMoney(balance),
      interestPart,
      principalPart,
      totalPayment,
      closingBalance: closingBalance <= 0.01 ? 0 : closingBalance,
    });

    balance = closingBalance;
  }

  return rows;
}
