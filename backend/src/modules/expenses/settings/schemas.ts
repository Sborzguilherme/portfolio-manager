import { z } from 'zod';

const updateSettingsBodySchema = z
  .object({
    /** Null clears it */
    investmentPercent: z.number().min(0).max(100).nullable(),
  })
  .strict();

export type UpdateSettingsDto = z.infer<typeof updateSettingsBodySchema>;

export const updateSettingsSchema = z.object({
  body: updateSettingsBodySchema,
});
