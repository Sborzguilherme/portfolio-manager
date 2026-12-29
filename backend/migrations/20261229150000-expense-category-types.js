// Categories are split into expense categories (money out) and income categories (money in).
// Every category gets a type: 'income' when only income rows use it, otherwise 'expense'
// (unused ones too). An income category can't be an investment.
module.exports = {
  async up(db, _client) {
    const categories = db.collection('expense_categories');
    const expenses = db.collection('expenses');

    const usage = await expenses
      .aggregate([
        {
          $group: {
            _id: '$category',
            income: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, 1, 0] } },
            expense: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, 0, 1] } },
          },
        },
      ])
      .toArray();
    const incomeOnly = usage.filter((u) => u.income > 0 && u.expense === 0).map((u) => u._id);

    await categories.updateMany(
      { type: { $exists: false }, name: { $in: incomeOnly } },
      { $set: { type: 'income', investment: false } },
    );
    await categories.updateMany({ type: { $exists: false } }, { $set: { type: 'expense' } });
  },

  async down(db, _client) {
    await db.collection('expense_categories').updateMany({}, { $unset: { type: '' } });
  },
};
