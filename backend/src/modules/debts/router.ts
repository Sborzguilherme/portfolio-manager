import { Router } from 'express';
import * as debtsController from './controller';

// Mortgage routes are added in #32
const router = Router();

// What's still owed on installment purchases, read from the expenses
router.get('/debt/installments', debtsController.getInstallmentDebts);

export default router;
