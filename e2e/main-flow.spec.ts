import { expect, test } from "@playwright/test";
import { approveWorker, register, signedIn, unique, userDoc } from "./helpers";

test.describe.configure({ mode: "serial" });

/**
 * The money path through the real UI and API: a buyer posts a funded task, a worker
 * submits proof, the buyer approves, and the coins move exactly once.
 */
test("buyer posts a task, worker submits, buyer approves, coins move", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const worker = await register(request, "worker");

  // A new worker is not verified yet: the banner says so and the server refuses a submission.
  const w = await signedIn(browser, worker);
  await expect(w.page.getByText("Finish your verification to start earning")).toBeVisible();

  // The buyer starts with 50 coins and posts a task for 3 workers at 10 coins: 30 held in escrow.
  const b = await signedIn(browser, buyer);
  const title = unique("Subscribe to my channel");
  const created = await b.page.request.post("/api/v1/tasks", {
    data: {
      title,
      details: "Open the channel link, press subscribe and send a screenshot as proof.",
      category: "Social Media",
      requiredWorkers: 3,
      payableAmount: 10,
      completionDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      submissionInfo: "Screenshot showing the Subscribed button.",
    },
    headers: { "idempotency-key": unique("task") },
  });
  expect(created.status(), await created.text()).toBe(201);
  const task = await created.json();
  expect((await userDoc(buyer.email))?.coins).toBe(20);

  // Unapproved: refused on the server, not just hidden.
  const refused = await w.page.request.post("/api/v1/submissions", {
    data: { taskId: task._id, details: "Done, here are my details.", proofLinks: ["https://example.com/proof"] },
    headers: { "idempotency-key": unique("sub") },
  });
  expect(refused.status()).toBe(403);
  expect((await refused.json()).code).toBe("WORKER_NOT_APPROVED");

  // An admin approves the worker (stood in for by the database here), then the worker submits through the form.
  await approveWorker(worker.email);
  await w.page.goto(`/worker/tasks/${task._id}`);
  await expect(w.page.getByText(title)).toBeVisible();
  await w.page.getByPlaceholder("Describe what you did and provide any relevant details…").fill("I subscribed and the button now shows Subscribed.");
  await w.page.getByPlaceholder("https://...").first().fill("https://example.com/my-proof");
  await w.page.getByRole("button", { name: "Submit Work" }).click();
  await w.page.waitForURL(/\/worker\/submissions/);
  const row = w.page.getByRole("row").filter({ hasText: title });
  await expect(row).toBeVisible();
  await expect(row.getByRole("cell", { name: "pending" })).toBeVisible();
  expect((await userDoc(worker.email))?.coins).toBe(10); // nothing paid yet

  // The buyer reviews and approves.
  await b.page.goto("/buyer/submissions");
  await b.page.getByRole("button", { name: "Review" }).first().click();
  await b.page.getByRole("button", { name: "Approve" }).click();
  await expect.poll(async () => (await userDoc(worker.email))?.coins, { timeout: 30_000 }).toBe(20); // 10 start + 10 reward

  // Exactly once: approving again changes nothing, and the buyer's balance did not move.
  const subs = await w.page.request.get("/api/v1/submissions?status=approved");
  const approved = (await subs.json()).submissions;
  expect(approved).toHaveLength(1);
  const again = await b.page.request.patch(`/api/v1/submissions/${approved[0]._id}/status`, { data: { status: "approved" } });
  expect(again.status()).toBeGreaterThanOrEqual(400);
  expect((await userDoc(worker.email))?.coins).toBe(20);
  expect((await userDoc(buyer.email))?.coins).toBe(20);

  await w.context.close();
  await b.context.close();
});
