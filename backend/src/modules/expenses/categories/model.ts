import { ObjectId } from 'mongodb';
import { getDbClient } from '../../../db';
import { APIError } from '../../../APIError';
import { HTTP_ERRORS } from '../../../constants';
import { normalize } from '../statements/pdfLines';
import { ExpenseType } from '../types';

const Categories = getDbClient().collection('expense_categories');
const Expenses = getDbClient().collection('expenses');

// Names are unique ignoring case and accents (see the collection's unique index)
const DUPLICATE_KEY_ERROR = 11000;

/**
 * Colors given to new categories, in this order, skipping ones already taken. The first
 * eight are a categorical palette validated for colorblind separation in this order; the
 * last four are extra distinct hues. Once all are taken, the least used one is reused.
 */
export const CATEGORY_PALETTE = [
  '#257de0', // blue
  '#f47230', // orange
  '#00b894', // aqua
  '#f2a600', // yellow
  '#ee7fac', // magenta
  '#008a17', // green
  '#6a4ce2', // violet
  '#ec4647', // red
  '#0e7c86', // teal
  '#8c6d4f', // brown
  '#b05cc8', // purple
  '#7a8699', // slate
];

export type ExpenseCategory = {
  _id: string;
  name: string;
  /** Expense categories are for money out, income categories for money in */
  type: ExpenseType;
  /** Hex color, e.g. #257de0 */
  color: string;
  /** Money moved to investments, not spending: the summary counts it as invested */
  investment: boolean;
  /** How many expenses use this category */
  expenseCount: number;
};

type CategoryDocument = {
  _id: ObjectId;
  name: string;
  /** Missing on categories created before income categories existed: those are expenses */
  type?: ExpenseType;
  color?: string;
  investment?: boolean;
};

const typeOf = (doc: CategoryDocument): ExpenseType => doc.type ?? 'expense';
const typeLabel = (type: ExpenseType) => (type === 'income' ? 'an income' : 'an expense');

/** Expenses whose type differs from `type` (rows without a type are expenses) */
const otherTypeFilter = (type: ExpenseType) =>
  type === 'income' ? { type: { $ne: 'income' } } : { type: 'income' };

/** The first palette color no category uses, else the least used one. */
export function nextColor(usedColors: string[]): string {
  const usage = new Map(CATEGORY_PALETTE.map((color) => [color, 0]));
  for (const color of usedColors) {
    const key = color.toLowerCase();
    if (usage.has(key)) usage.set(key, (usage.get(key) ?? 0) + 1);
  }
  // Map keeps palette order, so ties go to the earliest color
  return [...usage].reduce((best, entry) => (entry[1] < best[1] ? entry : best))[0];
}

function conflict(method: string, message: string) {
  return new APIError({ method, status: HTTP_ERRORS.CONFLICT.status, message });
}

function isDuplicateKeyError(error: unknown) {
  return (error as { code?: number })?.code === DUPLICATE_KEY_ERROR;
}

/** Configured category names of one type, sorted alphabetically. */
export async function names(type: ExpenseType): Promise<string[]> {
  const docs = (await Categories.find(
    {},
    { projection: { name: 1, type: 1 } },
  ).toArray()) as CategoryDocument[];
  return docs
    .filter((doc) => typeOf(doc) === type)
    .map((doc) => doc.name)
    .sort((a, b) => a.localeCompare(b, 'pt'));
}

/** A 409 naming the list a category name is already in. */
async function duplicateNameError(method: string, name: string) {
  const existing = (await Categories.findOne(
    { name },
    { collation: { locale: 'pt', strength: 1 } },
  )) as CategoryDocument | null;
  const where = existing ? ` as ${typeLabel(typeOf(existing))} category` : '';
  return conflict(method, `Category "${existing?.name ?? name}" already exists${where}`);
}

/** Names of the categories marked as investments. */
export async function investmentNames(): Promise<string[]> {
  const docs = (await Categories.find(
    { investment: true },
    { projection: { name: 1 } },
  ).toArray()) as CategoryDocument[];
  return docs.map((doc) => doc.name);
}

