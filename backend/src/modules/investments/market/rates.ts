import { getDbClient } from '../../../db';
import { fetchWithRetry } from './http';
import { DailySeries, MonthlySeries, Rates } from '../fixedIncome';
import { today } from '../money';

/**
 * CDI, Selic and IPCA from Banco Central's SGS API (no key needed), cached in Mongo and
 * refreshed at most every few hours. Daily series list one rate per business day, in % for
 * that day; IPCA one per month, in % for that month.
 */
const SERIES = { cdi: 12, selic: 11, ipca: 433 } as const;
export type SeriesName = keyof typeof SERIES;

const API_URL = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs';
const REFRESH_AFTER_MS = 6 * 60 * 60 * 1000;
const TIMEOUT_MS = 10_000;
// The API refuses daily series windows over 10 years
const MAX_WINDOW_YEARS = 5;

type RatesDocument = {
  _id: SeriesName;
  /** 'YYYY-MM-DD', the first day fetched */
  from: string;
  /** Daily series by 'YYYY-MM-DD', IPCA by 'YYYY-MM' */
  values: Record<string, number>;
  fetchedAt: Date;
};
const RatesCollection = getDbClient().collection<RatesDocument>('market_rates');

/** 'YYYY-MM-DD' -> 'DD/MM/YYYY', the API's date format */
const toApiDate = (date: string) => date.split('-').reverse().join('/');

function addYears(date: string, years: number): string {
  return `${Number(date.slice(0, 4)) + years}${date.slice(4)}`;
}

async function fetchWindow(name: SeriesName, from: string, to: string) {
  const url = `${API_URL}.${SERIES[name]}/dados?formato=json&dataInicial=${toApiDate(from)}&dataFinal=${toApiDate(to)}`;
  const response = await fetchWithRetry(url, () => ({ signal: AbortSignal.timeout(TIMEOUT_MS) }));
  // A window without any published rate (e.g. a weekend) comes back as a 404
  if (response.status === 404) return {};
  if (!response.ok) throw new Error(`Banco Central answered ${response.status} for ${name}`);

  const rows = (await response.json()) as { data: string; valor: string }[];
  const values: Record<string, number> = {};
  for (const { data, valor } of rows) {
    const date = data.split('/').reverse().join('-');
    values[name === 'ipca' ? date.slice(0, 7) : date] = Number(valor);
  }
  return values;
}

async function fetchSeries(name: SeriesName, from: string, to: string) {
  const values: Record<string, number> = {};
  for (let start = from; start <= to; start = addYears(start, MAX_WINDOW_YEARS)) {
    const end = addYears(start, MAX_WINDOW_YEARS) > to ? to : addYears(start, MAX_WINDOW_YEARS);
    Object.assign(values, await fetchWindow(name, start, end));
  }
  return values;
}

/** The series from `from` on, fetching what the cache is missing */
async function loadSeries(name: SeriesName, from: string, warnings: string[]) {
  const cached = await RatesCollection.findOne({ _id: name });
  const covers = cached && cached.from <= from;
  if (covers && Date.now() - cached.fetchedAt.getTime() < REFRESH_AFTER_MS) return cached.values;

  try {
    // Only what's newer than the cache, unless it starts too late
    const lastCached = covers ? Object.keys(cached.values).sort().at(-1) : undefined;
    const fetchFrom = lastCached && name !== 'ipca' ? lastCached : covers ? cached.from : from;
    const fetched = await fetchSeries(name, fetchFrom, today());
    const values = { ...(covers ? cached.values : {}), ...fetched };
    const doc = { from: covers ? cached.from : from, values, fetchedAt: new Date() };
    await RatesCollection.updateOne({ _id: name }, { $set: doc }, { upsert: true });
    return values;
  } catch (error) {
    console.log(`[loadSeries ${name}]`, error);
    warnings.push(
      cached
        ? `Couldn't update ${name.toUpperCase()} from Banco Central; using rates fetched on ${cached.fetchedAt.toISOString().slice(0, 10)}.`
        : `Couldn't fetch ${name.toUpperCase()} from Banco Central, so investments that follow it aren't growing.`,
    );
    return cached?.values ?? {};
  }
}

function dailySeries(values: Record<string, number>): DailySeries {
  const dates = Object.keys(values).sort();
  return { dates, values: dates.map((date) => values[date]) };
}

/**
 * The rates needed to value fixed income, each series from the given 'YYYY-MM-DD' on.
 * Series that aren't asked for come back empty.
 */
export async function loadRates(
  needed: Partial<Record<SeriesName, string>>,
  warnings: string[],
): Promise<Rates> {
  const load = (name: SeriesName) =>
    needed[name] ? loadSeries(name, needed[name]!, warnings) : Promise.resolve({});
  const [cdi, selic, ipca] = await Promise.all([load('cdi'), load('selic'), load('ipca')]);
  return {
    cdi: dailySeries(cdi),
    selic: dailySeries(selic),
    ipca: new Map(Object.entries(ipca)) as MonthlySeries,
  };
}
