import { NextFunction, Request, Response } from 'express';
import moment from 'moment';
import { StatusCodes } from 'http-status-codes';
import { unlink } from 'fs/promises';
import * as ExpensesModel from './model';
import * as CategoriesModel from './categories/model';
import {
  ConfirmStatementImportDto,
  CreateExpense,
  CreateExpenseDto,
  Expense,
  GetExpenseSummaryQueryDto,
  GetExpensesQueryDto,
  UpdateExpenseDto,
} from './types';
import { formatExpensesFromCSV, readCsvRows } from './csv';
import { parseStatementPdf, UnsupportedStatementError } from './statements';
import { APIError, toAPIError } from '../../APIError';
import { DATE_FORMAT, HTTP_ERRORS } from '../../constants';
import { fromStringToDate } from '../../utils';
import {
  createExpenseFromDto,
  fromExpenseToDto,
  getExpenseQueryFromDto,
  ImportedExpense,
  installmentsToContinue,
  isPrepaidOf,
  updateExpenseFromDto,
  withRemainingInstallments,
} from './dto';

export async function getExpenseById(req: Request, res: Response, next: NextFunction) {
  try {
    const { _id } = req.params;
    const expense = await ExpensesModel.findOne(_id);

    if (!expense) {
      throw new APIError({
        method: getExpenseById.name,
        ...HTTP_ERRORS.NOT_FOUND,
      });
    }

    return res.status(StatusCodes.OK).send(fromExpenseToDto(expense));
  } catch (error) {
    next(toAPIError(error, getExpenseById.name));
    return true;
  }
}

export async function getExpenses(req: Request, res: Response, next: NextFunction) {
  try {
    const getExpensesQuery = getExpenseQueryFromDto(req.query as GetExpensesQueryDto);
    const result = await ExpensesModel.find(getExpensesQuery);

    const formattedExpenses = result.expenses.map(fromExpenseToDto);

    return res.status(StatusCodes.OK).send({ expenses: formattedExpenses, total: result.total });
  } catch (error) {
    next(toAPIError(error, getExpenses.name));
    return true;
  }
}

export async function getExpenseSummary(req: Request, res: Response, next: NextFunction) {
  try {
    const { year } = req.query as GetExpenseSummaryQueryDto;
    const result = await ExpensesModel.summary(Number(year));

    return res.status(StatusCodes.OK).send(result);
  } catch (error) {
    next(toAPIError(error, getExpenseSummary.name));
    return true;
  }
}

export async function getExpenseCategories(_req: Request, res: Response, next: NextFunction) {
  try {
    const result = await ExpensesModel.categories();

    return res.status(StatusCodes.OK).send({ categories: result });
  } catch (error) {
    next(toAPIError(error, getExpenseCategories.name));
    return true;
  }
}

export async function createExpense(req: Request, res: Response, next: NextFunction) {
  try {
    const { category, type } = req.body as CreateExpenseDto;
    await CategoriesModel.assertKnown([{ category, type }], createExpense.name);
    const expenses = createExpenseFromDto(req.body as CreateExpenseDto);

    const _id = await ExpensesModel.bulkInsert(expenses);

    return res.status(StatusCodes.CREATED).send({ _id });
  } catch (error) {
    next(toAPIError(error, createExpense.name));
    return true;
  }
}

export async function updateExpense(req: Request, res: Response, next: NextFunction) {
  try {
    const { _id } = req.params;

    const expense = await ExpensesModel.findOne(_id);

    if (!expense) {
      throw new APIError({ method: updateExpense.name, ...HTTP_ERRORS.NOT_FOUND });
    }

    // The category must match the type the expense ends up with
    const { category, type } = req.body as UpdateExpenseDto;
    if (category !== undefined || type !== undefined) {
      await CategoriesModel.assertKnown(
        [{ category: category ?? expense.category, type: type ?? expense.type }],
        updateExpense.name,
      );
    }

    const updateExpensePayload = updateExpenseFromDto(req.body as UpdateExpenseDto);

    const updatedExpense = await ExpensesModel.updateOne(expense, updateExpensePayload);

    return res.status(StatusCodes.OK).send(updatedExpense);
  } catch (error) {
    next(toAPIError(error, updateExpense.name));
    return true;
  }
}

export async function deleteExpense(req: Request, res: Response, next: NextFunction) {
  try {
    const { _id } = req.params;
    const deletedExpense = await ExpensesModel.deleteOne(_id);

    if (!deletedExpense) {
      throw new APIError({ method: deleteExpense.name, ...HTTP_ERRORS.NOT_FOUND });
    }

    return res.status(StatusCodes.NO_CONTENT).send();
  } catch (error) {
    next(toAPIError(error, deleteExpense.name));
    return true;
  }
}

