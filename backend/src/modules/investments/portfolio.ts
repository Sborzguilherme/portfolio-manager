import * as InvestmentsModel from './model';
import { RateCurves, fixedIncomeDto, valueAt } from './fixedIncome';
import { loadPrices, MarketPrices } from './market/prices';
import { BondPrices, bondId, BondKey, loadBondPrices } from './market/treasury';
import { loadFundQuotas } from './market/funds';
import { loadRates, SeriesName } from './market/rates';
import { monthEnd, monthOf, monthsBetween, roundMoney, sum, today } from './money';
import { holdingAt, lastTradePrice, positionOf } from './positions';
import {
  AllocationSlice,
  Asset,
  AssetClass,
  FixedIncome,
  FixedIncomeDto,
  Income,
  IncomeKind,
  IncomeMonth,
  InvestmentsSummary,
  NetWorthMonth,
  PositionDto,
  Trade,
} from './types';

const CLASS_LABELS: Record<AssetClass, string> = {
  'fixed-income': 'Fixed income',
  stock: 'Stocks',
  fii: 'FIIs',
  etf: 'ETFs',
};
const INCOME_KINDS: IncomeKind[] = ['dividend', 'jcp', 'fii-income', 'other'];
const INCOME_MONTHS = 12;

const emptyClasses = (): Record<AssetClass, number> => ({
  'fixed-income': 0,
  stock: 0,
  fii: 0,
  etf: 0,
});

/** Everything the investments pages show, valued on one date */
export type Portfolio = {
  date: string;
  assets: Asset[];
  trades: Trade[];
  incomes: Income[];
  fixedIncomes: FixedIncome[];
  prices: Map<string, MarketPrices>;
  /** Market prices per fixed-income id: the Treasury's for Tesouro, the CVM's quota for funds */
  bondPrices: Map<string, BondPrices>;
  curves: RateCurves;
  positions: PositionDto[];
  fixedIncomeDtos: FixedIncomeDto[];
  warnings: string[];
};

/** The Treasury bond a Tesouro application is, when it has what market pricing needs */
export function bondOf(investment: FixedIncome): BondKey | null {
  if (investment.kind !== 'tesouro' || !investment.treasuryBond || !investment.bonds) return null;
  if (!investment.maturity) return null;
  return { title: investment.treasuryBond, maturity: investment.maturity };
}

/** The fund an application is, when it has what quota pricing needs */
function fundOf(investment: FixedIncome): string | null {
  if (investment.kind !== 'fund' || !investment.fundCnpj || !investment.bonds) return null;
  return investment.fundCnpj;
}

/** Market prices per fixed-income id, for those valued at market (Tesouro bonds and funds) */
export async function loadMarket(
  fixedIncomes: FixedIncome[],
  warnings: string[],
): Promise<Map<string, BondPrices>> {
  const funds = fixedIncomes
    .filter((f) => fundOf(f))
    .map((f) => ({ cnpj: f.fundCnpj!, since: f.investedAt }));
  const [treasury, quotas] = await Promise.all([
    loadBondPrices(
      fixedIncomes.map(bondOf).filter((bond): bond is BondKey => bond !== null),
      warnings,
    ),
    loadFundQuotas(funds, warnings),
  ]);
  const market = new Map<string, BondPrices>();
  for (const investment of fixedIncomes) {
    const bond = bondOf(investment);
    const fund = fundOf(investment);
    const prices = bond ? treasury.get(bondId(bond)) : fund ? quotas.get(fund) : undefined;
    if (prices) market.set(investment._id, prices);
  }
  return market;
}

/** The first 'YYYY-MM-DD' each index is needed from */
function neededRates(fixedIncomes: FixedIncome[]): Partial<Record<SeriesName, string>> {
  const needed: Partial<Record<SeriesName, string>> = {};
  for (const investment of fixedIncomes) {
    // Fixed rates count business days from the CDI series, so every application needs it
    const series: SeriesName[] = ['cdi'];
    if (investment.index === 'selic') series.push('selic');
    if (investment.index === 'ipca') series.push('ipca');
    for (const name of series) {
      if (!needed[name] || investment.investedAt < needed[name]!) {
        needed[name] = investment.investedAt;
      }
    }
  }
  // A month without a published IPCA yet uses the one before, so fetch a little earlier
  if (needed.ipca) needed.ipca = `${Number(needed.ipca.slice(0, 4)) - 1}${needed.ipca.slice(4)}`;
  return needed;
}

