import { describe, expect, it } from 'vitest';
import { calculateBillingSuggestion } from '../billingLogic';

describe('calculateBillingSuggestion', () => {
  it('allocates full amount into saving, reducing-balance interest, then principal', () => {
    // Active loan ₹14,000 @ 12% p.a. => ₹140 monthly interest, ₹500 saving due
    const res = calculateBillingSuggestion({
      fullAmount: 2640,
      defaultSavingDue: 500,
      loanOutstandingPrincipal: 14000,
      loanAnnualInterestPct: 12,
    });

    expect(res.suggestedSaving).toBe(500);
    expect(res.interestDue).toBe(140);
    expect(res.suggestedInterest).toBe(140);
    expect(res.suggestedPrincipal).toBe(2000);
    expect(res.surplus).toBe(0);
    expect(res.remainingLoanAfter).toBe(12000);
    expect(res.willCloseLoan).toBe(false);
  });

  it('prioritizes saving and interest when partial amount is given', () => {
    const res = calculateBillingSuggestion({
      fullAmount: 600,
      defaultSavingDue: 500,
      loanOutstandingPrincipal: 14000,
      loanAnnualInterestPct: 12,
    });

    expect(res.suggestedSaving).toBe(500);
    expect(res.suggestedInterest).toBe(100);
    expect(res.suggestedPrincipal).toBe(0);
    expect(res.surplus).toBe(0);
    expect(res.remainingLoanAfter).toBe(14000);
  });

  it('closes the loan and reports surplus when payment exceeds total due', () => {
    const res = calculateBillingSuggestion({
      fullAmount: 3000,
      defaultSavingDue: 500,
      loanOutstandingPrincipal: 2000,
      loanAnnualInterestPct: 12,
    });

    expect(res.suggestedSaving).toBe(500);
    expect(res.suggestedInterest).toBe(20);
    expect(res.suggestedPrincipal).toBe(2000);
    expect(res.surplus).toBe(480);
    expect(res.remainingLoanAfter).toBe(0);
    expect(res.willCloseLoan).toBe(true);
  });

  it('works for a member with no active loan', () => {
    const res = calculateBillingSuggestion({
      fullAmount: 1000,
      defaultSavingDue: 500,
      loanOutstandingPrincipal: 0,
      loanAnnualInterestPct: 12,
    });

    expect(res.suggestedSaving).toBe(500);
    expect(res.suggestedInterest).toBe(0);
    expect(res.suggestedPrincipal).toBe(0);
    expect(res.surplus).toBe(500);
    expect(res.willCloseLoan).toBe(false);
  });
});

