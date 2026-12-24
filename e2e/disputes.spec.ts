import { expect, test, type Browser, type APIRequestContext, type Page } from "./fixtures";
import mongoose from "mongoose";
import { adminSignedIn, approveWorker, createTask, db, notificationsOf, register, signedIn, unique, userDoc } from "./helpers";

test.describe.configure({ mode: "serial" });

const REASON = "The screenshot does not show the subscribe button.";

/** The buyer rejects on the review page. Without a real reason the dialog stays open and says so. */
async function rejectOnScreen(page: Page) {
  await page.goto("/buyer/submissions");
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const reason = dialog.getByRole("textbox");
  await expect(reason).toBeFocused();
  await reason.fill("Bad work");
  await dialog.getByRole("button", { name: "Reject", exact: true }).click();
  await expect(dialog.getByText("write a reason of at least 10 characters")).toBeVisible();
  await reason.fill(REASON);
  await dialog.getByRole("button", { name: "Reject", exact: true }).click();
  await expect(page.getByText("Submission rejected")).toBeVisible();
}

/**
 * Buyer rejects, worker appeals, an admin decides. Both tests share the setup: a 2-slot task at 10
 * coins (20 held in escrow, so the buyer has 30 left), one submission, one rejection (the reward stays
 * held in escrow and the slot stays taken until the dispute ends), one appeal.
 */
async function rejectedAndAppealed(browser: Browser, request: APIRequestContext, { onScreen = false } = {}) {
  const buyer = await register(request, "buyer");
  const worker = await register(request, "worker");
  await approveWorker(worker.email);
  const b = await signedIn(browser, buyer);
  const w = await signedIn(browser, worker);

  const task = await createTask(b.page, { requiredWorkers: 2, payableAmount: 10 });
  expect((await userDoc(buyer.email))?.coins).toBe(30);
  const submitted = await w.page.request.post("/api/v1/submissions", {
    data: { taskId: task._id, details: "Done, here is everything I did for you.", proofLinks: ["https://example.com/proof"] },
    headers: { "idempotency-key": unique("sub") },
  });
  expect(submitted.status(), await submitted.text()).toBe(201);
  const sub = await (await db()).collection("submissions").findOne({ taskId: new mongoose.Types.ObjectId(task._id) });
  const submissionId = String(sub!._id);

  if (onScreen) await rejectOnScreen(b.page);
  else {
    const rejected = await b.page.request.patch(`/api/v1/submissions/${submissionId}/status`, {
      data: { action: "reject", reason: REASON },
      headers: { "idempotency-key": unique("reject") },
    });
    expect(rejected.status(), await rejected.text()).toBe(200);
  }
  // Held, not final: no coins moved and the slot is still taken while the window is open.
  expect((await userDoc(worker.email))?.coins).toBe(10);
  expect((await userDoc(buyer.email))?.coins).toBe(30);
  const held = await (await db()).collection("tasks").findOne({ _id: new mongoose.Types.ObjectId(task._id) });
  expect(held?.filledWorkers).toBe(1);

  const appealed = await w.page.request.post("/api/v1/disputes", {
    data: { submissionId, statement: "The screenshot clearly shows the Subscribed button, please look again." },
    headers: { "idempotency-key": unique("dispute") },
  });
  expect(appealed.status(), await appealed.text()).toBe(201);
  const dispute = await appealed.json();
  expect(dispute.status).toBe("open");
  await expect
    .poll(async () => (await notificationsOf(b.page)).map((n) => n.message), { timeout: 30_000 })
    .toEqual(expect.arrayContaining([expect.stringContaining("appealed one of your rejections")]));

  // The buyer adds their side (the 48-hour reply).
  const reply = await b.page.request.post(`/api/v1/disputes/${dispute._id}/buyer-statement`, {
    data: { statement: "The screenshot is cropped and the button cannot be seen at all." },
  });
  expect(reply.status(), await reply.text()).toBe(200);

  const a = await adminSignedIn(browser, request);
  const claimed = await a.page.request.post(`/api/v1/admin/disputes/${dispute._id}/claim`);
  expect(claimed.status()).toBe(200);
  const context = await (await a.page.request.get(`/api/v1/admin/disputes/${dispute._id}`)).json();
  // Before the decision nothing is won or lost yet.
  expect(context.worker.history.disputes).toEqual({ won: 0, lost: 0, withdrawn: 0 });
  expect(context.buyer.history.disputes).toEqual({ overturned: 0, upheld: 0, withdrawn: 0 });
  return { buyer, worker, b, w, a, task, submissionId, disputeId: String(dispute._id) };
}

const taskDoc = async (id: string) => (await db()).collection("tasks").findOne({ _id: new mongoose.Types.ObjectId(id) });
const submissionDoc = async (id: string) => (await db()).collection("submissions").findOne({ _id: new mongoose.Types.ObjectId(id) });

