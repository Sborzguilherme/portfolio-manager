import { getDbClient } from '../../../db';

/** How the monthly spending behind the emergency fund goals is worked out */
export type MonthlySpending =
  /** The average of the last `months` full months, before the current one */
  | { mode: 'average'; months: number }
  /** A set amount, for when recent months aren't typical */
  | { mode: 'fixed'; amount: number };

export type ExpenseSettings = {
  /** Share of each month's income to invest, 0-100. Null until it's set in Admin. */
  investmentPercent: number | null;
  monthlySpending: MonthlySpending;
};

const DEFAULT_MONTHLY_SPENDING: MonthlySpending = { mode: 'average', months: 3 };

// A single settings document
const SETTINGS_ID = 'default';
type SettingsDocument = { _id: string } & Partial<ExpenseSettings>;
const Settings = getDbClient().collection<SettingsDocument>('expense_settings');

export async function get(): Promise<ExpenseSettings> {
  const doc = await Settings.findOne({ _id: SETTINGS_ID });
  return {
    investmentPercent: doc?.investmentPercent ?? null,
    monthlySpending: doc?.monthlySpending ?? DEFAULT_MONTHLY_SPENDING,
  };
}

export async function update(changes: Partial<ExpenseSettings>): Promise<ExpenseSettings> {
  // An empty $set is an error in MongoDB
  if (!Object.keys(changes).length) return get();
  await Settings.updateOne({ _id: SETTINGS_ID }, { $set: changes }, { upsert: true });
  return get();
}
