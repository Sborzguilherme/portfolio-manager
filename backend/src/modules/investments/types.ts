/** What an exchange-traded asset is, which decides where it shows up in the allocation */
export type AssetKind = 'stock' | 'fii' | 'etf';
/** Allocation classes: the exchange-traded kinds plus fixed income */
export type AssetClass = AssetKind | 'fixed-income';

/** A B3-listed stock, FII or ETF */
export type Asset = {
  _id: string;
  /** B3 ticker, uppercase: 'PETR4', 'HGLG11' */
  ticker: string;
  name: string;
  kind: AssetKind;
};

/**
 * Buys and sells change the position; 'bonus' adds shares from a split or a bonus issue
 * (desdobramento, bonificação) at the given price per share, 0 for a split.
 */
export type TradeSide = 'buy' | 'sell' | 'bonus';

export type Trade = {
  _id: string;
  assetId: string;
  /** 'YYYY-MM-DD' */
  date: string;
  side: TradeSide;
  quantity: number;
  /** Per share */
  price: number;
  /** Brokerage and B3 fees for the whole trade */
  fees: number;
};

export type IncomeKind = 'dividend' | 'jcp' | 'fii-income' | 'other';

/** Money an asset paid out: dividends, JCP, FII income */
export type Income = {
  _id: string;
  assetId: string;
  /** 'YYYY-MM-DD', when it was paid */
  date: string;
  kind: IncomeKind;
  /** Net amount received */
  amount: number;
};

/** What money is for: the portfolio, or the emergency fund kept apart from it */
export type Purpose = 'portfolio' | 'emergency';

export type FixedIncomeKind = 'cdb' | 'lci' | 'lca' | 'tesouro' | 'debenture' | 'fund' | 'other';
/**
 * What the rate is applied to: 'cdi'/'selic' take a % of the index (110 = 110% of CDI),
 * 'ipca' is IPCA plus a real rate (6 = IPCA + 6% a year), 'pre' a fixed rate (12 = 12% a year)
 */
export type RateIndex = 'cdi' | 'selic' | 'ipca' | 'pre';

export type Redemption = {
  _id: string;
  /** 'YYYY-MM-DD' */
  date: string;
  amount: number;
};

/** One fixed-income application, as the broker lists it */
export type FixedIncome = {
  _id: string;
  name: string;
  kind: FixedIncomeKind;
  index: RateIndex;
  rate: number;
  /** 'YYYY-MM-DD' */
  investedAt: string;
  amount: number;
  /** 'YYYY-MM-DD'; the money is paid back on this day */
  maturity: string | null;
  /** LCI/LCA and some debentures pay no income tax */
  taxFree: boolean;
  redemptions: Redemption[];
  /** 'YYYY-MM-DD' when it was redeemed in full before maturity */
  closedAt: string | null;
  /**
   * Tesouro only: the bond as the Treasury names it ('Tesouro IPCA+'). With `bonds` (and a
   * maturity), it's valued at the Treasury's market price.
   */
  treasuryBond: string | null;
  /** Funds only: the fund's CNPJ, digits only. With `bonds`, it's valued at the CVM's quota */
  fundCnpj: string | null;
  /** How many Tesouro bonds, or fund quotas, were bought */
  bonds: number | null;
  /** Emergency-fund money is left out of the portfolio's totals and charts */
  purpose: Purpose;
};

export type AssetInput = Omit<Asset, '_id'>;
export type TradeInput = Omit<Trade, '_id'>;
export type IncomeInput = Omit<Income, '_id'>;
export type FixedIncomeInput = Omit<FixedIncome, '_id' | 'redemptions' | 'closedAt'>;

/** A stock, FII or ETF position: what's held, what it cost and what it's worth */
export type PositionDto = Asset & {
  quantity: number;
  /** Per share, fees included */
  averageCost: number;
  /** What the shares still held cost: quantity × average cost */
  invested: number;
  /** Per share; the last trade price when no quote could be fetched */
  price: number;
  /** Today's change in %, null without a fetched quote */
  changePercent: number | null;
  /** 'YYYY-MM-DD' of the price, null when it's the last trade price */
  priceDate: string | null;
  value: number;
  /** Unrealized: value − invested */
  gain: number;
  gainPercent: number | null;
  /** Gain from shares already sold */
  realizedGain: number;
  /** Total income received */
  income: number;
  trades: Trade[];
  incomes: Income[];
};

export type FixedIncomeStatus = 'open' | 'matured' | 'redeemed';

export type FixedIncomeDto = FixedIncome & {
  status: FixedIncomeStatus;
  /** Value today on the rate's curve, gross of income tax; 0 once matured or redeemed */
  value: number;
  /** Still invested: amount − redemptions, 0 once matured or redeemed */
  invested: number;
  /** value + redemptions (+ maturity payout) − amount */
  gain: number;
  /** 'YYYY-MM-DD', the last day the index has a published rate for; null for 'pre' */
  ratesUntil: string | null;
  /** 'market': a Tesouro bond at the Treasury's price; 'curve': on its contracted rate */
  pricing: 'market' | 'curve';
  /** 'YYYY-MM-DD' of the market price used */
  priceDate: string | null;
};

export type IncomeDto = Income & { ticker: string; assetKind: AssetKind };

export type AllocationSlice = { key: string; label: string; value: number };

/** Value at the end of a month, split by class, with what the positions held cost */
export type NetWorthMonth = {
  /** 'YYYY-MM' */
  month: string;
  byClass: Record<AssetClass, number>;
  total: number;
  invested: number;
};

export type IncomeMonth = {
  /** 'YYYY-MM' */
  month: string;
  byKind: Record<IncomeKind, number>;
  total: number;
};

export type InvestmentsSummary = {
  totals: {
    value: number;
    invested: number;
    gain: number;
    gainPercent: number | null;
    /** Income received over the last 12 months, this one included */
    income12m: number;
  };
  allocation: {
    byClass: AllocationSlice[];
    byAsset: AllocationSlice[];
  };
  netWorth: NetWorthMonth[];
  /** Fixed income kept as the emergency fund: not in the totals, allocation or net worth above */
  emergencyFund: {
    value: number;
    invested: number;
    gain: number;
    gainPercent: number | null;
  };
  /** The last 12 months, this one included */
  income: IncomeMonth[];
  /** When the oldest quote used was fetched, 'YYYY-MM-DD'; null without quotes */
  pricesAsOf: string | null;
  /** Things the numbers are missing, e.g. a quote that couldn't be fetched */
  warnings: string[];
};

/** The one-time load: assets and income refer to tickers, so ids don't need to be known */
export type InvestmentsImport = {
  assets: AssetInput[];
  trades: (Omit<TradeInput, 'assetId'> & { ticker: string })[];
  income: (Omit<IncomeInput, 'assetId'> & { ticker: string })[];
  fixedIncome: (FixedIncomeInput & {
    redemptions?: Omit<Redemption, '_id'>[];
    closedAt?: string | null;
  })[];
};

export type ImportResult = Record<
  'assets' | 'trades' | 'income' | 'fixedIncome',
  { inserted: number; skipped: number }
>;
