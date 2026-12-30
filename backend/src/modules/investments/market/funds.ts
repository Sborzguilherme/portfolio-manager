import { inflateRawSync } from 'zlib';
import { getDbClient } from '../../../db';
import { fetchWithRetry } from './http';
import type { BondPrices } from './treasury';

/**
 * Investment fund quotas from the CVM's open data: one zip per month (one per year before
 * 2021) with the quota of every Brazilian fund on every business day. A month's file is
 * about 10 MB, so months that are over are downloaded once and kept; only the latest ones
 * are fetched again, at most every 12 hours.
 */
const BASE_URL = 'https://dados.cvm.gov.br/dados/FI/DOC/INF_DIARIO/DADOS';
const FIRST_MONTHLY_FILE = '2021-01';
const REFRESH_AFTER_MS = 12 * 60 * 60 * 1000;
const TIMEOUT_MS = 60_000;
/** Files downloaded at the same time: each is ~45 MB once unzipped */
const PARALLEL_DOWNLOADS = 3;
/** The CVM keeps correcting a month's file for a few days after it ends */
const SETTLED_AFTER_DAYS = 10;

type FundDocument = {
  /** 'FUND:<CNPJ digits>' */
  _id: string;
  /** Quota on the last business day of each month, by 'YYYY-MM' */
  closes: Record<string, number>;
  /** Months whose file was read after they settled: never downloaded again */
  settled: string[];
  /** 'YYYY-MM-DD' of the latest quota */
  date: string;
  price: number;
  fetchedAt: Date;
};
const Prices = getDbClient().collection<FundDocument>('market_prices');

const idOf = (cnpj: string) => `FUND:${cnpj}`;
/** '29562673000117' -> '29.562.673/0001-17', as the CVM writes it */
export const formatCnpj = (cnpj: string) =>
  cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');

const monthsBetween = (from: string, to: string) => {
  const months: string[] = [];
  for (let [y, m] = from.split('-').map(Number); `${y}-${String(m).padStart(2, '0')}` <= to; ) {
    months.push(`${y}-${String(m).padStart(2, '0')}`);
    [y, m] = m === 12 ? [y + 1, 1] : [y, m + 1];
  }
  return months;
};

/** Whether a month ended long enough ago that its file won't change any more */
function isSettled(month: string, now: Date) {
  const [y, m] = month.split('-').map(Number);
  // Day SETTLED_AFTER_DAYS of the next month (months are 1-based, Date's are 0-based)
  return now.getTime() >= Date.UTC(y, m, SETTLED_AFTER_DAYS);
}

/** The file holding a month: its own until 2021, the year's before that */
const fileOf = (month: string) =>
  month >= FIRST_MONTHLY_FILE
    ? `${BASE_URL}/inf_diario_fi_${month.replace('-', '')}.zip`
    : `${BASE_URL}/HIST/inf_diario_fi_${month.slice(0, 4)}.zip`;

/** The files inside a zip, unzipped (stored or deflated entries, as the CVM's are) */
function unzip(zip: Buffer): Buffer[] {
  // The end-of-central-directory record is in the last 64 KB, after an optional comment
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Not a zip file');
  const count = zip.readUInt16LE(end + 10);
  let entry = zip.readUInt32LE(end + 16);

  const files: Buffer[] = [];
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(entry) !== 0x02014b50) throw new Error('Broken zip directory');
    const method = zip.readUInt16LE(entry + 10);
    const size = zip.readUInt32LE(entry + 20);
    const local = zip.readUInt32LE(entry + 42);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = zip.subarray(start, start + size);
    files.push(method === 0 ? data : inflateRawSync(data));
    entry +=
      46 +
      zip.readUInt16LE(entry + 28) +
      zip.readUInt16LE(entry + 30) +
      zip.readUInt16LE(entry + 32);
  }
  return files;
}

/** Each wanted fund's quota per 'YYYY-MM-DD' found in one file */
async function download(url: string, cnpjs: string[]) {
  const response = await fetchWithRetry(url, () => ({ signal: AbortSignal.timeout(TIMEOUT_MS) }));
  // The current month's file only shows up after its first business days
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`CVM answered ${response.status} for ${url}`);

  const quotas = new Map<string, Map<string, number>>(cnpjs.map((c) => [c, new Map()]));
  const byFormatted = new Map(cnpjs.map((c) => [formatCnpj(c), c]));
  for (const file of unzip(Buffer.from(await response.arrayBuffer()))) {
    const lines = file.toString('latin1').split('\n');
    // Columns changed in 2025 (CNPJ_FUNDO -> CNPJ_FUNDO_CLASSE, plus ID_SUBCLASSE): go by name
    const header = lines[0].trim().split(';');
    const cnpjAt = header.findIndex((h) => h.startsWith('CNPJ_FUNDO'));
    const dateAt = header.indexOf('DT_COMPTC');
    const quotaAt = header.indexOf('VL_QUOTA');
    const subclassAt = header.indexOf('ID_SUBCLASSE');
    for (const line of lines) {
      // Most lines are other funds: a quick check before splitting
      if (![...byFormatted.keys()].some((f) => line.includes(f))) continue;
      const cells = line.trim().split(';');
      const cnpj = byFormatted.get(cells[cnpjAt]);
      // A class's subclasses have their own quotas; the class's own row has none
      if (!cnpj || (subclassAt >= 0 && cells[subclassAt])) continue;
      const quota = Number(cells[quotaAt]);
      if (quota > 0) quotas.get(cnpj)!.set(cells[dateAt], quota);
    }
  }
  return quotas;
}

