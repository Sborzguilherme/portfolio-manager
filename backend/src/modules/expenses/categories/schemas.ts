import { z } from 'zod';
import { expenseTypeSchema } from '../schemas';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/);

const nameSchema = z.string().trim().min(1).max(60);
// "#257de0"
const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const createCategoryBodySchema = z
  .object({
    name: nameSchema,
    /** Defaults to 'expense' */
    type: expenseTypeSchema.optional(),
    /** Defaults to the next free palette color */
    color: colorSchema.optional(),
  })
  .strict();

const updateCategoryBodySchema = z
  .object({
    name: nameSchema.optional(),
    color: colorSchema.optional(),
    /** Counted as invested instead of spent in the summary */
    investment: z.boolean().optional(),
    /** Move to the other list; refused while rows of the current type use it */
    type: expenseTypeSchema.optional(),
  })
  .strict()
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'Send at least one change',
  });

export type CreateCategoryDto = z.infer<typeof createCategoryBodySchema>;
export type UpdateCategoryDto = z.infer<typeof updateCategoryBodySchema>;

export const createCategorySchema = z.object({
  body: createCategoryBodySchema,
});

export const updateCategorySchema = z.object({
  params: z.object({ _id: objectIdSchema }),
  body: updateCategoryBodySchema,
});

export const deleteCategorySchema = z.object({
  params: z.object({ _id: objectIdSchema }),
});
