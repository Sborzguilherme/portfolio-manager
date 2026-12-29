import { Router } from 'express';
import * as debtsController from './controller';
import { pdfUploadMiddleware } from '../../middlewares';

const router = Router();

// What's still owed on installment purchases, read from the expenses
router.get('/debt/installments', debtsController.getInstallmentDebts);

// The mortgage, as the bank's statement (DDC) last uploaded says: nothing is calculated here
router.get('/debt/mortgage', debtsController.getMortgage);
router.post(
  '/debt/mortgage/statement',
  pdfUploadMiddleware.single('statement'),
  debtsController.uploadMortgageStatement,
);

export default router;