export async function loadPortfolio(date = today()): Promise<Portfolio> {
  const warnings: string[] = [];
  const [assets, trades, incomes, fixedIncomes] = await Promise.all([
    InvestmentsModel.assets.findAll(),
    InvestmentsModel.trades.findAll(),
    InvestmentsModel.incomes.findAll(),
    InvestmentsModel.fixedIncomes.findAll(),
  ]);

  const tradedTickers = assets
    .filter((asset) => trades.some((t) => t.assetId === asset._id))
    .map((asset) => asset.ticker);
  // A missing price only matters for what's still held; sold assets just need their history
  const heldTickers = new Set(
    assets
      .filter((asset) => holdingAt(trades.filter((t) => t.assetId === asset._id)).quantity > 0)
      .map((asset) => asset.ticker),
  );
  const [prices, rates, bondPrices] = await Promise.all([
    loadPrices(tradedTickers, warnings, heldTickers),
    loadRates(neededRates(fixedIncomes), warnings),
    loadMarket(fixedIncomes, warnings),
  ]);
  const curves = new RateCurves(rates);

  const positions = assets.map((asset) =>
    positionOf(
      asset,
      trades.filter((t) => t.assetId === asset._id),
      incomes.filter((i) => i.assetId === asset._id),
      prices.get(asset.ticker)?.quote ?? null,
    ),
  );
  const fixedIncomeDtos = fixedIncomes.map((f) =>
    fixedIncomeDto(curves, f, date, bondPrices.get(f._id)),
  );

  return {
    date,
    assets,
    trades,
    incomes,
    fixedIncomes,
    prices,
    bondPrices,
    curves,
    positions,
    fixedIncomeDtos,
    warnings,
  };
}

/** A month's close, or the last one before it */
function closeAt(closes: Map<string, number> | undefined, month: string): number | null {
  if (!closes) return null;
  const exact = closes.get(month);
  if (exact !== undefined) return exact;
  const earlier = [...closes.keys()].filter((m) => m < month).sort();
  return earlier.length ? closes.get(earlier.at(-1)!)! : null;
}

/** Value and cost of everything held at the end of each month since the first investment */
function netWorthOf(portfolio: Portfolio): NetWorthMonth[] {
  const { date, assets, trades, prices, bondPrices, curves } = portfolio;
  const fixedIncomes = portfolio.fixedIncomes.filter(inPortfolio);
  const starts = [...trades.map((t) => t.date), ...fixedIncomes.map((f) => f.investedAt)];
  if (!starts.length) return [];

  const current = monthOf(date);
  return monthsBetween(monthOf(starts.sort()[0]), current).map((month) => {
    const end = month === current ? date : monthEnd(month);
    const byClass = emptyClasses();
    let invested = 0;

    for (const asset of assets) {
      const assetTrades = trades.filter((t) => t.assetId === asset._id);
      const { quantity, cost } = holdingAt(assetTrades, end);
      if (quantity <= 0) continue;
      const market = prices.get(asset.ticker);
      const price =
        (month === current ? market?.quote?.price : null) ??
        closeAt(market?.closes, month) ??
        lastTradePrice(assetTrades, end);
      byClass[asset.kind] += quantity * price;
      invested += cost;
    }
    for (const investment of fixedIncomes) {
      const { value, invested: stillInvested } = valueAt(
        curves,
        investment,
        end,
        bondPrices.get(investment._id),
      );
      byClass['fixed-income'] += value;
      invested += stillInvested;
    }

    for (const key of Object.keys(byClass) as AssetClass[]) byClass[key] = roundMoney(byClass[key]);
    return {
      month,
      byClass,
      total: roundMoney(sum(Object.values(byClass))),
      invested: roundMoney(invested),
    };
  });
}

