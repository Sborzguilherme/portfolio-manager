import { ObjectId } from 'mongodb';
import { getDbClient } from '../../../db';
import { APIError } from '../../../APIError';
import { HTTP_ERRORS } from '../../../constants';
import { normalize } from '../statements/pdfLines';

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
  /** Hex color, e.g. #257de0 */
  color: string;
  /** Money moved to investments, not spending: the summary counts it as invested */
  investment: boolean;
  /** How many expenses use this category */
  expenseCount: number;
};

type CategoryDocument = { _id: ObjectId; name: string; color?: string; investment?: boolean };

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

/** Configured category names, sorted alphabetically. */
export async function names(): Promise<string[]> {
  const docs = (await Categories.find(
    {},
    { projection: { name: 1 } },
  ).toArray()) as CategoryDocument[];
  return docs.map((doc) => doc.name).sort((a, b) => a.localeCompare(b, 'pt'));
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
      color: doc.color ?? CATEGORY_PALETTE[CATEGORY_PALETTE.length - 1],
      investment: doc.investment ?? false,
      expenseCount: countByName.get(doc.name) ?? 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
}

/** Create a category; without a color it gets the next free palette color. */
export async function create(name: string, color?: string): Promise<ExpenseCategory> {
  if (!color) {
    const docs = (await Categories.find(
      {},
      { projection: { color: 1 } },
    ).toArray()) as CategoryDocument[];
    color = nextColor(docs.map((doc) => doc.color ?? ''));
  }

  try {
    const { insertedId } = await Categories.insertOne({ name, color });
    return { _id: insertedId.toString(), name, color, investment: false, expenseCount: 0 };
  } catch (error) {
    if (isDuplicateKeyError(error))
      throw conflict(create.name, `Category "${name}" already exists`);
    throw error;
  }
}

/**
 * Change a category's name, color and/or whether it's an investment. A new name is applied
 * to every expense using the category. Null when the category doesn't exist.
 */
export async function update(
  _id: string,
  changes: { name?: string; color?: string; investment?: boolean },
): Promise<ExpenseCategory | null> {
  const current = (await Categories.findOne({ _id: new ObjectId(_id) })) as CategoryDocument | null;
  if (!current) return null;

  const name = changes.name ?? current.name;
  const color = changes.color ?? current.color ?? CATEGORY_PALETTE[CATEGORY_PALETTE.length - 1];
  const investment = changes.investment ?? current.investment ?? false;

  try {
    await Categories.updateOne({ _id: current._id }, { $set: { name, color, investment } });
  } catch (error) {
    if (isDuplicateKeyError(error))
      throw conflict(update.name, `Category "${name}" already exists`);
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
  return { _id, name, color, investment, expenseCount };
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

/** Throw a validation error naming any category that isn't configured. */
export async function assertKnown(categories: string[], method: string): Promise<void> {
  const known = new Set(await names());
  const unknown = [...new Set(categories)].filter((category) => !known.has(category));
  if (unknown.length === 0) return;

  const list = unknown.map((c) => `"${c}"`).join(', ');
  throw new APIError({
    method,
    status: HTTP_ERRORS.VALIDATION_ERROR.status,
    message: `Unknown categor${unknown.length === 1 ? 'y' : 'ies'} ${list}: add ${unknown.length === 1 ? 'it' : 'them'} in Admin → Categories first`,
  });
}

/**
 * Map free text (e.g. a bank's category) to the configured name it matches, ignoring case
 * and accents. Returns '' when nothing matches.
 */
export function matchConfigured(text: string, configured: string[]): string {
  const wanted = normalize(text);
  return configured.find((name) => normalize(name) === wanted) ?? '';
}
