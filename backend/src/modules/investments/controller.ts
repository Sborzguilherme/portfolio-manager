import { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { APIError, toAPIError } from '../../APIError';
import { HTTP_ERRORS } from '../../constants';
import * as InvestmentsModel from './model';
import { fixedIncomeDto, RateCurves } from './fixedIncome';
import { loadRates } from './market/rates';
import { today } from './money';
import { loadMarket, loadPortfolio, summaryOf } from './portfolio';
import {
  createAssetSchema,
  createRedemptionSchema,
  importSchema,
  updateAssetSchema,
} from './schemas';
import {
  Asset,
  AssetInput,
  FixedIncome,
  FixedIncomeInput,
  ImportResult,
  IncomeDto,
  IncomeInput,
  InvestmentsImport,
  TradeInput,
} from './types';

type Handler = (req: Request, res: Response) => Promise<unknown>;

/** Wraps a handler so errors reach the error middleware as APIErrors */
const handle =
  (name: string, handler: Handler) => async (req: Request, res: Response, next: NextFunction) => {
    try {
      await handler(req, res);
    } catch (error) {
      next(toAPIError(error, name));
    }
  };

const notFound = (method: string) => new APIError({ method, ...HTTP_ERRORS.NOT_FOUND });
const conflict = (method: string, message: string) =>
  new APIError({ method, status: HTTP_ERRORS.CONFLICT.status, message });

async function assertAsset(assetId: string | undefined, method: string) {
  if (assetId !== undefined && !(await InvestmentsModel.assets.findOne(assetId))) {
    throw new APIError({
      method,
      status: HTTP_ERRORS.VALIDATION_ERROR.status,
      message: 'Unknown asset',
    });
  }
}

/** Values one application on its own, fetching only the rates and prices it needs */
async function fixedIncomeResponse(investment: FixedIncome) {
  const needed: Record<string, string> = { cdi: investment.investedAt };
  if (investment.index !== 'cdi' && investment.index !== 'pre') {
    needed[investment.index] = investment.investedAt;
  }
  const [rates, market] = await Promise.all([loadRates(needed, []), loadMarket([investment], [])]);
  return fixedIncomeDto(new RateCurves(rates), investment, today(), market.get(investment._id));
}

// Summary and lists

export const getSummary = handle('getSummary', async (_req, res) => {
  const portfolio = await loadPortfolio();
  res.status(StatusCodes.OK).send(summaryOf(portfolio));
});

export const getPositions = handle('getPositions', async (_req, res) => {
  const { positions, warnings } = await loadPortfolio();
  res.status(StatusCodes.OK).send({ positions, warnings });
});

export const getFixedIncome = handle('getFixedIncome', async (_req, res) => {
  const { fixedIncomeDtos, warnings } = await loadPortfolio();
  res.status(StatusCodes.OK).send({ fixedIncome: fixedIncomeDtos, warnings });
});

/** Every income payment, newest first, with its asset's ticker */
export const getIncome = handle('getIncome', async (_req, res) => {
  const [assets, incomes] = await Promise.all([
    InvestmentsModel.assets.findAll(),
    InvestmentsModel.incomes.findAll(),
  ]);
  const byId = new Map(assets.map((a) => [a._id, a]));
  const dtos: IncomeDto[] = incomes
    .filter((i) => byId.has(i.assetId))
    .map((i) => ({
      ...i,
      ticker: byId.get(i.assetId)!.ticker,
      assetKind: byId.get(i.assetId)!.kind,
    }))
    .reverse();
  res.status(StatusCodes.OK).send(dtos);
});

// Assets

export const createAsset = handle('createAsset', async (req, res) => {
  const input = createAssetSchema.shape.body.parse(req.body) as AssetInput;
  if (await InvestmentsModel.findAssetByTicker(input.ticker)) {
    throw conflict('createAsset', `${input.ticker} is already in your assets`);
  }
  const [asset] = await InvestmentsModel.assets.insertMany([input]);
  res.status(StatusCodes.CREATED).send(asset);
});

export const updateAsset = handle('updateAsset', async (req, res) => {
  const changes = updateAssetSchema.shape.body.parse(req.body) as Partial<AssetInput>;
  if (changes.ticker !== undefined) {
    const existing = await InvestmentsModel.findAssetByTicker(changes.ticker);
    if (existing && existing._id !== req.params.id) {
      throw conflict('updateAsset', `${changes.ticker} is already in your assets`);
    }
  }
  const asset = await InvestmentsModel.assets.updateOne(req.params.id, changes);
  if (!asset) throw notFound('updateAsset');
  res.status(StatusCodes.OK).send(asset);
});

/** Deletes the asset's trades and income too */
export const deleteAsset = handle('deleteAsset', async (req, res) => {
  if (!(await InvestmentsModel.deleteAsset(req.params.id))) throw notFound('deleteAsset');
  res.status(StatusCodes.NO_CONTENT).send();
});

// Trades and income

export const createTrade = handle('createTrade', async (req, res) => {
  const input = req.body as TradeInput;
  await assertAsset(input.assetId, 'createTrade');
  const [trade] = await InvestmentsModel.trades.insertMany([input]);
  res.status(StatusCodes.CREATED).send(trade);
});

export const updateTrade = handle('updateTrade', async (req, res) => {
  const changes = req.body as Partial<TradeInput>;
  await assertAsset(changes.assetId, 'updateTrade');
  const trade = await InvestmentsModel.trades.updateOne(req.params.id, changes);
  if (!trade) throw notFound('updateTrade');
  res.status(StatusCodes.OK).send(trade);
});

export const deleteTrade = handle('deleteTrade', async (req, res) => {
  if (!(await InvestmentsModel.trades.deleteOne(req.params.id))) throw notFound('deleteTrade');
  res.status(StatusCodes.NO_CONTENT).send();
});

export const createIncome = handle('createIncome', async (req, res) => {
  const input = req.body as IncomeInput;
  await assertAsset(input.assetId, 'createIncome');
  const [income] = await InvestmentsModel.incomes.insertMany([input]);
  res.status(StatusCodes.CREATED).send(income);
});

export const updateIncome = handle('updateIncome', async (req, res) => {
  const changes = req.body as Partial<IncomeInput>;
  await assertAsset(changes.assetId, 'updateIncome');
  const income = await InvestmentsModel.incomes.updateOne(req.params.id, changes);
  if (!income) throw notFound('updateIncome');
  res.status(StatusCodes.OK).send(income);
});

export const deleteIncome = handle('deleteIncome', async (req, res) => {
  if (!(await InvestmentsModel.incomes.deleteOne(req.params.id))) throw notFound('deleteIncome');
  res.status(StatusCodes.NO_CONTENT).send();
});

// Fixed income

export const createFixedIncome = handle('createFixedIncome', async (req, res) => {
  const input = req.body as FixedIncomeInput;
  const [investment] = await InvestmentsModel.fixedIncomes.insertMany([
    {
      ...input,
      // Optional in the API: only Tesouro bonds and funds valued at market have them
      treasuryBond: input.treasuryBond ?? null,
      fundCnpj: input.fundCnpj ?? null,
      bonds: input.bonds ?? null,
      purpose: input.purpose ?? 'portfolio',
      redemptions: [],
      closedAt: null,
    },
  ]);
  res.status(StatusCodes.CREATED).send(await fixedIncomeResponse(investment));
});

export const updateFixedIncome = handle('updateFixedIncome', async (req, res) => {
  const changes = req.body as Partial<FixedIncomeInput>;
  const investment = await InvestmentsModel.fixedIncomes.updateOne(req.params.id, changes);
  if (!investment) throw notFound('updateFixedIncome');
  res.status(StatusCodes.OK).send(await fixedIncomeResponse(investment));
});

export const deleteFixedIncome = handle('deleteFixedIncome', async (req, res) => {
  if (!(await InvestmentsModel.fixedIncomes.deleteOne(req.params.id))) {
    throw notFound('deleteFixedIncome');
  }
  res.status(StatusCodes.NO_CONTENT).send();
});

/** A final redemption closes the application on its date */
export const createRedemption = handle('createRedemption', async (req, res) => {
  const { date, amount, final } = createRedemptionSchema.shape.body.parse(req.body);
  const investment = await InvestmentsModel.fixedIncomes.findOne(req.params.id);
  if (!investment) throw notFound('createRedemption');

  const updated = await InvestmentsModel.fixedIncomes.updateOne(investment._id, {
    redemptions: InvestmentsModel.sortRedemptions([
      ...investment.redemptions,
      { _id: InvestmentsModel.newRedemptionId(), date, amount },
    ]),
    closedAt: final ? date : investment.closedAt,
  });
  res.status(StatusCodes.CREATED).send(await fixedIncomeResponse(updated!));
});

/** Removing the redemption that closed an application reopens it */
export const deleteRedemption = handle('deleteRedemption', async (req, res) => {
  const investment = await InvestmentsModel.fixedIncomes.findOne(req.params.id);
  const redemption = investment?.redemptions.find((r) => r._id === req.params.redemptionId);
  if (!investment || !redemption) throw notFound('deleteRedemption');

  const updated = await InvestmentsModel.fixedIncomes.updateOne(investment._id, {
    redemptions: investment.redemptions.filter((r) => r._id !== redemption._id),
    closedAt: investment.closedAt === redemption.date ? null : investment.closedAt,
  });
  res.status(StatusCodes.OK).send(await fixedIncomeResponse(updated!));
});

// One-time load

/**
 * Inserts only what isn't there yet, so the same file can be imported again safely. Rows
 * are told apart by all their fields; identical rows (two equal buys on one day) are
 * counted, and only the ones beyond what's stored are inserted.
 */
function newRows<T>(incoming: T[], existing: T[], keyOf: (row: T) => string): T[] {
  const stored = new Map<string, number>();
  for (const row of existing) stored.set(keyOf(row), (stored.get(keyOf(row)) ?? 0) + 1);
  return incoming.filter((row) => {
    const key = keyOf(row);
    const left = stored.get(key) ?? 0;
    if (left > 0) {
      stored.set(key, left - 1);
      return false;
    }
    return true;
  });
}

export const importInvestments = handle('importInvestments', async (req, res) => {
  const data = importSchema.shape.body.parse(req.body) as InvestmentsImport;
  const result: ImportResult = {
    assets: { inserted: 0, skipped: 0 },
    trades: { inserted: 0, skipped: 0 },
    income: { inserted: 0, skipped: 0 },
    fixedIncome: { inserted: 0, skipped: 0 },
  };

  // Every ticker that trades or income refer to must be an asset, stored or in the file
  const existingAssets = await InvestmentsModel.assets.findAll();
  const byTicker = new Map<string, Asset>(existingAssets.map((a) => [a.ticker, a]));
  const newAssets = data.assets.filter(
    (asset, i) =>
      !byTicker.has(asset.ticker) && data.assets.findIndex((a) => a.ticker === asset.ticker) === i,
  );
  const unknown = [...data.trades, ...data.income]
    .map((row) => row.ticker)
    .filter((ticker) => !byTicker.has(ticker) && !newAssets.some((a) => a.ticker === ticker));
  if (unknown.length) {
    throw new APIError({
      method: 'importInvestments',
      status: HTTP_ERRORS.VALIDATION_ERROR.status,
      message: `Missing from assets: ${[...new Set(unknown)].join(', ')}`,
    });
  }

  for (const asset of await InvestmentsModel.assets.insertMany(newAssets)) {
    byTicker.set(asset.ticker, asset);
  }
  result.assets = { inserted: newAssets.length, skipped: data.assets.length - newAssets.length };

  const trades: TradeInput[] = data.trades.map(({ ticker, ...trade }) => ({
    ...trade,
    assetId: byTicker.get(ticker)!._id,
  }));
  const tradeKey = (t: TradeInput) =>
    [t.assetId, t.date, t.side, t.quantity, t.price, t.fees].join('|');
  const tradesToInsert = newRows(trades, await InvestmentsModel.trades.findAll(), tradeKey);
  await InvestmentsModel.trades.insertMany(tradesToInsert);
  result.trades = {
    inserted: tradesToInsert.length,
    skipped: trades.length - tradesToInsert.length,
  };

  const incomes: IncomeInput[] = data.income.map(({ ticker, ...income }) => ({
    ...income,
    assetId: byTicker.get(ticker)!._id,
  }));
  const incomeKey = (i: IncomeInput) => [i.assetId, i.date, i.kind, i.amount].join('|');
  const incomesToInsert = newRows(incomes, await InvestmentsModel.incomes.findAll(), incomeKey);
  await InvestmentsModel.incomes.insertMany(incomesToInsert);
  result.income = {
    inserted: incomesToInsert.length,
    skipped: incomes.length - incomesToInsert.length,
  };

  const fixedIncomes = data.fixedIncome.map((f) => ({
    ...f,
    treasuryBond: f.treasuryBond ?? null,
    fundCnpj: f.fundCnpj ?? null,
    bonds: f.bonds ?? null,
    purpose: f.purpose ?? 'portfolio',
    redemptions: InvestmentsModel.sortRedemptions(
      (f.redemptions ?? []).map((r) => ({ ...r, _id: InvestmentsModel.newRedemptionId() })),
    ),
    closedAt: f.closedAt ?? null,
  }));
  const fixedKey = (f: Pick<FixedIncome, 'name' | 'investedAt' | 'amount' | 'index' | 'rate'>) =>
    [f.name, f.investedAt, f.amount, f.index, f.rate].join('|');
  const fixedToInsert = newRows(
    fixedIncomes,
    (await InvestmentsModel.fixedIncomes.findAll()) as typeof fixedIncomes,
    fixedKey,
  );
  await InvestmentsModel.fixedIncomes.insertMany(fixedToInsert);
  result.fixedIncome = {
    inserted: fixedToInsert.length,
    skipped: fixedIncomes.length - fixedToInsert.length,
  };

  res.status(StatusCodes.OK).send(result);
});
