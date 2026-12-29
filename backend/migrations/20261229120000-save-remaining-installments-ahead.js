// Imports now save the remaining installments of a purchase ahead, one per month (see
// withRemainingInstallments in src/modules/expenses/dto.ts). Purchases imported before that only
// have the installments seen on a statement, so the Debts page can't tell what's still owed.
// This adds the missing later installments, continuing from the latest one saved, the same way
// an import does. Purchases are told apart by description, installment count, type and the
// month of their first installment (purchaseKey in dto.ts).
const moment = require('moment');

const collectionName = 'expenses';

const purchaseKey = (expense) => {
  const { current, total } = expense.installments;
  const firstMonth = moment
    .utc(expense.date)
    .subtract(current - 1, 'month')
    .format('YYYY-MM');
  return [expense.description, total, expense.type ?? 'expense', firstMonth].join('|');
};

module.exports = {
  async up(db, _client) {
    const collection = db.collection(collectionName);
    const installments = await collection
      .find({ installments: { $ne: null }, type: { $ne: 'income' } })
      .toArray();

    const latestByPurchase = new Map();
    for (const expense of installments) {
      const key = purchaseKey(expense);
      const latest = latestByPurchase.get(key);
      if (!latest || expense.installments.current > latest.installments.current) {
        latestByPurchase.set(key, expense);
      }
    }

    const missing = [];
    for (const latest of latestByPurchase.values()) {
      const { current, total } = latest.installments;
      for (let next = current + 1; next <= total; next++) {
        missing.push({
          category: latest.category,
          description: latest.description,
          value: latest.value,
          type: latest.type ?? 'expense',
          // Counted from the latest one, so e.g. Jan 31 gives Feb 28, Mar 31
          date: moment
            .utc(latest.date)
            .add(next - current, 'month')
            .toDate(),
          installments: { current: next, total },
        });
      }
    }

    if (missing.length) {
      await collection.insertMany(missing);
    }
  },

  async down(_db, _client) {
    // The added installments are ordinary expenses, the same as an import saves now: they are
    // left in place. Delete them from the Expenses page if needed.
  },
};
