// Expense categories become a configured list (managed in the Admin page) instead of free text.
// The list starts empty. Names are unique ignoring case and accents ("transporte" = "Transporte").
const collectionName = 'expense_categories';
const indexName = 'idx_expense_categories_name_unique';

module.exports = {
  async up(db, _client) {
    const collections = (await db.listCollections().toArray()).map((c) => c.name);
    if (!collections.includes(collectionName)) {
      await db.createCollection(collectionName);
    }

    await db
      .collection(collectionName)
      .createIndex(
        { name: 1 },
        { unique: true, name: indexName, collation: { locale: 'pt', strength: 1 } },
      );
  },

  async down(db, _client) {
    await db.collection(collectionName).drop();
  },
};
