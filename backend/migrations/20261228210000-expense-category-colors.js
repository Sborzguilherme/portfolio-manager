// Every expense category gets a color. Existing ones take palette colors in name order,
// skipping colors already in use; new ones get theirs when created (see categories/model.ts).
const collectionName = 'expense_categories';

// Keep in sync with CATEGORY_PALETTE in src/modules/expenses/categories/model.ts
const PALETTE = [
  '#257de0',
  '#f47230',
  '#00b894',
  '#f2a600',
  '#ee7fac',
  '#008a17',
  '#6a4ce2',
  '#ec4647',
  '#0e7c86',
  '#8c6d4f',
  '#b05cc8',
  '#7a8699',
];

module.exports = {
  async up(db, _client) {
    const collection = db.collection(collectionName);
    const categories = await collection.find().toArray();

    const usage = new Map(PALETTE.map((color) => [color, 0]));
    for (const category of categories) {
      if (category.color && usage.has(category.color)) {
        usage.set(category.color, usage.get(category.color) + 1);
      }
    }

    const missing = categories
      .filter((category) => !category.color)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt'));

    for (const category of missing) {
      // Least used palette color; ties go to the earliest in the palette
      const [color] = [...usage].reduce((best, entry) => (entry[1] < best[1] ? entry : best));
      usage.set(color, usage.get(color) + 1);
      await collection.updateOne({ _id: category._id }, { $set: { color } });
    }
  },

  async down(db, _client) {
    await db.collection(collectionName).updateMany({}, { $unset: { color: '' } });
  },
};
