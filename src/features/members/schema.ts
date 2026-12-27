import { z } from 'zod';

export const memberFormSchema = z.object({
  member_no: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(1, 'validation.positiveAmount').max(9999, 'validation.tooLarge').optional(),
  ),
  index_page: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(1, 'validation.positiveAmount').max(9999, 'validation.tooLarge').optional(),
  ),
  ledger_page: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(1, 'validation.positiveAmount').max(9999, 'validation.tooLarge').optional(),
  ),
  name_ta: z.string().trim().min(1, 'validation.required'),
  name_en: z.string().trim().min(1, 'validation.required'),
  phone: z
    .string()
    .trim()
    .refine((val) => val === '' || /^[0-9+\-\s]{7,15}$/.test(val), {
      message: 'validation.invalidPhone',
    }),
  joined_on: z.string().trim().min(1, 'validation.required'),
  status: z.enum(['active', 'inactive']),
  id_last4: z
    .string()
    .trim()
    .refine((val) => val === '' || /^[0-9]{4}$/.test(val), {
      message: 'validation.idLast4',
    }),
  family_code: z.string().trim().max(20, 'validation.tooLarge'),
  bank_name: z.string().trim().max(80, 'validation.tooLarge').optional(),
  bank_account_no: z.string().trim().max(30, 'validation.tooLarge').optional(),
  bank_ifsc: z.string().trim().max(20, 'validation.tooLarge').optional(),
  upi_id: z.string().trim().max(80, 'validation.tooLarge').optional(),
  bulk_amount: z.coerce
    .number()
    .finite()
    .min(0, 'validation.nonNegative')
    .max(5_000_000, 'validation.tooLarge')
    .optional(),
  bulk_upto_month: z.string().trim().optional(),
});

export type MemberFormValues = z.infer<typeof memberFormSchema>;