/** Installments of the purchase of `expense` saved after its month, latest first */
function savedLater(expense: CreateExpense, value: number) {
  return ExpensesModel.findLaterInstallments(
    {
      description: expense.description,
      value,
      type: expense.type,
      total: expense.installments!.total,
    },
    moment.utc(expense.date).endOf('month').toDate(),
  );
}

/**
 * A prepaid installment pays off its purchase's last installment, so remove that one if an
 * earlier import saved it ahead. The installments left after this bill are then numbered
 * after the prepaid ones. Runs before the batch is saved. Returns how many were removed.
 */
async function removePrepaidInstallments(imported: ImportedExpense[]): Promise<number> {
  const removed = new Set<string>();
  // The installments left after this bill, by purchase, and the number to continue from
  const leftByPurchase = new Map<string, { left: Expense[]; after: number }>();

  for (const expense of imported.filter((e) => e.installments && e.prepaid)) {
    const later = (await savedLater(expense, expense.prepaid!.fullValue)).filter(
      (saved) => !removed.has(saved._id.toString()),
    );
    if (later.length === 0) continue;
    // Latest first, so the first one is the purchase's last installment
    const [last, ...left] = later;
    // The prepaid installment is part of that purchase
    expense.purchaseId ??= last.purchaseId;
    await ExpensesModel.deleteOne(last._id.toString());
    removed.add(last._id.toString());

    const key = later[later.length - 1]._id.toString();
    const after = Math.max(leftByPurchase.get(key)?.after ?? 0, expense.installments!.current);
    leftByPurchase.set(key, { left, after });
  }

  for (const { left, after } of leftByPurchase.values()) {
    const inOrder = [...left].reverse();
    for (const [index, saved] of inOrder.entries()) {
      const current = after + index + 1;
      if (current > saved.installments!.total || current === saved.installments!.current) continue;
      await ExpensesModel.updateOne(saved, {
        installments: { current, total: saved.installments!.total },
      });
    }
  }
  return removed.size;
}

/**
 * Give the imported installments the id of the purchase they belong to (see
 * ExpensesModel.assignPurchaseIds). A prepaid installment, numbered out of its purchase's
 * order, takes its purchase's id: the one saved earlier (see removePrepaidInstallments), else
 * the one of the regular installment it was charged with.
 */
async function assignPurchaseIds(imported: ImportedExpense[]): Promise<void> {
  await ExpensesModel.assignPurchaseIds(imported.filter((expense) => !expense.prepaid));
  for (const expense of imported.filter((e) => e.installments && e.prepaid && !e.purchaseId)) {
    expense.purchaseId = imported.find(
      (other) => other.installments && !other.prepaid && isPrepaidOf(expense, other),
    )?.purchaseId;
  }
  // Prepaid installments of a purchase not seen before get a new id
  await ExpensesModel.assignPurchaseIds(imported.filter((expense) => expense.prepaid));
}

/**
 * Save the later installments of the imported rows in the months after them, skipping
 * purchases whose later installments an earlier import already saved, and any single
 * installment already saved. Returns how many were saved.
 */
async function saveUpcomingInstallments(imported: ImportedExpense[]): Promise<number> {
  const toContinue: CreateExpense[] = [];
  for (const latest of installmentsToContinue(imported)) {
    const later = await savedLater(latest, latest.value);
    if (later.length === 0) toContinue.push(latest);
  }
  const upcoming = toContinue.flatMap((expense) => withRemainingInstallments(expense).slice(1));
  if (upcoming.length === 0) return 0;

  const duplicates = await ExpensesModel.findDuplicates(upcoming);
  const newOnes = upcoming.filter((_expense, index) => !duplicates[index]);
  if (newOnes.length === 0) return 0;

  const { _ids } = await ExpensesModel.bulkInsert(newOnes);
  return _ids.length;
}

function invalidCsvError(reason: string) {
  return new APIError({
    method: importExpenses.name,
    status: HTTP_ERRORS.VALIDATION_ERROR.status,
    message: `Invalid CSV file: ${reason}`,
  });
}

