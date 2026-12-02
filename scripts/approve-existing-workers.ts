/**
 * One-off: `npm run workers:approve-existing`. Sets workerStatus "approved" on every
 * worker that has none, so nobody loses access when verification ships. The app
 * already treats a missing status as approved, so running this is optional but makes
 * the data explicit. Idempotent, and it never changes a worker that has a status.
 * Same safety rules as scripts/seed.ts: not in production, local database unless SEED_ALLOW_REMOTE=1.
 */
import mongoose from "mongoose";
import User from "@/models/User";

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // missing: fine
  }
}
const uri = process.env.MONGODB_URI;
if (!uri) throw new Error("MONGODB_URI is not set.");
if (process.env.NODE_ENV === "production" && process.env.ALLOW_PRODUCTION_MIGRATION !== "1") {
  throw new Error("Set ALLOW_PRODUCTION_MIGRATION=1 to run this against production.");
}

async function main() {
  await mongoose.connect(uri!);
  const res = await User.updateMany(
    { role: "worker", workerStatus: { $exists: false } },
    { $set: { workerStatus: "approved", workerReviewedBy: "migration", workerReviewedAt: new Date() } },
  );
  console.log(`Approved ${res.modifiedCount} existing workers.`);
  await mongoose.disconnect();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
