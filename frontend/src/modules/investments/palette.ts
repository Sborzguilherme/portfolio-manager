import { computed } from 'vue'
import { useThemeMode } from '@/theme/mode'
import type {
  AssetClass,
  AssetKind,
  FixedIncomeKind,
  IncomeKind,
  Purpose,
  RateIndex,
  TradeSide,
} from './types'

/**
 * The categorical hues in their fixed order, each with a step for the light and the dark
 * card surface. Checked with the dataviz palette validator (lightness band, chroma, colorblind
 * and normal-vision separation of neighbors): all pass in both modes. On the light surface
 * slots 2-5 are under 3:1 contrast, so every chart shows its values as text beside the colors.
 */
const LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2']
const DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef']
/** "Other": a gray, not a hue, so it never reads as one more series */
const OTHER = { light: '#94a3b8', dark: '#64748b' }

export const CLASS_ORDER: AssetClass[] = ['fixed-income', 'stock', 'fii', 'etf']
export const CLASS_LABELS: Record<AssetClass, string> = {
  'fixed-income': 'Fixed income',
  stock: 'Stocks',
  fii: 'FIIs',
  etf: 'ETFs',
}

export const INCOME_ORDER: IncomeKind[] = ['dividend', 'jcp', 'fii-income', 'other']
export const INCOME_LABELS: Record<IncomeKind, string> = {
  dividend: 'Dividends',
  jcp: 'JCP',
  'fii-income': 'FII income',
  other: 'Other',
}

/** The emergency fund's color beside investments and debts: the first slot debts don't use */
export const EMERGENCY_COLORS = { light: LIGHT[3], dark: DARK[3] }

/** Most slices a chart shows by name; the rest fold into "Other" */
export const MAX_SLICES = LIGHT.length

export function usePalette() {
  const { isDark } = useThemeMode()
  return computed(() => {
    const hues = isDark.value ? DARK : LIGHT
    return {
      /** The nth hue of the fixed order */
      hue: (index: number) => hues[index] ?? (isDark.value ? OTHER.dark : OTHER.light),
      other: isDark.value ? OTHER.dark : OTHER.light,
      /** Each class keeps its hue whatever else is on screen */
      classColor: (key: AssetClass) => hues[CLASS_ORDER.indexOf(key)],
      incomeColor: (key: IncomeKind) => hues[INCOME_ORDER.indexOf(key)],
      /** The "net invested" line: the strong text ink, so it reads apart from the areas */
      line: isDark.value ? '#f8fafc' : '#0f172a',
    }
  })
}

/** '2027-01' -> 'January 2027', or 'Jan 2027' when short */
export function monthName(month: string, style: 'long' | 'short' = 'long') {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(year, monthNumber - 1, 1).toLocaleString('en-US', {
    month: style,
    year: 'numeric',
  })
}

/** 12.345 -> '12,3%' */
export const formatPercent = (value: number) =>
  `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`

export const KIND_LABELS: Record<AssetKind, string> = { stock: 'Stock', fii: 'FII', etf: 'ETF' }
export const SIDE_LABELS: Record<TradeSide, string> = {
  buy: 'Buy',
  sell: 'Sell',
  bonus: 'Split / bonus',
}
export const FIXED_KIND_LABELS: Record<FixedIncomeKind, string> = {
  cdb: 'CDB',
  lci: 'LCI',
  lca: 'LCA',
  tesouro: 'Tesouro',
  debenture: 'Debenture',
  fund: 'Fund',
  other: 'Other',
}
export const PURPOSE_LABELS: Record<Purpose, string> = {
  portfolio: 'Portfolio',
  emergency: 'Emergency fund',
}

export const INDEX_LABELS: Record<RateIndex, string> = {
  cdi: '% of CDI',
  selic: '% of Selic',
  ipca: 'IPCA +',
  pre: 'Fixed rate',
}

/** Tesouro Direto bonds as the Treasury names them, with the index each one follows */
export const TREASURY_BONDS: { value: string; index: RateIndex }[] = [
  { value: 'Tesouro Selic', index: 'selic' },
  { value: 'Tesouro IPCA+', index: 'ipca' },
  { value: 'Tesouro IPCA+ com Juros Semestrais', index: 'ipca' },
  { value: 'Tesouro Prefixado', index: 'pre' },
  { value: 'Tesouro Prefixado com Juros Semestrais', index: 'pre' },
  { value: 'Tesouro Renda+ Aposentadoria Extra', index: 'ipca' },
  { value: 'Tesouro Educa+', index: 'ipca' },
]

export const rateNumber = (rate: number) =>
  rate.toLocaleString('pt-BR', { maximumFractionDigits: 2 })

/** '110% CDI', 'IPCA + 6%', '12% a year' */
export function rateLabel({ index, rate }: { index: RateIndex; rate: number }) {
  if (index === 'cdi') return `${rateNumber(rate)}% CDI`
  if (index === 'selic') return `${rateNumber(rate)}% Selic`
  if (index === 'ipca') return `IPCA + ${rateNumber(rate)}%`
  return `${rateNumber(rate)}% a year`
}

export const toOptions = <K extends string>(labels: Record<K, string>) =>
  (Object.entries(labels) as [K, string][]).map(([value, label]) => ({ value, label }))

/** Bonds or fund quotas: up to 8 decimals, as brokers show them ('21.414,109627') */
export const formatQuantity = (quantity: number) =>
  quantity.toLocaleString('pt-BR', { maximumFractionDigits: 8 })

/** What's typed in a quantity field: '21.414,10962700' or '4,15' or '4.15' */
export function parseQuantity(text: string): number | null {
  const clean = text.trim()
  if (!clean) return null
  const number = Number(clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean)
  return Number.isFinite(number) ? number : null
}
