import { describe, expect, it } from 'vitest';
import {
  calculateMonthlyInterest,
  computeLoanBalance,
  generateReducingBalanceSchedule,
  splitReducingBalanceRepayment,
} from '../interest';

describe('reducing-balance interest calculation', () => {
  it('computes monthly interest on the reducing balance', () => {
    // 12% p.a. = 1% per month
    expect(calculateMonthlyInterest(20000, 12)).toBe(200);
    expect(calculateMonthlyInterest(18000, 12)).toBe(180);
    expect(calculateMonthlyInterest(16000, 12)).toBe(160);
    expect(calculateMonthlyInterest(0, 12)).toBe(0);
    expect(calculateMonthlyInterest(10000, 0)).toBe(0);
    expect(calculateMonthlyInterest(-5000, 12)).toBe(0);
  });

  it('splits a repayment into interest first, then principal', () => {
    const split = splitReducingBalanceRepayment(20000, 12, 2200);
    expect(split.interestDue).toBe(200);
    expect(split.interestPart).toBe(200);
    expect(split.principalPart).toBe(2000);
    expect(split.appliedAmount).toBe(2200);
    expect(split.newBalance).toBe(18000);
    expect(split.shouldClose).toBe(false);
  });

  it('handles partial interest-only payments safely', () => {
    const split = splitReducingBalanceRepayment(20000, 12, 150);
    expect(split.interestPart).toBe(150);
    expect(split.principalPart).toBe(0);
    expect(split.newBalance).toBe(20000);
    expect(split.shouldClose).toBe(false);
  });

  it('caps principal and auto-closes when full balance is paid', () => {
    const split = splitReducingBalanceRepayment(10000, 12, 10500);
    expect(split.interestPart).toBe(100);
    expect(split.principalPart).toBe(10000);
    expect(split.appliedAmount).toBe(10100);
    expect(split.newBalance).toBe(0);
    expect(split.shouldClose).toBe(true);
  });

  it('tracks balance and progress percentage accurately', () => {
    const summary = computeLoanBalance(20000, [
      { principal_part: 2000, interest_part: 200 },
      { principal_part: 2000, interest_part: 180 },
      { principal_part: 2000, interest_part: 160 },
    ]);
    expect(summary.repaidPrincipal).toBe(6000);
    expect(summary.repaidInterest).toBe(540);
    expect(summary.totalRepaid).toBe(6540);
    expect(summary.remainingBalance).toBe(14000);
    expect(summary.progressPct).toBe(30);
    expect(summary.isClosed).toBe(false);

    const closed = computeLoanBalance(10000, [
      { principal_part: 10000, interest_part: 100 },
    ]);
    expect(closed.remainingBalance).toBe(0);
    expect(closed.progressPct).toBe(100);
    expect(closed.isClosed).toBe(true);
  });

  it('generates an exact equal-principal reducing-balance schedule', () => {
    const schedule = generateReducingBalanceSchedule(20000, 12, 10);
    expect(schedule).toHaveLength(10);
    expect(schedule[0]).toMatchObject({
      month: 1,
      openingBalance: 20000,
      interestPart: 200,
      principalPart: 2000,
      totalPayment: 2200,
      closingBalance: 18000,
    });
    expect(schedule[1]).toMatchObject({
      month: 2,
      interestPart: 180,
      totalPayment: 2180,
    });
    expect(schedule[9].closingBalance).toBe(0);
    const totalPrincipal = schedule.reduce((sum, r) => sum + r.principalPart, 0);
    expect(totalPrincipal).toBe(20000);
  });
});

