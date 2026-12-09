/**
 * Sets `emailNormalized` on accounts made before the field existed (roadmap 3.2):
 *
 *   npm run users:backfill-email-normalized -- --dry-run     # report only, writes nothing
 *   npm run users:backfill-email-normalized                  # do it
 *   npm run users:backfill-email-normalized -- --batch=1000  # batch size (default 500, max 5000)
 *
 * Idempotent and batched (see src/lib/fraud/backfill-email-normalized.ts). Accounts
 * whose inbox is already taken by another account are listed, not changed.
 * Prints the target database first. Not in production unless ALLOW_PRODUCTION_MIGRATION=1.
 */
import mongoose from "mongoose";
import { connectForScript } from "@/lib/ledger/cli";
import { backfillEmailNormalized } from "@/lib/fraud/backfill-email-normalized";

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
  const res = await backfillEmailNormalized({
    dryRun,
    batchSize,
    onBatch: (r) => console.log(`  scanned ${r.scanned}, ${dryRun ? "would update" : "updated"} ${r.updated}, collisions ${r.collisions.length}`),
  });
  console.log(`${dryRun ? "Would update" : "Updated"} ${res.updated} of ${res.scanned} accounts.`);
  for (const c of res.collisions) console.log(`Collision: user ${c.userId} shares the inbox ${c.emailNormalized} with another account; left unchanged.`);
  await mongoose.disconnect();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
