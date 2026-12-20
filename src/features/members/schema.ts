import { z } from 'zod';

export const memberFormSchema = z.object({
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
});

export type MemberFormValues = z.infer<typeof memberFormSchema>;

