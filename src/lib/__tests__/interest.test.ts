import { describe, expect, it } from 'vitest';
import {
  calculateBalanceBeforeDate,
  calculateMonthlyInterest,
  computeLoanBalance,
  generateReducingBalanceSchedule,
  splitHistoricalRepayment,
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

  it('calculates interest from previous-month balance when re-entering a deleted middle repayment', () => {
    // Loan of 25,000 issued 2023-11-10 at 24% p.a. (2%/month)
    // Payments: Dec 1000, [Jan 2000 DELETED], Feb 1000
    // Re-entering Jan 2024 should see balance 24,000 (NOT latest 23,000) -> interest 480
    const disbursements = [{ amount: 25000, disbursed_on: '2023-11-10' }];
    const repayments = [
      { id: 'r1', principal_part: 1000, paid_on: '2023-12-10' },
      { id: 'r3', principal_part: 1000, paid_on: '2024-02-10' },
    ];
    const histBal = calculateBalanceBeforeDate(25000, disbursements, repayments, '2024-01-10');
    expect(histBal).toBe(24000);
    expect(calculateMonthlyInterest(histBal, 24)).toBe(480);

    const split = splitHistoricalRepayment(histBal, 23000, 24, 2480);
    expect(split.interestDue).toBe(480);
    expect(split.interestPart).toBe(480);
    expect(split.principalPart).toBe(2000);
    expect(split.newBalance).toBe(21000);
  });

  it('handles top-up disbursement on same date as interest payment and first-day repayment', () => {
    // S. Muthuchitra pattern: prior loan 25,000 repaid down to 13,000;
    // on 2024-10-10 both Interest only (260 = 2% of 13,000) and top-up Loan (10,000) occur
    const disbursements = [
      { amount: 25000, disbursed_on: '2023-11-10' },
      { amount: 10000, disbursed_on: '2024-10-10' },
    ];
    const repayments = [{ id: 'p', principal_part: 12000, paid_on: '2024-09-10' }];
    expect(calculateBalanceBeforeDate(35000, disbursements, repayments, '2024-10-10')).toBe(13000);
    expect(calculateBalanceBeforeDate(35000, disbursements, repayments, '2024-11-10')).toBe(23000);

    // Same-day first payment pattern (e.g. Kavitha 2024-10-10 Loan 55,000 & Payment 1000/1100)
    expect(
      calculateBalanceBeforeDate(
        55000,
        [{ amount: 55000, disbursed_on: '2024-10-10' }],
        [],
        '2024-10-10',
      ),
    ).toBe(55000);
  });
});

