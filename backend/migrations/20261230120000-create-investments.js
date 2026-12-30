// Investments: B3 assets with their trades and income, fixed-income applications, and caches
// of market data (B3 prices, Banco Central's CDI/Selic/IPCA). The caches are keyed by
// ticker and series name in _id, so they need no index of their own.
const indexes = {
  investment_assets: [{ key: { ticker: 1 }, name: 'idx_investment_assets_ticker', unique: true }],
  investment_trades: [{ key: { assetId: 1, date: 1 }, name: 'idx_investment_trades_asset_date' }],
  investment_income: [
    { key: { date: 1 }, name: 'idx_investment_income_date' },
    { key: { assetId: 1 }, name: 'idx_investment_income_asset' },
  ],
  fixed_income: [{ key: { investedAt: 1 }, name: 'idx_fixed_income_invested_at' }],
  market_prices: [],
  market_rates: [],
};

module.exports = {
  async up(db) {
    const existing = (await db.listCollections().toArray()).map((c) => c.name);
    for (const [name, collectionIndexes] of Object.entries(indexes)) {
      if (!existing.includes(name)) await db.createCollection(name);
      for (const { key, ...options } of collectionIndexes) {
        await db.collection(name).createIndex(key, options);
      }
    }
  },

  async down(db) {
    const existing = (await db.listCollections().toArray()).map((c) => c.name);
    for (const name of Object.keys(indexes)) {
      if (existing.includes(name)) await db.collection(name).drop();
    }
  },
};
