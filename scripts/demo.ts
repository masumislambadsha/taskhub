/**
 * `npm run demo:seed`  creates the demo accounts and sample data (safe to run again).
 * `npm run demo:reset` deletes ONLY the demo's data (accounts ending in @demo.taskhub.local
 *                      and everything that belongs to them), then seeds it again.
 *
 * Refuses to run unless DEMO_MODE=1 and the database name contains "demo".
 * The three passwords come from DEMO_ADMIN_PASSWORD, DEMO_BUYER_PASSWORD and
 * DEMO_WORKER_PASSWORD (see .env.example).
 */
import mongoose from "mongoose";
import {
  DEMO_ADMIN,
  DEMO_BUYER,
  DEMO_WORKERS,
  assertDemoMode,
  demoPasswordsFromEnv,
  resetDemo,
  seedDemo,
} from "@/lib/demo/demo";

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // file missing: fine
  }
}

async function main() {
  const command = process.argv[2];
  if (command !== "seed" && command !== "reset") throw new Error('Usage: tsx scripts/demo.ts seed|reset');
  const uri = assertDemoMode();
  const passwords = demoPasswordsFromEnv();

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  // Check the name the driver actually connected to, not only the one in the string.
  assertDemoMode(process.env, mongoose.connection.name);
  console.log(`Demo ${command} on database "${mongoose.connection.name}"...`);

  if (command === "reset") {
    const r = await resetDemo();
    console.log(
      `Removed ${r.users} demo accounts, ${r.tasks} tasks, ${r.submissions} submissions, ` +
        `${r.escrowAccounts} escrow accounts and ${r.journalTransactions} journal rows.`,
    );
  }
  const s = await seedDemo(passwords);
  console.log(`Created ${s.usersCreated} accounts, ${s.tasksCreated} tasks, ${s.submissionsCreated} submissions.`);
  for (const line of s.skipped) console.warn(`Skipped ${line}`);
  console.log(
    `Sign in with: ${DEMO_ADMIN.email} (read-only admin), ${DEMO_BUYER.email}, ` +
      `${DEMO_WORKERS.map((w) => w.email).join(", ")}. Passwords: DEMO_*_PASSWORD from your environment.`,
  );
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
