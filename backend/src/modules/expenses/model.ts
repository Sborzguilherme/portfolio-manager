import { ObjectId } from 'mongodb';
import { getDbClient } from '../../db';
import {
  UpdateExpense,
  Expense,
  GetAllExpenses,
  GetExpensesQuery,
  CategoryTotal,
  ExpenseSummary,
} from './types';

const COLLECTION_NAME = 'expenses';
const ExpenseColletction = getDbClient().collection(COLLECTION_NAME);

export async function findOne(_id: Expense['_id']) {
  return ExpenseColletction.findOne(new ObjectId(_id)) as unknown as Promise<Expense | null>;
}

export async function updateOne(_id: Expense['_id'], expense: UpdateExpense): Promise<Expense> {
  const updatedDocument = await ExpenseColletction.findOneAndUpdate(
    { _id: new ObjectId(_id) },
    { $set: expense },
    { returnDocument: 'after' },
  );

  if (!updatedDocument) {
    throw Error(`Error updating document ${_id}`);
  }

  return {
    _id: updatedDocument._id.toString(),
    category: updatedDocument.category,
    description: updatedDocument.description,
    date: updatedDocument.date,
    value: updatedDocument.value,
    installments: updatedDocument.installments,
  };
}

export async function deleteOne(_id: Expense['_id']) {
  const deletedDocument = await ExpenseColletction.deleteOne({
    _id: new ObjectId(_id),
  });
  return deletedDocument.deletedCount;
}

export async function find({
  category,
  startDate,
  endDate,
  pageSize,
  pageNumber,
}: GetExpensesQuery): Promise<GetAllExpenses> {
  let filters = {};
  let skip = 0;
  let limit = 100;

  if (category) {
    filters = {
      ...filters,
      category,
    };
  }

  // Build one date filter so startDate and endDate can be combined
  if (startDate || endDate) {
    filters = {
      ...filters,
      date: {
        ...(startDate && { $gte: new Date(startDate) }),
        ...(endDate && { $lte: new Date(endDate) }),
      },
    };
  }

  if (pageSize && pageNumber) {
    skip = (pageNumber - 1) * pageSize;
    limit = pageSize;
  }

  const expenses = (await ExpenseColletction.aggregate([
    { $match: filters },
    {
      $group: {
        _id: null,
        expenses: {
          $push: {
            _id: '$_id',
            category: '$category',
            description: '$description',
            date: '$date',
            value: '$value',
            installments: '$installments',
          },
        },
        total: {
          $sum: 1,
        },
      },
    },
    {
      $unwind: '$expenses',
    },
    {
      $sort: {
        'expenses.date': 1,
      },
    },
    {
      $group: {
        _id: null,
        expenses: {
          $push: '$expenses',
        },
        total: { $first: '$total' },
      },
    },
    {
      $project: {
        _id: 0,
        expenses: {
          $slice: ['$expenses', skip, limit],
        },
        total: 1,
      },
    },
  ]).toArray()) as GetAllExpenses[];

  if (expenses.length === 0) {
    return {
      expenses: [],
      total: 0,
    };
  }

  return expenses[0];
}

function mapIdsFromBulkInsert(insertedIds: { [key: number]: ObjectId }) {
  return {
    _ids: Object.values(insertedIds).map((_id) => _id.toString()),
  };
}

// Shape of the error insertMany throws when some documents hit the unique index
type BulkInsertError = {
  writeErrors: unknown[];
  result: { insertedIds: { [key: number]: ObjectId } };
};

export async function bulkInsert(expenses): Promise<{ _ids: string[] }> {
  try {
    const { insertedIds } = await ExpenseColletction.insertMany(expenses, {
      ordered: false,
    });

    return mapIdsFromBulkInsert(insertedIds);
  } catch (error) {
    const bulkError = error as BulkInsertError;
    console.log(
      `[expenseModel.${bulkInsert.name}]: Number of ignored duplicate records = ${bulkError.writeErrors.length}`,
    );
    return mapIdsFromBulkInsert(bulkError.result.insertedIds);
  }
}

type MonthCategoryGroup = {
  _id: { month: number; category: string };
  total: number;
  count: number;
};

// Sums of decimal values pick up floating point noise (0.1 + 0.2), so round money to cents
const roundMoney = (value: number) => Math.round(value * 100) / 100;

const byTotalDesc = (a: CategoryTotal, b: CategoryTotal) =>
  b.total - a.total || a.category.localeCompare(b.category);

/** Totals per month and per category for one calendar year. */
export async function summary(year: number): Promise<ExpenseSummary> {
  // Dates are stored at midnight UTC (see fromStringToDate), and $month also uses UTC
  const groups = (await ExpenseColletction.aggregate([
    {
      $match: {
        date: { $gte: new Date(Date.UTC(year, 0, 1)), $lt: new Date(Date.UTC(year + 1, 0, 1)) },
      },
    },
    {
      $group: {
        _id: { month: { $month: '$date' }, category: '$category' },
        total: { $sum: '$value' },
        count: { $sum: 1 },
      },
    },
  ]).toArray()) as MonthCategoryGroup[];

  const months = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    total: 0,
    count: 0,
    categories: [] as CategoryTotal[],
  }));
  const yearByCategory = new Map<string, CategoryTotal>();

  for (const { _id, total, count } of groups) {
    const month = months[_id.month - 1];
    month.total += total;
    month.count += count;
    month.categories.push({ category: _id.category, total: roundMoney(total), count });

    const yearCategory = yearByCategory.get(_id.category) ?? {
      category: _id.category,
      total: 0,
      count: 0,
    };
    yearCategory.total += total;
    yearCategory.count += count;
    yearByCategory.set(_id.category, yearCategory);
  }

  for (const month of months) {
    month.total = roundMoney(month.total);
    month.categories.sort(byTotalDesc);
  }

  const categories = [...yearByCategory.values()]
    .map((c) => ({ ...c, total: roundMoney(c.total) }))
    .sort(byTotalDesc);

  return {
    year,
    total: roundMoney(categories.reduce((sum, c) => sum + c.total, 0)),
    count: categories.reduce((sum, c) => sum + c.count, 0),
    months,
    categories,
  };
}

/** All distinct category names, sorted alphabetically. */
export async function categories(): Promise<string[]> {
  const names = (await ExpenseColletction.distinct('category')) as string[];
  return names.filter(Boolean).sort((a, b) => a.localeCompare(b));
}
