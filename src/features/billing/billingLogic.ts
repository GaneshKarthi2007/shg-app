import { calculateMonthlyInterest, roundMoney } from '../../lib/interest';

export interface BillingSuggestionInput {
  fullAmount: number;
  defaultSavingDue: number;
  loanOutstandingPrincipal: number;
  loanAnnualInterestPct: number;
}

export interface BillingSuggestionResult {
  suggestedSaving: number;
  suggestedInterest: number;
  suggestedPrincipal: number;
  surplus: number;
  interestDue: number;
  allocatedTotal: number;
  remainingLoanAfter: number;
  willCloseLoan: boolean;
}

/**
 * Pure auto-allocation helper for member billing.
 * Priority order when a member hands over a full amount:
 *   1. Monthly Saving (up to defaultSavingDue)
 *   2. Active Loan Monthly Interest (reducing balance)
 *   3. Active Loan Principal (up to remaining balance)
 *   4. Any remaining amount is flagged as surplus
 */
export function calculateBillingSuggestion(
  input: BillingSuggestionInput,
): BillingSuggestionResult {
  let remaining = Math.max(0, roundMoney(Number(input.fullAmount) || 0));
  const savingDue = Math.max(0, roundMoney(Number(input.defaultSavingDue) || 0));
  const loanBalance = Math.max(0, roundMoney(Number(input.loanOutstandingPrincipal) || 0));
  const interestDue =
    loanBalance > 0
      ? calculateMonthlyInterest(loanBalance, Number(input.loanAnnualInterestPct) || 0)
      : 0;

  const suggestedSaving = Math.min(remaining, savingDue);
  remaining = roundMoney(remaining - suggestedSaving);

  const suggestedInterest = Math.min(remaining, interestDue);
  remaining = roundMoney(remaining - suggestedInterest);

  const suggestedPrincipal = Math.min(remaining, loanBalance);
  remaining = roundMoney(remaining - suggestedPrincipal);

  const allocatedTotal = roundMoney(suggestedSaving + suggestedInterest + suggestedPrincipal);
  const remainingLoanAfterRaw = Math.max(0, roundMoney(loanBalance - suggestedPrincipal));
  const willCloseLoan = loanBalance > 0 && remainingLoanAfterRaw <= 0.01;
  const remainingLoanAfter = willCloseLoan ? 0 : remainingLoanAfterRaw;

  return {
    suggestedSaving,
    suggestedInterest,
    suggestedPrincipal,
    surplus: remaining,
    interestDue,
    allocatedTotal,
    remainingLoanAfter,
    willCloseLoan,
  };
}

