import { expect, test } from "./fixtures";
import { approveWorker, createTask, db, notificationsOf, register, signedIn, unique, userDoc } from "./helpers";

/**
 * The background work of an app without Redis and without a worker process, as on the hosted demo (src/lib/jobs/). The
 * main stack of e2e/run.ts is such an app. A submission nobody reviewed for 72 hours is approved and paid because people
 * look at ordinary pages, and only once.
 *
 * Two dates are moved back in the database, because the test cannot wait for them: the end of the 72 hours, and the 15
 * minutes since the last run. The app does the rest. It asks at most once a minute whether a run is due, so this takes
 * about a minute.
 */
test.skip(process.env.E2E_BUILD !== "1", "the web app does the background work itself in a production build only (E2E_BUILD=1)");

const CRON_SECRET = "e2e-cron-secret"; // the app gets the same one from e2e/run.ts

test("without a worker process, page views approve an overdue submission and pay it once; the cron call finds nothing left", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const worker = await register(request, "worker");
  await approveWorker(worker.email);
  const b = await signedIn(browser, buyer);
  const w = await signedIn(browser, worker);
  const task = await createTask(b.page, { payableAmount: 10, requiredWorkers: 1 });
  const sent = await w.page.request.post("/api/v1/submissions", {
    data: { taskId: task._id, details: "Done as asked, proof attached.", proofLinks: ["https://example.com/inline-jobs-proof"] },
    headers: { "idempotency-key": unique("submit") },
  });
  expect(sent.status(), await sent.text()).toBe(201);
  expect((await userDoc(worker.email))?.coins).toBe(10); // the sign-up coins
  expect((await userDoc(buyer.email))?.coins).toBe(40); // 50 at sign-up, 10 held in escrow
  // Neither of them does anything from here on (an open dashboard would keep asking for notifications).
  await b.page.goto("about:blank");
  await w.page.goto("about:blank");

  const database = await db();
  const jobState = database.collection<{ _id: string; nextRunAt: Date }>("job_state");
  const submission = (await database.collection("submissions").findOne({ taskTitle: task.title }))!;
  const subId = String(submission._id);
  await database.collection("submissions").updateOne({ _id: submission._id }, { $set: { autoApproveAt: new Date(Date.now() - 60_000) } });
  const makeRunDue = () => jobState.updateOne({ _id: "sweep" }, { $set: { nextRunAt: new Date(0) } });
  await makeRunDue();

  // Somebody who is not signed in looks around.
  const visitor = await browser.newContext();
  const page = await visitor.newPage();
  const status = async () => (await database.collection("submissions").findOne({ _id: submission._id }))?.status;
  await expect
    .poll(
      async () => {
        for (const path of ["/", "/tasks", "/how-it-works"]) expect((await page.goto(path))?.status()).toBe(200);
        return status();
      },
      { timeout: 120_000, intervals: [2_000] },
    )
    .toBe("approved");

  const paidOnce = async () => {
    expect((await database.collection("submissions").findOne({ _id: submission._id }))?.decidedBy).toBe("system");
    expect((await userDoc(worker.email))?.coins).toBe(20);
    expect((await userDoc(buyer.email))?.coins).toBe(40);
    const payouts = await database.collection("ledger_transactions").find({ type: "submission_payout", "meta.submissionId": subId }).toArray();
    expect(payouts.map((p) => p.idempotencyKey)).toEqual([`approve:${subId}`]);
    expect(await database.collection("audit_logs").countDocuments({ action: "submission.auto_approve", targetId: subId })).toBe(1);
  };
  await paidOnce();

  // The scheduler's call: only with the secret, and when a run is due again it does all the steps without paying twice.
  const cron = (authorization?: string) => request.get("/api/cron/jobs", { headers: authorization ? { authorization } : {} });
  expect((await cron()).status()).toBe(401);
  expect((await cron("Bearer wrong")).status()).toBe(401);
  // The run that the visitor started may still be going; it keeps others out until it is done.
  await expect(async () => {
    await makeRunDue();
    const res = await cron(`Bearer ${CRON_SECRET}`);
    const report = await res.json();
    expect(report).toMatchObject({ status: "ran", failed: [], notReached: [] });
    expect(res.status()).toBe(200);
  }).toPass({ timeout: 60_000 });
  expect(await (await cron(`Bearer ${CRON_SECRET}`)).json()).toMatchObject({ status: "not_due" });
  await paidOnce();
  // The articles are read from disk by the built app, which needs them in its file trace.
  expect(await database.collection("help_chunks").distinct("lang")).toEqual(["bn", "en"]);

  // Both people are told, once.
  await w.page.goto("/worker/submissions");
  await expect(w.page.getByRole("row").filter({ hasText: task.title })).toContainText("Approved automatically");
  expect((await notificationsOf(w.page)).filter((n) => n.message === `Your submission for "${task.title}" was approved automatically. +10 coins`)).toHaveLength(1);
  await b.page.goto("/buyer/dashboard");
  expect((await notificationsOf(b.page)).filter((n) => n.message.includes(`"${task.title}"`) && n.message.includes("approved automatically"))).toHaveLength(1);

  await visitor.close();
  await b.context.close();
  await w.context.close();
});
