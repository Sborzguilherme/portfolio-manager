import { ObjectId } from 'mongodb';
import { getDbClient } from '../../../db';
import { APIError } from '../../../APIError';
import { HTTP_ERRORS } from '../../../constants';
import { normalize } from '../statements/pdfLines';

const Categories = getDbClient().collection('expense_categories');
const Expenses = getDbClient().collection('expenses');

// Names are unique ignoring case and accents (see the collection's unique index)
const DUPLICATE_KEY_ERROR = 11000;

export type ExpenseCategory = {
  _id: string;
  name: string;
  /** How many expenses use this category */
  expenseCount: number;
};

type CategoryDocument = { _id: ObjectId; name: string };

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
      expenseCount: countByName.get(doc.name) ?? 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
}

export async function create(name: string): Promise<ExpenseCategory> {
  try {
    const { insertedId } = await Categories.insertOne({ name });
    return { _id: insertedId.toString(), name, expenseCount: 0 };
  } catch (error) {
    if (isDuplicateKeyError(error))
      throw conflict(create.name, `Category "${name}" already exists`);
    throw error;
  }
}

/** Rename a category and every expense that uses it. Null when the category doesn't exist. */
export async function rename(_id: string, name: string): Promise<ExpenseCategory | null> {
  const current = (await Categories.findOne({ _id: new ObjectId(_id) })) as CategoryDocument | null;
  if (!current) return null;

  try {
    await Categories.updateOne({ _id: current._id }, { $set: { name } });
  } catch (error) {
    if (isDuplicateKeyError(error))
      throw conflict(rename.name, `Category "${name}" already exists`);
    throw error;
  }

  const { modifiedCount } =
    current.name === name
      ? { modifiedCount: 0 }
      : await Expenses.updateMany({ category: current.name }, { $set: { category: name } });

  const expenseCount = await Expenses.countDocuments({ category: name });
  console.log(
    `[categories.rename] "${current.name}" -> "${name}", ${modifiedCount} expenses updated`,
  );
  return { _id, name, expenseCount };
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
