// Mirrors backend/src/modules/investments/types.ts

export type AssetKind = 'stock' | 'fii' | 'etf'
export type Broker = 'btg' | 'itau' | 'other'
/** Allocation classes: the exchange-traded kinds plus fixed income */
export type AssetClass = AssetKind | 'fixed-income'
export type IncomeKind = 'dividend' | 'jcp' | 'fii-income' | 'other'

export type AllocationSlice = { key: string; label: string; value: number }

/** Value at the end of a month, split by class, with what the positions held cost */
export type NetWorthMonth = {
  /** 'YYYY-MM' */
  month: string
  byClass: Record<AssetClass, number>
  total: number
  invested: number
}

export type IncomeMonth = {
  /** 'YYYY-MM' */
  month: string
  byKind: Record<IncomeKind, number>
  total: number
}

export type InvestmentsSummary = {
  totals: {
    value: number
    invested: number
    gain: number
    gainPercent: number | null
    /** Income received over the last 12 months, this one included */
    income12m: number
  }
  allocation: {
    byClass: AllocationSlice[]
    byBroker: AllocationSlice[]
    byAsset: AllocationSlice[]
  }
  netWorth: NetWorthMonth[]
  /** The last 12 months, this one included */
  income: IncomeMonth[]
  /** 'YYYY-MM-DD' of the oldest quote used; null without quotes */
  pricesAsOf: string | null
  /** Things the numbers are missing, e.g. a quote that couldn't be fetched */
  warnings: string[]
}
