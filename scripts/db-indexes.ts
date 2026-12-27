/**
 * `npm run db:indexes`: gives the database in MONGODB_URI the collections and indexes that the code needs
 * (src/lib/db-indexes.ts has the rules). It never touches data, and a second run has nothing to do.
 *
 * On Vercel every production deployment runs it before the build (vercel.json), because there the web app does not do
 * it at its start (src/lib/db.ts). When an index cannot be put right, the deployment fails and the old version stays
 * online: a unique index is what keeps one payment from counting twice.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import mongoose from "mongoose";
import { ensureIndexes } from "@/lib/db-indexes";

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // missing: fine
  }
}

async function main() {
  // A preview of a branch uses the database of the live site, and must not change it.
  if (process.env.VERCEL && process.env.VERCEL_ENV !== "production") return console.log("Not a production deployment: the database stays as it is.");
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set.");
  await mongoose.connect(process.env.MONGODB_URI, { autoCreate: false, autoIndex: false, maxPoolSize: 10, serverSelectionTimeoutMS: 10_000 });
  const dir = join(__dirname, "../src/models");
  for (const file of readdirSync(dir).filter((f) => /^\w+\.ts$/.test(f))) await import(join(dir, file));
  const models = Object.values(mongoose.models);
  const { created, dropped, failed } = await ensureIndexes(models);
  for (const index of dropped) console.log(`dropped ${index}`);
  for (const index of created) console.log(`created ${index}`);
  console.log(`Database "${mongoose.connection.name}": ${models.length} collections checked, ${created.length} indexes created, ${dropped.length} dropped.`);
  await mongoose.disconnect();
  if (failed.length) throw new Error(`${failed.length} indexes are not as the code needs them:\n${failed.join("\n")}`);
}

main().catch((err) => {
  console.error((err as Error).message);
  process.exit(1);
});
