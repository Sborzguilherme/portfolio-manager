import { getDbClient } from '../../../db';
import { fetchWithRetry } from './http';
import { Quote } from '../positions';

/**
 * B3 quotes and monthly closes, cached in Mongo. Yahoo Finance's chart endpoint gives both in
 * one call without a key; when it fails and a brapi.dev token is set (BRAPI_TOKEN), brapi
 * gives the latest quote. A quote that can't be fetched falls back to the cached one.
 */
const QUOTE_FRESH_MS = 15 * 60 * 1000;
const TIMEOUT_MS = 10_000;
const YAHOO_URL = 'https://query1.finance.yahoo.com/v8/finance/chart';
const BRAPI_URL = 'https://brapi.dev/api/quote';

type PriceDocument = {
  /** The ticker */
  _id: string;
  price: number;
  changePercent: number | null;
  /** 'YYYY-MM-DD' of the quote */
  date: string;
  /** Close of each month by 'YYYY-MM'; the current month holds the latest price */
  closes: Record<string, number>;
  fetchedAt: Date;
};
const Prices = getDbClient().collection<PriceDocument>('market_prices');

export type MarketPrices = {
  quote: Quote;
  /** Close by 'YYYY-MM' */
  closes: Map<string, number>;
};

/** Unix seconds in the exchange's time zone -> 'YYYY-MM-DD' */
function exchangeDate(seconds: number, gmtOffset: number): string {
  return new Date((seconds + gmtOffset) * 1000).toISOString().slice(0, 10);
}

type YahooChart = {
  chart: {
    result:
      | {
          meta: {
            regularMarketPrice: number;
            regularMarketTime: number;
            regularMarketChangePercent?: number;
            gmtoffset: number;
          };
          timestamp?: number[];
          indicators: { quote: { close: (number | null)[] }[] };
          events?: {
            splits?: Record<string, { date: number; numerator: number; denominator: number }>;
          };
        }[]
      | null;
  };
};

async function fromYahoo(ticker: string): Promise<Omit<PriceDocument, '_id' | 'fetchedAt'>> {
  const response = await fetchWithRetry(
    `${YAHOO_URL}/${ticker}.SA?range=max&interval=1mo&events=split`,
    () => ({ headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(TIMEOUT_MS) }),
  );
  if (!response.ok) throw new Error(`Yahoo answered ${response.status} for ${ticker}`);
  const result = ((await response.json()) as YahooChart).chart.result?.[0];
  if (!result) throw new Error(`Yahoo has no data for ${ticker}`);

  const { meta } = result;
  // Yahoo divides closes before a split or bonus issue by its ratio, so they line up with
  // today's share count. Positions here hold the shares of each date, so undo that: a month
  // before a split gets its close multiplied back by the split's ratio.
  const splits = Object.values(result.events?.splits ?? {}).map((split) => ({
    month: exchangeDate(split.date, meta.gmtoffset).slice(0, 7),
    ratio: split.numerator / split.denominator,
  }));
  const splitFactor = (month: string) =>
    splits.filter((split) => split.month > month).reduce((factor, s) => factor * s.ratio, 1);

  const closes: Record<string, number> = {};
  const values = result.indicators.quote[0]?.close ?? [];
  (result.timestamp ?? []).forEach((seconds, i) => {
    const close = values[i];
    if (close !== null && close !== undefined) {
      const month = exchangeDate(seconds, meta.gmtoffset).slice(0, 7);
      closes[month] = Math.round(close * splitFactor(month) * 100) / 100;
    }
  });

  const date = exchangeDate(meta.regularMarketTime, meta.gmtoffset);
  closes[date.slice(0, 7)] = meta.regularMarketPrice;
  return {
    price: meta.regularMarketPrice,
    changePercent: meta.regularMarketChangePercent ?? null,
    date,
    closes,
  };
}

type BrapiQuote = {
  results?: {
    regularMarketPrice: number;
    regularMarketChangePercent?: number;
    regularMarketTime: string;
  }[];
};

/** Latest quote only: brapi's free plan doesn't cover long histories */
async function fromBrapi(ticker: string, token: string) {
  const response = await fetchWithRetry(
    `${BRAPI_URL}/${ticker}?token=${encodeURIComponent(token)}`,
    () => ({
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }),
  );
  if (!response.ok) throw new Error(`brapi answered ${response.status} for ${ticker}`);
  const result = ((await response.json()) as BrapiQuote).results?.[0];
  if (!result) throw new Error(`brapi has no data for ${ticker}`);
  return {
    price: result.regularMarketPrice,
    changePercent: result.regularMarketChangePercent ?? null,
    date: result.regularMarketTime.slice(0, 10),
  };
}

async function refresh(ticker: string, cached: PriceDocument | null): Promise<PriceDocument> {
  let fetched: Omit<PriceDocument, '_id' | 'fetchedAt'>;
  try {
    fetched = await fromYahoo(ticker);
  } catch (error) {
    const token = process.env.BRAPI_TOKEN;
    if (!token) throw error;
    const quote = await fromBrapi(ticker, token);
    fetched = {
      ...quote,
      closes: { ...(cached?.closes ?? {}), [quote.date.slice(0, 7)]: quote.price },
    };
  }
  const doc: PriceDocument = { _id: ticker, ...fetched, fetchedAt: new Date() };
  await Prices.replaceOne({ _id: ticker }, doc, { upsert: true });
  return doc;
}

/**
 * Quote and monthly closes per ticker; tickers without any price are left out. A price that
 * can't be fetched is only warned about for tickers in `warnFor` (all of them by default).
 */
export async function loadPrices(
  tickers: string[],
  warnings: string[],
  warnFor: Set<string> = new Set(tickers),
): Promise<Map<string, MarketPrices>> {
  const cachedDocs = await Prices.find({ _id: { $in: tickers } }).toArray();
  const cached = new Map(cachedDocs.map((doc) => [doc._id, doc]));

  const docs = await Promise.all(
    tickers.map(async (ticker) => {
      const doc = cached.get(ticker) ?? null;
      if (doc && Date.now() - doc.fetchedAt.getTime() < QUOTE_FRESH_MS) return doc;
      try {
        return await refresh(ticker, doc);
      } catch (error) {
        console.log(`[loadPrices ${ticker}]`, error);
        if (!warnFor.has(ticker)) return doc;
        warnings.push(
          doc
            ? `Couldn't update the price of ${ticker}; using the one from ${doc.date.split('-').reverse().join('-')}.`
            : `Couldn't fetch a price for ${ticker}; its last trade price is used.`,
        );
        return doc;
      }
    }),
  );

  const prices = new Map<string, MarketPrices>();
  for (const doc of docs) {
    if (!doc) continue;
    prices.set(doc._id, {
      quote: { price: doc.price, changePercent: doc.changePercent, date: doc.date },
      closes: new Map(Object.entries(doc.closes)),
    });
  }
  return prices;
}
