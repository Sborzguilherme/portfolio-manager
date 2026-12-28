import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/);

const categoryBodySchema = z
  .object({
    name: z.string().trim().min(1).max(60),
  })
  .strict();

export type CategoryBodyDto = z.infer<typeof categoryBodySchema>;

export const createCategorySchema = z.object({
  body: categoryBodySchema,
});

export const renameCategorySchema = z.object({
  params: z.object({ _id: objectIdSchema }),
  body: categoryBodySchema,
});

export const deleteCategorySchema = z.object({
  params: z.object({ _id: objectIdSchema }),
});