/** Runs the tasks a few at a time */
async function inBatches<T>(tasks: (() => Promise<T>)[], size: number): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < tasks.length; i += size) {
    results.push(...(await Promise.all(tasks.slice(i, i + size).map((task) => task()))));
  }
  return results;
}

/**
 * Quotas per fund CNPJ (digits), from the month of `since` up to today, shaped like Treasury
 * prices: the latest quota and each month's last one. Funds without quotas are left out.
 */
export async function loadFundQuotas(
  funds: { cnpj: string; since: string }[],
  warnings: string[],
): Promise<Map<string, BondPrices>> {
  const result = new Map<string, BondPrices>();
  if (!funds.length) return result;

  const now = new Date();
  const thisMonth = now.toISOString().slice(0, 7);
  const since = new Map<string, string>();
  for (const { cnpj, since: date } of funds) {
    if (!since.has(cnpj) || date < since.get(cnpj)!) since.set(cnpj, date);
  }
  const cnpjs = [...since.keys()];
  const cached = new Map(
    (await Prices.find({ _id: { $in: cnpjs.map(idOf) } }).toArray()).map((d) => [d._id, d]),
  );

  // Per file, the funds that still need it
  const wanted = new Map<string, Set<string>>();
  for (const cnpj of cnpjs) {
    const doc = cached.get(idOf(cnpj));
    const stale = !doc || now.getTime() - doc.fetchedAt.getTime() >= REFRESH_AFTER_MS;
    for (const month of monthsBetween(since.get(cnpj)!.slice(0, 7), thisMonth)) {
      if (doc?.settled.includes(month)) continue;
      // Unsettled months already read are good enough until the cache goes stale
      if (!stale && doc?.closes[month] !== undefined) continue;
      const url = fileOf(month);
      wanted.set(url, (wanted.get(url) ?? new Set()).add(cnpj));
    }
  }

  const docs = new Map(
    cnpjs.map((cnpj) => {
      const doc = cached.get(idOf(cnpj));
      return [
        cnpj,
        {
          closes: { ...doc?.closes },
          settled: new Set(doc?.settled),
          daily: new Map<string, number>(),
          date: doc?.date ?? '',
          price: doc?.price ?? 0,
        },
      ];
    }),
  );
  let failed = false;
  if (wanted.size) {
    try {
      await inBatches(
        [...wanted.entries()].map(([url, forFunds]) => async () => {
          const quotas = await download(url, [...forFunds]);
          if (!quotas) return;
          for (const [cnpj, byDate] of quotas) {
            const doc = docs.get(cnpj)!;
            for (const [date, quota] of byDate) doc.daily.set(date, quota);
            // Every month this file covers that had a quota counts as read
            for (const month of new Set([...byDate.keys()].map((d) => d.slice(0, 7)))) {
              if (isSettled(month, now)) doc.settled.add(month);
            }
          }
        }),
        PARALLEL_DOWNLOADS,
      );
      for (const [cnpj, doc] of docs) {
        const dates = [...doc.daily.keys()].sort();
        for (const date of dates) doc.closes[date.slice(0, 7)] = doc.daily.get(date)!;
        const latest = dates.at(-1);
        if (latest && latest >= doc.date) [doc.date, doc.price] = [latest, doc.daily.get(latest)!];
        if (!doc.date) continue;
        await Prices.replaceOne(
          { _id: idOf(cnpj) },
          {
            closes: doc.closes,
            settled: [...doc.settled].sort(),
            date: doc.date,
            price: doc.price,
            fetchedAt: now,
          },
          { upsert: true },
        );
      }
    } catch (error) {
      console.log('[loadFundQuotas]', error);
      failed = true;
      warnings.push(
        cached.size
          ? "Couldn't update fund quotas from the CVM; using the last ones fetched."
          : "Couldn't fetch fund quotas from the CVM, so funds are valued on their rate.",
      );
    }
  }

  for (const [cnpj, doc] of docs) {
    if (!doc.date) {
      if (failed) continue;
      warnings.push(
        `The CVM has no quotas for the fund ${formatCnpj(cnpj)}; it's valued on its rate.`,
      );
      continue;
    }
    result.set(cnpj, {
      price: doc.price,
      date: doc.date,
      closes: new Map(Object.entries(doc.closes)),
    });
  }
  return result;
}
