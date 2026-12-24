import { devices } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createTask, signedInAs, unique } from "./helpers";

/** At the size of a phone; every other spec runs at desktop size. */
test.use({ ...devices["Pixel 7"] });

/**
 * Amounts count up from 0 when they come on the screen. Those close to the left or right edge never started, and that is
 * where a phone shows the reward: every task seemed to pay 0 coins, on phones only.
 */
test("a phone shows what a task pays, in the public list, on its page and in the worker's list", async ({ page, browser }) => {
  const buyer = await signedInAs(browser, "buyer");
  const task = await createTask(buyer.page, { title: unique("Phone task"), payableAmount: 37 });
  await buyer.context.close();

  await page.goto("/tasks");
  await expect(page.getByText(task.title)).toBeVisible();
  await expect(page.getByText("37 coins", { exact: true })).toBeVisible({ timeout: 10_000 });

  await page.goto(`/tasks/${task._id}`);
  await expect(page.getByRole("heading", { name: task.title })).toBeVisible();
  await expect(page.getByText("37", { exact: true }).first()).toBeVisible({ timeout: 10_000 });

  const worker = await signedInAs(browser, "worker");
  await worker.page.goto("/worker/tasks");
  await expect(worker.page.getByText(task.title)).toBeVisible();
  await expect(worker.page.getByText("37 coins", { exact: true })).toBeVisible({ timeout: 10_000 });
  await worker.context.close();
});

test("the server's page already has the real amount, before any script runs", async ({ page, browser }) => {
  const buyer = await signedInAs(browser, "buyer");
  const task = await createTask(buyer.page, { title: unique("Amount task"), payableAmount: 7 });
  await buyer.context.close();
  const words = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const text = words(await (await page.request.get(`/tasks/${task._id}`)).text());
  expect(text).toContain(task.title);
  expect(text).toMatch(/Payout 7 Slots Left [1-9]/i);
});
