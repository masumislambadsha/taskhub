import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import Withdrawal from "@/models/Withdrawal";
import { createUser, startTestDb } from "@/lib/payments/test-utils";
import { requestWithdrawal } from "@/lib/ledger/flows/withdrawals";
import { WITHDRAWAL_DAILY_LIMIT_COINS } from "@/lib/constants";
import { WITHDRAWAL_LIMIT_MULTIPLIER } from "@/lib/trust";

// Security review 2 (docs/security-review-2.md, finding 1): the daily and weekly withdrawal limits
// were read outside the transaction that creates the withdrawal, so simultaneous requests all passed.

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_withdrawal_limit_race_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
});

describe("withdrawal limits under concurrency", () => {
  it("simultaneous requests cannot exceed the daily limit together", async () => {
    const u = await createUser(100_000);
    const worker = { id: String(u._id), name: "Worker", email: u.email };
    const dailyLimit = Math.floor(WITHDRAWAL_DAILY_LIMIT_COINS * WITHDRAWAL_LIMIT_MULTIPLIER[0]);
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        requestWithdrawal({ worker, coins: dailyLimit, paymentSystem: "bkash", accountNumber: "01700000000" }),
      ),
    );
    const ok = results.filter((r) => r.ok);
    const reserved = (await Withdrawal.find({ workerId: u._id })).reduce((n, w) => n + w.coinRequested, 0);
    expect(reserved).toBeLessThanOrEqual(dailyLimit);
    expect(ok.length).toBe(1);
  });
});
