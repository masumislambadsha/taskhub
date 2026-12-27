import type { Page } from "@playwright/test";
import { ObjectId } from "mongodb";
import { expect, test } from "./fixtures";
import { createTask, db, register, signedIn, unique } from "./helpers";
import { dhakaDateKey, lastDeadline } from "../src/lib/dhaka-day";

const DAY_MS = 86_400_000;
/** The month of a day (`YYYY-MM-DD`), counted from the year 0. */
const monthNumber = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7));
/** A day in the open calendar. The 1st of a month is not the 21st, so the name starts at a word. */
function dayCell(page: Page, day: string) {
  const name = new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return page.getByRole("gridcell", { name: new RegExp(`\\b${name}`) });
}
/** Opens the calendar, which shows `shown`, and turns its pages to `day`. */
async function openCalendarAt(page: Page, day: string, shown = dhakaDateKey(new Date())) {
  await page.getByRole("button", { name: /^Open the calendar/ }).click();
  for (let i = monthNumber(shown); i < monthNumber(day); i++) await page.getByRole("button", { name: "Next month" }).click();
}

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
  const due = dhakaDateKey(new Date(Date.now() + 7 * DAY_MS));
  await openCalendarAt(page, due);
  await dayCell(page, due).click();
  await expect(page.getByRole("spinbutton", { name: /year/i }).first()).toHaveText(due.slice(0, 4));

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
  // The dialog suggests the title, and puts the cursor behind it when it takes the focus. Typing starts after that.
  const name = page.locator(".swal2-input");
  await expect(name).toBeFocused();
  await name.fill("Weekly survey");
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

/**
 * The calendar used to offer every day from 1900 to 2099, and the form complained at the end. A task whose deadline
 * was accepted at the time but cannot be shown (the year 12222) could not be opened for editing at all.
 */
test("the calendar offers only days that can be a deadline, also for a task with an impossible old one", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const { context, page } = await signedIn(browser, buyer);
  const task = await createTask(page, { requiredWorkers: 1, payableAmount: 5 });
  await (await db()).collection("tasks").updateOne({ _id: new ObjectId(String(task._id)) }, { $set: { completionDate: new Date(Date.UTC(12222, 11, 12)) } });

  await page.goto(`/buyer/tasks/${task._id}/edit`);
  await expect(page.getByLabel("Minimum time on the task (seconds, optional)")).toHaveValue("0");
  const today = dhakaDateKey(new Date());
  const last = lastDeadline();
  const after = (day: string, days: number) => dhakaDateKey(new Date(Date.parse(`${day}T12:00:00Z`) + days * DAY_MS));
  await openCalendarAt(page, today);
  await expect(page.getByRole("button", { name: "Previous month" })).toBeDisabled();
  await expect(dayCell(page, today)).not.toHaveAttribute("aria-disabled", "true");
  const yesterday = after(today, -1);
  if (monthNumber(yesterday) === monthNumber(today)) await expect(dayCell(page, yesterday)).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");

  await openCalendarAt(page, last);
  await expect(page.getByRole("button", { name: "Next month" })).toBeDisabled();
  const tooLate = after(last, 1);
  if (monthNumber(tooLate) === monthNumber(last)) await expect(dayCell(page, tooLate)).toHaveAttribute("aria-disabled", "true");
  await dayCell(page, last).click();
  await page.getByRole("button", { name: "Save Changes" }).click();
  await page.locator(".swal2-confirm").click();
  await page.waitForURL(/\/buyer\/tasks$/, { timeout: 30_000 });
  const saved = await (await page.request.get(`/api/v1/tasks/${task._id}`)).json();
  expect(dhakaDateKey(new Date(saved.completionDate))).toBe(last);
  await context.close();
});
