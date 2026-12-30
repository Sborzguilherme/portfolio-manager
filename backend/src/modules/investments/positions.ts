import { roundMoney, sum } from './money';
import { Asset, Income, PositionDto, Trade } from './types';

/** Quantities can be fractional (the B3 fractional market) but never this close to zero */
const EMPTY_QUANTITY = 1e-9;

export type Holding = {
  quantity: number;
  /** What the shares held cost, fees included */
  cost: number;
  realizedGain: number;
};

/** Oldest first; trades on the same day keep the order they were recorded in */
export const sortTrades = (trades: Trade[]) =>
  [...trades].sort((a, b) => a.date.localeCompare(b.date));

/**
 * Replay trades up to a date (inclusive) with the Brazilian average cost rule: buys add their
 * cost and fees, sells take shares out at the average cost and leave the average unchanged.
 * Selling more than is held (e.g. a buy missing from the history) sells what there is.
 */
export function holdingAt(trades: Trade[], until?: string): Holding {
  let quantity = 0;
  let cost = 0;
  let realizedGain = 0;

  for (const trade of sortTrades(trades)) {
    if (until && trade.date > until) break;
    if (trade.side === 'sell') {
      const sold = Math.min(trade.quantity, quantity);
      const averageCost = quantity > 0 ? cost / quantity : 0;
      realizedGain += sold * trade.price - trade.fees - sold * averageCost;
      cost -= sold * averageCost;
      quantity -= sold;
      if (quantity < EMPTY_QUANTITY) {
        quantity = 0;
        cost = 0;
      }
    } else {
      cost += trade.quantity * trade.price + (trade.side === 'buy' ? trade.fees : 0);
      quantity += trade.quantity;
    }
  }
  return { quantity, cost, realizedGain };
}

/** The last price the asset traded at in this history, for when no quote is available */
export function lastTradePrice(trades: Trade[], until?: string): number {
  const priced = sortTrades(trades).filter(
    (t) => t.side !== 'bonus' && t.price > 0 && (!until || t.date <= until),
  );
  return priced.at(-1)?.price ?? 0;
}

export type Quote = { price: number; changePercent: number | null; date: string } | null;

export function positionOf(
  asset: Asset,
  trades: Trade[],
  incomes: Income[],
  quote: Quote,
): PositionDto {
  const { quantity, cost, realizedGain } = holdingAt(trades);
  const price = quote?.price ?? lastTradePrice(trades);
  const value = quantity * price;
  const gain = value - cost;

  return {
    ...asset,
    quantity,
    averageCost: quantity > 0 ? Math.round((cost / quantity) * 10000) / 10000 : 0,
    invested: roundMoney(cost),
    price,
    changePercent: quote?.changePercent ?? null,
    priceDate: quote?.date ?? null,
    value: roundMoney(value),
    gain: roundMoney(gain),
    gainPercent: cost > 0 ? Math.round((gain / cost) * 10000) / 100 : null,
    realizedGain: roundMoney(realizedGain),
    income: roundMoney(sum(incomes.map((i) => i.amount))),
    trades: sortTrades(trades),
    incomes: [...incomes].sort((a, b) => a.date.localeCompare(b.date)),
  };
}
