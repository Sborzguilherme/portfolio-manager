import { Router } from 'express';
import expensesRouter from './modules/expenses/router';
import expenseCategoriesRouter from './modules/expenses/categories/router';
import investmentsRouter from './modules/investments/router';
import debtsRouter from './modules/debts/router';

const router = Router();

router.use('/', expensesRouter);
router.use('/', expenseCategoriesRouter);
router.use('/', investmentsRouter);
router.use('/', debtsRouter);

export default router;
