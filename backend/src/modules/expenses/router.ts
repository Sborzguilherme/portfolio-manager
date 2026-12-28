import { Router } from 'express';
import * as expenseController from './controller';
import { validate, uploadMiddleware, pdfUploadMiddleware } from '../../middlewares';
import {
  getExpenseByIdSchema,
  createExpenseSchema,
  deleteExpenseSchema,
  updateExpenseSchema,
  getExpensesSchema,
  getExpenseSummarySchema,
  confirmStatementImportSchema,
} from './schemas';

const router = Router();

// Fixed paths must come before '/expense/:_id', or 'summary' would be read as an id
router.get(
  '/expense/summary',
  validate(getExpenseSummarySchema),
  expenseController.getExpenseSummary,
);
router.get('/expense/categories', expenseController.getExpenseCategories);

router.get(
  '/expense/:_id',
  validate(getExpenseByIdSchema),
  expenseController.getExpenseById,
);
router.get(
  '/expense',
  validate(getExpensesSchema),
  expenseController.getExpenses,
);
router.post(
  '/expense',
  validate(createExpenseSchema),
  expenseController.createExpense,
);
router.patch(
  '/expense/:_id',
  validate(updateExpenseSchema),
  expenseController.updateExpense,
);
router.delete(
  '/expense/:_id',
  validate(deleteExpenseSchema),
  expenseController.deleteExpense,
);

router.post(
  '/expense/import',
  uploadMiddleware.single('csvFile'),
  expenseController.importExpenses,
);

// PDF statements: preview (parse, save nothing), then confirm the reviewed rows
router.post(
  '/expense/import/statement/preview',
  pdfUploadMiddleware.single('statement'),
  expenseController.previewStatementImport,
);
router.post(
  '/expense/import/statement',
  validate(confirmStatementImportSchema),
  expenseController.confirmStatementImport,
);

export default router;
