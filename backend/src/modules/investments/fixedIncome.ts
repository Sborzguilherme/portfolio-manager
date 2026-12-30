import { BondPrices } from './market/treasury';
import { monthOf, monthsBetween, roundMoney, sum } from './money';
import { FixedIncome, FixedIncomeDto, FixedIncomeStatus } from './types';

/** A rate published per business day, in % for that day ('YYYY-MM-DD', sorted) */
export type DailySeries = { dates: string[]; values: number[] };
/** IPCA per month, in % for that month, keyed 'YYYY-MM' */
export type MonthlySeries = Map<string, number>;

export type Rates = { cdi: DailySeries; selic: DailySeries; ipca: MonthlySeries };

const BUSINESS_DAYS_PER_YEAR = 252;

/** First index whose date is on or after `date` */
function lowerBound(dates: string[], date: string): number {
  let low = 0;
  let high = dates.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (dates[middle] < date) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * Turns the published rates into growth factors between two dates. A day's rate accrues
 * overnight, so the factor from `start` to `end` covers the business days start <= day < end.
 * Curves for a % of CDI or Selic are built once per percentage and reused.
 */
export class RateCurves {
  private readonly cumulative = new Map<string, number[]>();

  constructor(private readonly rates: Rates) {}

  private curve(index: 'cdi' | 'selic', percent: number): number[] {
    const key = `${index}:${percent}`;
    let curve = this.cumulative.get(key);
    if (!curve) {
      const { values } = this.rates[index];
      curve = [1];
      for (const value of values) curve.push(curve.at(-1)! * (1 + (value / 100) * (percent / 100)));
      this.cumulative.set(key, curve);
    }
    return curve;
  }

  /** Business days in [start, end), counted from the CDI series; estimated without it */
  businessDays(start: string, end: string): number {
    const { dates } = this.rates.cdi;
    if (!dates.length) {
      const days = (Date.parse(end) - Date.parse(start)) / 86_400_000;
      return Math.max(days, 0) * (BUSINESS_DAYS_PER_YEAR / 365);
    }
    return Math.max(lowerBound(dates, end) - lowerBound(dates, start), 0);
  }

  /** IPCA from start to end: each month's rate, pro rata for the days of it covered */
  private ipcaFactor(start: string, end: string): number {
    let factor = 1;
    let lastKnown = 0;
    // Months before the first one covered set the fallback for unpublished months
    for (const [month, value] of [...this.rates.ipca.entries()].sort()) {
      if (month >= monthOf(start)) break;
      lastKnown = value;
    }
    for (const month of monthsBetween(monthOf(start), monthOf(end))) {
      const rate = this.rates.ipca.get(month) ?? lastKnown;
      lastKnown = rate;
      const [year, monthNumber] = month.split('-').map(Number);
      const monthStart = Date.UTC(year, monthNumber - 1, 1);
      const monthEnd = Date.UTC(year, monthNumber, 1);
      const from = Math.max(monthStart, Date.parse(start));
      const to = Math.min(monthEnd, Date.parse(end));
      if (to <= from) continue;
      factor *= (1 + rate / 100) ** ((to - from) / (monthEnd - monthStart));
    }
    return factor;
  }

  /** How much 1 invested on `start` is worth on `end` */
  factor(investment: Pick<FixedIncome, 'index' | 'rate'>, start: string, end: string): number {
    if (end <= start) return 1;
    const { index, rate } = investment;
    if (index === 'pre') {
      return (1 + rate / 100) ** (this.businessDays(start, end) / BUSINESS_DAYS_PER_YEAR);
    }
    if (index === 'ipca') {
      const real = (1 + rate / 100) ** (this.businessDays(start, end) / BUSINESS_DAYS_PER_YEAR);
      return this.ipcaFactor(start, end) * real;
    }
    const { dates } = this.rates[index];
    const curve = this.curve(index, rate);
    return curve[lowerBound(dates, end)] / curve[lowerBound(dates, start)];
  }

  /** The last day the investment's index has a rate for; null for a fixed rate */
  ratesUntil(index: FixedIncome['index']): string | null {
    if (index === 'pre') return null;
    if (index === 'ipca') {
      const last = [...this.rates.ipca.keys()].sort().at(-1);
      return last ? `${last}-01` : null;
    }
    return this.rates[index].dates.at(-1) ?? null;
  }
}

/** Where an application stands on a date */
export function statusAt(investment: FixedIncome, date: string): FixedIncomeStatus {
  if (investment.closedAt && date >= investment.closedAt) return 'redeemed';
  if (investment.maturity && date >= investment.maturity) return 'matured';
  return 'open';
}

/** Value on the curve at `date`, before maturity or redemption cut it off */
function curveValue(curves: RateCurves, investment: FixedIncome, date: string): number {
  const grown = investment.amount * curves.factor(investment, investment.investedAt, date);
  const redeemed = investment.redemptions
    .filter((r) => r.date <= date)
    .map((r) => r.amount * curves.factor(investment, r.date, date));
  return Math.max(grown - sum(redeemed), 0);
}

/** What the broker pays back on maturity */
export function maturityPayout(curves: RateCurves, investment: FixedIncome): number {
  if (!investment.maturity || statusAt(investment, investment.maturity) === 'redeemed') return 0;
  return curveValue(curves, investment, investment.maturity);
}

export type FixedIncomeValue = { value: number; invested: number; priceDate: string | null };

/** A bond's selling price (or a fund's quota) on a date: the latest for today, a month's last before */
function bondPriceAt(prices: BondPrices, date: string): number | null {
  if (date >= prices.date) return prices.price;
  const month = monthOf(date);
  const exact = prices.closes.get(month);
  if (exact !== undefined) return exact;
  const earlier = [...prices.closes.keys()].filter((m) => m < month).sort();
  return earlier.length ? prices.closes.get(earlier.at(-1)!)! : null;
}

/**
 * Value and what's still invested on a date: 0 before it was made and once it's over. With
 * market prices and a number of bonds (the Treasury's for a Tesouro bond, the CVM's quota for
 * a fund), it's valued at market: bonds or quotas still held × price. Partial redemptions take
 * them out in proportion to the money they took out on the curve.
 */
export function valueAt(
  curves: RateCurves,
  investment: FixedIncome,
  date: string,
  market?: BondPrices,
): FixedIncomeValue {
  if (date < investment.investedAt || statusAt(investment, date) !== 'open') {
    return { value: 0, invested: 0, priceDate: null };
  }
  const redeemed = sum(investment.redemptions.filter((r) => r.date <= date).map((r) => r.amount));
  const invested = Math.max(investment.amount - redeemed, 0);
  const onCurve = curveValue(curves, investment, date);

  const price = market && investment.bonds ? bondPriceAt(market, date) : null;
  if (price === null || !investment.bonds) return { value: onCurve, invested, priceDate: null };
  const grown = investment.amount * curves.factor(investment, investment.investedAt, date);
  const stillHeld = grown > 0 ? onCurve / grown : 1;
  return {
    value: investment.bonds * stillHeld * price,
    invested,
    priceDate: date >= market!.date ? market!.date : date,
  };
}

export function fixedIncomeDto(
  curves: RateCurves,
  investment: FixedIncome,
  date: string,
  market?: BondPrices,
): FixedIncomeDto {
  const status = statusAt(investment, date);
  const { value, invested, priceDate } = valueAt(curves, investment, date, market);
  const paidBack =
    sum(investment.redemptions.map((r) => r.amount)) +
    (status === 'matured' ? maturityPayout(curves, investment) : 0);

  return {
    ...investment,
    status,
    value: roundMoney(value),
    invested: roundMoney(invested),
    gain: roundMoney(value + paidBack - investment.amount),
    ratesUntil: curves.ratesUntil(investment.index),
    pricing: priceDate ? 'market' : 'curve',
    priceDate,
  };
}
