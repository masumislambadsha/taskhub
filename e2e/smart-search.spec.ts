import { expect, test } from "./fixtures";
import { createTask, register, signedIn, unique } from "./helpers";

/**
 * "Smart search" in the worker task list, in the default local setup: no embeddings key, so it is plain keyword search
 * and the box says so (matching by meaning needs a real embeddings model, which this suite does not have).
 */
test("a worker finds a task with smart search, which falls back to keywords with no embeddings configured", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const worker = await register(request, "worker");
  const b = await signedIn(browser, buyer);
  const w = await signedIn(browser, worker);
  const word = unique("zephyrlily").replace("-", "");
  const task = await createTask(b.page, { title: `Review the ${word} garden app` });

  await w.page.goto("/worker/tasks");
  const box = w.page.getByTestId("smart-search");
  await expect(box).toBeVisible();

  // Too short: refused in the box, nothing is sent.
  await w.page.getByTestId("smart-search-input").fill("a");
  await w.page.getByTestId("smart-search-go").click();
  await expect(w.page.getByTestId("smart-search-error")).toContainText("at least 2 characters");

  await w.page.getByTestId("smart-search-input").fill(`${word} app`);
  await w.page.getByTestId("smart-search-go").click();
  const results = w.page.getByTestId("smart-search-results");
  await expect(results).toHaveAttribute("data-mode", "keywords");
  await expect(w.page.getByTestId("smart-search-mode")).toContainText("Matched by words");
  const link = results.getByRole("link", { name: `Review the ${word} garden app` });
  await expect(link).toBeVisible();
  await link.click();
  await expect(w.page).toHaveURL(new RegExp(`/worker/tasks/${task._id}`));

  // Words nothing matches.
  await w.page.goto("/worker/tasks");
  await w.page.getByTestId("smart-search-input").fill("qqqzzznothingmatches");
  await w.page.getByTestId("smart-search-go").click();
  await expect(w.page.getByTestId("smart-search-results")).toContainText("No open tasks match");

  // Bangla.
  await w.context.addCookies([{ name: "NEXT_LOCALE", value: "bn", url: process.env.E2E_BASE_URL ?? "http://localhost:3100" }]);
  await w.page.goto("/worker/tasks");
  await expect(w.page.getByText("স্মার্ট সার্চ")).toBeVisible();
  await w.page.getByTestId("smart-search-input").fill(`${word} app`);
  await w.page.getByTestId("smart-search-go").click();
  await expect(w.page.getByTestId("smart-search-mode")).toContainText("শব্দ দিয়ে মেলানো");

  await b.context.close();
  await w.context.close();
});
