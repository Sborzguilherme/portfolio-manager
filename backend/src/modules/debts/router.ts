import { Router } from 'express';
import * as debtsController from './controller';
import * as contractsController from './contracts/controller';
import {
  createContractSchema,
  createPaymentSchema,
  deleteContractSchema,
  deletePaymentSchema,
  invoiceSchema,
  updateContractSchema,
  updatePaymentSchema,
} from './contracts/schemas';
import { attachmentUploadMiddleware, pdfUploadMiddleware, validate } from '../../middlewares';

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

// Signed contracts paid in part; each payment is also recorded as an expense
router.get('/debt/contracts', contractsController.getContracts);
router.post('/debt/contracts', validate(createContractSchema), contractsController.createContract);
router.patch(
  '/debt/contracts/:id',
  validate(updateContractSchema),
  contractsController.updateContract,
);
router.delete(
  '/debt/contracts/:id',
  validate(deleteContractSchema),
  contractsController.deleteContract,
);
router.post(
  '/debt/contracts/:id/payments',
  validate(createPaymentSchema),
  contractsController.createPayment,
);
router.patch(
  '/debt/contracts/:id/payments/:paymentId',
  validate(updatePaymentSchema),
  contractsController.updatePayment,
);
router.delete(
  '/debt/contracts/:id/payments/:paymentId',
  validate(deletePaymentSchema),
  contractsController.deletePayment,
);

// A payment's invoice (PDF or image), stored in GridFS
const invoicePath = '/debt/contracts/:id/payments/:paymentId/invoice';
router.put(
  invoicePath,
  validate(invoiceSchema),
  attachmentUploadMiddleware.single('invoice'),
  contractsController.uploadInvoice,
);
router.get(invoicePath, validate(invoiceSchema), contractsController.getInvoice);
router.delete(invoicePath, validate(invoiceSchema), contractsController.deleteInvoice);

export default router;
