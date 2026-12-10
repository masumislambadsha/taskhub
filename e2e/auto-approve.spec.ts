import { expect, test } from "@playwright/test";
import { approveWorker, createTask, db, notificationsOf, register, signedIn, userDoc } from "./helpers";

/**
 * Automatic approval (roadmap 4.3): a worker submits, nobody reviews, and when the buyer's window runs out the
 * system approves it and pays the worker exactly once.
 *
 * It runs against the second stack that e2e/run.ts starts for it (a Redis server, the BullMQ worker, and an app
 * instance with REDIS_URL and a short AUTO_APPROVE_AFTER_MS, all on the same database); the main app has no queue.
 * The worker's delayed job is what approves it here, not a person and not a direct database change.
 * It takes about as long as the window (90 seconds by default).
 */
const BASE = process.env.E2E_AUTO_APPROVE_URL;
const WINDOW_MS = Number(process.env.E2E_AUTO_APPROVE_AFTER_MS ?? 0);

test.skip(!BASE, "needs the auto-approve stack (E2E_BUILD=1 and redis-server on the path; see docs/e2e.md)");

test("a submission nobody reviews is approved by the system after the window, the worker is paid once and told", async ({ browser, playwright }) => {
  test.setTimeout(WINDOW_MS + 240_000);
  const api = await playwright.request.newContext({ baseURL: BASE });
  const buyer = await register(api, "buyer");
  const worker = await register(api, "worker");
  await approveWorker(worker.email);
  const b = await signedIn(browser, buyer, { baseURL: BASE });
  const w = await signedIn(browser, worker, { baseURL: BASE });

  const task = await createTask(b.page, { payableAmount: 10, requiredWorkers: 1 });
  expect((await userDoc(buyer.email))?.coins).toBe(40); // 50 at sign-up, 10 held in escrow
  expect((await userDoc(worker.email))?.coins).toBe(10);

  // The worker submits through the form.
  await w.page.goto(`/worker/tasks/${task._id}`);
  await w.page.getByPlaceholder("Describe what you did and provide any relevant details…").fill("Done as asked, proof attached.");
  await w.page.getByPlaceholder("https://...").first().fill("https://example.com/auto-approve-proof");
  await w.page.getByRole("button", { name: "Submit Work" }).click();
  await w.page.waitForURL(/\/worker\/submissions/);
  const database = await db();
  const submission = (await database.collection("submissions").findOne({ taskTitle: task.title }))!;
  expect(submission.status).toBe("pending");
  expect(submission.autoApproveAt.getTime() - submission.createdAt.getTime()).toBeGreaterThan(WINDOW_MS - 2_000);
  expect(submission.autoApproveAt.getTime() - submission.createdAt.getTime()).toBeLessThan(WINDOW_MS + 2_000);
  const subId = String(submission._id);

  // The buyer's review list counts down. They do not review.
  await b.page.goto("/buyer/submissions");
  const row = b.page.getByRole("row").filter({ hasText: task.title });
  await expect(row).toContainText("Auto-approves in 1m");
  // Once under a minute is left the text says so (the list is not live, so it is reloaded).
  await expect(async () => {
    await b.page.reload();
    await expect(b.page.getByRole("row").filter({ hasText: task.title })).toContainText("Auto-approves any moment now", { timeout: 5_000 });
  }).toPass({ timeout: WINDOW_MS });
  expect((await userDoc(worker.email))?.coins).toBe(10); // still nothing paid

  // The worker (queue job) approves it at the end of the window.
  await expect
    .poll(async () => (await database.collection("submissions").findOne({ _id: submission._id }))?.status, { timeout: 120_000, intervals: [1_000] })
    .toBe("approved");
  const approved = (await database.collection("submissions").findOne({ _id: submission._id }))!;
  expect(approved.decidedBy).toBe("system");
  expect(approved.decidedAt.getTime()).toBeGreaterThanOrEqual(submission.autoApproveAt.getTime() - 61_000); // the job may fire up to the 60 s tolerance early

  // Paid exactly once: balances, one ledger transaction for it, one audit entry.
  await expect.poll(async () => (await userDoc(worker.email))?.coins).toBe(20);
  expect((await userDoc(buyer.email))?.coins).toBe(40);
  const payouts = await database.collection("ledger_transactions").find({ type: "submission_payout", "meta.submissionId": subId }).toArray();
  expect(payouts).toHaveLength(1);
  expect(payouts[0].idempotencyKey).toBe(`approve:${subId}`);
  expect(payouts[0].entries.reduce((sum: number, e: { amount: number }) => sum + e.amount, 0)).toBe(0);
  expect(payouts[0].entries.map((e: { amount: number }) => e.amount).sort((a: number, c: number) => a - c)).toEqual([-10, 10]);
  expect(await database.collection("audit_logs").countDocuments({ action: "submission.auto_approve", targetId: subId })).toBe(1);

  // The worker is told, once, in the app's own notification list; the buyer is told too.
  const text = `Your submission for "${task.title}" was approved automatically. +10 coins`;
  await expect.poll(async () => (await notificationsOf(w.page)).filter((n) => n.message === text).length, { timeout: 60_000 }).toBe(1);
  await expect
    .poll(async () => (await notificationsOf(b.page)).filter((n) => n.message.includes(`"${task.title}"`) && n.message.includes("approved automatically")).length, { timeout: 60_000 })
    .toBe(1);
  await w.page.goto("/worker/submissions");
  await expect(w.page.getByRole("row").filter({ hasText: task.title })).toContainText("Approved automatically");

  // Nothing pays a second time: a buyer's late approval is refused, and after the sweeps' chance to run again the totals are the same.
  const late = await b.page.request.patch(`/api/v1/submissions/${subId}/status`, { data: { action: "approve" } });
  expect(late.status()).toBeGreaterThanOrEqual(400);
  await new Promise((r) => setTimeout(r, 5_000));
  expect((await userDoc(worker.email))?.coins).toBe(20);
  expect(await database.collection("ledger_transactions").countDocuments({ type: "submission_payout", "meta.submissionId": subId })).toBe(1);
  expect((await notificationsOf(w.page)).filter((n) => n.message === text)).toHaveLength(1);
  await b.page.goto("/buyer/submissions");
  await expect(b.page.getByRole("row").filter({ hasText: task.title })).toHaveCount(0);

  await api.dispose();
  await b.context.close();
  await w.context.close();
});
