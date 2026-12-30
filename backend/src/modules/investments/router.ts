import { Router } from 'express';
import * as controller from './controller';
import {
  createAssetSchema,
  createFixedIncomeSchema,
  createIncomeSchema,
  createRedemptionSchema,
  createTradeSchema,
  deleteRedemptionSchema,
  idSchema,
  importSchema,
  updateAssetSchema,
  updateFixedIncomeSchema,
  updateIncomeSchema,
  updateTradeSchema,
} from './schemas';
import { validate } from '../../middlewares';

const router = Router();

// Totals, allocation, net worth per month and income per month, valued with today's
// quotes and Banco Central's rates
router.get('/investments/summary', controller.getSummary);

// Stocks, FIIs and ETFs: positions are worked out from their trades
router.get('/investments/positions', controller.getPositions);
router.post('/investments/assets', validate(createAssetSchema), controller.createAsset);
router.patch('/investments/assets/:id', validate(updateAssetSchema), controller.updateAsset);
router.delete('/investments/assets/:id', validate(idSchema), controller.deleteAsset);
router.post('/investments/trades', validate(createTradeSchema), controller.createTrade);
router.patch('/investments/trades/:id', validate(updateTradeSchema), controller.updateTrade);
router.delete('/investments/trades/:id', validate(idSchema), controller.deleteTrade);

// Dividends, JCP and FII income
router.get('/investments/income', controller.getIncome);
router.post('/investments/income', validate(createIncomeSchema), controller.createIncome);
router.patch('/investments/income/:id', validate(updateIncomeSchema), controller.updateIncome);
router.delete('/investments/income/:id', validate(idSchema), controller.deleteIncome);

// Fixed income: each application is valued on its rate's curve
router.get('/investments/fixed-income', controller.getFixedIncome);
router.post(
  '/investments/fixed-income',
  validate(createFixedIncomeSchema),
  controller.createFixedIncome,
);
router.patch(
  '/investments/fixed-income/:id',
  validate(updateFixedIncomeSchema),
  controller.updateFixedIncome,
);
router.delete('/investments/fixed-income/:id', validate(idSchema), controller.deleteFixedIncome);
router.post(
  '/investments/fixed-income/:id/redemptions',
  validate(createRedemptionSchema),
  controller.createRedemption,
);
router.delete(
  '/investments/fixed-income/:id/redemptions/:redemptionId',
  validate(deleteRedemptionSchema),
  controller.deleteRedemption,
);

// One-time load of a history: inserts only what isn't stored yet
router.post('/investments/import', validate(importSchema), controller.importInvestments);

export default router;
