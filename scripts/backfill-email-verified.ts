/**
 * Marks accounts made before email verification as verified (they are grandfathered):
 *
 *   npm run users:backfill-email-verified -- --dry-run     # report only, writes nothing
 *   npm run users:backfill-email-verified                  # do it
 *   npm run users:backfill-email-verified -- --batch=1000  # batch size (default 500, max 5000)
 *
 * Idempotent and batched (see src/lib/backfill-email-verified.ts). It never touches an account made through
 * sign-up after verification shipped (those carry `emailVerificationRequired`), so it is safe to run before or after
 * the deploy, and again. Prints the target database first. Not in production unless ALLOW_PRODUCTION_MIGRATION=1.
 */
import mongoose from "mongoose";
import { connectForScript } from "@/lib/ledger/cli";
import { backfillEmailVerified } from "@/lib/backfill-email-verified";

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const batchArg = args.find((a) => a.startsWith("--batch="));
  const batchSize = batchArg ? Number(batchArg.slice(8)) : undefined;
  if (batchArg && !Number.isInteger(batchSize)) throw new Error("--batch must be a whole number");
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PRODUCTION_MIGRATION !== "1" && !dryRun) {
    throw new Error("Set ALLOW_PRODUCTION_MIGRATION=1 to run this against production (or use --dry-run).");
  }
  console.log(`Target: ${await connectForScript()}${dryRun ? " (dry run, nothing is written)" : ""}`);
  const res = await backfillEmailVerified({
    dryRun,
    batchSize,
    onBatch: (r) => console.log(`  scanned ${r.scanned}, ${dryRun ? "would update" : "updated"} ${r.updated}`),
  });
  console.log(`${dryRun ? "Would mark" : "Marked"} ${res.updated} of ${res.scanned} accounts as email-verified.`);
  await mongoose.disconnect();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
