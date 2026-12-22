import { Types } from "mongoose";
import { expect, test } from "./fixtures";
import { adminSignedIn, createTask, db, register, signedIn, unique, userDoc } from "./helpers";

/**
 * An admin approves a pending worker application through the admin screen (not by writing the worker's status in the
 * database, which the other specs do through approveWorker). The application is put in the "pending" state directly,
 * because filling in the form and uploading the ID and selfie are covered elsewhere; everything from the queue on is
 * the real screen: the row, the review panel, the two-factor step-up (made stale first so the prompt really appears),
 * the decision, the audit entry, the worker's notice, and the worker's access changing from refused to allowed.
 */
test("an admin approves a pending worker in the admin page and the worker can then submit work", async ({ browser, request }) => {
  const a = await adminSignedIn(browser, request);
  const buyer = await register(request, "buyer");
  const worker = await register(request, "worker");
  const b = await signedIn(browser, buyer);
  const w = await signedIn(browser, worker);
  const task = await createTask(b.page);

  // Before: the worker is not approved, and the server refuses a submission.
  const submit = () =>
    w.page.request.post("/api/v1/submissions", {
      data: { taskId: task._id, details: "Done, here are my details.", proofLinks: ["https://example.com/proof"] },
      headers: { "idempotency-key": unique("sub") },
    });
  const refused = await submit();
  expect(refused.status()).toBe(403);
  expect((await refused.json()).code).toBe("WORKER_NOT_APPROVED");

  // The worker's application is waiting for review.
  const database = await db();
  const user = await userDoc(worker.email);
  const applicationId = new Types.ObjectId();
  await database.collection("worker_applications").insertOne({
    _id: applicationId,
    userId: user!._id,
    profile: { fullName: "Rahim Uddin", country: "BD", birthYear: 1998 },
    payout: { paymentSystem: "bkash", accountNumber: "01712345678" },
    skillsNote: "Social media tasks and short surveys",
    status: "pending",
    attempts: 1,
    submittedAt: new Date(Date.now() - 5 * 3_600_000),
    createdAt: new Date(),
  });
  await database.collection("users").updateOne({ _id: user!._id }, { $set: { workerStatus: "pending" } });

  // The admin finds it in the queue and opens it.
  await a.page.goto("/admin/worker-applications");
  await expect(a.page.getByRole("heading", { name: "Worker applications" })).toBeVisible();
  const row = a.page.getByRole("row").filter({ hasText: worker.email });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Review" }).click();
  await expect(a.page.getByText("Name on the form: Rahim Uddin (BD, born 1998)")).toBeVisible();
  await expect(a.page.getByText("Payout: bkash 01712345678")).toBeVisible();

  // Approving needs a fresh two-factor step-up. Make it stale so the prompt appears, then answer it.
  await database.collection("mfa_sessions").updateMany({}, { $set: { stepUpAt: new Date(Date.now() - 3_600_000) } });
  await a.page.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(a.page.getByRole("dialog")).toContainText("Confirm it's you");
  await a.page.locator(".swal2-input").fill(await a.authenticator.next());
  await a.page.locator(".swal2-confirm").click();
  await expect(a.page.getByText("Decision saved")).toBeVisible();
  await expect(a.page.getByRole("row").filter({ hasText: worker.email })).toHaveCount(0);

  // Stored: the application and the worker are approved, decided by this admin, and the decision is in the audit log.
  const app = await database.collection("worker_applications").findOne({ _id: applicationId });
  expect(app?.status).toBe("approved");
  expect(app?.decidedBy).toBe(String((await userDoc(a.admin.email))!._id));
  expect((await userDoc(worker.email))?.workerStatus).toBe("approved");
  const audit = await (await a.page.request.get("/api/v1/admin/audit?action=worker_application.approved")).json();
  expect(JSON.stringify(audit)).toContain(String(applicationId));

  // The worker's access follows: the same submission is now accepted.
  const allowed = await submit();
  expect(allowed.status(), await allowed.text()).toBe(201);

  // The worker is told. The notice is queued with the decision and sent by the outbox drain; the main e2e stack has no
  // worker process, so the submission above (which drains the outbox) is what delivers it. Poll rather than assume.
  await expect
    .poll(async () => JSON.stringify(await (await w.page.request.get("/api/v1/notifications")).json()), { timeout: 30_000 })
    .toContain("worker application was approved");

  // A decided application cannot be decided again.
  const again = await a.page.request.post(`/api/v1/admin/worker-applications/${applicationId}/decide`, { data: { decision: "rejected", reason: "Changed my mind" } });
  expect(again.status()).toBe(409);
  expect((await userDoc(worker.email))?.workerStatus).toBe("approved");

  await a.context.close();
  await b.context.close();
  await w.context.close();
});
