import { z } from 'zod';

export const MAX_SPENDING_MONTHS = 12;

const monthlySpendingSchema = z.discriminatedUnion('mode', [
  /** The average of the last `months` full months, before the current one */
  z
    .object({
      mode: z.literal('average'),
      months: z.number().int().min(1).max(MAX_SPENDING_MONTHS),
    })
    .strict(),
  /** A set amount, for when recent months aren't typical */
  z.object({ mode: z.literal('fixed'), amount: z.number().positive() }).strict(),
]);

const updateSettingsBodySchema = z
  .object({
    /** Null clears it */
    investmentPercent: z.number().min(0).max(100).nullable(),
    monthlySpending: monthlySpendingSchema,
  })
  .partial()
  .strict();

export type UpdateSettingsDto = z.infer<typeof updateSettingsBodySchema>;

export const updateSettingsSchema = z.object({
  body: updateSettingsBodySchema,
});
