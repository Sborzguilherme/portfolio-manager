// - Every expense gets a type: 'expense' (money out) or 'income' (money in). Existing rows are expenses.
// - The unique index on (date, description, value) goes away: it silently dropped real repeated
//   purchases (two identical rides on the same day). Imports now skip duplicates by counting instead.
const collectionName = 'expenses';
const uniqueIndexName = 'idx_expenses_unique';
const lookupIndexName = 'idx_expenses_date_description';

module.exports = {
  async up(db, _client) {
    const collection = db.collection(collectionName);

    await collection.updateMany({ type: { $exists: false } }, { $set: { type: 'expense' } });

    const indexes = (await collection.indexes()).map((index) => index.name);
    if (indexes.includes(uniqueIndexName)) {
      await collection.dropIndex(uniqueIndexName);
    }
    // Non-unique, for the duplicate counting and category lookups done on import
    await collection.createIndex({ date: 1, description: 1 }, { name: lookupIndexName });
  },

  async down(db, _client) {
    const collection = db.collection(collectionName);

    await collection.dropIndex(lookupIndexName);
    // Fails if real duplicates were imported meanwhile; remove them first
    await collection.createIndex(
      { date: 1, description: 1, value: 1 },
      { unique: true, name: uniqueIndexName },
    );
    await collection.updateMany({}, { $unset: { type: '' } });
  },
};
