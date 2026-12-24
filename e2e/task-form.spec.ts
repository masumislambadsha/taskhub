import { expect, test } from "./fixtures";
import { createTask, register, signedIn, unique } from "./helpers";

/**
 * Regression: posting a task with neither device box ticked used to fail silently. The two checkboxes share one
 * name, and react-hook-form hands back `false` (not an empty list) when none is ticked and there is no default, so
 * the schema rejected it with "devices: expected array, received boolean" and nothing was shown. Neither box ticked
 * means "any device", so the task must post.
 */
test("a buyer can post a task through the form without ticking any device box", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const { context, page } = await signedIn(browser, buyer);
  const title = unique("No device boxes ticked");

  await page.goto("/buyer/tasks/new");
  await page.getByPlaceholder("e.g. Watch my YouTube video and comment").fill(title);
  await page.getByPlaceholder("Describe the task in detail…").fill("A task posted without choosing any device, which means any device.");
  await page.getByPlaceholder("What should workers submit as proof?").fill("A screenshot of the finished work.");

  // The category is a HeroUI dropdown and the deadline a calendar popover: drive both like a person does.
  await page.getByRole("button", { name: "Select category" }).click();
  await page.getByRole("menuitemradio", { name: "Social Media" }).click();
  await expect(page.getByRole("button", { name: "Social Media" })).toBeVisible();
  const due = new Date(Date.now() + 7 * 86400000);
  const dueLabel = due.toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric" });
  await page.locator("[class*=date-input-group__suffix] button").first().click();
  await page.getByRole("gridcell", { name: dueLabel }).click();
  await expect(page.getByRole("spinbutton", { name: /year/i }).first()).toHaveText(String(due.getFullYear()));

  // Neither "Phone or tablet" nor "Computer" is ticked.
  await expect(page.getByLabel("Phone or tablet")).not.toBeChecked();
  await expect(page.getByLabel("Computer")).not.toBeChecked();
  await page.locator("input[type=number]").nth(1).fill("1");
  await page.locator("input[type=number]").nth(2).fill("5");

  await page.getByRole("button", { name: /Post Task \(5 coins\)/ }).click();
  await expect(page.locator(".swal2-confirm"), "the confirm dialog did not open: the form did not validate").toBeVisible({ timeout: 15_000 });
  await page.locator(".swal2-confirm").click();
  await page.waitForURL(/\/buyer\/tasks\/[0-9a-f]{24}/, { timeout: 30_000 });
  await context.close();
});

/**
 * The edit-task form has the same "minimum time on the task" box as the new-task form: a buyer can set it on an
 * existing task, see it again after reloading, and empty the box to remove it.
 */
test("a buyer sets and removes the minimum time on an existing task from the edit form", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const { context, page } = await signedIn(browser, buyer);
  const task = await createTask(page, { requiredWorkers: 1, payableAmount: 5 });
  const minutes = async () => (await (await page.request.get(`/api/v1/tasks/${task._id}`)).json()).minSeconds;
  expect(await minutes()).toBe(0);

  await page.goto(`/buyer/tasks/${task._id}/edit`);
  const box = page.getByLabel("Minimum time on the task (seconds, optional)");
  await expect(box).toBeVisible();
  await expect(box).toHaveValue("0");
  await box.fill("120");
  await page.getByRole("button", { name: "Save Changes" }).click();
  await page.locator(".swal2-confirm").click();
  await page.waitForURL(/\/buyer\/tasks$/, { timeout: 30_000 });
  expect(await minutes()).toBe(120);

  await page.goto(`/buyer/tasks/${task._id}/edit`);
  await expect(page.getByLabel("Minimum time on the task (seconds, optional)")).toHaveValue("120");
  await page.getByLabel("Minimum time on the task (seconds, optional)").fill("");
  await page.getByRole("button", { name: "Save Changes" }).click();
  await page.locator(".swal2-confirm").click();
  await page.waitForURL(/\/buyer\/tasks$/, { timeout: 30_000 });
  expect(await minutes()).toBe(0);
  await context.close();
});

/** The buyer's own templates: kept from a filled form, used again later, and deleted when they are not needed. */
test("a buyer saves a task as a template, starts from it and deletes it", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const { context, page } = await signedIn(browser, buyer);
  const picker = page.getByLabel("Start from a template");
  const title = page.getByPlaceholder("e.g. Watch my YouTube video and comment");

  // One of the site's own templates fills the form, with a category of the list.
  await page.goto("/buyer/tasks/new");
  await picker.selectOption({ label: "Short survey" });
  await expect(title).toHaveValue("Answer a 10-question survey about your shopping habits");
  await expect(page.getByRole("button", { name: "Category: Research" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete this template" })).toHaveCount(0);

  await title.fill("Our weekly survey, five minutes");
  await page.getByRole("button", { name: "Save this as a template" }).click();
  await page.locator(".swal2-input").fill("Weekly survey");
  await page.locator(".swal2-confirm").click();
  await expect(page.getByText("Template saved")).toBeVisible();

  await page.reload();
  await picker.selectOption({ label: "Weekly survey" });
  await expect(title).toHaveValue("Our weekly survey, five minutes");
  await page.getByRole("button", { name: "Delete this template" }).click();
  await page.locator(".swal2-confirm").click();
  await expect(page.getByText("Template deleted")).toBeVisible();
  await expect(title, "the form keeps its text").toHaveValue("Our weekly survey, five minutes");
  await expect(picker.locator("option", { hasText: "Weekly survey" })).toHaveCount(0);
  const { own } = await (await page.request.get("/api/v1/task-templates")).json();
  expect(own).toEqual([]);
  await context.close();
});
