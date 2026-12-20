import { z } from 'zod';

export const loanFormSchema = z.object({
  member_id: z.string().trim().min(1, 'validation.required'),
  principal: z.coerce
    .number()
    .finite()
    .positive('validation.positiveAmount')
    .max(10_000_000, 'validation.tooLarge'),
  interest_pct: z.coerce
    .number()
    .finite()
    .min(0, 'validation.nonNegative')
    .max(60, 'validation.interestMax'),
  term_months: z.coerce
    .number()
    .int('validation.wholeMonths')
    .min(1, 'validation.minOneMonth')
    .max(120, 'validation.maxMonths'),
  issued_on: z.string().trim().min(1, 'validation.required'),
  status: z.enum(['requested', 'active']),
  purpose: z.string().trim(),
});

export type LoanFormValues = z.infer<typeof loanFormSchema>;

export const repaymentSchema = z.object({
  amount: z.coerce
    .number()
    .finite()
    .positive('validation.positiveAmount')
    .max(10_000_000, 'validation.tooLarge'),
  paid_on: z.string().trim().min(1, 'validation.required'),
});

export type RepaymentFormValues = z.infer<typeof repaymentSchema>;

