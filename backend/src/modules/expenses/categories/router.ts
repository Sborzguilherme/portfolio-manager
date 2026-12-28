import { Router } from 'express';
import * as categoryController from './controller';
import { validate } from '../../../middlewares';
import { createCategorySchema, deleteCategorySchema, renameCategorySchema } from './schemas';

// Configured expense categories, managed from the Admin page
const router = Router();

router.get('/admin/expense-categories', categoryController.listCategories);
router.post(
  '/admin/expense-categories',
  validate(createCategorySchema),
  categoryController.createCategory,
);
router.patch(
  '/admin/expense-categories/:_id',
  validate(renameCategorySchema),
  categoryController.renameCategory,
);
router.delete(
  '/admin/expense-categories/:_id',
  validate(deleteCategorySchema),
  categoryController.deleteCategory,
);

export default router;
