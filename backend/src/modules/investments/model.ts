import { Collection, ObjectId } from 'mongodb';
import { getDbClient } from '../../db';
import {
  Asset,
  AssetInput,
  FixedIncome,
  FixedIncomeInput,
  Income,
  IncomeInput,
  Redemption,
  Trade,
  TradeInput,
} from './types';

type WithObjectId<T extends { _id: string }> = Omit<T, '_id'> & { _id: ObjectId };
type AssetDocument = WithObjectId<Asset>;
type TradeDocument = Omit<WithObjectId<Trade>, 'assetId'> & { assetId: ObjectId };
type IncomeDocument = Omit<WithObjectId<Income>, 'assetId'> & { assetId: ObjectId };
type FixedIncomeDocument = WithObjectId<FixedIncome>;

const db = getDbClient();
const Assets = db.collection<AssetDocument>('investment_assets');
const Trades = db.collection<TradeDocument>('investment_trades');
const Incomes = db.collection<IncomeDocument>('investment_income');
const FixedIncomes = db.collection<FixedIncomeDocument>('fixed_income');

/** Mongo documents keep ObjectIds; the API speaks strings */
function toPlain<T>(doc: Record<string, unknown>): T {
  const plain: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(doc)) {
    plain[key] = value instanceof ObjectId ? value.toString() : value;
  }
  return plain as T;
}

const withAssetId = <T extends { assetId: string }>(input: Partial<T>) =>
  input.assetId === undefined ? input : { ...input, assetId: new ObjectId(input.assetId) };

/** CRUD for a collection whose documents only differ from the API shape by their ObjectIds */
function crud<T extends { _id: string }, Input, Doc extends { _id: ObjectId }>(
  collection: Collection<Doc>,
  toDocument: (input: Partial<Input>) => Record<string, unknown>,
  sort: Record<string, 1 | -1>,
) {
  return {
    async findAll(filter: Record<string, unknown> = {}): Promise<T[]> {
      const docs = await collection
        .find(filter as never)
        .sort(sort)
        .toArray();
      return docs.map((doc) => toPlain<T>(doc as never));
    },
    async findOne(id: string): Promise<T | null> {
      const doc = await collection.findOne({ _id: new ObjectId(id) } as never);
      return doc && toPlain<T>(doc as never);
    },
    async insertMany(inputs: Input[]): Promise<T[]> {
      if (!inputs.length) return [];
      const docs = inputs.map((input) => ({ _id: new ObjectId(), ...toDocument(input) }));
      await collection.insertMany(docs as never);
      return docs.map((doc) => toPlain<T>(doc));
    },
    async updateOne(id: string, changes: Partial<Input>): Promise<T | null> {
      const doc = await collection.findOneAndUpdate(
        { _id: new ObjectId(id) } as never,
        { $set: toDocument(changes) } as never,
        { returnDocument: 'after' },
      );
      return doc && toPlain<T>(doc as never);
    },
    async deleteOne(id: string): Promise<boolean> {
      const { deletedCount } = await collection.deleteOne({ _id: new ObjectId(id) } as never);
      return deletedCount === 1;
    },
  };
}

export const assets = crud<Asset, AssetInput, AssetDocument>(Assets, (input) => input, {
  ticker: 1,
});
export const trades = crud<Trade, TradeInput, TradeDocument>(Trades, withAssetId, {
  date: 1,
  _id: 1,
});
export const incomes = crud<Income, IncomeInput, IncomeDocument>(Incomes, withAssetId, {
  date: 1,
  _id: 1,
});
export const fixedIncomes = crud<
  FixedIncome,
  FixedIncomeInput & Pick<FixedIncome, 'redemptions' | 'closedAt'>,
  FixedIncomeDocument
>(FixedIncomes, (input) => input, { investedAt: 1, _id: 1 });

export async function findAssetByTicker(ticker: string): Promise<Asset | null> {
  const doc = await Assets.findOne({ ticker });
  return doc && toPlain<Asset>(doc);
}

/** An asset goes with its trades and income */
export async function deleteAsset(id: string): Promise<boolean> {
  const assetId = new ObjectId(id);
  await Trades.deleteMany({ assetId });
  await Incomes.deleteMany({ assetId });
  return assets.deleteOne(id);
}

export const newRedemptionId = () => new ObjectId().toString();

export function sortRedemptions(redemptions: Redemption[]) {
  return [...redemptions].sort((a, b) => a.date.localeCompare(b.date));
}