test("admin decides for the worker: the reward is paid from escrow and the buyer's loss is counted", async ({ browser, request }) => {
  const s = await rejectedAndAppealed(browser, request, { onScreen: true });

  const tooShort = await s.a.page.request.post(`/api/v1/admin/disputes/${s.disputeId}/decide`, { data: { winner: "worker", note: "short" } });
  expect(tooShort.status()).toBe(400);

  // The admin sees everything on one screen: both sides, what the AI read, and a fraud flag of the buyer.
  await (await db()).collection("submissions").updateOne({ _id: new mongoose.Types.ObjectId(s.submissionId) }, { $set: { aiCheck: {
    verdict: "pass", confidence: 0.93, badge: "good", problems: [], requirements: [{ requirement: "The Subscribed button is visible", met: true, evidence: "Grey button, right of the name" }],
    detectedUsername: null, statedUsername: null, usernameCheck: "unknown", model: "test", checkedAt: new Date(),
  } } });
  const buyerId = (await userDoc(s.buyer.email))!._id;
  await (await db()).collection("fraud_flags").insertOne({ userId: buyerId, accountLevel: true, type: "shared_device", severity: "medium", evidence: { accounts: 3 }, status: "open", createdAt: new Date() });
  await s.a.page.goto("/admin/disputes");
  await s.a.page.getByRole("row").filter({ hasText: s.task.title }).getByRole("button", { name: "Review" }).click();
  await expect(s.a.page.getByText(REASON)).toBeVisible();
  await expect(s.a.page.getByTestId("proof-hints")).toContainText("looks good (93% sure)");
  await expect(s.a.page.getByTestId("proof-hints")).toContainText("Met: The Subscribed button is visible (Grey button, right of the name)");
  await expect(s.a.page.getByText("Fraud flags: 1 open, 0 confirmed")).toBeVisible();
  await s.a.page.getByRole("button", { name: "Worker wins" }).click();
  const dialog = s.a.page.getByRole("dialog");
  const note = dialog.getByRole("textbox");
  await expect(note).toBeFocused();
  await note.fill("The proof does show the Subscribed button.");
  await dialog.getByRole("button", { name: "Save decision" }).click();
  await expect(s.a.page.getByText("Decision saved")).toBeVisible();

  // Coins and slot: the worker is paid the held reward; the buyer gets nothing back; the slot stays used.
  expect((await userDoc(s.worker.email))?.coins).toBe(20);
  expect((await userDoc(s.buyer.email))?.coins).toBe(30);
  expect((await submissionDoc(s.submissionId))?.status).toBe("approved");
  expect((await taskDoc(s.task._id))?.filledWorkers).toBe(1);

  // The counts that feed trust and the "harsh reviewer" flag.
  const after = await (await s.a.page.request.get(`/api/v1/admin/disputes/${s.disputeId}`)).json();
  expect(after.dispute.status).toBe("resolved_worker");
  expect(after.worker.history.disputes).toEqual({ won: 1, lost: 0, withdrawn: 0 });
  expect(after.buyer.history.disputes).toEqual({ overturned: 1, upheld: 0, withdrawn: 0 });
  expect(after.buyer.history.overturnedRate).toBe(1);

  // Both people are told, and deciding again is refused (nothing is paid twice).
  for (const [who, text] of [
    [s.w, "decided the dispute in your favour"],
    [s.b, "decided the dispute in the worker's favour"],
  ] as const) {
    await expect
      .poll(async () => (await notificationsOf(who.page)).map((n) => n.message), { timeout: 30_000 })
      .toEqual(expect.arrayContaining([expect.stringContaining(text)]));
  }
  const twice = await s.a.page.request.post(`/api/v1/admin/disputes/${s.disputeId}/decide`, {
    data: { winner: "buyer", note: "Trying to flip the decision." },
  });
  expect(twice.status()).toBe(404);
  expect((await userDoc(s.worker.email))?.coins).toBe(20);

  for (const c of [s.b, s.w, s.a]) await c.context.close();
});

test("admin decides for the buyer: no payout, the slot reopens and the worker's loss is counted", async ({ browser, request }) => {
  const s = await rejectedAndAppealed(browser, request);

  const decided = await s.a.page.request.post(`/api/v1/admin/disputes/${s.disputeId}/decide`, {
    data: { winner: "buyer", note: "The screenshot does not show the button." },
  });
  expect(decided.status(), await decided.text()).toBe(200);
  const body = await decided.json();
  expect(body.winner).toBe("buyer");
  expect(body.outcome).toBe("reopened");

  // No payout; the rejection is final; the slot is given back to other workers and its reward stays in escrow for it.
  expect((await userDoc(s.worker.email))?.coins).toBe(10);
  expect((await userDoc(s.buyer.email))?.coins).toBe(30);
  const sub = await submissionDoc(s.submissionId);
  expect(sub?.status).toBe("rejected");
  expect(sub?.rejectionHold?.settledAs).toBe("buyer_won");
  const task = await taskDoc(s.task._id);
  expect(task?.filledWorkers).toBe(0);
  expect(task?.status).toBe("open");

  const after = await (await s.a.page.request.get(`/api/v1/admin/disputes/${s.disputeId}`)).json();
  expect(after.dispute.status).toBe("resolved_buyer");
  expect(after.worker.history.disputes).toEqual({ won: 0, lost: 1, withdrawn: 0 });
  expect(after.buyer.history.disputes).toEqual({ overturned: 0, upheld: 1, withdrawn: 0 });

  for (const [who, text] of [
    [s.w, "decided the dispute in the buyer's favour"],
    [s.b, "decided the dispute in your favour"],
  ] as const) {
    await expect
      .poll(async () => (await notificationsOf(who.page)).map((n) => n.message), { timeout: 30_000 })
      .toEqual(expect.arrayContaining([expect.stringContaining(text)]));
  }

  for (const c of [s.b, s.w, s.a]) await c.context.close();
});
