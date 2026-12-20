import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('validation.invalidEmail'),
  password: z.string().min(6, 'validation.passwordMin'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const groupSettingsSchema = z.object({
  name: z.string().trim().min(2, 'validation.required'),
  village: z.string().trim(),
  district: z.string().trim(),
  default_saving: z.coerce
    .number()
    .finite()
    .min(0, 'validation.nonNegative')
    .max(100000, 'validation.tooLarge'),
  default_interest_pct: z.coerce
    .number()
    .finite()
    .min(0, 'validation.nonNegative')
    .max(60, 'validation.interestMax'),
});

export type GroupSettingsValues = z.infer<typeof groupSettingsSchema>;

export const createGroupSchema = groupSettingsSchema.extend({
  full_name: z.string().trim().min(2, 'validation.required'),
});

export type CreateGroupValues = z.infer<typeof createGroupSchema>;

