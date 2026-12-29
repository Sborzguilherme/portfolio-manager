// The installments of a purchase are one transaction: they now share a `purchaseId`, and
// editing the description, category, type or `hidden` of one edits them all (see updateOne in
// src/modules/expenses/model.ts).
//
// - Every row gets `originalDescription`, the description it was saved with, so a statement
//   still finds rows that were renamed since (import duplicate checks use it).
// - Existing installments get a purchaseId. Rows are the same purchase when they have the same
//   installment count, type and month of the first installment, and either the same
//   description or the same value (rows renamed one by one). Two groups are only joined when
//   they have no installment number in common, so two identical purchases stay apart.
// Descriptions are left as they are: editing one installment brings the rest in line.
const { ObjectId } = require('mongodb');
const moment = require('moment');

const collectionName = 'expenses';

const firstMonth = (expense) =>
  moment
    .utc(expense.date)
    .subtract(expense.installments.current - 1, 'month')
    .format('YYYY-MM');

module.exports = {
  async up(db, _client) {
    const collection = db.collection(collectionName);

    await collection.updateMany({ originalDescription: { $exists: false } }, [
      { $set: { originalDescription: '$description' } },
    ]);

    const installments = await collection
      .find({ installments: { $ne: null }, purchaseId: { $exists: false } })
      .sort({ date: 1 })
      .toArray();

    // Union-find over the rows: each set is one purchase
    const parent = installments.map((_row, index) => index);
    const numbers = installments.map((row) => new Set([row.installments.current]));
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    // Join b's set into a's; refused when they share an installment number, since two
    // installments with the same number can't be one purchase
    const join = (a, b) => {
      const [ra, rb] = [find(a), find(b)];
      if (ra === rb) return true;
      for (const n of numbers[rb]) if (numbers[ra].has(n)) return false;
      parent[rb] = ra;
      for (const n of numbers[rb]) numbers[ra].add(n);
      return true;
    };

    const purchase = (row) =>
      [row.installments.total, row.type ?? 'expense', firstMonth(row)].join('|');
    // Rows with the same key join the first purchase of that key they fit in, so two identical
    // purchases (1/2, 1/2, 2/2, 2/2) end up as two
    const byKey = (keyOf) => {
      const seen = new Map();
      installments.forEach((row, index) => {
        const key = keyOf(row);
        const others = seen.get(key) ?? [];
        if (!others.some((other) => join(other, index))) others.push(index);
        seen.set(key, others);
      });
    };
    // Same description first, then same value for rows renamed one by one
    byKey((row) => `${purchase(row)}|${row.description}`);
    byKey((row) => `${purchase(row)}|${Math.round(row.value * 100)}`);

    const idOf = new Map();
    const updates = installments.map((row, index) => {
      const root = find(index);
      if (!idOf.has(root)) idOf.set(root, new ObjectId().toHexString());
      return {
        updateOne: { filter: { _id: row._id }, update: { $set: { purchaseId: idOf.get(root) } } },
      };
    });

    if (updates.length) {
      await collection.bulkWrite(updates, { ordered: false });
    }
    await collection.createIndex(
      { purchaseId: 1 },
      { name: 'idx_expenses_purchase', sparse: true },
    );
  },

  async down(db, _client) {
    const collection = db.collection(collectionName);
    await collection.dropIndex('idx_expenses_purchase');
    await collection.updateMany({}, { $unset: { purchaseId: '', originalDescription: '' } });
  },
};
