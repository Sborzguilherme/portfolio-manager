import path from 'path';
import { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { APIError, toAPIError } from '../../../APIError';
import { DATE_FORMAT, HTTP_ERRORS } from '../../../constants';
import { deleteFile, findFile, openFile, saveFile } from '../../../files';
import { ATTACHMENT_TYPES } from '../../../middlewares';
import { fromStringToDate } from '../../../utils';
import * as ExpensesModel from '../../expenses/model';
import * as CategoriesModel from '../../expenses/categories/model';
import * as ContractsModel from './model';
import {
  Contract,
  ContractDto,
  ContractInput,
  ContractPayment,
  PaymentInput,
  PaymentInvoice,
} from './types';

// Sums of decimal values pick up floating point noise, so round money to cents
const roundMoney = (value: number) => Math.round(value * 100) / 100;

function toDto(contract: Contract): ContractDto {
  const paid = roundMoney(contract.payments.reduce((sum, p) => sum + p.amount, 0));
  return { ...contract, paid, remaining: roundMoney(Math.max(contract.total - paid, 0)) };
}

/** The transaction a payment shows up as in Expenses */
const expenseFields = (
  contract: Contract,
  payment: Pick<ContractPayment, 'date' | 'amount' | 'note'>,
) => ({
  date: fromStringToDate(payment.date, DATE_FORMAT.STRING_INPUT_FORMAT),
  category: contract.category,
  description: payment.note ? `${contract.name} - ${payment.note}` : contract.name,
  value: payment.amount,
  type: 'expense' as const,
});

/** Update a payment's transaction, unless it was deleted from Expenses meanwhile */
async function syncExpense(contract: Contract, payment: ContractPayment) {
  const expense = payment.expenseId ? await ExpensesModel.findOne(payment.expenseId) : null;
  if (!expense) return;
  await ExpensesModel.updateOne(expense, expenseFields(contract, payment));
}

async function findContract(id: string, method: string): Promise<Contract> {
  const contract = await ContractsModel.findOne(id);
  if (!contract) throw new APIError({ method, ...HTTP_ERRORS.NOT_FOUND });
  return contract;
}

export async function getContracts(_req: Request, res: Response, next: NextFunction) {
  try {
    const contracts = await ContractsModel.findAll();
    return res.status(StatusCodes.OK).send(contracts.map(toDto));
  } catch (error) {
    next(toAPIError(error, getContracts.name));
    return true;
  }
}

export async function createContract(req: Request, res: Response, next: NextFunction) {
  try {
    const input = req.body as ContractInput;
    await CategoriesModel.assertKnown([{ category: input.category }], createContract.name);
    const contract = await ContractsModel.insertOne(input);
    return res.status(StatusCodes.CREATED).send(toDto(contract));
  } catch (error) {
    next(toAPIError(error, createContract.name));
    return true;
  }
}

/** Renaming or recategorizing a contract updates its payments' transactions too */
export async function updateContract(req: Request, res: Response, next: NextFunction) {
  try {
    const changes = req.body as Partial<ContractInput>;
    await findContract(req.params.id, updateContract.name);
    if (changes.category !== undefined) {
      await CategoriesModel.assertKnown([{ category: changes.category }], updateContract.name);
    }

    const contract = (await ContractsModel.updateOne(req.params.id, changes))!;
    if (changes.name !== undefined || changes.category !== undefined) {
      for (const payment of contract.payments) await syncExpense(contract, payment);
    }
    return res.status(StatusCodes.OK).send(toDto(contract));
  } catch (error) {
    next(toAPIError(error, updateContract.name));
    return true;
  }
}

/** The payments' transactions stay in Expenses: that money was spent. Their invoices go. */
export async function deleteContract(req: Request, res: Response, next: NextFunction) {
  try {
    const contract = await findContract(req.params.id, deleteContract.name);
    if (!(await ContractsModel.deleteOne(contract._id))) {
      throw new APIError({ method: deleteContract.name, ...HTTP_ERRORS.NOT_FOUND });
    }
    for (const payment of contract.payments) {
      if (payment.invoice) await deleteFile(payment.invoice.fileId);
    }
    return res.status(StatusCodes.NO_CONTENT).send();
  } catch (error) {
    next(toAPIError(error, deleteContract.name));
    return true;
  }
}

export async function createPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const contract = await findContract(req.params.id, createPayment.name);
    const { date, amount, note = '', recordExpense = true } = req.body as PaymentInput;

    let expenseId: string | null = null;
    if (recordExpense) {
      await CategoriesModel.assertKnown([{ category: contract.category }], createPayment.name);
      const { _ids } = await ExpensesModel.bulkInsert([
        { ...expenseFields(contract, { date, amount, note }), installments: null },
      ]);
      expenseId = _ids[0] ?? null;
    }

    const payment: ContractPayment = {
      _id: ContractsModel.newPaymentId(),
      date,
      amount,
      note,
      expenseId,
      invoice: null,
    };
    const updated = await ContractsModel.updateOne(contract._id, {
      payments: ContractsModel.sortPayments([...contract.payments, payment]),
    });
    return res.status(StatusCodes.CREATED).send(toDto(updated!));
  } catch (error) {
    next(toAPIError(error, createPayment.name));
    return true;
  }
}

