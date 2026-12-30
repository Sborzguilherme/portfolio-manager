// Mirrors backend/src/modules/investments/types.ts

export type AssetKind = 'stock' | 'fii' | 'etf'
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
    byAsset: AllocationSlice[]
  }
  netWorth: NetWorthMonth[]
  /** Fixed income kept as the emergency fund: not in the totals, allocation or net worth */
  emergencyFund: { value: number; invested: number; gain: number; gainPercent: number | null }
  /** The last 12 months, this one included */
  income: IncomeMonth[]
  /** 'YYYY-MM-DD' of the oldest quote used; null without quotes */
  pricesAsOf: string | null
  /** Things the numbers are missing, e.g. a quote that couldn't be fetched */
  warnings: string[]
}

/** A B3-listed stock, FII or ETF */
export type Asset = {
  _id: string
  /** 'PETR4', 'HGLG11' */
  ticker: string
  name: string
  kind: AssetKind
}

/** 'bonus' adds shares from a split or bonus issue at the given price, 0 for a split */
export type TradeSide = 'buy' | 'sell' | 'bonus'

export type Trade = {
  _id: string
  assetId: string
  /** 'YYYY-MM-DD' */
  date: string
  side: TradeSide
  quantity: number
  /** Per share */
  price: number
  /** For the whole trade */
  fees: number
}

export type Income = {
  _id: string
  assetId: string
  /** 'YYYY-MM-DD', when it was paid */
  date: string
  kind: IncomeKind
  /** Net amount received */
  amount: number
}

export type Position = Asset & {
  quantity: number
  /** Per share, fees included */
  averageCost: number
  invested: number
  price: number
  /** Today's change in %, null without a fetched quote */
  changePercent: number | null
  /** 'YYYY-MM-DD' of the price, null when it's the last trade price */
  priceDate: string | null
  value: number
  gain: number
  gainPercent: number | null
  realizedGain: number
  income: number
  trades: Trade[]
  incomes: Income[]
}

/** What money is for: the portfolio, or the emergency fund kept apart from it */
export type Purpose = 'portfolio' | 'emergency'

export type FixedIncomeKind = 'cdb' | 'lci' | 'lca' | 'tesouro' | 'debenture' | 'fund' | 'other'
/** 'cdi'/'selic': % of the index; 'ipca': IPCA + rate; 'pre': fixed rate a year */
export type RateIndex = 'cdi' | 'selic' | 'ipca' | 'pre'
export type FixedIncomeStatus = 'open' | 'matured' | 'redeemed'

export type Redemption = { _id: string; date: string; amount: number }

export type FixedIncome = {
  _id: string
  name: string
  kind: FixedIncomeKind
  index: RateIndex
  rate: number
  /** 'YYYY-MM-DD' */
  investedAt: string
  amount: number
  maturity: string | null
  taxFree: boolean
  redemptions: Redemption[]
  closedAt: string | null
  /** Tesouro: the Treasury's name for the bond ('Tesouro IPCA+'); with `bonds`, valued at market */
  treasuryBond: string | null
  /** Funds: the fund's CNPJ, digits only; with `bonds`, valued at the CVM's quota */
  fundCnpj: string | null
  /** How many Tesouro bonds, or fund quotas, were bought */
  bonds: number | null
  /** Emergency-fund money is left out of the portfolio's totals and charts */
  purpose: Purpose
  status: FixedIncomeStatus
  /** Value today on the rate's curve, before tax; 0 once it's over */
  value: number
  /** amount − redemptions; 0 once it's over */
  invested: number
  gain: number
  /** Last day the index has a published rate for; null for a fixed rate */
  ratesUntil: string | null
  /** 'market': a Tesouro bond at the Treasury's selling price; 'curve': on its contracted rate */
  pricing: 'market' | 'curve'
  /** 'YYYY-MM-DD' of the Treasury price used */
  priceDate: string | null
}

export type IncomeEntry = Income & { ticker: string; assetKind: AssetKind }

export type AssetInput = Omit<Asset, '_id'>
export type TradeInput = Omit<Trade, '_id'>
export type IncomeInput = Omit<Income, '_id'>
export type FixedIncomeInput = Pick<
  FixedIncome,
  | 'name'
  | 'kind'
  | 'index'
  | 'rate'
  | 'investedAt'
  | 'amount'
  | 'maturity'
  | 'taxFree'
  | 'treasuryBond'
  | 'fundCnpj'
  | 'bonds'
  | 'purpose'
>
export type RedemptionInput = { date: string; amount: number; final?: boolean }
