import { getDbClient } from '../../../db';
import { fetchWithRetry } from './http';

/**
 * Tesouro Direto prices from the Treasury's open data: one CSV with every bond's rates and
 * prices for every day since 2002 (about 15 MB). It's downloaded at most once a day, and only
 * the bonds asked for are kept, as the selling price ("PU Venda", what the Treasury pays to buy
 * a bond back) at the end of each month plus the latest one.
 */
const CSV_URL =
  'https://www.tesourotransparente.gov.br/ckan/dataset/df56aa42-484a-4a59-8184-7676580c81e3/resource/796d2059-14e9-44e3-80c9-2d9e30b405c1/download/PrecoTaxaTesouroDireto.csv';
const REFRESH_AFTER_MS = 12 * 60 * 60 * 1000;
const TIMEOUT_MS = 60_000;

/** A bond as the Treasury names it: its type and maturity */
export type BondKey = { title: string; maturity: string };

type TreasuryDocument = {
  /** 'TESOURO:<title>:<maturity>' */
  _id: string;
  /** Selling price at the end of each month, by 'YYYY-MM' */
  closes: Record<string, number>;
  /** 'YYYY-MM-DD' of the latest price */
  date: string;
  price: number;
  fetchedAt: Date;
};
const Prices = getDbClient().collection<TreasuryDocument>('market_prices');

export type BondPrices = { price: number; date: string; closes: Map<string, number> };

const idOf = ({ title, maturity }: BondKey) => `TESOURO:${title}:${maturity}`;
/** 'DD/MM/YYYY' -> 'YYYY-MM-DD' */
const isoDate = (date: string) => date.split('/').reverse().join('-');
/** '1218,00' -> 1218 */
const number = (text: string) => Number(text.replace(/\./g, '').replace(',', '.'));

async function download(
  bonds: BondKey[],
): Promise<Map<string, Omit<TreasuryDocument, 'fetchedAt'>>> {
  const response = await fetchWithRetry(CSV_URL, () => ({
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }));
  if (!response.ok) throw new Error(`Tesouro Transparente answered ${response.status}`);
  const text = new TextDecoder('latin1').decode(await response.arrayBuffer());

  const wanted = new Set(bonds.map(idOf));
  // Per bond: the latest price seen in each month, and the day it's from
  const byBond = new Map<string, Map<string, { date: string; price: number }>>();
  // Columns: Tipo Titulo;Data Vencimento;Data Base;Taxa Compra;Taxa Venda;PU Compra;PU Venda;PU Base
  for (const line of text.split('\n').slice(1)) {
    const cells = line.trim().split(';');
    if (cells.length < 8) continue;
    const id = idOf({ title: cells[0], maturity: isoDate(cells[1]) });
    if (!wanted.has(id)) continue;
    const date = isoDate(cells[2]);
    // Bonds no longer sold have no buying price but still have a selling one
    const price = number(cells[6]) || number(cells[7]);
    if (!price) continue;
    const months = byBond.get(id) ?? new Map();
    const month = date.slice(0, 7);
    if ((months.get(month)?.date ?? '') < date) months.set(month, { date, price });
    byBond.set(id, months);
  }

  const result = new Map<string, Omit<TreasuryDocument, 'fetchedAt'>>();
  for (const [id, months] of byBond) {
    const entries = [...months.entries()].sort(([a], [b]) => a.localeCompare(b));
    const latest = entries.at(-1)![1];
    result.set(id, {
      _id: id,
      closes: Object.fromEntries(entries.map(([month, { price }]) => [month, price])),
      date: latest.date,
      price: latest.price,
    });
  }
  return result;
}

/** Prices per bond (keyed like `bondId`); bonds the Treasury has no prices for are left out */
export async function loadBondPrices(
  bonds: BondKey[],
  warnings: string[],
): Promise<Map<string, BondPrices>> {
  const prices = new Map<string, BondPrices>();
  if (!bonds.length) return prices;

  const ids = [...new Set(bonds.map(idOf))];
  const cached = await Prices.find({ _id: { $in: ids } }).toArray();
  const fresh =
    cached.length === ids.length &&
    cached.every((doc) => Date.now() - doc.fetchedAt.getTime() < REFRESH_AFTER_MS);

  let docs: Omit<TreasuryDocument, 'fetchedAt'>[] = cached;
  if (!fresh) {
    try {
      const downloaded = await download(bonds);
      const fetchedAt = new Date();
      for (const doc of downloaded.values()) {
        await Prices.replaceOne({ _id: doc._id }, { ...doc, fetchedAt }, { upsert: true });
      }
      docs = [...downloaded.values()];
      for (const id of ids.filter((id) => !downloaded.has(id))) {
        warnings.push(
          `The Treasury has no prices for ${id.split(':').slice(1).join(' ')}; it's valued on its contracted rate.`,
        );
      }
    } catch (error) {
      console.log('[loadBondPrices]', error);
      warnings.push(
        cached.length
          ? "Couldn't update Tesouro prices; using the last ones fetched."
          : "Couldn't fetch Tesouro prices, so Tesouro is valued on its contracted rate.",
      );
    }
  }

  for (const doc of docs) {
    prices.set(doc._id, {
      price: doc.price,
      date: doc.date,
      closes: new Map(Object.entries(doc.closes)),
    });
  }
  return prices;
}

export const bondId = idOf;
