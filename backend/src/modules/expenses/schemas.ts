import { z } from 'zod';

// MongoDB ObjectId: 24 hex characters
const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/);

export const expenseTypeSchema = z.enum(['expense', 'income']);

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
    /** Defaults to 'expense' */
    type: expenseTypeSchema.optional(),
    /** Left out of the summary; defaults to false */
    hidden: z.boolean().optional(),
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
    type: expenseTypeSchema.optional(),
    hidden: z.boolean().optional(),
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
    type: expenseTypeSchema.optional(),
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

const installmentsSchema = z.object({
  current: z.number().int().positive(),
  total: z.number().int().positive(),
});

/** One reviewed row from a statement preview, as the user confirmed it */
export const statementRowSchema = z
  .object({
    date: z.string().date(),
    description: z.string().min(1),
    category: z.string().trim().min(1),
    value: z.number().positive(),
    type: expenseTypeSchema,
    installments: installmentsSchema.nullable(),
    /** An installment paid ahead of its month: what it would have cost */
    prepaid: z
      .object({ fullValue: z.number().positive() })
      .strict()
      .nullable()
      .optional(),
  })
  .strict();

export const confirmStatementImportBodySchema = z
  .object({
    rows: z.array(statementRowSchema).max(5000),
  })
  .strict();

export const confirmStatementImportSchema = z.object({
  body: confirmStatementImportBodySchema,
});