/** All configured categories with how many expenses use each. */
export async function list(): Promise<ExpenseCategory[]> {
  const [docs, counts] = await Promise.all([
    Categories.find().toArray() as Promise<CategoryDocument[]>,
    Expenses.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]).toArray() as Promise<
      { _id: string; count: number }[]
    >,
  ]);

  const countByName = new Map(counts.map((c) => [c._id, c.count]));
  return docs
    .map((doc) => ({
      _id: doc._id.toString(),
      name: doc.name,
      type: typeOf(doc),
      color: doc.color ?? CATEGORY_PALETTE[CATEGORY_PALETTE.length - 1],
      investment: doc.investment ?? false,
      expenseCount: countByName.get(doc.name) ?? 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
}

/** Create a category; without a color it gets the next free palette color. */
export async function create(
  name: string,
  type: ExpenseType,
  color?: string,
): Promise<ExpenseCategory> {
  if (!color) {
    const docs = (await Categories.find(
      {},
      { projection: { color: 1 } },
    ).toArray()) as CategoryDocument[];
    color = nextColor(docs.map((doc) => doc.color ?? ''));
  }

  try {
    const { insertedId } = await Categories.insertOne({ name, type, color });
    return { _id: insertedId.toString(), name, type, color, investment: false, expenseCount: 0 };
  } catch (error) {
    if (isDuplicateKeyError(error)) throw await duplicateNameError(create.name, name);
    throw error;
  }
}

/**
 * Change a category's name, color, type and/or whether it's an investment. A new name is
 * applied to every expense using the category. A category can only move to the other type
 * when none of its rows are of its current type. Null when the category doesn't exist.
 */
export async function update(
  _id: string,
  changes: { name?: string; color?: string; investment?: boolean; type?: ExpenseType },
): Promise<ExpenseCategory | null> {
  const current = (await Categories.findOne({ _id: new ObjectId(_id) })) as CategoryDocument | null;
  if (!current) return null;

  const name = changes.name ?? current.name;
  const type = changes.type ?? typeOf(current);
  const color = changes.color ?? current.color ?? CATEGORY_PALETTE[CATEGORY_PALETTE.length - 1];
  // Only money out can be an investment
  const investment = type === 'expense' && (changes.investment ?? current.investment ?? false);

  if (type !== typeOf(current)) {
    const mismatched = await Expenses.countDocuments({
      category: current.name,
      ...otherTypeFilter(type),
    });
    if (mismatched > 0) {
      const rows = type === 'income' ? 'expense' : 'income';
      throw conflict(
        update.name,
        `"${current.name}" is used by ${mismatched} ${rows}${mismatched === 1 ? '' : 's'}; move ${mismatched === 1 ? 'it' : 'them'} to another category first`,
      );
    }
  }

  try {
    await Categories.updateOne({ _id: current._id }, { $set: { name, type, color, investment } });
  } catch (error) {
    if (isDuplicateKeyError(error)) throw await duplicateNameError(update.name, name);
    throw error;
  }

  if (current.name !== name) {
    const { modifiedCount } = await Expenses.updateMany(
      { category: current.name },
      { $set: { category: name } },
    );
    console.log(
      `[categories.update] "${current.name}" -> "${name}", ${modifiedCount} expenses updated`,
    );
  }

  const expenseCount = await Expenses.countDocuments({ category: name });
  return { _id, name, type, color, investment, expenseCount };
}

/** Delete a category that no expense uses. Returns false when the category doesn't exist. */
export async function remove(_id: string): Promise<boolean> {
  const current = (await Categories.findOne({ _id: new ObjectId(_id) })) as CategoryDocument | null;
  if (!current) return false;

  const inUse = await Expenses.countDocuments({ category: current.name });
  if (inUse > 0) {
    throw conflict(
      remove.name,
      `Category "${current.name}" is used by ${inUse} expense${inUse === 1 ? '' : 's'}; move ${inUse === 1 ? 'it' : 'them'} to another category first`,
    );
  }

  await Categories.deleteOne({ _id: current._id });
  return true;
}

/**
 * Throw a validation error naming any category that isn't configured, or that belongs to
 * the other type (an expense in an income category, or the other way round).
 */
export async function assertKnown(
  rows: { category: string; type?: ExpenseType }[],
  method: string,
): Promise<void> {
  const docs = (await Categories.find(
    {},
    { projection: { name: 1, type: 1 } },
  ).toArray()) as CategoryDocument[];
  const typeByName = new Map(docs.map((doc) => [doc.name, typeOf(doc)]));
  const validationError = (message: string) =>
    new APIError({ method, status: HTTP_ERRORS.VALIDATION_ERROR.status, message });

  const unknown = [...new Set(rows.map((row) => row.category))].filter(
    (category) => !typeByName.has(category),
  );
  if (unknown.length > 0) {
    const list = unknown.map((c) => `"${c}"`).join(', ');
    throw validationError(
      `Unknown categor${unknown.length === 1 ? 'y' : 'ies'} ${list}: add ${unknown.length === 1 ? 'it' : 'them'} in Admin → Categories first`,
    );
  }

  const mismatch = rows.find((row) => typeByName.get(row.category) !== (row.type ?? 'expense'));
  if (mismatch) {
    const type = typeByName.get(mismatch.category)!;
    throw validationError(
      `"${mismatch.category}" is ${typeLabel(type)} category; pick ${typeLabel(mismatch.type ?? 'expense')} category`,
    );
  }
}

/**
 * Map free text (e.g. a bank's category) to the configured name it matches, ignoring case
 * and accents. Returns '' when nothing matches.
 */
export function matchConfigured(text: string, configured: string[]): string {
  const wanted = normalize(text);
  return configured.find((name) => normalize(name) === wanted) ?? '';
}
