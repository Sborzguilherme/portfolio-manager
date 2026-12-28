import { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { unlink } from 'fs/promises';
import * as ExpensesModel from './model';
import {
  CreateExpense,
  CreateExpenseDto,
  GetExpenseSummaryQueryDto,
  GetExpensesQueryDto,
  UpdateExpenseDto,
} from './types';
import { formatExpensesFromCSV, readCsvRows } from './csv';
import { APIError, toAPIError } from '../../APIError';
import { HTTP_ERRORS } from '../../constants';
import {
  createExpenseFromDto,
  fromExpenseToDto,
  getExpenseQueryFromDto,
  updateExpenseFromDto,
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

    const updateExpensePayload = updateExpenseFromDto(req.body as UpdateExpenseDto);

    const updatedExpense = await ExpensesModel.updateOne(_id, updateExpensePayload);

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

    const { _ids } = await ExpensesModel.bulkInsert(expenses);

    // Rows that hit the unique index (same date, description and value) are skipped
    return res.status(StatusCodes.OK).send({
      _ids,
      total: expenses.length,
      inserted: _ids.length,
      skipped: expenses.length - _ids.length,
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
