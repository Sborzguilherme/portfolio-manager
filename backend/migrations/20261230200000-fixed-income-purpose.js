// Fixed income gets a purpose: 'portfolio' (counted in the investments' totals and charts) or
// 'emergency' (the emergency fund, tracked on its own). Everything recorded so far is portfolio.
module.exports = {
  async up(db, _client) {
    await db
      .collection('fixed_income')
      .updateMany({ purpose: { $exists: false } }, { $set: { purpose: 'portfolio' } });
  },

  async down(db, _client) {
    await db.collection('fixed_income').updateMany({}, { $unset: { purpose: '' } });
  },
};