export async function importExpenses(req: Request, res: Response, next: NextFunction) {
  const file = req.file;

  try {
    if (!file) {
      throw invalidCsvError('no file uploaded (expected form field "csvFile")');
    }

    const rows = await readCsvRows(file.path).catch((error) => {
      console.log(`[${importExpenses.name}] could not parse CSV`, error);
      throw invalidCsvError('the file could not be parsed');
    });

    const expenses: CreateExpense[] = rows.map((row, index) => {
      try {
        return formatExpensesFromCSV(row);
      } catch (error) {
        console.log(`[${importExpenses.name}] invalid row`, row, error);
        // +2: rows are 0-based and line 1 holds the headers
        throw invalidCsvError(`line ${index + 2} has an invalid or missing value`);
      }
    });

    // Rows already saved (same date, description, value and type) are skipped
    await CategoriesModel.assertKnown(expenses, importExpenses.name);

    await ExpensesModel.assignPurchaseIds(expenses);
    const duplicates = await ExpensesModel.findDuplicates(expenses);
    const newExpenses = expenses.filter((_expense, index) => !duplicates[index]);
    const { _ids } = newExpenses.length
      ? await ExpensesModel.bulkInsert(newExpenses)
      : { _ids: [] as string[] };
    const upcomingInstallments = await saveUpcomingInstallments(expenses);

    return res.status(StatusCodes.OK).send({
      _ids,
      total: expenses.length,
      inserted: _ids.length,
      skipped: expenses.length - _ids.length,
      upcomingInstallments,
    });
  } catch (error) {
    next(toAPIError(error, importExpenses.name));
    return true;
  } finally {
    if (file) {
      await unlink(file.path).catch(() => undefined);
    }
  }
}

function invalidStatementError(reason: string) {
  return new APIError({
    method: previewStatementImport.name,
    status: HTTP_ERRORS.VALIDATION_ERROR.status,
    message: `Invalid statement: ${reason}`,
  });
}

/**
 * Parse an uploaded PDF statement and return its rows for review. Nothing is saved:
 * the user checks the rows, sets categories, and sends them to confirmStatementImport.
 */
export async function previewStatementImport(req: Request, res: Response, next: NextFunction) {
  try {
    const file = req.file;
    if (!file) {
      throw invalidStatementError('no file uploaded (expected form field "statement")');
    }

    const statement = await parseStatementPdf(new Uint8Array(file.buffer)).catch((error) => {
      if (error instanceof UnsupportedStatementError) throw invalidStatementError(error.message);
      console.log(`[${previewStatementImport.name}] could not parse PDF`, error);
      throw invalidStatementError('the PDF could not be read');
    });

    const [duplicates, pastCategories, expenseCategories, incomeCategories] = await Promise.all([
      ExpensesModel.findDuplicates(
        statement.rows.map((row) => ({
          ...row,
          date: fromStringToDate(row.date, DATE_FORMAT.STRING_INPUT_FORMAT),
        })),
      ),
      ExpensesModel.latestCategoryByDescription(statement.rows.map((row) => row.description)),
      CategoriesModel.names('expense'),
      CategoriesModel.names('income'),
    ]);

    // Only configured categories of the row's type are pre-filled: the one used last time for
    // this description, else the bank's category when it matches one (ignoring case and accents)
    const prefill = (row: (typeof statement.rows)[number]) => {
      const configured = row.type === 'income' ? incomeCategories : expenseCategories;
      const past = pastCategories.get(row.description);
      if (past && configured.includes(past)) return past;
      return CategoriesModel.matchConfigured(row.category, configured);
    };

    const rows = statement.rows.map((row, index) => ({
      ...row,
      category: prefill(row),
      duplicate: duplicates[index],
      // Pre-checked unless it's already saved or flagged (self-transfer, card bill payment)
      include: !duplicates[index] && !row.flag,
    }));

    return res.status(StatusCodes.OK).send({
      source: statement.source,
      label: statement.label,
      warnings: statement.warnings,
      rows,
    });
  } catch (error) {
    next(toAPIError(error, previewStatementImport.name));
    return true;
  }
}

/**
 * Save the statement rows the user reviewed. Rows are saved as sent: duplicates were already
 * unchecked in the preview. Installments also get their later installments saved ahead, and
 * prepaid ones remove the last installment an earlier import saved ahead.
 */
export async function confirmStatementImport(req: Request, res: Response, next: NextFunction) {
  try {
    const { rows } = req.body as ConfirmStatementImportDto;
    await CategoriesModel.assertKnown(
      rows.map((row) => ({ category: row.category.trim(), type: row.type })),
      confirmStatementImport.name,
    );

    const imported: ImportedExpense[] = rows.map((row) => ({
      ...row,
      category: row.category.trim(),
      date: fromStringToDate(row.date, DATE_FORMAT.STRING_INPUT_FORMAT),
    }));
    const prepaidRemoved = await removePrepaidInstallments(imported);
    await assignPurchaseIds(imported);
    // Saved without the prepaid marker, which only matters while importing
    const expenses: CreateExpense[] = imported.map(({ prepaid: _prepaid, ...expense }) => expense);
    const { _ids } = expenses.length
      ? await ExpensesModel.bulkInsert(expenses)
      : { _ids: [] as string[] };
    const upcomingInstallments = await saveUpcomingInstallments(imported);

    return res.status(StatusCodes.CREATED).send({
      total: rows.length,
      inserted: _ids.length,
      upcomingInstallments,
      prepaidRemoved,
    });
  } catch (error) {
    next(toAPIError(error, confirmStatementImport.name));
    return true;
  }
}
