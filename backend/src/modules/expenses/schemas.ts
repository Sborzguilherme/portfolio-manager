import { z } from 'zod';

// MongoDB ObjectId: 24 hex characters
const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/);

export const getExpenseByIdSchema = z.object({
  params: z.object({
    _id: objectIdSchema,
  }),
});

export const createExpenseBodySchema = z
  .object({
    date: z.string().date(),
    category: z.string(),
    description: z.string(),
    value: z.number(),
    installments: z.number().int().positive().optional().nullable(),
  })
  .strict();

export const createExpenseSchema = z.object({
  body: createExpenseBodySchema,
});

export const updateExpenseBodySchema = z
  .object({
    date: z.string().date().optional(),
    category: z.string().optional(),
    description: z.string().optional(),
    value: z.number().optional(),
    installments: z
      .object({
        current: z.number(),
        total: z.number(),
      })
      .optional(),
  })
  .strict();

export const updateExpenseSchema = z.object({
  params: z.object({
    _id: objectIdSchema,
  }),
  body: updateExpenseBodySchema,
});

export const deleteExpenseSchema = z.object({
  params: z.object({
    _id: objectIdSchema,
  }),
});

export const getExpensesQuery = z
  .object({
    category: z.string().optional(),
    startDate: z.string().date().optional(),
    endDate: z.string().date().optional(),
    pageSize: z.string(),
    pageNumber: z.string(),
  })
  .strict();

export const getExpensesSchema = z.object({
  query: getExpensesQuery,
});

export const getExpenseSummaryQuery = z
  .object({
    year: z.string().regex(/^\d{4}$/),
  })
  .strict();

export const getExpenseSummarySchema = z.object({
  query: getExpenseSummaryQuery,
});
