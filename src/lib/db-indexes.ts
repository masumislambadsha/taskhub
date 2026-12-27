import type { Model } from "mongoose";

export interface IndexReport {
  created: string[];
  dropped: string[];
  failed: string[];
}

/**
 * Gives a database the collections and indexes that these models ask for.
 *
 * - What is missing is created.
 * - A unique index the code does not ask for refuses data the code allows. After the field `token` became `tokenHash`,
 *   for example, every new document has the same empty `token`, so an old index on it lets in only one. Such an index
 *   (or an old version of one that changed) is dropped while its collection is empty. With data in it, it is reported
 *   as failed and a person decides.
 * - Every other index stays: it can belong to the realtime server.
 */
export async function ensureIndexes(models: Model<unknown>[]): Promise<IndexReport> {
  const report: IndexReport = { created: [], dropped: [], failed: [] };
  await Promise.all(
    models.map(async (model) => {
      const collection = model.collection.collectionName;
      await model.createCollection();
      const { toCreate, toDrop } = await model.diffIndexes({ indexOptionsToCreate: true });
      const unwanted = toDrop.length ? (await model.listIndexes()).filter((index) => index.unique && toDrop.includes(index.name)) : [];
      for (const { name, key } of unwanted) {
        const label = `${collection} ${JSON.stringify(key)} (unique)`;
        if (await model.collection.findOne({}, { projection: { _id: 1 } })) {
          report.failed.push(`${label}: the code does not ask for this index as it is, and the collection has data. Look at the data, then drop "${name}".`);
        } else {
          await model.collection.dropIndex(name);
          report.dropped.push(label);
        }
      }
      for (const [fields, options] of toCreate) {
        const label = `${collection} ${JSON.stringify(fields)}${options.unique ? " (unique)" : ""}`;
        try {
          await model.collection.createIndex(fields, options);
          report.created.push(label);
        } catch (err) {
          // The message of a duplicate repeats the value, for example someone's email address.
          report.failed.push(`${label}: ${(err as Error).message.replace(/ dup key: [\s\S]*/, "")}`);
        }
      }
    }),
  );
  return { created: report.created.sort(), dropped: report.dropped.sort(), failed: report.failed.sort() };
}
