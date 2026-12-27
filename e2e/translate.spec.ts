import { expect, test } from "./fixtures";
import { approveWorker, createTask, db, register, signedIn } from "./helpers";

/**
 * The "Translate" button on the worker's task page (roadmap 5.1). No model runs in the browser tests,
 * so the two answers that depend on one are made up here; `translate.test.ts` covers the server.
 */
test("a worker reads a task in Bangla, and goes back to the buyer's words", async ({ browser, request }) => {
  const buyerUser = await register(request, "buyer", "translate-b");
  const workerUser = await register(request, "worker", "translate-w");
  await approveWorker(workerUser.email);
  const buyer = await signedIn(browser, buyerUser);
  const title = `Translate me ${Date.now()}`;
  await createTask(buyer.page, { title });
  const id = String((await (await db()).collection("tasks").findOne({ title }))!._id);

  const w = await signedIn(browser, workerUser);
  await w.page.goto(`/worker/tasks/${id}`);
  await expect(w.page.getByRole("heading", { name: title })).toBeVisible();
  // Without a model on the server there is no button.
  await expect(w.page.getByRole("button", { name: "Translate", exact: true })).toHaveCount(0);

  await w.page.route(`**/api/v1/tasks/${id}`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), canTranslate: true } });
  });
  let asked = 0;
  await w.page.route(`**/api/v1/tasks/${id}/translate`, async (route) => {
    asked += 1;
    await route.fulfill({ json: { title: "অনুবাদ করা শিরোনাম", details: "অনুবাদ করা বিবরণ", submissionInfo: "অনুবাদ করা নির্দেশনা" } });
  });
  await w.page.reload();
  // The task is in English and so is the page: nothing to translate.
  await expect(w.page.getByRole("heading", { name: title })).toBeVisible();
  await expect(w.page.getByRole("button", { name: "Translate", exact: true })).toHaveCount(0);

  await w.page.getByRole("button", { name: "বাংলা", exact: true }).first().click();
  await w.page.getByRole("button", { name: "অনুবাদ করুন" }).click();
  await expect(w.page.getByRole("heading", { name: "অনুবাদ করা শিরোনাম" })).toBeVisible();
  await expect(w.page.getByText("অনুবাদ করা নির্দেশনা")).toBeVisible();
  await w.page.getByRole("button", { name: "মূল লেখা দেখুন" }).click();
  await expect(w.page.getByRole("heading", { name: title })).toBeVisible();
  await w.page.getByRole("button", { name: "অনুবাদ করুন" }).click();
  await expect(w.page.getByRole("heading", { name: "অনুবাদ করা শিরোনাম" })).toBeVisible();
  expect(asked).toBe(1);
  await Promise.all([buyer.context.close(), w.context.close()]);
});
