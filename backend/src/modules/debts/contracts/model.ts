import { ObjectId } from 'mongodb';
import { getDbClient } from '../../../db';
import { Contract, ContractInput, ContractPayment } from './types';

type ContractDocument = Omit<Contract, '_id'> & { _id: ObjectId };
const Contracts = getDbClient().collection<ContractDocument>('debt_contracts');

// Payments recorded before invoices existed have no invoice field
const toContract = ({ _id, ...doc }: ContractDocument): Contract => ({
  _id: _id.toString(),
  ...doc,
  payments: doc.payments.map((p) => ({ ...p, invoice: p.invoice ?? null })),
});

/** Newest signed first; unsigned dates last */
export async function findAll(): Promise<Contract[]> {
  const docs = await Contracts.find().sort({ signedAt: -1, name: 1 }).toArray();
  return docs.map(toContract);
}

export async function findOne(id: string): Promise<Contract | null> {
  const doc = await Contracts.findOne({ _id: new ObjectId(id) });
  return doc && toContract(doc);
}

export async function insertOne(input: ContractInput): Promise<Contract> {
  const doc: ContractDocument = { _id: new ObjectId(), ...input, payments: [] };
  await Contracts.insertOne(doc);
  return toContract(doc);
}

export async function updateOne(
  id: string,
  changes: Partial<Omit<Contract, '_id'>>,
): Promise<Contract | null> {
  const doc = await Contracts.findOneAndUpdate(
    { _id: new ObjectId(id) },
    { $set: changes },
    { returnDocument: 'after' },
  );
  return doc && toContract(doc);
}

export async function deleteOne(id: string): Promise<boolean> {
  const { deletedCount } = await Contracts.deleteOne({ _id: new ObjectId(id) });
  return deletedCount === 1;
}

/** Payments are kept sorted by date */
export function sortPayments(payments: ContractPayment[]) {
  return [...payments].sort((a, b) => a.date.localeCompare(b.date));
}

export const newPaymentId = () => new ObjectId().toString();
