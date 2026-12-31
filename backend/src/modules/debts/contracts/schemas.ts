import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/);
const moneySchema = z.number().positive();

const contractBodySchema = z
  .object({
    name: z.string().trim().min(1),
    counterparty: z.string().trim(),
    signedAt: z.string().date().nullable(),
    total: moneySchema,
    expectedBy: z.string().date().nullable(),
    category: z.string().trim().min(1),
    notes: z.string(),
  })
  .strict();

export const createContractSchema = z.object({ body: contractBodySchema });

export const updateContractSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: contractBodySchema.partial(),
});

export const deleteContractSchema = z.object({ params: z.object({ id: objectIdSchema }) });

export const createPaymentSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      date: z.string().date(),
      amount: moneySchema,
      note: z.string().optional(),
      recordExpense: z.boolean().optional(),
    })
    .strict(),
});

export const updatePaymentSchema = z.object({
  params: z.object({ id: objectIdSchema, paymentId: objectIdSchema }),
  body: z
    .object({
      date: z.string().date().optional(),
      amount: moneySchema.optional(),
      note: z.string().optional(),
    })
    .strict(),
});

export const deletePaymentSchema = z.object({
  params: z.object({ id: objectIdSchema, paymentId: objectIdSchema }),
});

/** Uploading, reading or removing a payment's invoice */
export const invoiceSchema = z.object({
  params: z.object({ id: objectIdSchema, paymentId: objectIdSchema }),
});
