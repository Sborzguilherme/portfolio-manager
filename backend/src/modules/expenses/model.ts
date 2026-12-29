import moment from 'moment';
import { ObjectId } from 'mongodb';
import { getDbClient } from '../../db';
import * as CategoriesModel from './categories/model';
import { purchaseKey, sourceDescription } from './dto';
import { normalize } from './statements/pdfLines';
import {
  UpdateExpense,
  Expense,
  GetAllExpenses,
  GetExpensesQuery,
  CategoryTotal,
  ExpenseSummary,
  CreateExpense,
} from './types';

const COLLECTION_NAME = 'expenses';
const ExpenseColletction = getDbClient().collection(COLLECTION_NAME);

export async function findOne(_id: Expense['_id']) {
  return ExpenseColletction.findOne(new ObjectId(_id)) as unknown as Promise<Expense | null>;
}

// What all installments of a purchase share; value and date belong to each installment
const PURCHASE_FIELDS = ['description', 'category', 'type', 'hidden'] as const;

/**
 * Update an expense. For an installment, the description, category, type and `hidden` are
 * set on every installment of its purchase too, so they stay one transaction.
 */
export async function updateOne(expense: Expense, changes: UpdateExpense): Promise<Expense> {
  const { _id, purchaseId } = expense;
  const shared = Object.fromEntries(
    PURCHASE_FIELDS.filter((field) => changes[field] !== undefined).map((field) => [
      field,
      changes[field],
    ]),
  );
  if (purchaseId && Object.keys(shared).length) {
    await ExpenseColletction.updateMany({ purchaseId }, { $set: shared });
  }

  const updatedDocument = await ExpenseColletction.findOneAndUpdate(
    { _id: new ObjectId(_id) },
    { $set: changes },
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
    hidden: updatedDocument.hidden ?? false,
    purchaseId: updatedDocument.purchaseId,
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
            purchaseId: '$purchaseId',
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

export async function bulkInsert(expenses: CreateExpense[]): Promise<{ _ids: string[] }> {
  // Remember the first description, so the row is still found after it's renamed
  for (const expense of expenses) {
    expense.originalDescription ??= expense.description;
  }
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
  originalDescription?: string;
};

// Installments of one purchase can differ by a few cents of rounding between statements
const INSTALLMENT_VALUE_TOLERANCE = 0.1;

const cents = (value: number) => Math.round(value * 100);

/** Rows saved before the type field existed are expenses */
const typeOf = (row: Pick<Expense, 'type'>) => row.type ?? 'expense';

/**
 * Same date, description (ignoring case and accents), value and type. A saved row is keyed by
 * the description it was first saved with, so a statement still finds it after it's renamed.
 */
function expenseKey(row: DuplicateCandidate) {
  const { date, value, type } = row;
  return [date.toISOString(), normalize(sourceDescription(row)), cents(value), type ?? 'expense'].join('|');
}

/** Whether two rows have a description in common: the current or the first one */
function sameDescription(
  a: Pick<Expense, 'description' | 'originalDescription'>,
  b: Pick<Expense, 'description' | 'originalDescription'>,
) {
  const names = (row: typeof a) =>
    [row.description, row.originalDescription].filter(Boolean).map((name) => normalize(name!));
  const other = names(b);
  return names(a).some((name) => other.includes(name));
}

/**
 * Whether two installments are the same one: same month, installment count and type, and the
 * same description (ignoring case and accents) or, when renamed, the same value give or take
 * a few cents. The installment number is left out: a card can charge installments out of
 * order, and the app numbers them in the order they're paid (see revolutCard.ts).
 */
function sameInstallment(a: DuplicateCandidate, b: DuplicateCandidate, byDescription: boolean) {
  if (!a.installments || !b.installments) return false;
  if (a.installments.total !== b.installments.total || typeOf(a) !== typeOf(b)) return false;
  if (moment.utc(a.date).format('YYYY-MM') !== moment.utc(b.date).format('YYYY-MM')) return false;
  return byDescription
    ? sameDescription(a, b)
    : Math.abs(a.value - b.value) <= INSTALLMENT_VALUE_TOLERANCE;
}

/**
 * Which rows already exist in the database, by counting: if a row appears 3 times in the
 * batch and twice in the database, the first 2 are duplicates and the 3rd is new. This keeps
 * re-imports from adding anything while still saving real repeats, e.g. two identical rides
 * on the same day. Descriptions are compared ignoring case and accents, and installments as
 * sameInstallment says, so an installment saved ahead of time is found even if it was
 * renamed, or its day or a cent of rounding differs. Returns one flag per row, in order.
 */
export async function findDuplicates(rows: DuplicateCandidate[]): Promise<boolean[]> {
  if (rows.length === 0) return [];

  // Whole months, so installments saved on another day of the month are found too
  const times = rows.map((row) => row.date.getTime());
  const existing = (await ExpenseColletction.find(
    {
      date: {
        $gte: moment.utc(Math.min(...times)).startOf('month').toDate(),
        $lte: moment.utc(Math.max(...times)).endOf('month').toDate(),
      },
    },
    {
      projection: {
        date: 1,
        description: 1,
        originalDescription: 1,
        value: 1,
        type: 1,
        installments: 1,
      },
    },
  ).toArray()) as unknown as DuplicateCandidate[];

  const remaining = new Map<string, number>();
  for (const expense of existing.filter((e) => !e.installments)) {
    const key = expenseKey(expense);
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }

  const duplicates = rows.map((row) => {
    if (row.installments) return false;
    const key = expenseKey(row);
    const count = remaining.get(key) ?? 0;
    if (count === 0) return false;
    remaining.set(key, count - 1);
    return true;
  });

  // Each saved installment matches one row: first by description, then renamed ones by value
  const unmatched = existing.filter((e) => e.installments);
  for (const byDescription of [true, false]) {
    rows.forEach((row, index) => {
      if (!row.installments || duplicates[index]) return;
      const match = unmatched.findIndex((saved) => sameInstallment(row, saved, byDescription));
      if (match < 0) return;
      unmatched.splice(match, 1);
      duplicates[index] = true;
    });
  }
  return duplicates;
}

/**
 * The installments of a purchase dated after `after`, latest first: those with the same
 * installment count and type, and the same description (ignoring case and accents) or a value
 * within a few cents of `value`.
 */
export async function findLaterInstallments(
  purchase: Pick<Expense, 'description' | 'originalDescription' | 'value' | 'type'> & {
    total: number;
  },
  after: Date,
): Promise<Expense[]> {
  const later = (await ExpenseColletction.find({
    'installments.total': purchase.total,
    date: { $gt: after },
  })
    .sort({ date: -1 })
    .toArray()) as unknown as Expense[];

  return later.filter(
    (saved) =>
      typeOf(saved) === typeOf(purchase) &&
      (sameDescription(saved, purchase) ||
        Math.abs(saved.value - purchase.value) <= INSTALLMENT_VALUE_TOLERANCE),
  );
}

/** For each description, the category of its most recent expense: to pre-fill imports. */
export async function latestCategoryByDescription(
  descriptions: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(descriptions)];
  if (unique.length === 0) return new Map();

  const groups = (await ExpenseColletction.aggregate([
    {
      $match: {
        $or: [{ originalDescription: { $in: unique } }, { description: { $in: unique } }],
        category: { $nin: [null, ''] },
      },
    },
    { $sort: { date: -1 } },
    // A statement row matches what it was first saved as, even if it was renamed since
    {
      $group: {
        _id: { $ifNull: ['$originalDescription', '$description'] },
        category: { $first: '$category' },
      },
    },
  ]).toArray()) as { _id: string; category: string }[];

  return new Map(groups.map((group) => [group._id, group.category]));
}

/**
 * Give imported installments the purchaseId of the purchase they belong to: the one already
 * saved (by an earlier import or saved ahead) when there is one, else a new one shared by the
 * batch's installments of that purchase. Sets `purchaseId` on the rows in place.
 */
export async function assignPurchaseIds(rows: CreateExpense[]): Promise<void> {
  const pending = rows.filter((row) => row.installments && !row.purchaseId);
  if (pending.length === 0) return;

  // Every month the pending purchases have installments in
  const firstMonths = pending.map((row) =>
    moment(row.date)
      .subtract(row.installments!.current - 1, 'month')
      .startOf('month'),
  );
  const lastMonths = pending.map((row) =>
    moment(row.date)
      .add(row.installments!.total - row.installments!.current, 'month')
      .endOf('month'),
  );
  const existing = (await ExpenseColletction.find(
    {
      purchaseId: { $exists: true },
      date: { $gte: moment.min(firstMonths).toDate(), $lte: moment.max(lastMonths).toDate() },
    },
    {
      projection: {
        date: 1,
        description: 1,
        originalDescription: 1,
        type: 1,
        installments: 1,
        purchaseId: 1,
      },
    },
  ).toArray()) as unknown as Expense[];

  const idByPurchase = new Map<string, string>();
  for (const expense of existing) {
    if (!expense.installments || !expense.purchaseId) continue;
    idByPurchase.set(
      purchaseKey({ ...expense, installments: expense.installments }),
      expense.purchaseId,
    );
  }

  for (const row of pending) {
    const key = purchaseKey({ ...row, installments: row.installments! });
    const purchaseId = idByPurchase.get(key) ?? new ObjectId().toHexString();
    idByPurchase.set(key, purchaseId);
    row.purchaseId = purchaseId;
  }
}

/** Every installment of a purchase (money out), oldest first */
export async function findInstallments(): Promise<Expense[]> {
  return ExpenseColletction.find({ installments: { $ne: null }, type: { $ne: 'income' } })
    .sort({ date: 1 })
    .toArray() as unknown as Promise<Expense[]>;
}
