import { getDbClient } from '../../../db';
import { Mortgage, ParsedMortgageStatement } from './types';

// One mortgage, replaced by each statement uploaded
const MORTGAGE_ID = 'default';
type MortgageDocument = { _id: string } & Mortgage;
const Mortgages = getDbClient().collection<MortgageDocument>('mortgage');

/** The mortgage from the last statement uploaded, or null before the first one */
export async function get(): Promise<Mortgage | null> {
  return Mortgages.findOne({ _id: MORTGAGE_ID }, { projection: { _id: 0 } });
}

/** Replace the mortgage with what a newly uploaded statement says */
export async function replace(statement: ParsedMortgageStatement): Promise<Mortgage> {
  const mortgage: Mortgage = { ...statement, importedAt: new Date() };
  await Mortgages.replaceOne({ _id: MORTGAGE_ID }, mortgage, { upsert: true });
  return mortgage;
}