export async function updatePayment(req: Request, res: Response, next: NextFunction) {
  try {
    const contract = await findContract(req.params.id, updatePayment.name);
    const current = contract.payments.find((p) => p._id === req.params.paymentId);
    if (!current) throw new APIError({ method: updatePayment.name, ...HTTP_ERRORS.NOT_FOUND });

    const payment = { ...current, ...(req.body as Partial<PaymentInput>) };
    await syncExpense(contract, payment);

    const updated = await ContractsModel.updateOne(contract._id, {
      payments: ContractsModel.sortPayments(
        contract.payments.map((p) => (p._id === payment._id ? payment : p)),
      ),
    });
    return res.status(StatusCodes.OK).send(toDto(updated!));
  } catch (error) {
    next(toAPIError(error, updatePayment.name));
    return true;
  }
}

/** Removes the payment's transaction from Expenses and its invoice too */
export async function deletePayment(req: Request, res: Response, next: NextFunction) {
  try {
    const { contract, payment } = await findPayment(req, deletePayment.name);

    if (payment.expenseId) await ExpensesModel.deleteOne(payment.expenseId);
    const updated = await ContractsModel.updateOne(contract._id, {
      payments: contract.payments.filter((p) => p._id !== payment._id),
    });
    if (payment.invoice) await deleteFile(payment.invoice.fileId);
    return res.status(StatusCodes.OK).send(toDto(updated!));
  } catch (error) {
    next(toAPIError(error, deletePayment.name));
    return true;
  }
}

async function findPayment(req: Request, method: string) {
  const contract = await findContract(req.params.id, method);
  const payment = contract.payments.find((p) => p._id === req.params.paymentId);
  if (!payment) throw new APIError({ method, ...HTTP_ERRORS.NOT_FOUND });
  return { contract, payment };
}

/** Set a payment's invoice, keeping the rest of the payment as it is */
const setInvoice = (contract: Contract, paymentId: string, invoice: PaymentInvoice | null) =>
  ContractsModel.updateOne(contract._id, {
    payments: contract.payments.map((p) => (p._id === paymentId ? { ...p, invoice } : p)),
  });

/** Attach an invoice (multipart field "invoice"); replaces the one already there */
export async function uploadInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const { file } = req;
    if (!file) {
      throw new APIError({
        method: uploadInvoice.name,
        status: HTTP_ERRORS.VALIDATION_ERROR.status,
        message: 'Attach the invoice file in the "invoice" field',
      });
    }
    const { contract, payment } = await findPayment(req, uploadInvoice.name);

    // Multer reads the filename as latin1, so names like "Elétrica.pdf" come in garbled
    const filename = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const extension = path.extname(filename).toLowerCase();
    const invoice = await saveFile(file.buffer, {
      filename,
      contentType: ATTACHMENT_TYPES[extension] ?? file.mimetype,
    });
    const updated = await setInvoice(contract, payment._id, invoice);
    if (payment.invoice) await deleteFile(payment.invoice.fileId);
    return res.status(StatusCodes.OK).send(toDto(updated!));
  } catch (error) {
    next(toAPIError(error, uploadInvoice.name));
    return true;
  }
}

/** The invoice itself, to view in the browser, or to save with ?download=1 */
export async function getInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const { payment } = await findPayment(req, getInvoice.name);
    const invoice = payment.invoice;
    if (!invoice || !(await findFile(invoice.fileId))) {
      throw new APIError({ method: getInvoice.name, ...HTTP_ERRORS.NOT_FOUND });
    }

    const disposition = req.query.download ? 'attachment' : 'inline';
    res.set({
      'Content-Type': invoice.contentType,
      'Content-Length': String(invoice.size),
      'Content-Disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(invoice.filename)}`,
      'X-Content-Type-Options': 'nosniff',
    });
    openFile(invoice.fileId)
      .on('error', (error) => next(toAPIError(error, getInvoice.name)))
      .pipe(res);
    return true;
  } catch (error) {
    next(toAPIError(error, getInvoice.name));
    return true;
  }
}

export async function deleteInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const { contract, payment } = await findPayment(req, deleteInvoice.name);
    if (!payment.invoice) {
      throw new APIError({ method: deleteInvoice.name, ...HTTP_ERRORS.NOT_FOUND });
    }
    const updated = await setInvoice(contract, payment._id, null);
    await deleteFile(payment.invoice.fileId);
    return res.status(StatusCodes.OK).send(toDto(updated!));
  } catch (error) {
    next(toAPIError(error, deleteInvoice.name));
    return true;
  }
}
