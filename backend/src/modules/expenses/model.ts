import moment from 'moment';
import { ObjectId } from 'mongodb';
import { getDbClient } from '../../db';
import * as CategoriesModel from './categories/model';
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
    type: updatedDocument.type ?? 'expense',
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
  type,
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

  if (type) {
    filters = { ...filters, type };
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
            type: '$type',
            hidden: '$hidden',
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

type MonthFlowGroup = {
  _id: { month: number; isIncome: boolean };
  total: number;
};

/**
 * Totals per month and per category for one calendar year. Spending (`total`, `categories`)
 * leaves out income and the investment categories; those are summed separately as `income`
 * and `invested`. Hidden expenses are left out of everything.
 */
export async function summary(year: number): Promise<ExpenseSummary> {
  const investmentCategories = await CategoriesModel.investmentNames();
  // Dates are stored at midnight UTC (see fromStringToDate), and $month also uses UTC
  const date = { $gte: new Date(Date.UTC(year, 0, 1)), $lt: new Date(Date.UTC(year + 1, 0, 1)) };

  const [groups, flows] = await Promise.all([
    ExpenseColletction.aggregate([
      {
        $match: {
          date,
          hidden: { $ne: true },
          type: { $ne: 'income' },
          category: { $nin: investmentCategories },
        },
      },
      {
        $group: {
          _id: { month: { $month: '$date' }, category: '$category' },
          total: { $sum: '$value' },
          count: { $sum: 1 },
        },
      },
    ]).toArray() as Promise<MonthCategoryGroup[]>,
    ExpenseColletction.aggregate([
      {
        $match: {
          date,
          hidden: { $ne: true },
          $or: [{ type: 'income' }, { category: { $in: investmentCategories } }],
        },
      },
      {
        $group: {
          _id: { month: { $month: '$date' }, isIncome: { $eq: ['$type', 'income'] } },
          total: { $sum: '$value' },
        },
      },
    ]).toArray() as Promise<MonthFlowGroup[]>,
  ]);

  const months = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    total: 0,
    count: 0,
    income: 0,
    invested: 0,
    categories: [] as CategoryTotal[],
  }));

  for (const { _id, total } of flows) {
    const month = months[_id.month - 1];
    if (_id.isIncome) month.income += total;
    else month.invested += total;
  }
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
    month.income = roundMoney(month.income);
    month.invested = roundMoney(month.invested);
    month.categories.sort(byTotalDesc);
  }

  const categories = [...yearByCategory.values()]
    .map((c) => ({ ...c, total: roundMoney(c.total) }))
    .sort(byTotalDesc);

  return {
    year,
    total: roundMoney(categories.reduce((sum, c) => sum + c.total, 0)),
    count: categories.reduce((sum, c) => sum + c.count, 0),
    income: roundMoney(months.reduce((sum, m) => sum + m.income, 0)),
    invested: roundMoney(months.reduce((sum, m) => sum + m.invested, 0)),
    months,
    categories,
  };
}

/** All distinct category names, sorted alphabetically. */
export async function categories(): Promise<string[]> {
  const names = (await ExpenseColletction.distinct('category')) as string[];
  return names.filter(Boolean).sort((a, b) => a.localeCompare(b));
}

type DuplicateCandidate = Pick<Expense, 'date' | 'description' | 'value' | 'type'> & {
  installments?: Expense['installments'];
};

/**
 * Rows count as the same expense when date, description, value and type all match.
 * Installments match on description, installment number and month instead: an installment
 * saved ahead of time (see withRemainingInstallments) can differ from the one on next
 * month's statement by its day or by a cent of rounding.
 */
function duplicateKey({ date, description, value, type, installments }: DuplicateCandidate) {
  if (installments) {
    const { current, total } = installments;
    const month = moment(date).format('YYYY-MM');
    return ['installment', month, description, `${current}/${total}`, type ?? 'expense'].join('|');
  }
  return [date.toISOString(), description, Math.round(value * 100), type ?? 'expense'].join('|');
}

/**
 * Which rows already exist in the database, by counting: if a row appears 3 times in the
 * batch and twice in the database, the first 2 are duplicates and the 3rd is new. This keeps
 * re-imports from adding anything while still saving real repeats, e.g. two identical rides
 * on the same day. Returns one flag per row, in order.
 */
export async function findDuplicates(rows: DuplicateCandidate[]): Promise<boolean[]> {
  if (rows.length === 0) return [];

  // Whole months, so installments saved on another day of the month are found too
  const times = rows.map((row) => row.date.getTime());
  const existing = (await ExpenseColletction.find(
    {
      date: {
        $gte: moment(Math.min(...times))
          .startOf('month')
          .toDate(),
        $lte: moment(Math.max(...times))
          .endOf('month')
          .toDate(),
      },
      description: { $in: [...new Set(rows.map((row) => row.description))] },
    },
    { projection: { date: 1, description: 1, value: 1, type: 1, installments: 1 } },
  ).toArray()) as unknown as DuplicateCandidate[];

  const remaining = new Map<string, number>();
  for (const expense of existing) {
    const key = duplicateKey(expense);
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }

  return rows.map((row) => {
    const key = duplicateKey(row);
    const count = remaining.get(key) ?? 0;
    if (count === 0) return false;
    remaining.set(key, count - 1);
    return true;
  });
}

/** For each description, the category of its most recent expense: to pre-fill imports. */
export async function latestCategoryByDescription(
  descriptions: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(descriptions)];
  if (unique.length === 0) return new Map();

  const groups = (await ExpenseColletction.aggregate([
    { $match: { description: { $in: unique }, category: { $nin: [null, ''] } } },
    { $sort: { date: -1 } },
    { $group: { _id: '$description', category: { $first: '$category' } } },
  ]).toArray()) as { _id: string; category: string }[];

  return new Map(groups.map((group) => [group._id, group.category]));
}

/** Every installment of a purchase (money out), oldest first */
export async function findInstallments(): Promise<Expense[]> {
  return ExpenseColletction.find({ installments: { $ne: null }, type: { $ne: 'income' } })
    .sort({ date: 1 })
    .toArray() as unknown as Promise<Expense[]>;
}
