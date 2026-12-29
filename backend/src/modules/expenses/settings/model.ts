import { getDbClient } from '../../../db';

export type ExpenseSettings = {
  /** Share of each month's income to invest, 0-100. Null until it's set in Admin. */
  investmentPercent: number | null;
};

// A single settings document
const SETTINGS_ID = 'default';
type SettingsDocument = { _id: string } & Partial<ExpenseSettings>;
const Settings = getDbClient().collection<SettingsDocument>('expense_settings');

export async function get(): Promise<ExpenseSettings> {
  const doc = await Settings.findOne({ _id: SETTINGS_ID });
  return { investmentPercent: doc?.investmentPercent ?? null };
}

export async function update(changes: Partial<ExpenseSettings>): Promise<ExpenseSettings> {
  await Settings.updateOne({ _id: SETTINGS_ID }, { $set: changes }, { upsert: true });
  return get();
}