/** Income per month over the last 12 months, this one included */
function incomeMonthsOf(portfolio: Portfolio): IncomeMonth[] {
  const [year, month] = monthOf(portfolio.date).split('-').map(Number);
  const first = new Date(Date.UTC(year, month - INCOME_MONTHS, 1)).toISOString().slice(0, 7);
  return monthsBetween(first, monthOf(portfolio.date)).map((m) => {
    const byKind = Object.fromEntries(INCOME_KINDS.map((k) => [k, 0])) as Record<
      IncomeKind,
      number
    >;
    for (const income of portfolio.incomes) {
      if (monthOf(income.date) === m) byKind[income.kind] += income.amount;
    }
    for (const kind of INCOME_KINDS) byKind[kind] = roundMoney(byKind[kind]);
    return { month: m, byKind, total: roundMoney(sum(Object.values(byKind))) };
  });
}

/** Slices summed by key, largest first, leaving out empty ones */
function slices(items: { key: string; label: string; value: number }[]): AllocationSlice[] {
  const byKey = new Map<string, AllocationSlice>();
  for (const { key, label, value } of items) {
    const slice = byKey.get(key) ?? { key, label, value: 0 };
    slice.value += value;
    byKey.set(key, slice);
  }
  return [...byKey.values()]
    .map((slice) => ({ ...slice, value: roundMoney(slice.value) }))
    .filter((slice) => slice.value > 0)
    .sort((a, b) => b.value - a.value);
}

/** Rows saved before purposes existed count as portfolio */
const inPortfolio = (f: Pick<FixedIncome, 'purpose'>) => (f.purpose ?? 'portfolio') === 'portfolio';

function totalsOf(items: { value: number; invested: number }[]) {
  const value = sum(items.map((i) => i.value));
  const invested = sum(items.map((i) => i.invested));
  return {
    value: roundMoney(value),
    invested: roundMoney(invested),
    gain: roundMoney(value - invested),
    gainPercent: invested > 0 ? Math.round(((value - invested) / invested) * 10000) / 100 : null,
  };
}

export function summaryOf(portfolio: Portfolio): InvestmentsSummary {
  const held = portfolio.positions.filter((p) => p.quantity > 0);
  const openFixed = portfolio.fixedIncomeDtos.filter((f) => f.status === 'open');
  const open = openFixed.filter(inPortfolio);
  const emergency = openFixed.filter((f) => !inPortfolio(f));

  const value = sum([...held.map((p) => p.value), ...open.map((f) => f.value)]);
  const invested = sum([...held.map((p) => p.invested), ...open.map((f) => f.invested)]);
  const income = incomeMonthsOf(portfolio);

  const items = [
    ...held.map((p) => ({
      asset: p.ticker,
      kind: p.kind as AssetClass,
      value: p.value,
    })),
    ...open.map((f) => ({
      asset: f.name,
      kind: 'fixed-income' as AssetClass,
      value: f.value,
    })),
  ];
  const quoteDates = held.map((p) => p.priceDate).filter((d): d is string => d !== null);

  return {
    totals: {
      value: roundMoney(value),
      invested: roundMoney(invested),
      gain: roundMoney(value - invested),
      gainPercent: invested > 0 ? Math.round(((value - invested) / invested) * 10000) / 100 : null,
      income12m: roundMoney(sum(income.map((m) => m.total))),
    },
    allocation: {
      byClass: slices(
        items.map((i) => ({ key: i.kind, label: CLASS_LABELS[i.kind], value: i.value })),
      ),
      byAsset: slices(items.map((i) => ({ key: i.asset, label: i.asset, value: i.value }))),
    },
    netWorth: netWorthOf(portfolio),
    emergencyFund: totalsOf(emergency),
    income,
    pricesAsOf: quoteDates.length ? quoteDates.sort()[0] : null,
    warnings: portfolio.warnings,
  };
}
